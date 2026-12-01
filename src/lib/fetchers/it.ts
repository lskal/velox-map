// Value imports as relative .js paths: the official job loads this file on Vercel, which
// doesn't resolve @/ (VXM-012 D12). Type imports keep @/.
import type { DataSource } from '@/types/data';
import type { ITSource, MITResponse } from '@/types/it';
import { fetchJSON } from './helpers.js';

// Italy - the speed-enforcement devices registered with MIT (data-sources.md → Italy).
// Collected only for now (VXM-014): the official job stores the rows as they are; the
// normaliser comes with the app side (VXM-022).

export const IT_SOURCE: DataSource = {
	name: 'Ministero delle Infrastrutture e dei Trasporti - velox.mit.gov.it',
	url: 'https://velox.mit.gov.it/',
	// MIT legal notes (data-sources.md → Italy → Licence)
	licence: 'CC BY 3.0 IT',
};

// length=-1 = every row in one answer (~4,100, 2.2 MB)
const API_URL =
	'https://velox.mit.gov.it/dispositivi/data?draw=1&start=0&length=-1';
// The server's query alone takes ~10 s (data-sources.md): 60 s, not the default 20
const TIMEOUT_MS = 60_000;

// The rows as the source gives them, plus its own count for the "total" check - no
// normalising.
export async function fetchITSource(): Promise<ITSource> {
	const answer = await fetchJSON<MITResponse>(API_URL, {
		headers: {
			'X-Requested-With': 'XMLHttpRequest',
			Accept: 'application/json',
		},
		timeoutMs: TIMEOUT_MS,
	});
	return { total: answer.recordsTotal, rows: answer.data ?? [] };
}
