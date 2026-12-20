// Value imports as relative .js paths: the official job loads this file on Vercel, which
// doesn't resolve @/ (VXM-012 D12). Type imports keep @/.
import { XMLParser } from 'fast-xml-parser';
import type { DataSource } from '@/types/data';
import type { DGTDocument, ESSource, OneOrMany } from '@/types/countries/es';
import { fetchText } from './helpers.js';

// Spain - DGT's fixed speed cameras and average-speed sections, one DATEX II file
// (data-sources.md → Spain). Catalonia and the Basque Country aren't in it (their own
// traffic authorities). Collected only for now (VXM-014): the official job stores the rows
// as they are; the normaliser comes with the app side (VXM-022).

export const ES_SOURCE: DataSource = {
	name: 'DGT - National Access Point',
	url: 'https://nap.dgt.es/en/dataset/radares-fijos-dgt',
	licence: 'CC BY', // no version given on the resource page
};

const API_URL =
	'https://nap.dgt.es/datex2/dgt/PredefinedLocationsPublication/radares/content.xml';

// Prefixes off (_0:, xsi:), attributes kept as '@_name', values left as text - the rows
// stay as the source wrote them (numbers are read by the job's checks, not here)
const parser = new XMLParser({
	ignoreAttributes: false,
	attributeNamePrefix: '@_',
	removeNSPrefix: true,
	parseTagValue: false,
});

const asArray = <T>(value: OneOrMany<T> | undefined): T[] =>
	value === undefined ? [] : Array.isArray(value) ? value : [value];

// Both sets' locations (690 cabins + 47 sections on 2026-10-15) and the file's own date.
// No total in the file, so no "total" check.
export async function fetchESSource(): Promise<ESSource> {
	const xml = await fetchText(API_URL);
	const publication = (parser.parse(xml) as DGTDocument).d2LogicalModel
		?.payloadPublication;
	if (!publication)
		throw new Error('Spain: no payloadPublication in the file');
	const rows = asArray(publication.predefinedLocationSet).flatMap(set =>
		asArray(set.predefinedLocation),
	);
	const time = Date.parse(publication.publicationTime ?? '');
	return {
		dataAsOf: new Date(
			Number.isNaN(time) ? Date.now() : time,
		).toISOString(),
		rows,
	};
}
