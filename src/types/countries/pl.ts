// Poland source - GITD's CANARD device map (data-sources.md → Poland). The devices are in
// the page itself, as LZ-String Base64 strings. Only the fields we read.

// One device as the page gives it, once decompressed.
export interface RawPL {
	id?: number; // unique within its layer
	lon?: number;
	lat?: number;
	rodzajPomiaru?: string; // 'PP' point, 'PO' section, 'PC' red light
	nrSeryjny?: string; // serial number
	lok2PktDlugosc?: number | null; // a section's end point (lon), null otherwise
	lok2PktSzerokosc?: number | null; // a section's end point (lat), null otherwise
}
