import type { SearchQuery } from '#lib/types/trade-query.types.js';
import { packForUrl } from '#lib/utils/url-pack.js';

/**
 * The trade site keeps the search itself in the address. This is undocumented. Opening the
 * address runs the search from the player's own browser.
 */
export async function createTradeUrl(league: string, query: SearchQuery): Promise<string> {
	const id = await packForUrl(query);
	return `https://www.pathofexile.com/trade2/search/${encodeURIComponent(league)}/${id}`;
}
