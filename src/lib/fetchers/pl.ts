// Value imports as relative .js paths: the official job loads this file on Vercel, which
// doesn't resolve @/ (VXM-012 D12). Type imports keep @/.
import LZString from 'lz-string';
import type { DataSource } from '@/types/data';
import type { RawPL } from '@/types/countries/pl';
import { fetchText } from './helpers.js';

// Poland - the devices on GITD's official CANARD map (data-sources.md → Poland). No API:
// the data is in the page. GITD tolerates one automated request a day (letter of
// 2026-11-05). Collected only for now (VXM-014): the official job stores the rows as they
// are; the normaliser comes with the app side (VXM-022).

export const PL_SOURCE: DataSource = {
	name: 'GITD - CANARD',
	url: 'https://www.canard.gitd.gov.pl/cms/o-nas/mapa-urzadzen',
	licence: 'CC BY 4.0',
};

// Point cameras, section cameras, red-light cameras, control points (empty so far)
const LAYERS = [
	'fotoradaryPP',
	'fotoradaryOPP',
	'fotoradaryRL',
	'punktyKontrolne',
];

// One layer: its string in the page's config (key:"…", with \/ escapes) → decompressed
// → JSON. A missing key means the page changed: the run fails and nothing is written.
const readLayer = (page: string, key: string): RawPL[] => {
	const match = new RegExp(`${key}:"((?:[^"\\\\]|\\\\.)*)"`).exec(page)?.[1];
	if (match === undefined)
		throw new Error(`Poland: ${key} not found in the page`);
	const text = LZString.decompressFromBase64(
		JSON.parse(`"${match}"`) as string,
	);
	if (!text) throw new Error(`Poland: ${key} could not be decompressed`);
	// An empty layer comes as [{}] - a placeholder, not a device
	return (JSON.parse(text) as RawPL[]).filter(
		row => Object.keys(row).length > 0,
	);
};

// Every layer's devices as the page gives them - no normalising. No date and no total in
// the page: the fetch time stands for the date, which GITD asks to cite (D12). GITD's site
// drops connections from Vercel (2026-12-20), so the page comes through our Cloudflare
// Worker (workers/relay.js, VXM-014 D18), unchanged. Its address and key come from the
// job (api/_lib/fetchers.ts), never from src/.
export async function fetchPLSource(
	relayUrl: string,
	relayKey: string,
): Promise<RawPL[]> {
	const page = await fetchText(relayUrl, {
		headers: { Authorization: `Bearer ${relayKey}` },
	});
	return LAYERS.flatMap(key => readLayer(page, key));
}
