import itemNames from '#lib/server/cache/exchange-items.json';
import { fetchPoeJson } from '#lib/server/services/poe-fetch.js';
import { createRefreshingCache } from '#lib/server/services/refreshing-cache.js';
import { calculatePrices, type ItemPrice } from '#lib/utils/exchange-prices.js';

const EXCHANGE_URL = 'https://web.poecdn.com/api/currency-exchange/poe2';
const HOUR = 60 * 60;
const DAY = 24 * HOUR;
/** One hour has too few trades of most items for a steady price. */
const HOURS_PER_PRICE = 4;
/** An hour that isn't ready yet answers 404, which would fail the whole refresh. */
const PUBLISH_DELAY = 10 * 60;

function fetchHours(lastHour: number): Promise<unknown[]> {
	return Promise.all(
		Array.from({ length: HOURS_PER_PRICE }, (_, i) =>
			fetchPoeJson(`${EXCHANGE_URL}/${lastHour - i * HOUR}`, 8000)
		)
	);
}

async function fetchPrices(): Promise<Map<string, Record<string, ItemPrice>>> {
	const currentHour = Math.floor((Date.now() / 1000 - PUBLISH_DELAY) / HOUR) * HOUR;
	const lastHour = currentHour - HOUR;
	const [today, yesterday] = await Promise.all([fetchHours(lastHour), fetchHours(lastHour - DAY)]);
	return calculatePrices(today, yesterday, itemNames);
}

/** Currency exchange prices by league, then by item name. Null until the first successful load. */
export const getPrices = createRefreshingCache<Awaited<ReturnType<typeof fetchPrices>> | null>({
	name: 'currency exchange prices',
	fallback: null,
	load: fetchPrices,
	ttlMs: HOUR * 1000
});
