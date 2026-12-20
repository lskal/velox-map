import type { Camera, CameraType } from '@/types/camera';
// Value imports as relative .js paths: the French job loads this file on Vercel, which
// doesn't resolve @/ (VXM-012 D12). Type imports keep @/.
import { DATA_FILES } from '../../config/data.js';
import { loadReadyFile } from '../data/readyFile.js';
import type {
	DataGouvDataset,
	DataGouvResource,
	FRSource,
	RawFR,
	SkippedFR,
	TabularPage,
	TrimmedFR,
} from '@/types/countries/fr';
import type { CountryResult, DataSource } from '@/types/data';
import { fetchJSON, toNumber, trimKeys } from './helpers.js';

// France - fixed radars from data.gouv.fr (data-sources.md → France).
// Two steps (VXM-010 D2): fetchFRSource() gets the rows as they are - used by the daily
// official job (api/_lib/officialJob.ts, VXM-012 / 014) - and toFRResult() normalises them in the
// app. loadFR() is the app's way in: the ready file, served from Blob (VXM-012).

export const FR_SOURCE: DataSource = {
	name: "Ministère de l'Intérieur - data.gouv.fr",
	url: 'https://www.data.gouv.fr/datasets/liste-des-radars-fixes-en-france/',
	licence: 'Licence Ouverte 2.0',
};

const DATASET_URL =
	'https://www.data.gouv.fr/api/1/datasets/liste-des-radars-fixes-en-france/';
const TABULAR_URL = 'https://tabular-api.data.gouv.fr/api/resources';
const PAGE_SIZE = 200; // the tabular API's maximum

// The file changes every year: take the newest CSV marked 'main' (D2).
async function findNewestFile(): Promise<DataGouvResource> {
	const dataset = await fetchJSON<DataGouvDataset>(DATASET_URL);
	const newest = dataset.resources
		.filter(
			resource => resource.format === 'csv' && resource.type === 'main',
		)
		.sort((a, b) => b.last_modified.localeCompare(a.last_modified))[0];

	if (!newest) {
		throw new Error('France: no CSV file found in the dataset');
	}
	if (!newest.extras['analysis:parsing:finished_at']) {
		// No raw-CSV fallback in VXM-005 (spec → Out of scope).
		throw new Error(
			`France: "${newest.title}" is not ready in the tabular API yet`,
		);
	}
	return newest;
}

function pageUrl(resourceId: string, page: number): string {
	return `${TABULAR_URL}/${resourceId}/data/?page=${page}&page_size=${PAGE_SIZE}`;
}

// Page 1 → total → pages 2..N, one at a time: gentler on a slow server than 17 requests
// at once (2026-11-17: parallel pages kept failing). Each page is retried (fetchJSON); a
// page that still fails fails everything (VXM-005 D3).
async function fetchAllRows(resourceId: string) {
	const first = await fetchJSON<TabularPage<RawFR>>(pageUrl(resourceId, 1));
	const total = first.meta.total;
	const pages = Math.ceil(total / PAGE_SIZE);

	const rows = [...first.data];
	for (let page = 2; page <= pages; page++) {
		const next = await fetchJSON<TabularPage<RawFR>>(
			pageUrl(resourceId, page),
		);
		rows.push(...next.data);
	}
	return { total, rows };
}

// French radar type codes → our camera type. Meanings from the dataset description on
// data.gouv.fr (data-sources.md → France → Type codes):
//   ETF  - classic fixed speed radar                                        → speed
//   ETD  - "discriminant" speed radar: tells trucks and cars apart          → speed
//   ETT  - new-generation "tower" radar: speed, can also catch red lights   → speed
//   ETU  - new-generation urban radar: speed, can also catch red lights     → speed
//   ETVM - average speed between two points (one point per row in the file) → section
//   ETFR - red light ("franchissement de feu rouge")                        → red_light
//   ETPN - level crossing ("passage à niveau")                              → level_crossing
// Any other code → speed.
const FR_TYPE: Record<string, CameraType> = {
	ETVM: 'section',
	ETFR: 'red_light',
	ETPN: 'level_crossing',
};

// One row → one Camera, or the reason it was left out (D4, spec R3-R5).
export function normalizeFR(raw: RawFR): Camera | SkippedFR {
	const row = trimKeys<TrimmedFR>(raw);
	const radarNumber = String(row['Numéro de radar'] ?? '').trim();
	const lat = toNumber(row.Latitude);
	const lng = toNumber(row.Longitude);

	if (!radarNumber) {
		return { reason: 'no radar number', row };
	}
	if (Number.isNaN(lat) || Number.isNaN(lng)) {
		return {
			radarNumber,
			reason: 'latitude or longitude is not a number',
			row,
		};
	}

	const code = String(row['Type de radar'] ?? '').trim();
	const date = row['Date de mise en service'];

	return {
		id: `FR-${radarNumber}`,
		origin: 'official',
		type: FR_TYPE[code] ?? 'speed',
		position: [lng, lat],
		precision: 'exact',
		details: {
			country: 'FR',
			radarType: code,
			limitKph: typeof row.VMA === 'number' ? row.VMA : undefined,
			commissionedAt:
				typeof date === 'string' ? date.slice(0, 10) : undefined,
		},
	};
}

// The rows as the source gives them, plus its date - no normalising.
export async function fetchFRSource(): Promise<FRSource> {
	const file = await findNewestFile();
	const { total, rows } = await fetchAllRows(file.id);
	return { fileTitle: file.title, dataAsOf: file.last_modified, total, rows };
}

// Rows → cameras, keeping the rows that couldn't be used and why.
export function toFRResult({
	dataAsOf,
	rows,
}: Pick<FRSource, 'dataAsOf' | 'rows'>): CountryResult<SkippedFR> {
	const cameras: Camera[] = [];
	const skipped: SkippedFR[] = [];
	for (const row of rows) {
		const result = normalizeFR(row);
		if ('reason' in result) {
			skipped.push(result);
		} else {
			cameras.push(result);
		}
	}
	return { dataAsOf, rowsFetched: rows.length, cameras, skipped };
}

// The app's way in (VXM-012 R7): only the ready file at /data/fr.json - served from the
// Blob store by the /data/ function, locally through the dev server's proxy. No live
// fallback any more: the browser never calls data.gouv.fr. Missing file → the error card.
export async function loadFR(): Promise<CountryResult<SkippedFR>> {
	const file = await loadReadyFile<RawFR>(DATA_FILES.FR);
	if (!file) {
		throw new Error(`France: ready file not available (${DATA_FILES.FR})`);
	}
	return { ...toFRResult(file), fetchedAt: file.fetchedAt };
}
