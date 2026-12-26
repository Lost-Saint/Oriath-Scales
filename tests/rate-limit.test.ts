import assert from 'node:assert/strict';
import test from 'node:test';
import { RateLimitService } from '../src/lib/server/services/trade/rate-limit.js';

const tier = (max: number, period: number, hits = 0) => ({ hits, max, period, lastUpdated: 0 });

test('waits for the longest exceeded limit', (t) => {
	t.mock.timers.enable({ apis: ['Date'], now: 0 });
	const service = new RateLimitService([tier(5, 10_000, 5), tier(30, 300_000, 30)]);
	assert.deepEqual(service.checkAndIncrementLimit(), { allowed: false, timeToWait: 300 });
});

test('blocks during a restriction, then returns to the normal limits', (t) => {
	t.mock.timers.enable({ apis: ['Date'], now: 0 });
	const service = new RateLimitService([tier(1, 10_000)]);
	service.setRestriction(600);
	assert.deepEqual(service.checkAndIncrementLimit(), { allowed: false, timeToWait: 600 });

	t.mock.timers.tick(600_000);
	assert.equal(service.checkAndIncrementLimit().allowed, true);
	assert.deepEqual(service.checkAndIncrementLimit(), { allowed: false, timeToWait: 10 });

	t.mock.timers.tick(10_000);
	assert.equal(service.checkAndIncrementLimit().allowed, true);
});
