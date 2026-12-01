import type { ReadyFile } from '../../src/types/data';
import type { RawFR, TrimmedFR } from '../../src/types/fr';
import type {
	OfficialFetch,
	OsmExtrasBuilder,
	RowView,
	SourceKey,
} from '../../src/types/jobs';
import { COUNTRY_OSM } from '../../src/config/osm.js';
import {
	FR_SOURCE,
	fetchFRSource,
	toFRResult,
} from '../../src/lib/fetchers/fr.js';
import { toNumber, trimKeys } from '../../src/lib/fetchers/helpers.js';
import { matchCameraDirections } from '../../src/lib/osm/matchCameras.js';
import { matchSectionPaths } from '../../src/lib/osm/sectionPath.js';
import { readCurrent } from './checks.js';
import { SOURCES } from './sources.js';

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

// A source's extra OSM file, when it has one (VXM-014 D3). France: its official cameras
// (fr.json, normalised as the app does) matched with the OSM answers - directions for
// cameras, paths for sections (VXM-010) → osm-fr.json.
export const OSM_EXTRAS: Partial<Record<SourceKey, OsmExtrasBuilder>> = {
	fr: async (merged, generatedAt) => {
		const { country, job } = SOURCES.fr;
		const settings = COUNTRY_OSM[country]!;
		const official = await readCurrent<ReadyFile<RawFR>>(job);
		if (!official)
			throw new Error(
				`${job}.json not found - the official job writes it`,
			);
		const cameras = toFRResult(official).cameras;
		const cameraMatch = matchCameraDirections(
			cameras,
			merged('directions'),
			settings,
		);
		const sectionMatch = matchSectionPaths(
			cameras,
			merged('sections'),
			settings,
		);
		return {
			source: '© OpenStreetMap contributors',
			licence: 'ODbL 1.0',
			generatedAt,
			country,
			counts: {
				cameras: cameraMatch.counts,
				sections: sectionMatch.counts,
			},
			directions: cameraMatch.directions,
			sections: sectionMatch.sections,
		};
	},
};
