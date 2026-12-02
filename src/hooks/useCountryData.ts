import { useEffect, useState } from 'react';
import { loadFR } from '@/lib/fetchers/fr';
import type { CountryData, CountryResult } from '@/types/data';
import type { CountryCode } from '@/types/map';

// Each country's loader: its ready file, normalised (VXM-012 R7). A country joins here
// when the app reads its data (VXM-022).
const LOADERS: Record<CountryCode, () => Promise<CountryResult>> = {
	FR: loadFR,
};

// A country's cameras for the page (VXM-007 plan D1): loaded once, again on retry().
// MapPage passes the result down - map, status card and footer.
export function useCountryData(
	country: CountryCode,
): CountryData & { retry: () => void } {
	const [data, setData] = useState<CountryData>({
		status: 'loading',
		cameras: [],
		dataAsOf: null,
		fetchedAt: null,
	});
	const [attempt, setAttempt] = useState(0);

	useEffect(() => {
		// StrictMode runs this twice in dev: the first run is cancelled, its result ignored.
		let cancelled = false;

		LOADERS[country]()
			.then(result => {
				if (cancelled) return;
				if (result.skipped.length > 0) {
					console.warn(
						`${country}: ${result.skipped.length} rows skipped`,
						result.skipped,
					);
				}
				setData({
					status: 'ready',
					cameras: result.cameras,
					dataAsOf: result.dataAsOf,
					fetchedAt: result.fetchedAt ?? null,
				});
			})
			.catch((error: unknown) => {
				if (cancelled) return;
				console.error(`${country}: data could not be loaded`, error);
				setData(current => ({ ...current, status: 'error' }));
			});

		return () => {
			cancelled = true;
		};
	}, [country, attempt]);

	const retry = () => {
		setData(current => ({ ...current, status: 'loading' }));
		setAttempt(current => current + 1);
	};

	return { ...data, retry };
}
