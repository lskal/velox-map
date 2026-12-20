// Value imports as relative .js paths: the official job loads this file on Vercel, which
// doesn't resolve @/ (VXM-012 D12). Type imports keep @/.
import type { DataSource } from '@/types/data';
import type { NVDBPage, RawNO } from '@/types/countries/no';
import { fetchJSON } from './helpers.js';

// Norway - speed cameras and average-speed sections from NVDB (data-sources.md → Norway).
// Collected only for now (VXM-014): the official job stores the rows as they are; the
// normaliser comes with the app side (VXM-022).

export const NO_SOURCE: DataSource = {
	name: 'Statens vegvesen - NVDB',
	url: 'https://nvdbapiles.atlas.vegvesen.no/',
	licence: 'NLOD',
};

const API_URL =
	'https://nvdbapiles.atlas.vegvesen.no/vegobjekter/api/v4/vegobjekter';
// 162 = ATK-punkt (cameras), 823 = Streknings-ATK (average-speed sections)
const TYPES = [162, 823];
const PAGE_SIZE = 800; // the API's maximum
// Required: the API answers 400 without it. No key.
const HEADERS = { 'X-Client': 'velox-map' };

const pageUrl = (type: number, start?: string) =>
	`${API_URL}/${type}?inkluder=egenskaper,geometri&srid=4326&antall=${PAGE_SIZE}` +
	(start ? `&start=${encodeURIComponent(start)}` : '');

// One type, page after page: the cursor until a page comes back short. No total in the
// answer, so no "total" check.
const fetchType = async (type: number): Promise<RawNO[]> => {
	const rows: RawNO[] = [];
	let start: string | undefined;
	for (;;) {
		const page = await fetchJSON<NVDBPage>(pageUrl(type, start), {
			headers: HEADERS,
		});
		rows.push(...page.objekter);
		start = page.metadata.neste?.start;
		if (page.metadata.returnert < PAGE_SIZE || !start) return rows;
	}
};

// Both types' rows as the source gives them - no normalising. NVDB gives no date for the
// whole set: the fetch time stands for it (VXM-014 D12).
export async function fetchNOSource(): Promise<RawNO[]> {
	const rows: RawNO[] = [];
	for (const type of TYPES) rows.push(...(await fetchType(type)));
	return rows;
}
