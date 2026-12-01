import { isAuthorized } from '../../_lib/auth.js';
import { runOsmJob } from '../../_lib/osmJob.js';
import { isSourceKey, SOURCES } from '../../_lib/sources.js';

// VXM-014 D1 - the OSM job's route: /api/cron/osm/<source> (vercel.json → schedules, one
// line per source). The source comes from the path, like the official job's route; a
// source that doesn't exist or has no OSM job answers 404.
// ?accept=1 skips the ±25 % checks; ?force=1 runs even when the file is fresh. Both need
// the secret, like every run.

export async function GET(request: Request): Promise<Response> {
	if (!isAuthorized(request)) {
		return new Response('Unauthorized', { status: 401 });
	}
	const url = new URL(request.url);
	const source = url.pathname.split('/').pop() ?? '';
	if (!isSourceKey(source) || !SOURCES[source].osm) {
		return new Response('Not found', { status: 404 });
	}
	return runOsmJob(
		source,
		url.searchParams.get('accept') === '1',
		url.searchParams.get('force') === '1',
	);
}
