import type { JobCheckFailure, SourceKey } from '../../src/types/jobs';
import type { ReadyFile } from '../../src/types/data';
import { isAuthorized } from '../_lib/auth.js';
import {
	insideAny,
	publish,
	readCurrent,
	withinChange,
} from '../_lib/checks.js';
import { OFFICIAL_FETCH, ROW_VIEW } from '../_lib/fetchers.js';
import { SOURCES } from '../_lib/sources.js';
import { writeStatus } from '../_lib/status.js';

// VXM-012 T3 (D5; R2, R3, R4) - the official French job, daily (vercel.json → schedules).
// Fetches the newest file from data.gouv.fr (fetchFRSource(): every page, each retried),
// runs the checks, and only if all pass writes data/fr.json - the previous one kept as
// data/fr.previous.json only when the data changed (VXM-013 R1). Every run writes
// data/status-fr.json, success or not.
// ?accept=1 (needs the secret like every run) skips only the ±25 % check - for a real
// big change, after the alert (Max, 2026-11-19).
// Its values and per-source functions come from the source list (VXM-014 D2, D3).

const SOURCE: SourceKey = 'fr';
const { job: JOB, boxes } = SOURCES[SOURCE];
const view = ROW_VIEW[SOURCE];
// Left out when comparing with the current file: it changes on every run.
const IGNORE = ['fetchedAt'];

// The rows sorted by id, so the file's order is always the same and an unchanged source
// compares as unchanged (VXM-013 D1). The app doesn't use the order.
const sortById = (rows: unknown[]): unknown[] =>
	rows
		.map(row => ({ row, id: view(row).id }))
		.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
		.map(({ row }) => row);

// The checks, in order; the first one that fails stops the run.
const checkRows = (
	file: ReadyFile<unknown>,
	currentRows: number | null,
	accept: boolean,
): JobCheckFailure | null => {
	const { rows, total } = file;
	if (rows.length === 0) {
		return { check: 'empty', error: 'the source returned no rows' };
	}
	if (rows.length !== total) {
		return {
			check: 'total',
			error: `${rows.length} rows arrived, the source says ${total}`,
		};
	}
	if (!accept && !withinChange(rows.length, currentRows)) {
		return {
			check: 'change',
			error: `${rows.length} rows, the current file has ${currentRows} - more than ±25 % (run with ?accept=1 if the change is real)`,
		};
	}

	const seen = new Set<string>();
	const duplicates: string[] = [];
	const outside: string[] = [];
	for (const row of rows) {
		const { id, lat, lng } = view(row);
		if (seen.has(id)) duplicates.push(id);
		seen.add(id);
		if (!insideAny(lat, lng, boxes)) outside.push(id);
	}
	if (duplicates.length > 0) {
		return {
			check: 'unique',
			error: `${duplicates.length} radar numbers appear twice: ${duplicates.slice(0, 5).join(', ')}`,
		};
	}
	if (outside.length > 0) {
		return {
			check: 'bounds',
			error: `${outside.length} radars outside France or with no position: ${outside.slice(0, 5).join(', ')}`,
		};
	}
	return null;
};

export async function GET(request: Request): Promise<Response> {
	if (!isAuthorized(request)) {
		return new Response('Unauthorized', { status: 401 });
	}
	const accept = new URL(request.url).searchParams.get('accept') === '1';

	let file: ReadyFile<unknown>;
	try {
		const fetched = await OFFICIAL_FETCH[SOURCE]();
		file = {
			source: fetched.source,
			fetchedAt: new Date().toISOString(),
			dataAsOf: fetched.dataAsOf,
			total: fetched.total,
			rows: sortById(fetched.rows),
		};
	} catch (error) {
		// data.gouv.fr not answering, even after the retries: nothing written
		const message = error instanceof Error ? error.message : String(error);
		const status = await writeStatus(JOB, { ok: false, error: message });
		return Response.json(status, { status: 502 });
	}

	const current = await readCurrent<ReadyFile<unknown>>(JOB);
	const counts = {
		rows: file.rows.length,
		total: file.total,
		...(current && { currentRows: current.rows.length }),
	};

	const failure = checkRows(file, current?.rows.length ?? null, accept);
	if (failure) {
		const status = await writeStatus(JOB, {
			ok: false,
			error: failure.error,
			failedCheck: failure.check,
			counts,
		});
		return Response.json(status, { status: 422 });
	}

	const published = await publish(JOB, file, current, IGNORE);
	const status = await writeStatus(JOB, { ok: true, counts });
	return Response.json({
		...status,
		published,
		accepted: accept,
		dataAsOf: file.dataAsOf,
	});
}
