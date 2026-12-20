import type { FetchOptions } from '@/types/data';

// Helpers shared by the country fetchers (data-sources.md → Shared helpers).

// Some APIs put stray spaces in their keys ("VMA ", " Longitude") - trim them.
// T = the row shape you expect after trimming, e.g. trimKeys<TrimmedFR>(raw).
export function trimKeys<T>(raw: Record<string, unknown>): T {
	return Object.fromEntries(
		Object.entries(raw).map(([key, value]) => [key.trim(), value]),
	) as T;
}

// "+45.361" → 45.361; a number stays a number; anything else → NaN (check with Number.isNaN).
export function toNumber(value: unknown): number {
	return typeof value === 'number' ? value : parseFloat(String(value ?? ''));
}

// A number written with a decimal comma ("49,97644444", Poland) → 49.97644444; else NaN.
export function decimalComma(value: unknown): number {
	return toNumber(String(value ?? '').replace(',', '.'));
}

// The numbers of a WKT geometry, in order: "POINT (13.01 56.70)" → [13.01, 56.7]; for a
// (MULTI)LINESTRING the first point's come first. The order is the source's own (Sweden
// lng lat, Norway lat lng); no numbers → [].
export function wktNumbers(wkt: unknown): number[] {
	return (String(wkt ?? '').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
}

// A request that came back with an error status. 4xx = our request is wrong, don't retry.
export class HttpError extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

const TIMEOUT_MS = 20_000;
const RETRY_WAITS_MS = [2_000, 5_000]; // plan.md → Data flow: up to 2 retries, 2 s then 5 s

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Node's "fetch failed" hides the real reason in error.cause (a timeout on connect, a
// refused or reset connection, DNS…): put its code in the message, so the status says it.
const withCause = (error: unknown, url: string): unknown => {
	if (!(error instanceof Error) || !(error.cause instanceof Error))
		return error;
	const cause = error.cause as Error & { code?: string };
	return new Error(
		`${error.message} (${cause.code ?? cause.message}) - ${url}`,
	);
};

// A request with the retry rule of plan.md → Data flow (2026-11-13): a timeout, a network
// error or a 5xx is tried again up to 2 times; a 4xx is not. read() takes the body (JSON or
// text) inside the try, so a body cut off halfway is retried too.
const fetchWithRetry = async <T>(
	url: string,
	options: FetchOptions,
	read: (response: Response) => Promise<T>,
): Promise<T> => {
	const { timeoutMs = TIMEOUT_MS, ...init } = options;
	for (let attempt = 0; ; attempt++) {
		// Our own timer, not AbortSignal.timeout(): that one doesn't keep Node running,
		// so a job waiting on a stuck request could end silently (2026-11-17).
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), timeoutMs);
		try {
			const response = await fetch(url, {
				...init,
				signal: controller.signal,
			});
			if (!response.ok) {
				throw new HttpError(
					response.status,
					`${response.status} ${response.statusText} - ${url}`,
				);
			}
			return await read(response);
		} catch (error) {
			const retryable =
				!(error instanceof HttpError) || error.status >= 500;
			const wait = RETRY_WAITS_MS[attempt];
			if (!retryable || wait === undefined) throw withCause(error, url);
			const reason =
				error instanceof HttpError
					? error.status
					: error instanceof Error
						? error.name
						: 'error';
			console.warn(
				`Request failed (${reason}), trying again in ${wait / 1000} s - ${url}`,
			);
			await sleep(wait);
		} finally {
			clearTimeout(timer);
		}
	}
};

// JSON answers - used by the app and by the scheduled jobs (VXM-012).
export function fetchJSON<T>(
	url: string,
	options: FetchOptions = {},
): Promise<T> {
	return fetchWithRetry(
		url,
		options,
		response => response.json() as Promise<T>,
	);
}

// A text file and its Last-Modified header - the file's own date (Catalonia, VXM-014 D12).
export function fetchTextAndDate(
	url: string,
	options: FetchOptions = {},
): Promise<{ text: string; lastModified: string | null }> {
	return fetchWithRetry(url, options, async response => ({
		text: await response.text(),
		lastModified: response.headers.get('Last-Modified'),
	}));
}

// Text answers - XML (Spain), CSV (Poland, in windows-1250), a plain file (Catalonia)
// (VXM-014). The encoding when a file isn't UTF-8.
export function fetchText(
	url: string,
	options: FetchOptions = {},
	encoding = 'utf-8',
): Promise<string> {
	return fetchWithRetry(url, options, async response =>
		new TextDecoder(encoding).decode(await response.arrayBuffer()),
	);
}
