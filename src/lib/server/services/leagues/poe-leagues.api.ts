import { env as envPublic } from '$env/dynamic/public';
import { attempt } from '$lib/utils/attempt.js';
import { FALLBACK_LEAGUES, parseLeagues } from '$lib/utils/leagues.js';

const BASE_URL = import.meta.env.VITE_POE_PROXY_URL || 'https://www.pathofexile.com';
const CACHE_DURATION_MS = 15 * 60 * 1000;
const RETRY_DELAY_MS = 60 * 1000;
const TIMEOUT_MS = 4000;

let leagues: readonly string[] = FALLBACK_LEAGUES;
let refreshAt = 0;
let pending: Promise<void> | null = null;

async function fetchLeagues(): Promise<string[]> {
	const response = await fetch(`${BASE_URL}/api/trade2/data/leagues`, {
		headers: {
			'User-Agent': `OAuth oriath-scales/1.0.0 (contact: ${envPublic.PUBLIC_EXILE_CONTACT_EMAIL})`,
			Accept: 'application/json'
		},
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!response.ok) {
		throw new Error(`HTTP ${response.status}: ${response.statusText}`);
	}
	return parseLeagues(await response.json());
}

async function refreshLeagues(): Promise<void> {
	const [error, fresh] = await attempt(fetchLeagues());
	if (error) {
		// Keep the last known list, and back off so an outage doesn't slow every page load.
		console.error('Failed to fetch PoE leagues:', error);
		refreshAt = Date.now() + RETRY_DELAY_MS;
		return;
	}
	leagues = fresh;
	refreshAt = Date.now() + CACHE_DURATION_MS;
}

/** Current PoE 2 leagues, cached in memory. Never rejects. */
export async function getLeagues(): Promise<readonly string[]> {
	if (Date.now() >= refreshAt) {
		pending ??= refreshLeagues().finally(() => {
			pending = null;
		});
		await pending;
	}
	return leagues;
}
