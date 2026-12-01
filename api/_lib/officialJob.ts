import type { ReadyFile } from '../../src/types/data';
import type {
	Box,
	DroppedRow,
	JobCheckFailure,
	RowView,
	SourceKey,
} from '../../src/types/jobs';
import { blobWrites } from './blob.js';
import { insideAny, publish, readCurrent, withinChange } from './checks.js';
import { OFFICIAL_FETCH, ROW_VIEW } from './fetchers.js';
import { SOURCES } from './sources.js';
import { writeStatus } from './status.js';

// The official job, shared by every source (VXM-014 D4; from VXM-012 T3's French job).
// Fetches the source (each request retried), runs the checks, and only if all pass writes
// data/<job>.json - the previous one kept as data/<job>.previous.json only when the data
// changed (VXM-013 R1). Every run writes data/status-<job>.json, success or not, with its
// Blob writes (D9). The route api/cron/official/[source].ts calls it.

// Left out when comparing with the current file: the fetch time changes on every run, and
// so does dataAsOf for a source with no date of its own (Norway, Italy, Poland - D12).
// Same rows = unchanged: the current file is still rewritten with both dates.
const IGNORE = ['fetchedAt', 'dataAsOf'];
// How many dropped rows the status lists (the count covers all of them).
const DROPPED_LISTED = 20;

// The rows sorted by id, so the file's order is always the same and an unchanged source
// compares as unchanged (VXM-013 D1). The app doesn't use the order.
const sortById = (rows: unknown[], view: (row: unknown) => RowView) =>
	rows
		.map(row => ({ row, id: view(row).id }))
		.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
		.map(({ row }) => row);

// The checks, in order; the first one that fails stops the run. A source without a total
// skips "total", one without coordinates (boxes: null) skips "bounds" (VXM-014 D11).
const checkRows = (
	file: ReadyFile<unknown>,
	dropped: DroppedRow[],
	maxDropped: number,
	currentRows: number | null,
	accept: boolean,
	view: (row: unknown) => RowView,
	boxes: Box[] | null,
): JobCheckFailure | null => {
	const { rows, total } = file;
	if (rows.length === 0) {
		return { check: 'empty', error: 'the source returned no rows' };
	}
	const sent = rows.length + dropped.length;
	if (dropped.length / sent > maxDropped) {
		return {
			check: 'dropped',
			error: `${dropped.length} of ${sent} rows can't be used - more than ${Math.round(maxDropped * 100)} %`,
		};
	}
	if (total !== null && sent !== total) {
		return {
			check: 'total',
			error: `${sent} rows arrived, the source says ${total}`,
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
		if (boxes && !insideAny(lat, lng, boxes)) outside.push(id);
	}
	if (duplicates.length > 0) {
		return {
			check: 'unique',
			error: `${duplicates.length} ids appear twice: ${duplicates.slice(0, 5).join(', ')}`,
		};
	}
	if (outside.length > 0) {
		return {
			check: 'bounds',
			error: `${outside.length} points outside the country or with no position: ${outside.slice(0, 5).join(', ')}`,
		};
	}
	return null;
};

// One run for one source. accept: ?accept=1 skips only the ±25 % check - for a real big
// change, after the alert (Max, 2026-11-19).
export async function runOfficialJob(
	source: SourceKey,
	accept: boolean,
): Promise<Response> {
	const writesAtStart = blobWrites();
	const { job, boxes, maxDropped = 0 } = SOURCES[source];
	const view = ROW_VIEW[source];

	let file: ReadyFile<unknown>;
	let dropped: DroppedRow[];
	try {
		const fetched = await OFFICIAL_FETCH[source]();
		dropped = fetched.dropped ?? [];
		file = {
			source: fetched.source,
			fetchedAt: new Date().toISOString(),
			dataAsOf: fetched.dataAsOf,
			total: fetched.total,
			rows: sortById(fetched.rows, view),
		};
	} catch (error) {
		// The source not answering, even after the retries: nothing written
		const message = error instanceof Error ? error.message : String(error);
		const status = await writeStatus(
			job,
			{ ok: false, error: message },
			writesAtStart,
		);
		return Response.json(status, { status: 502 });
	}

	const current = await readCurrent<ReadyFile<unknown>>(job);
	const counts = {
		rows: file.rows.length,
		...(file.total !== null && { total: file.total }),
		...(dropped.length > 0 && { dropped: dropped.length }),
		...(current && { currentRows: current.rows.length }),
	};
	// The dropped rows in the status: the first ones, each with its reason
	const listed =
		dropped.length > 0 ? { dropped: dropped.slice(0, DROPPED_LISTED) } : {};

	const failure = checkRows(
		file,
		dropped,
		maxDropped,
		current?.rows.length ?? null,
		accept,
		view,
		boxes,
	);
	if (failure) {
		const status = await writeStatus(
			job,
			{
				ok: false,
				error: failure.error,
				failedCheck: failure.check,
				counts,
				...listed,
			},
			writesAtStart,
		);
		return Response.json(status, { status: 422 });
	}

	const published = await publish(job, file, current, IGNORE);
	const status = await writeStatus(
		job,
		{ ok: true, counts, ...listed },
		writesAtStart,
	);
	return Response.json({
		...status,
		published,
		accepted: accept,
		dataAsOf: file.dataAsOf,
	});
}
