import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { loadStatsFixture } from './load-stats.js';
import { parseItemText } from '../src/lib/utils/item-parser.js';
import { buildStatFilter, fetchStats, normalizeStatText } from '../src/lib/utils/stat-utils.js';

test('normalizes PoE 2 advanced-copy roll ranges and modifier markers', () => {
	assert.equal(normalizeStatText('+104(100-119) to maximum Life'), '# to maximum life');
	assert.equal(normalizeStatText('+45 to maximum Life (rune)'), '# to maximum life');
	assert.equal(
		normalizeStatText('18(15-19)% increased Critical Damage Bonus'),
		'#% increased critical damage bonus'
	);
});

test('can retry straight after the stats fail to load', async () => {
	const originalFetch = globalThis.fetch;
	globalThis.fetch = async () => new Response(null, { status: 500 });
	try {
		await assert.rejects(fetchStats());
	} finally {
		globalThis.fetch = originalFetch;
	}
	await loadStatsFixture();
});

test('matches supplied gloves to correct PoE 2 stat namespaces', async () => {
	await loadStatsFixture();

	const itemText = await readFile(
		new URL('./fixtures/poe2-rare-gloves.txt', import.meta.url),
		'utf8'
	);
	const ids = parseItemText(itemText).stats.map((stat) => buildStatFilter(stat)?.id);

	assert.deepEqual(ids, [
		'rune.stat_3299347043',
		'explicit.stat_3299347043',
		'explicit.stat_1050105434',
		'explicit.stat_4220027924',
		'explicit.stat_3556824919',
		'explicit.stat_328541901'
	]);
});

test('searches reduced stats as their negated increased counterpart', async () => {
	await loadStatsFixture();
	const increased = buildStatFilter('15% increased Attribute Requirements');
	assert.ok(increased);
	assert.deepEqual(increased.value, { min: 14 });
	assert.deepEqual(buildStatFilter('15% reduced Attribute Requirements'), {
		id: increased.id,
		value: { max: -14 }
	});
});

test('matches singular and "an additional" wording', async () => {
	await loadStatsFixture();
	assert.equal(buildStatFilter('+2 Charm Slots')?.id, buildStatFilter('+1 Charm Slot')?.id);
	const plural = buildStatFilter('Bow Attacks fire 2 additional Arrows');
	assert.ok(plural);
	assert.deepEqual(buildStatFilter('Bow Attacks fire an additional Arrow'), {
		id: plural.id,
		value: { min: 1 }
	});
});

test('does not match text that is not a stat', async () => {
	await loadStatsFixture();
	for (const line of ['Sanctified', 'Fractured Item', 'Foil Unique', 'Fire', 'Life', '']) {
		assert.equal(buildStatFilter(line), null, line);
	}
});

test('allows slightly worse rolls but keeps small values exact', async () => {
	await loadStatsFixture();
	const value = (line: string) => buildStatFilter(line)?.value;
	assert.deepEqual(value('+104(100-119) to maximum Life'), { min: 94 });
	assert.deepEqual(value('+30% to Cold Resistance'), { min: 27 });
	assert.deepEqual(value('-10% to Cold Resistance'), { min: -11 });
	assert.deepEqual(value('+1 to Level of all Minion Skills'), { min: 1 });
});
