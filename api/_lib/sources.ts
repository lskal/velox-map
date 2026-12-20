import type { JobAlert, SourceConfig, SourceKey } from '../../src/types/jobs';

// The sources the scheduled jobs fetch (VXM-014 D2): one entry per source, values only.
// A new source = an entry here + its functions in fetchers.ts + a schedule line.
export const SOURCES: Record<SourceKey, SourceConfig> = {
	fr: {
		country: 'FR',
		job: 'fr',
		served: true,
		// Daily: 3 days, before the 8-day stale line users see (VXM-012 D9)
		alertDays: 3,
		// Where the points may lie, for the "inside" check (VXM-012 R3): [south, west,
		// north, east] boxes, a little larger than the land - the metropolitan box + the
		// overseas departments in the official file (Guadeloupe, Martinique, French
		// Guiana, La Réunion - seen in VXM-007) + Mayotte, in case it's added.
		boxes: [
			[41.3, -5.2, 51.1, 9.6], // metropolitan France + Corsica
			[15.8, -61.9, 16.6, -60.9], // Guadeloupe
			[14.3, -61.3, 15.0, -60.7], // Martinique
			[2.0, -54.7, 5.9, -51.5], // French Guiana
			[-21.5, 55.1, -20.8, 55.9], // La Réunion
			[-13.1, 44.9, -12.5, 45.4], // Mayotte
		],
		osm: {
			job: 'osm-fr',
			moreJob: 'osm-fr-more',
			// Metropolitan France + Corsica, like COUNTRY_MAP.FR.bounds; the overseas
			// departments get no OSM extras for now. Neighbours' cameras in the box are
			// harmless: only those within the match distance of a French camera count.
			box: [41.3, -5.2, 51.1, 9.6],
			grid: 3,
			queries: ['directions', 'sections', 'redLight', 'roads'],
			// The tags worth keeping in the -more file (VXM-012 T1: which ones are filled)
			cameraTags: [
				'maxspeed',
				'maxspeed:hgv',
				'direction',
				'camera:type',
			],
			roadTags: [
				'name',
				'ref',
				'lanes',
				'maxspeed',
				'maxspeed:hgv',
				'tunnel',
			],
			// Tue + Thu nights: the longest normal gap is 5 days, so 6 = one missed night
			// + a margin (VXM-012 D9)
			alertDays: 6,
		},
	},
	es: {
		country: 'ES',
		job: 'es',
		served: false, // collected only until the app reads it (VXM-022)
		alertDays: 3,
		// Generous boxes like France's (VXM-014 D14): the peninsula + the Balearics, the
		// Canaries. Ceuta and Melilla aren't in DGT's file
		boxes: [
			[35.8, -9.6, 44.0, 4.5],
			[27.4, -18.4, 29.6, -13.2],
		],
	},
	'es-ct': {
		country: 'ES',
		job: 'es-ct',
		served: false, // collected only until the app reads it (VXM-022)
		alertDays: 3,
		// One generous box around Catalonia (VXM-014 D14) - also the fetcher's limit for
		// dropping the rows whose X / Y are wrong
		boxes: [[40.4, 0.1, 42.95, 3.4]],
		// 17 of 248 rows can't be placed (7 %, 2026-12-01): up to 10 % is the file as it
		// is, more means it changed (D11)
		maxDropped: 0.1,
	},
	it: {
		country: 'IT',
		job: 'it',
		served: false, // collected only until the app reads it (VXM-022)
		alertDays: 3,
		// Devices, not places: no coordinates, so no "inside" check (VXM-014 D11)
		boxes: null,
	},
	no: {
		country: 'NO',
		job: 'no',
		served: false, // collected only until the app reads it (VXM-022)
		alertDays: 3,
		// One generous box around mainland Norway, like France's (VXM-014 D14)
		boxes: [[57.8, 4.4, 71.3, 31.3]],
	},
	pl: {
		country: 'PL',
		job: 'pl',
		served: false, // collected only until the app reads it (VXM-022)
		alertDays: 3,
		// One generous box around Poland, like France's (VXM-014 D14) - also the fetcher's
		// limit for dropping GITD's typos
		boxes: [[48.9, 14.0, 55.0, 24.3]],
		// GITD's file has a few typed-wrong positions (2 of 748 on 2026-06-30): up to 1 %
		// dropped is fine, more means the file changed
		maxDropped: 0.01,
	},
	se: {
		country: 'SE',
		job: 'se',
		served: false, // collected only until the app reads it (VXM-022)
		alertDays: 3,
		// One generous box around Sweden, like France's (VXM-014 D14)
		boxes: [[54.9, 10.5, 69.5, 24.6]],
	},
};

// Is this text one of the sources? (the job routes read the source from the URL)
export function isSourceKey(value: string): value is SourceKey {
	return Object.hasOwn(SOURCES, value);
}

const entries = Object.values(SOURCES);

// Files the /data/ function serves (VXM-012 D3, VXM-014 D5): only these names, never the
// previous, partial, -more or log files. Every job's status file, for the alert workflow;
// the data files only for sources the app reads (served).
export const SERVED_FILES: string[] = entries.flatMap(source => [
	`status-${source.job}.json`,
	...(source.osm ? [`status-${source.osm.job}.json`] : []),
	...(source.served
		? [
				`${source.job}.json`,
				...(source.osm ? [`${source.osm.job}.json`] : []),
			]
		: []),
]);

// Every job and its alert limit, served as /data/jobs.json (VXM-014 D6): the alert
// workflow reads this list, so a new job is checked from its first deploy.
export const JOB_ALERTS: JobAlert[] = entries.flatMap(source => [
	{ name: source.job, maxDays: source.alertDays },
	...(source.osm
		? [{ name: source.osm.job, maxDays: source.osm.alertDays }]
		: []),
]);
