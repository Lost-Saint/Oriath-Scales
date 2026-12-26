import type { StatsResult } from '#lib/types/stats.types.js';
import { fetchPoeJson } from '#lib/server/services/poe-fetch.js';
import { isObject } from '#lib/utils/saved-searches.js';

export async function fetchPoEStats(): Promise<StatsResult> {
	const stats = await fetchPoeJson('https://www.pathofexile.com/api/trade2/data/stats', 10_000);
	if (!isObject(stats) || !Array.isArray(stats.result)) {
		throw new Error('Invalid API response: missing or invalid "result" array');
	}
	return { result: stats.result };
}
