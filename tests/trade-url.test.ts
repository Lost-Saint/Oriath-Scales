import assert from 'node:assert/strict';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import type { SearchQuery } from '../src/lib/types/trade-query.types.js';
import { createTradeUrl } from '../src/lib/utils/trade-url.js';

test('puts the whole search in the address, safe to use in a URL', async () => {
	const query: SearchQuery = {
		status: { option: 'available' },
		name: 'Mjölner',
		stats: [{ type: 'and', filters: [], disabled: false }],
		filters: { type_filters: { filters: {}, disabled: false } }
	};
	const url = await createTradeUrl('HC Rise/Fall', query);
	const [, id = ''] =
		url.match(/^https:\/\/www\.pathofexile\.com\/trade2\/search\/HC%20Rise%2FFall\/([\w-]+)$/) ??
		[];
	assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(id, 'base64url')).toString()), query);
});
