import type { SourceConfig, SourceKey } from '../../src/types/jobs';

// The sources the scheduled jobs fetch (VXM-014 D2): one entry per source, values only.
// A new source = an entry here + its functions in fetchers.ts + a schedule line.
export const SOURCES: Record<SourceKey, SourceConfig> = {
	fr: {
		country: 'FR',
		job: 'fr',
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
		},
	},
};

// Is this text one of the sources? (the job routes read the source from the URL)
export function isSourceKey(value: string): value is SourceKey {
	return Object.hasOwn(SOURCES, value);
}
