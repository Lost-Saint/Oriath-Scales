import assert from 'node:assert/strict';
import test from 'node:test';
import { isTradeSearchRequest } from '../src/lib/utils/trade-request.js';

test('accepts only requests with a league and a query object', () => {
	assert.equal(isTradeSearchRequest({ league: 'Standard', query: {} }), true);
	for (const body of [null, [], {}, { league: '', query: {} }, { league: 'Standard', query: [] }]) {
		assert.equal(isTradeSearchRequest(body), false, JSON.stringify(body));
	}
});
