import { fetchPoeJson } from '#lib/server/services/poe-fetch.js';
import { createRefreshingCache } from '#lib/server/services/refreshing-cache.js';
import { FALLBACK_LEAGUES, parseLeagues } from '#lib/utils/leagues.js';

const BASE_URL = import.meta.env.VITE_POE_PROXY_URL || 'https://www.pathofexile.com';

/** Current PoE 2 leagues. */
export const getLeagues = createRefreshingCache<readonly string[]>({
	name: 'PoE leagues',
	fallback: FALLBACK_LEAGUES,
	load: async () => parseLeagues(await fetchPoeJson(`${BASE_URL}/api/trade2/data/leagues`, 4000)),
	ttlMs: 15 * 60 * 1000
});
