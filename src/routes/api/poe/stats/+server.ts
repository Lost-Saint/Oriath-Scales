import { getStats } from '#lib/server/services/stats/stats.js';
import type { RequestHandler } from './$types.js';

const BROWSER_CACHE_SECONDS = 60 * 60;

export const GET: RequestHandler = async () =>
	Response.json(await getStats(), {
		headers: { 'Cache-Control': `public, max-age=${BROWSER_CACHE_SECONDS}` }
	});
