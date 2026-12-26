import type { TradeSearchRequest } from '#lib/types/trade-api.types.js';

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isTradeSearchRequest(body: unknown): body is TradeSearchRequest {
	return (
		isObject(body) &&
		typeof body.league === 'string' &&
		body.league.trim() !== '' &&
		isObject(body.query)
	);
}
