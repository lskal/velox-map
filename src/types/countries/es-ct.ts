import type { DroppedRow } from '@/types/jobs';

// Catalonia source - Servei Català de Trànsit's radars.txt (data-sources.md → Catalonia).
// Catalonia isn't in DGT's file (its own traffic authority).

// One camera: the file's five fixed-width columns, each trimmed, the value as written
// (decimal commas). X / Y are ETRS89 / UTM zone 31N metres; a section has a PK range
// ("501,5-506,5") and one point.
export interface RawESCT {
	Via: string; // road, sometimes with a suffix ("C-32 nord")
	PK: string; // km point, or a range for a section
	Velocitat: string; // speed limit, km/h
	X: string;
	Y: string;
}

// What fetchESCTSource() returns: the rows as they are, the file's date and the rows that
// couldn't be used (with why).
export interface ESCTSource {
	dataAsOf: string; // the file's Last-Modified header (VXM-014 D12)
	rows: RawESCT[];
	dropped: DroppedRow[];
}
