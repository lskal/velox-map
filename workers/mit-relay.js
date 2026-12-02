// VXM-014 D18 - Italy's relay, a Cloudflare Worker (mit-relay). MIT's registry drops
// connections from cloud networks (Vercel's AWS, GitHub's Azure - 2026-12-02), but answers
// Cloudflare. The Italy job calls this Worker; it asks MIT for every row and passes the
// answer back unchanged - no parsing, which fits the free plan's few ms of CPU.
//
// Only this one MIT address, and only for a request with our key (Authorization: Bearer
// <key>), so it can't be used as an open proxy. The key is a Worker secret named
// RELAY_KEY (Settings → Variables and Secrets) and MIT_RELAY_KEY on Vercel - never here.
//
// Deployed by hand: paste this file in the Worker's editor (dashboard → Edit code).

const MIT_URL =
	'https://velox.mit.gov.it/dispositivi/data?draw=1&start=0&length=-1';

export default {
	async fetch(request, env) {
		if (
			!env.RELAY_KEY ||
			request.headers.get('Authorization') !== `Bearer ${env.RELAY_KEY}`
		) {
			return new Response('Unauthorized', { status: 401 });
		}
		const answer = await fetch(MIT_URL, {
			headers: {
				'X-Requested-With': 'XMLHttpRequest',
				Accept: 'application/json',
			},
		});
		return new Response(answer.body, {
			status: answer.status,
			headers: {
				'Content-Type':
					answer.headers.get('Content-Type') ?? 'application/json',
			},
		});
	},
};
