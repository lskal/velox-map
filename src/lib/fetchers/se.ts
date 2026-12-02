// Value imports as relative .js paths: the official job loads this file on Vercel, which
// doesn't resolve @/ (VXM-012 D12). Type imports keep @/.
import type { DataSource } from '@/types/data';
import type {
	RawSE,
	SESource,
	TrafikverketResponse,
} from '@/types/countries/se';
import { fetchJSON } from './helpers.js';

// Sweden - speed cameras from Trafikverket's Open API (data-sources.md → Sweden).
// Collected only for now (VXM-014): the official job stores the rows as they are; the
// normaliser comes with the app side (VXM-022).

export const SE_SOURCE: DataSource = {
	name: 'Trafikverket - Open API',
	url: 'https://data.trafikverket.se/',
	licence: 'CC0 1.0',
};

const API_URL = 'https://api.trafikinfo.trafikverket.se/v2/data.json';

// Everything in one answer: no limit, no pages (2,795 cameras on 2026-10-15).
const query = (key: string) => `<REQUEST>
	<LOGIN authenticationkey="${key}" />
	<QUERY objecttype="TrafficSafetyCamera" schemaversion="1" />
</REQUEST>`;

// The newest ModifiedTime = the data's date (VXM-014 D12); no rows → the fetch time.
const newestModified = (rows: RawSE[]): string => {
	const times = rows
		.map(row => Date.parse(row.ModifiedTime ?? ''))
		.filter(time => !Number.isNaN(time));
	return new Date(
		times.length ? Math.max(...times) : Date.now(),
	).toISOString();
};

// The rows as the source gives them, plus their date - no normalising. The key comes from
// the job (api/_lib/fetchers.ts), never from src/ (VXM-014 D16).
export async function fetchSESource(key: string): Promise<SESource> {
	const answer = await fetchJSON<TrafikverketResponse>(API_URL, {
		method: 'POST',
		headers: { 'Content-Type': 'text/xml' },
		body: query(key),
	});
	const result = answer.RESPONSE?.RESULT?.[0];
	if (result?.ERROR) {
		throw new Error(
			`Sweden: ${result.ERROR.SOURCE ?? 'error'} - ${result.ERROR.MESSAGE ?? 'no message'}`,
		);
	}
	const rows = result?.TrafficSafetyCamera ?? [];
	return { dataAsOf: newestModified(rows), rows };
}
