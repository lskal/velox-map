// Value imports as relative .js paths: the official job loads this file on Vercel, which
// doesn't resolve @/ (VXM-012 D12). Type imports keep @/.
import type { DataSource } from '@/types/data';
import type { DanePLResources, PLSource, RawPL } from '@/types/countries/pl';
import type { Box, DroppedRow } from '@/types/jobs';
import { decimalComma, fetchJSON, fetchText } from './helpers.js';

// Poland - GITD's list of devices on dane.gov.pl (data-sources.md → Poland). The job
// follows the dataset's newest location file by itself, every night: a new file from GITD
// is picked up with no manual step. Collected only for now (VXM-014): the official job
// stores the rows as they are; the normaliser comes with the app side (VXM-022).

export const PL_SOURCE: DataSource = {
	name: 'GITD - CANARD, dane.gov.pl',
	url: 'https://dane.gov.pl/pl/dataset/4364',
	licence: 'CC0 1.0',
};

const RESOURCES_URL =
	'https://api.dane.gov.pl/1.4/datasets/4364/resources?per_page=100';
const ENCODING = 'windows-1250'; // GITD's CSV isn't UTF-8
const LAT = 'Szerokość geograficzna - początek';
const LNG = 'Długość geograficzna - początek';

// The dataset also holds statistics; the device files have "lokalizacji" in their title.
// Newest by the day they describe.
const newestLocationFile = (resources: DanePLResources) =>
	resources.data
		.filter(file => /lokalizac/i.test(file.attributes.title ?? ''))
		.sort((a, b) =>
			String(b.attributes.data_date).localeCompare(
				String(a.attributes.data_date),
			),
		)[0];

const inside = (lat: number, lng: number, [south, west, north, east]: Box) =>
	lat >= south && lat <= north && lng >= west && lng <= east;

// The CSV (";" between columns) → one object per row, values untouched. Rows that can't be
// used are kept out and listed, never repaired (VXM-014 D11): a wrong number of columns,
// or a start point outside Poland (GITD's typos: 2 of 748 rows on 2026-06-30).
const readRows = (text: string, box: Box) => {
	const [header = '', ...lines] = text.split(/\r?\n/).filter(Boolean);
	const columns = header.split(';');
	const rows: RawPL[] = [];
	const dropped: DroppedRow[] = [];
	for (const line of lines) {
		const cells = line.split(';');
		if (cells.length !== columns.length) {
			dropped.push({ row: line, reason: 'wrong number of columns' });
			continue;
		}
		const row: RawPL = Object.fromEntries(
			columns.map((column, i) => [column, cells[i] ?? '']),
		);
		if (!inside(decimalComma(row[LAT]), decimalComma(row[LNG]), box)) {
			dropped.push({ row, reason: 'start point outside Poland' });
			continue;
		}
		rows.push(row);
	}
	return { rows, dropped };
};

// The newest device file, read as GITD wrote it, and the day it describes. The box comes
// from the job (SOURCES.pl), so the "inside Poland" limit is written once.
export async function fetchPLSource(box: Box): Promise<PLSource> {
	const file = newestLocationFile(
		await fetchJSON<DanePLResources>(RESOURCES_URL),
	);
	const url = file?.attributes.download_url;
	if (!url) throw new Error('Poland: no location file in dataset 4364');
	const text = await fetchText(url, {}, ENCODING);
	const time = Date.parse(file.attributes.data_date ?? '');
	return {
		dataAsOf: new Date(
			Number.isNaN(time) ? Date.now() : time,
		).toISOString(),
		...readRows(text, box),
	};
}
