import { PUBLIC_EXILE_CONTACT_EMAIL } from '$app/env/private';
import { HttpError } from '#lib/server/services/http-error.js';
import { createRefreshingCache } from '#lib/server/services/refreshing-cache.js';
import { FALLBACK_LEAGUES, parseLeagues } from '#lib/utils/leagues.js';

const BASE_URL = import.meta.env.VITE_POE_PROXY_URL || 'https://www.pathofexile.com';
const TIMEOUT_MS = 4000;

async function fetchLeagues(): Promise<string[]> {
	const response = await fetch(`${BASE_URL}/api/trade2/data/leagues`, {
		headers: {
			'User-Agent': `OAuth oriath-scales/1.0.0 (contact: ${PUBLIC_EXILE_CONTACT_EMAIL})`,
			Accept: 'application/json'
		},
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!response.ok) throw new HttpError(response);
	return parseLeagues(await response.json());
}

/** Current PoE 2 leagues. */
export const getLeagues = createRefreshingCache<readonly string[]>({
	name: 'PoE leagues',
	fallback: FALLBACK_LEAGUES,
	load: fetchLeagues,
	ttlMs: 15 * 60 * 1000
});
