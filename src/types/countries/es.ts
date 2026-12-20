// Spain source - DGT, National Access Point, DATEX II v1.0 XML (data-sources.md → Spain).
// Parsed with fast-xml-parser: namespace prefixes (_0:, xsi:) removed, attributes as
// '@_name', every value kept as text. Only the fields we read.

interface DGTCoordinates {
	latitude?: string;
	longitude?: string;
}

// One location as the file gives it (predefinedLocationSet[].predefinedLocation[]): a
// cabin (inner type Point) or an average-speed section (Linear - <to> comes before <from>
// in the XML). The id says which: GUID_CABINACINEMOMETRO_… or GUID_CVM_….
export interface RawES {
	'@_id'?: string;
	predefinedLocation?: {
		'@_type'?: string; // 'Point' | 'Linear'
		tpegpointLocation?: { point?: { pointCoordinates?: DGTCoordinates } };
		tpeglinearLocation?: {
			from?: { pointCoordinates?: DGTCoordinates };
			to?: { pointCoordinates?: DGTCoordinates };
		};
		[field: string]: unknown;
	};
}

// The parsed file, down to the two location sets (cabins, sections).
export interface DGTDocument {
	d2LogicalModel?: {
		payloadPublication?: {
			publicationTime?: string;
			predefinedLocationSet?: OneOrMany<{
				predefinedLocation?: OneOrMany<RawES>;
			}>;
		};
	};
}

// The parser gives a single element as an object, several as an array.
export type OneOrMany<T> = T | T[];

// What fetchESSource() returns: the rows as they are, before normalising.
export interface ESSource {
	dataAsOf: string; // the file's publicationTime (VXM-014 D12)
	rows: RawES[];
}
