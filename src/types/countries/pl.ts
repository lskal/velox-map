import type { DroppedRow } from '@/types/jobs';

// Poland source - GITD's device list on dane.gov.pl, dataset 4364 (data-sources.md →
// Poland). GITD's own advice (letter of 2026-11-05): the CANARD map moved behind a token
// API in December 2026, the open data stays. CC0, updated about twice a year.

// One device: a CSV row, column name → value exactly as written (Polish names, decimal
// commas). The columns we read: 'Numer seryjny' (the id), 'Szerokość geograficzna -
// początek' / 'Długość geograficzna - początek' (start point, WGS84), 'Rodzaj urządzenia'.
export type RawPL = Record<string, string>;

// GET https://api.dane.gov.pl/1.4/datasets/4364/resources - the dataset's files (JSON:API).
export interface DanePLResources {
	data: {
		id: string;
		attributes: {
			title?: string;
			data_date?: string; // the day the file describes ("stan na …")
			download_url?: string;
		};
	}[];
}

// What fetchPLSource() returns: the rows as they are, the file's date and the rows that
// couldn't be used (with why).
export interface PLSource {
	dataAsOf: string;
	rows: RawPL[];
	dropped: DroppedRow[];
}
