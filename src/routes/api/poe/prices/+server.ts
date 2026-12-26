import { getPrices } from '#lib/server/services/prices/prices.js';
import type { RequestHandler } from './$types.js';

const CACHE_SECONDS = 15 * 60;

export const GET: RequestHandler = async ({ url }) => {
	const prices = await getPrices();
	if (!prices) return Response.json({ error: 'Prices are not available' }, { status: 503 });

	return Response.json(prices.get(url.searchParams.get('league') ?? '') ?? {}, {
		headers: {
			'Cache-Control': `public, max-age=${CACHE_SECONDS}`,
			// One copy for every region, so a new server rarely has to load eight hours of trades
			'Netlify-CDN-Cache-Control': `public, durable, max-age=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_SECONDS}`
		}
	});
};
