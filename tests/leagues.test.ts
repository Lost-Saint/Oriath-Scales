import assert from 'node:assert/strict';
import test from 'node:test';
import { getDefaultLeague, parseLeagues } from '../src/lib/utils/leagues.js';

test('defaults to the current softcore challenge league', () => {
	const leagues = parseLeagues({
		result: [
			{ id: 'Standard', realm: 'poe2' },
			{ id: 'HC New League', realm: 'poe2' },
			{ id: 'New League', realm: 'poe2' },
			{ id: 'Other Game League', realm: 'pc' }
		]
	});
	assert.deepEqual(leagues, ['Standard', 'HC New League', 'New League']);
	assert.equal(getDefaultLeague(leagues), 'New League');
});

test('defaults to Standard between challenge leagues', () => {
	assert.equal(getDefaultLeague(['Hardcore', 'Standard']), 'Standard');
});

test('rejects malformed or empty league responses', () => {
	for (const body of [null, {}, { result: [] }, { result: [null] }]) {
		assert.throws(() => parseLeagues(body), /Invalid leagues response/);
	}
});
