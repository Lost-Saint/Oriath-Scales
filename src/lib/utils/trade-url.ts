import type { SearchQuery } from '#lib/types/trade-query.types.js';

/**
 * The trade site keeps the search itself in the address, as gzipped JSON in URL-safe base64.
 * This is undocumented. Opening the address runs the search from the player's own browser.
 */
export async function createTradeUrl(league: string, query: SearchQuery): Promise<string> {
	const json = new Blob([JSON.stringify(query)]).stream();
	const gzipped = new Response(json.pipeThrough(new CompressionStream('gzip')));
	const bytes = new Uint8Array(await gzipped.arrayBuffer());
	const id = btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replaceAll('=', '');
	return `https://www.pathofexile.com/trade2/search/${encodeURIComponent(league)}/${id}`;
}
