import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DEFAULT_SETTINGS } from '../src/lib/utils/saved-searches.js';
import { createShareHash, isShareHash, readShareHash } from '../src/lib/utils/share-link.js';

const itemText = await readFile(
	new URL('./fixtures/poe2-unique-helmet.txt', import.meta.url),
	'utf8'
);
const settings = { ...DEFAULT_SETTINGS, rollTolerance: 0, ticked: ['Größe'], minimums: { a: 5 } };
const search = { league: 'Standard', itemText, settings };

test('opens the search that was shared, from a link that fits in a chat message', async () => {
	const hash = await createShareHash(search);
	assert.match(hash, /^#item=[\w-]+$/);
	assert.ok(hash.length < 1500, `${hash.length} characters`);
	assert.equal(isShareHash(hash), true);
	assert.deepEqual(await readShareHash(hash), search);
});

test('rejects links that are cut off, made up or empty, and checks the settings', async () => {
	const hash = await createShareHash(search);
	const empty = await createShareHash({ ...search, itemText: ' ' });
	for (const broken of [hash.slice(0, -20), '#item=', '#item=hello', '#item=%%%', empty]) {
		assert.equal(await readShareHash(broken), null, broken);
	}
	assert.equal(await readShareHash(`#item=${'A'.repeat(1_000_000)}`), null);

	const outdated = { ...search, settings: { seller: 'nobody' } as never };
	const read = await readShareHash(await createShareHash(outdated));
	assert.deepEqual(read?.settings, DEFAULT_SETTINGS);
});
