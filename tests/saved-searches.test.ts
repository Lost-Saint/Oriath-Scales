import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS, parseSavedSearches } from '../src/lib/utils/saved-searches.js';

test('reads back saved searches', () => {
	const search = {
		id: '1',
		name: 'Gloves',
		itemText: 'Item Class: Gloves',
		settings: { ...DEFAULT_SETTINGS, rollTolerance: 0, ticked: ['a'], minimums: { a: 5, b: null } }
	};
	assert.deepEqual(parseSavedSearches(JSON.stringify([search])), [search]);
});

test('survives missing, broken or outdated data', () => {
	for (const json of [null, '', 'nope', '{}', '[null, 1, {"id": 1}]']) {
		assert.deepEqual(parseSavedSearches(json), [], String(json));
	}
	const outdated = { id: '1', name: 'x', itemText: 'y', settings: { seller: 'z', ticked: [1] } };
	assert.deepEqual(parseSavedSearches(JSON.stringify([outdated]))[0]?.settings, DEFAULT_SETTINGS);
});
