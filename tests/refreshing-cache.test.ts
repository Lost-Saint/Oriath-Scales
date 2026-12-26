import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpError } from '../src/lib/server/services/http-error.js';
import { createRefreshingCache } from '../src/lib/server/services/refreshing-cache.js';

test('shares one load between concurrent callers and reloads after expiry', async (t) => {
	t.mock.timers.enable({ apis: ['Date'], now: 0 });
	let loads = 0;
	const get = createRefreshingCache({
		name: 'test',
		fallback: 0,
		load: async () => ++loads,
		ttlMs: 1000
	});

	assert.deepEqual(await Promise.all([get(), get(), get()]), [1, 1, 1]);
	t.mock.timers.tick(999);
	assert.equal(await get(), 1);
	t.mock.timers.tick(1);
	assert.equal(await get(), 2);
});

test('serves the last good value during an outage and waits before retrying', async (t) => {
	t.mock.timers.enable({ apis: ['Date'], now: 0 });
	t.mock.method(console, 'error', () => {});
	let loads = 0;
	let result: string | null = null;
	const get = createRefreshingCache({
		name: 'test',
		fallback: 'fallback',
		load: async () => {
			loads++;
			if (result === null) throw new Error('down');
			return result;
		},
		ttlMs: 1000,
		retryMs: 100
	});

	assert.equal(await get(), 'fallback');
	assert.equal(await get(), 'fallback');
	assert.equal(loads, 1);

	result = 'fresh';
	t.mock.timers.tick(100);
	assert.equal(await get(), 'fresh');

	result = null;
	t.mock.timers.tick(1000);
	assert.equal(await get(), 'fresh');
	assert.equal(loads, 3);
});

test('waits as long as the API asks after being rate limited', async (t) => {
	t.mock.timers.enable({ apis: ['Date'], now: 0 });
	t.mock.method(console, 'error', () => {});
	let loads = 0;
	const get = createRefreshingCache({
		name: 'test',
		fallback: 'fallback',
		load: async () => {
			if (++loads > 1) return 'fresh';
			throw new HttpError(new Response(null, { status: 429, headers: { 'Retry-After': '300' } }));
		},
		ttlMs: 1000,
		retryMs: 100
	});

	assert.equal(await get(), 'fallback');
	t.mock.timers.tick(299_999);
	assert.equal(await get(), 'fallback');
	assert.equal(loads, 1);
	t.mock.timers.tick(1);
	assert.equal(await get(), 'fresh');
});
