import type { ReadyFile } from '../../src/types/data';
import type { RawES } from '../../src/types/countries/es';
import type { RawESCT } from '../../src/types/countries/es-ct';
import type { RawFR, TrimmedFR } from '../../src/types/countries/fr';
import type { RawIT } from '../../src/types/countries/it';
import type { RawNO } from '../../src/types/countries/no';
import type { RawPL } from '../../src/types/countries/pl';
import type { RawSE } from '../../src/types/countries/se';
import type {
	OfficialFetch,
	OsmExtrasBuilder,
	RowView,
	SourceKey,
} from '../../src/types/jobs';
import { COUNTRY_OSM } from '../../src/config/osm.js';
import { ES_SOURCE, fetchESSource } from '../../src/lib/fetchers/es.js';
import {
	ES_CT_SOURCE,
	fetchESCTSource,
	positionESCT,
} from '../../src/lib/fetchers/es-ct.js';
import {
	FR_SOURCE,
	fetchFRSource,
	toFRResult,
} from '../../src/lib/fetchers/fr.js';
import { fetchITSource, IT_SOURCE } from '../../src/lib/fetchers/it.js';
import { fetchNOSource, NO_SOURCE } from '../../src/lib/fetchers/no.js';
import { fetchPLSource, PL_SOURCE } from '../../src/lib/fetchers/pl.js';
import { fetchSESource, SE_SOURCE } from '../../src/lib/fetchers/se.js';
import {
	decimalComma,
	toNumber,
	trimKeys,
	wktNumbers,
} from '../../src/lib/fetchers/helpers.js';
import { matchCameraDirections } from '../../src/lib/osm/matchCameras.js';
import { matchSectionPaths } from '../../src/lib/osm/sectionPath.js';
import { readCurrent } from './checks.js';
import { SOURCES } from './sources.js';

// The code that differs per source (VXM-014 D3), one entry per source - the values are in
// sources.ts. The fetchers themselves live in src/lib/fetchers/, where VXM-022's
// normalisers will sit next to them.

// The Cloudflare relay (VXM-014 D18) for a source that drops Vercel's connections (Italy):
// <RELAY_URL>/<source> and the key, both Vercel env vars. Missing → the run fails.
const relay = (source: SourceKey) => {
	const url = process.env.RELAY_URL;
	const key = process.env.RELAY_KEY;
	if (!url || !key) throw new Error('RELAY_URL or RELAY_KEY is not set');
	return { url: `${url}/${source}`, key };
};

// Fetch the source: every page, each request retried (VXM-012 R2).
export const OFFICIAL_FETCH: Record<SourceKey, () => Promise<OfficialFetch>> = {
	fr: async () => {
		const { dataAsOf, total, rows } = await fetchFRSource();
		return { source: FR_SOURCE, dataAsOf, total, rows };
	},
	// One XML file, cabins + sections; no total in it
	es: async () => {
		const { dataAsOf, rows } = await fetchESSource();
		return { source: ES_SOURCE, dataAsOf, total: null, rows };
	},
	// The key stays here, out of src/ (VXM-014 D16); no total in the answer
	se: async () => {
		const key = process.env.TRAFIKVERKET_API_KEY;
		if (!key) throw new Error('TRAFIKVERKET_API_KEY is not set');
		const { dataAsOf, rows } = await fetchSESource(key);
		return { source: SE_SOURCE, dataAsOf, total: null, rows };
	},
	// Through the Cloudflare relay (D18): one answer with its own count; no date (D12)
	it: async () => {
		const { url, key } = relay('it');
		const { total, rows } = await fetchITSource(url, key);
		return {
			source: IT_SOURCE,
			dataAsOf: new Date().toISOString(),
			total,
			rows,
		};
	},
	// Trànsit's radars.txt: its Last-Modified date, no total; bad rows dropped (D11)
	'es-ct': async () => {
		const [box] = SOURCES['es-ct'].boxes ?? [];
		if (!box) throw new Error('Catalonia: no box in SOURCES');
		const { dataAsOf, rows, dropped } = await fetchESCTSource(box);
		return { source: ES_CT_SOURCE, dataAsOf, total: null, rows, dropped };
	},
	// dane.gov.pl's newest device file (D19): its own date, no total; bad rows dropped
	pl: async () => {
		const [box] = SOURCES.pl.boxes ?? [];
		if (!box) throw new Error('Poland: no box in SOURCES');
		const { dataAsOf, rows, dropped } = await fetchPLSource(box);
		return { source: PL_SOURCE, dataAsOf, total: null, rows, dropped };
	},
	// Cameras + sections; no date and no total in the answer (D12)
	no: async () => ({
		source: NO_SOURCE,
		dataAsOf: new Date().toISOString(),
		total: null,
		rows: await fetchNOSource(),
	}),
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
	// A cabin's point, or a section's <from> point (not the first one in the XML: <to>
	// comes first); latitude and longitude are separate elements
	es: row => {
		const { '@_id': id, predefinedLocation: place } = row as RawES;
		const point =
			place?.tpegpointLocation?.point?.pointCoordinates ??
			place?.tpeglinearLocation?.from?.pointCoordinates;
		return {
			id: String(id ?? ''),
			lat: toNumber(point?.latitude),
			lng: toNumber(point?.longitude),
		};
	},
	// Road + km point (D13); the position from X / Y (UTM 31N), only for the checks
	'es-ct': row => {
		const view = row as RawESCT;
		const [lng, lat] = positionESCT(view);
		return { id: `${view.Via} ${view.PK}`, lat, lng };
	},
	// WGS84 is "POINT (lng lat)"; no geometry → NaN, which the "bounds" check reports
	se: row => {
		const { Id, Geometry } = row as RawSE;
		const [lng = NaN, lat = NaN] = wktNumbers(Geometry?.WGS84);
		return { id: String(Id ?? ''), lat, lng };
	},
	// No coordinates (boxes: null): only the id is checked
	it: row => ({ id: String((row as RawIT).id ?? ''), lat: NaN, lng: NaN }),
	// The serial number (unique; the location code isn't - a section has one per direction);
	// the start point, written with decimal commas
	pl: row => {
		const plRow = row as RawPL;
		return {
			id: plRow['Numer seryjny'] ?? '',
			lat: decimalComma(plRow['Szerokość geograficzna - początek']),
			lng: decimalComma(plRow['Długość geograficzna - początek']),
		};
	},
	// The object id; WKT is lat FIRST, a section's position is its line's first point
	no: row => {
		const { id, geometri } = row as RawNO;
		const [lat = NaN, lng = NaN] = wktNumbers(geometri?.wkt);
		return { id: String(id ?? ''), lat, lng };
	},
};

// A source's extra OSM file, when it has one (VXM-014 D3). France: its official cameras
// (fr.json, normalised as the app does) matched with the OSM answers - directions for
// cameras, paths for sections (VXM-010) → osm-fr.json.
export const OSM_EXTRAS: Partial<Record<SourceKey, OsmExtrasBuilder>> = {
	fr: async (merged, generatedAt) => {
		const { country, job } = SOURCES.fr;
		const settings = COUNTRY_OSM.FR!;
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
