// Value imports as relative .js paths: the official job loads this file on Vercel, which
// doesn't resolve @/ (VXM-012 D12). Type imports keep @/.
import type { LngLat } from '@/types/camera';
import type { DataSource } from '@/types/data';
import type { ESCTSource, RawESCT } from '@/types/countries/es-ct';
import type { Box, DroppedRow } from '@/types/jobs';
import { utmToLngLat } from '../geo.js';
import { decimalComma, fetchTextAndDate } from './helpers.js';

// Catalonia - Servei Català de Trànsit's fixed cameras (data-sources.md → Catalonia), one
// plain text file. Collected only for now (VXM-014): the official job stores the rows as
// they are; the normaliser comes with the app side (VXM-022).

export const ES_CT_SOURCE: DataSource = {
	name: 'Generalitat de Catalunya - Servei Català de Trànsit',
	url: 'https://analisi.transparenciacatalunya.cat/d/re3y-fftf',
	licence: 'Llicència oberta d’ús d’informació - Catalunya',
};

const FILE_URL =
	'https://transit.gencat.cat/web/.content/documents/seguretat_viaria/radars.txt';
const COLUMNS = ['Via', 'PK', 'Velocitat', 'X', 'Y'] as const;
const UTM_ZONE = 31; // ETRS89 / UTM 31N (EPSG:25831), checked on a map 2026-12-01

// A row's position, [lng, lat] - only for the checks: the stored row keeps its X / Y.
export function positionESCT(row: RawESCT): LngLat {
	return utmToLngLat(decimalComma(row.X), decimalComma(row.Y), UTM_ZONE);
}

const inside = ([lng, lat]: LngLat, [south, west, north, east]: Box) =>
	lat >= south && lat <= north && lng >= west && lng <= east;

// The columns start where their names start in the header line ("Via         PK …"), so
// a wider column some day still reads right. Rows that can't be used are kept out and
// listed, never repaired (VXM-014 D11; the licence forbids altering the content): a line
// seen before (B-10 km 18,5 twice), or a position outside Catalonia (17 of 248 on
// 2026-12-01: missing decimal separators, an extra digit, X / Y swapped).
const readRows = (text: string, box: Box) => {
	const lines = text.split(/\r?\n/);
	const headerAt = lines.findIndex(line => line.startsWith('Via'));
	const starts = COLUMNS.map(
		column => lines[headerAt]?.indexOf(column) ?? -1,
	);
	if (headerAt < 0 || starts.some(start => start < 0)) {
		throw new Error('Catalonia: the header line changed');
	}
	const rows: RawESCT[] = [];
	const dropped: DroppedRow[] = [];
	const seen = new Set<string>();
	for (const line of lines.slice(headerAt + 1)) {
		if (!line.trim()) continue;
		const row = Object.fromEntries(
			COLUMNS.map((column, i) => [
				column,
				line.slice(starts[i], starts[i + 1]).trim(),
			]),
		) as unknown as RawESCT;
		if (seen.has(line.trimEnd())) {
			dropped.push({ row, reason: 'the same line twice' });
		} else if (!inside(positionESCT(row), box)) {
			dropped.push({ row, reason: 'position outside Catalonia' });
		} else {
			rows.push(row);
		}
		seen.add(line.trimEnd());
	}
	return { rows, dropped };
};

// The file as Trànsit wrote it and its Last-Modified date. The box comes from the job
// (SOURCES['es-ct']), so the "inside Catalonia" limit is written once.
export async function fetchESCTSource(box: Box): Promise<ESCTSource> {
	const { text, lastModified } = await fetchTextAndDate(FILE_URL);
	const time = Date.parse(lastModified ?? '');
	return {
		dataAsOf: new Date(
			Number.isNaN(time) ? Date.now() : time,
		).toISOString(),
		...readRows(text, box),
	};
}
