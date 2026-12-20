// VXM-014 D18 - the relay, a Cloudflare Worker, for official sources that drop connections
// from cloud networks: MIT (Italy - Vercel's AWS and GitHub's Azure, 2026-12-02) and GITD
// (Poland - Vercel, 2026-12-20). Both answer Cloudflare. A job calls <Worker URL>/<source>;
// the Worker asks that source's one fixed address and passes the answer back unchanged -
// no parsing, which fits the free plan's few ms of CPU.
//
// Only the addresses below, and only for a request with our key (Authorization: Bearer
// <key>), so it can't be used as an open proxy. The key is a Worker secret named
// RELAY_KEY (Settings → Variables and Secrets) and RELAY_KEY on Vercel too - never here.
//
// Deployed by hand: paste this file in the Worker's editor (dashboard → Edit code).

const SOURCES = {
	it: {
		url: 'https://velox.mit.gov.it/dispositivi/data?draw=1&start=0&length=-1',
		headers: {
			'X-Requested-With': 'XMLHttpRequest',
			Accept: 'application/json',
		},
	},
	pl: {
		url: 'https://www.canard.gitd.gov.pl/cms/o-nas/mapa-urzadzen',
		headers: {},
	},
};

export default {
	async fetch(request, env) {
		if (
			!env.RELAY_KEY ||
			request.headers.get('Authorization') !== `Bearer ${env.RELAY_KEY}`
		) {
			return new Response('Unauthorized', { status: 401 });
		}
		const source = SOURCES[new URL(request.url).pathname.slice(1)];
		if (!source) return new Response('Not found', { status: 404 });
		const answer = await fetch(source.url, { headers: source.headers });
		return new Response(answer.body, {
			status: answer.status,
			headers: {
				'Content-Type':
					answer.headers.get('Content-Type') ?? 'text/plain',
			},
		});
	},
};
