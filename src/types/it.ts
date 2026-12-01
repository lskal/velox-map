// Italy source - MIT registry, velox.mit.gov.it (data-sources.md → Italy). Only the fields
// we read. No coordinates: a device registered by an authority, not a place.

// One device as the registry sends it (data[]).
export interface RawIT {
	id?: number;
	codice_accertatore?: string; // the authority's code
	denominazione_accertatore?: string;
	codice_catastale_accertatore?: string; // the comune code - not always a valid one
	tipo_dispositivo?: string; // free text
	marca_dispositivo?: string;
	modello_dispositivo?: string;
	matricola_dispositivo?: string; // serial number
	n_decreto?: string;
	note?: string; // sometimes road + km
	created_at?: string;
	data_primo_inserimento?: string;
}

// GET https://velox.mit.gov.it/dispositivi/data?draw=1&start=0&length=-1 - a DataTables
// answer: everything in one page. Only data and recordsTotal are read (the rest includes
// Laravel's debug queries).
export interface MITResponse {
	recordsTotal: number;
	data: RawIT[];
}

// What fetchITSource() returns: the rows as they are, and the count the registry gives.
export interface ITSource {
	total: number;
	rows: RawIT[];
}
