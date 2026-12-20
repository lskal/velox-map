import type { DataSource } from '@/types/data';
import type { OsmExtrasFile, OverpassElement } from '@/types/osm';

// Scheduled jobs (VXM-012): the status file every job writes (T2), the OSM job's log (T5).

// Where a job runs: Vercel's VERCEL_ENV; anything else (local) counts as development.
export type JobEnv = 'production' | 'preview' | 'development';

// A job's status file, data/status-<name>.json (VXM-012 D2, R10c), written at the end of
// every run, success or not. The alert workflow reads it through /data/ (D9).
export interface JobStatus {
	job: string; // "fr", "osm-fr"
	lastTry: string; // ISO - this run
	lastSuccess: string | null; // ISO - the last run that wrote a new file; null = never
	ok: boolean; // this run's result
	error?: string; // why this run failed
	failedCheck?: JobCheck; // which check failed
	missing?: string[]; // what's still missing (OSM: query + tile pairs)
	counts?: Record<string, number>; // the numbers the checks used: new and previous
	dropped?: DroppedRow[]; // rows the source sent that couldn't be used - the first 20 (VXM-014 D11)
	blobWrites?: number; // Blob advanced operations this run, the status write included (VXM-014 D9)
}

// The checks a job runs before writing (VXM-012 R3, R6b; VXM-014 D11): empty file, too
// many dropped rows, row count ≠ the source's total, more than ±25 % change, duplicate
// ids, points outside the country.
export type JobCheck =
	| 'empty'
	| 'dropped'
	| 'total'
	| 'change'
	| 'unique'
	| 'bounds';

// A row the source sent that can't be used, kept out of the file (VXM-014 D11): e.g.
// Catalonia's coordinates that land outside Catalonia, or an exact duplicate line.
export interface DroppedRow {
	row: unknown; // as the source sent it
	reason: string;
}

// What a run hands to writeStatus(): success with its counts, or why it failed.
export type JobResult =
	| { ok: true; counts?: Record<string, number>; dropped?: DroppedRow[] }
	| {
			ok: false;
			error: string;
			failedCheck?: JobCheck;
			missing?: string[];
			counts?: Record<string, number>;
			dropped?: DroppedRow[];
	  };

// One try on one Overpass server.
export interface OverpassAttempt {
	server: string; // host, e.g. "overpass-api.de"
	ms: number;
	outcome: 'ok' | 'timeout' | 'error' | number; // a number = the HTTP status
	kb?: number; // size of the answer
	error?: string; // network error or Overpass's own "remark"
	cause?: string; // what's behind a network error: ECONNRESET, UND_ERR_CONNECT_TIMEOUT…
}

// The OSM job's queries (VXM-012 D6): directions and sections feed osm-fr.json (what the
// app reads); red light and roads are collected into osm-fr-more.json (not served yet).
export type OsmQuery = 'directions' | 'sections' | 'redLight' | 'roads';

// One query on one tile, with every server it tried.
export interface OsmRequestLog {
	query: OsmQuery;
	tile: number; // 1-9
	attempts: OverpassAttempt[];
	items?: number; // elements in the answer, when a server answered
}

// The log the OSM job writes to Blob (logs/osm-fr-<time>.json) - only after a run that
// wasn't clean: a retry, a fallback server, a partial run, a failed check or an error
// (VXM-013 R3, D4).
export interface OsmJobLog {
	startedAt: string;
	finishedAt: string;
	totalMs: number;
	env: JobEnv;
	pairsDone: number; // query + tile pairs in the partial set, after this run
	pairsTotal: number;
	requests: OsmRequestLog[];
	result: 'incomplete' | 'written' | 'check failed' | 'error';
	published?: PublishResult; // when written: whether the data changed (VXM-013 R4)
	error?: string;
}

// What publish() did with a checked file (VXM-013 R1, R4).
export type PublishResult = 'changed' | 'unchanged';

// The first check a job's new file failed, and why (VXM-012 D2).
export interface JobCheckFailure {
	check: JobCheck;
	error: string;
}

// A box on the map: south, west, north, east (the OSM job's tiles).
export type Box = [number, number, number, number];

// One Overpass answer kept for the next file, with the time it came in.
export interface OsmPartialAnswer {
	fetchedAt: string;
	elements: OverpassElement[];
}

// The OSM job's partial file, work/<job>/partial.json (VXM-013 R2, D3): what a run that
// couldn't finish collected, keyed "<query>-<tile>". The next run reads it once.
export interface OsmPartialFile {
	answers: Record<string, OsmPartialAnswer>;
}

// --- Sources (VXM-014) ---

// The jobs are keyed by source, not country (VXM-014 R3b): a country can have more than
// one official source (Spain + Catalonia); a source belongs to one country.
export type SourceKey = 'fr' | 'es' | 'es-ct' | 'it' | 'no' | 'pl' | 'se';

// The countries the jobs fetch (VXM-014): more than the app shows (CountryCode, the
// countries with a map) - each joins CountryCode when the app reads its data (VXM-022).
export type SourceCountry = 'FR' | 'IT' | 'ES' | 'PL' | 'NO' | 'SE';

// One source's settings for its jobs (VXM-014 D2): values only - the code that differs
// per source is in api/_lib/fetchers.ts.
export interface SourceConfig {
	country: SourceCountry;
	job: string; // the official job's name = its Blob file and status names (fr.json, status-fr.json)
	boxes: Box[] | null; // where its points may lie, for the "inside" check; null = no coordinates (Italy)
	maxDropped?: number; // the share of dropped rows still accepted (0.1 = 10 %); none = any dropped row fails
	served: boolean; // the app reads its files through /data/ (the official one, the OSM extras)
	alertDays: number; // the job alert fires after this many days without a success
	osm?: SourceOsm; // the OSM job, when the source has one
}

export interface SourceOsm {
	job: string; // its name = its Blob file and status names (osm-fr.json, status-osm-fr.json)
	moreJob: string; // the collected-data file (osm-fr-more.json, not served yet)
	box: Box; // asked in grid x grid tiles, each also limited to the country by an area filter
	grid: number;
	queries: OsmQuery[];
	cameraTags: string[]; // the camera tags kept in the -more file
	roadTags: string[]; // the road tags kept in the -more file
	alertDays: number; // the job alert fires after this many days without a success
}

// One job the alert workflow checks (VXM-014 D6): /data/jobs.json lists them all.
export interface JobAlert {
	name: string; // its status file: /data/status-<name>.json
	maxDays: number;
}

// What a source's fetch hands to the official job (VXM-014 D3). The rows stay the
// source's own; normalising them is the app's job (plan.md → Data flow).
export interface OfficialFetch {
	source: DataSource;
	dataAsOf: string; // the source's own date
	total: number | null; // rows the source says it has; null = it doesn't say
	rows: unknown[];
	dropped?: DroppedRow[]; // rows that can't be used, kept out of the file (D11)
}

// A source's extra OSM file, built from the merged answers (VXM-014 D3) - France: the
// VXM-010 matching → osm-fr.json, the file the app reads.
export type OsmExtrasBuilder = (
	merged: (query: OsmQuery) => OverpassElement[],
	generatedAt: string,
) => Promise<OsmExtrasFile>;

// The part of a source's row the checks need (VXM-014 R12). lat / lng are NaN for a
// source without coordinates (boxes: null).
export interface RowView {
	id: string;
	lat: number;
	lng: number;
}
