// Norway source - Statens vegvesen, NVDB API Les V4 (data-sources.md → Norway). Only the
// fields we read.

// One road object as the API sends it (objekter[]): type 162 (ATK-punkt, a camera) or
// 823 (Streknings-ATK, an average-speed section). The type is in href (/vegobjekter/162/…).
export interface RawNO {
	id?: number; // unique across both types
	href?: string;
	egenskaper?: { navn: string; verdi: unknown }[];
	// srid=4326: lat FIRST - "POINT Z (lat lng elevation)" for 162, "(MULTI)LINESTRING Z
	// (…)" for 823
	geometri?: { wkt?: string; srid?: number };
}

// GET https://nvdbapiles.atlas.vegvesen.no/vegobjekter/api/v4/vegobjekter/<type> - one
// page; neste.start is the cursor of the next one.
export interface NVDBPage {
	objekter: RawNO[];
	metadata: { returnert: number; neste?: { start: string } };
}
