// Sweden source - Trafikverket Open API (data-sources.md → Sweden). Only the fields we read.

// One camera as the API sends it (RESPONSE.RESULT[0].TrafficSafetyCamera[]).
export interface RawSE {
	Id?: string;
	Name?: string;
	RoadNumber?: string;
	Bearing?: number; // compass degrees, the camera's direction
	CountyNo?: number[];
	Deleted?: boolean; // removed sites - none seen so far (2026-10-15)
	ModifiedTime?: string; // ISO date
	Geometry?: { WGS84?: string; SWEREF99TM?: string }; // WGS84 = "POINT (lng lat)"
}

// What fetchSESource() returns: the rows as they are, before normalising.
export interface SESource {
	dataAsOf: string; // the newest ModifiedTime (VXM-014 D12)
	rows: RawSE[];
}

// POST https://api.trafikinfo.trafikverket.se/v2/data.json - one RESULT per QUERY, with
// ERROR instead of the data when the query is wrong.
export interface TrafikverketResponse {
	RESPONSE: {
		RESULT: {
			TrafficSafetyCamera?: RawSE[];
			ERROR?: { SOURCE?: string; MESSAGE?: string };
		}[];
	};
}
