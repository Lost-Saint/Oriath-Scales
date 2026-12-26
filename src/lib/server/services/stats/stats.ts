import snapshot from '#lib/server/cache/stats.json';
import { createRefreshingCache } from '#lib/server/services/refreshing-cache.js';
import { fetchPoEStats } from '#lib/server/services/stats/poe-stats-api.js';
import type { StatsResult } from '#lib/types/stats.types.js';

/** Current PoE 2 stats, or the snapshot built into the app if the API has never answered. */
export const getStats = createRefreshingCache<StatsResult>({
	name: 'PoE stats',
	fallback: snapshot.data,
	load: fetchPoEStats,
	ttlMs: 6 * 60 * 60 * 1000
});
