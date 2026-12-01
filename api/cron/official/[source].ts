import { isAuthorized } from '../../_lib/auth.js';
import { runOfficialJob } from '../../_lib/officialJob.js';
import { isSourceKey } from '../../_lib/sources.js';

// VXM-014 D1 - the official job's route: /api/cron/official/<source> (vercel.json →
// schedules, one line per source). The source comes from the path, like the file name in
// api/data/[file].ts; an unknown source answers 404.
// ?accept=1 skips the ±25 % check; it needs the secret, like every run.

export async function GET(request: Request): Promise<Response> {
	if (!isAuthorized(request)) {
		return new Response('Unauthorized', { status: 401 });
	}
	const url = new URL(request.url);
	const source = url.pathname.split('/').pop() ?? '';
	if (!isSourceKey(source)) {
		return new Response('Not found', { status: 404 });
	}
	return runOfficialJob(source, url.searchParams.get('accept') === '1');
}
