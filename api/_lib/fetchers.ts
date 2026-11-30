import type { RawFR, TrimmedFR } from '../../src/types/fr';
import type { OfficialFetch, RowView, SourceKey } from '../../src/types/jobs';
import { FR_SOURCE, fetchFRSource } from '../../src/lib/fetchers/fr.js';
import { toNumber, trimKeys } from '../../src/lib/fetchers/helpers.js';

// The code that differs per source (VXM-014 D3), one entry per source - the values are in
// sources.ts. The fetchers themselves live in src/lib/fetchers/, where VXM-022's
// normalisers will sit next to them.

// Fetch the source: every page, each request retried (VXM-012 R2).
export const OFFICIAL_FETCH: Record<SourceKey, () => Promise<OfficialFetch>> = {
	fr: async () => {
		const { dataAsOf, total, rows } = await fetchFRSource();
		return { source: FR_SOURCE, dataAsOf, total, rows };
	},
};

// Read from one row what the checks need: its id and position (VXM-014 R12).
export const ROW_VIEW: Record<SourceKey, (row: unknown) => RowView> = {
	// The French keys have stray spaces ("VMA ", " Longitude"), hence trimKeys
	fr: row => {
		const trimmed = trimKeys<TrimmedFR>(row as RawFR);
		return {
			id: String(trimmed['Numéro de radar'] ?? '').trim(),
			lat: toNumber(trimmed.Latitude),
			lng: toNumber(trimmed.Longitude),
		};
	},
};
