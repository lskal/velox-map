// Value imports as relative .js paths: the official job loads this file on Vercel, which
// doesn't resolve @/ (VXM-012 D12). Type imports keep @/.
import type { DataSource } from '@/types/data';
import type { ITSource, MITResponse } from '@/types/countries/it';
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

// The server's query alone takes ~10 s (data-sources.md): 60 s, not the default 20
const TIMEOUT_MS = 60_000;

// The rows as the source gives them, plus its own count for the "total" check - no
// normalising. MIT drops connections from cloud networks (Vercel's AWS, GitHub's Azure;
// 2026-12-02), so the request goes through our Cloudflare Worker (workers/mit-relay.js,
// VXM-014 D18), which asks MIT for every row and passes the answer back as it is. Its
// address and key come from the job (api/_lib/fetchers.ts), never from src/.
export async function fetchITSource(
	relayUrl: string,
	relayKey: string,
): Promise<ITSource> {
	const answer = await fetchJSON<MITResponse>(relayUrl, {
		headers: { Authorization: `Bearer ${relayKey}` },
		timeoutMs: TIMEOUT_MS,
	});
	return { total: answer.recordsTotal, rows: answer.data ?? [] };
}
