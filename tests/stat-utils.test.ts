import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { loadStatsFixture } from './load-stats.js';
import { parseItemText } from '../src/lib/utils/item-parser.js';
import { fetchStats, matchStat, normalizeStatText } from '../src/lib/utils/stat-utils.js';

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
	const ids = parseItemText(itemText).stats.map((stat) => matchStat(stat)?.id);

	assert.deepEqual(ids, [
		'rune.stat_3299347043',
		'explicit.stat_3299347043',
		'explicit.stat_1050105434',
		'explicit.stat_4220027924',
		'explicit.stat_3556824919',
		'explicit.stat_328541901'
	]);
});

test('matches reduced stats with their increased counterpart', async () => {
	await loadStatsFixture();
	const increased = matchStat('15% increased Attribute Requirements');
	const reduced = matchStat('15% reduced Attribute Requirements');
	assert.ok(increased && reduced);
	assert.equal(increased.inverted, false);
	assert.equal(reduced.id, increased.id);
	assert.equal(reduced.inverted, true);
	assert.equal(reduced.value, 15);
});

test('matches singular and "an additional" wording', async () => {
	await loadStatsFixture();
	assert.ok(matchStat('+1 Charm Slot'));
	assert.equal(matchStat('+2 Charm Slots')?.id, matchStat('+1 Charm Slot')?.id);
	const plural = matchStat('Bow Attacks fire 2 additional Arrows');
	const singular = matchStat('Bow Attacks fire an additional Arrow');
	assert.ok(plural);
	assert.equal(singular?.id, plural.id);
	assert.equal(singular.value, 1);
});

test('does not match text that is not a stat', async () => {
	await loadStatsFixture();
	for (const line of ['Sanctified', 'Fractured Item', 'Foil Unique', 'Fire', 'Life', '']) {
		assert.equal(matchStat(line), null, line);
	}
});

test('reads values without roll ranges and averages damage ranges', async () => {
	await loadStatsFixture();
	const life = matchStat('+104(100-119) to maximum Life');
	assert.equal(life?.value, 104);
	assert.equal(life.text, '+104 to maximum Life');
	assert.equal(matchStat('Adds 54(37-55) to 94(63-94) Physical Damage')?.value, 74);
	assert.equal(matchStat('Culling Strike')?.value, null);
});

test('uses local stats only on the items they change', async () => {
	await loadStatsFixture();
	const energyShield = '+30 to maximum Energy Shield';
	assert.equal(matchStat(energyShield, 'armour.chest')?.id, 'explicit.stat_4052037485');
	assert.notEqual(matchStat(energyShield, 'accessory.ring')?.id, 'explicit.stat_4052037485');
	const attackSpeed = '10% increased Attack Speed';
	assert.equal(matchStat(attackSpeed, 'weapon.bow')?.id, 'explicit.stat_210067635');
	assert.notEqual(matchStat(attackSpeed, 'armour.gloves')?.id, 'explicit.stat_210067635');
});

test('matches the uses left on tablets', async () => {
	await loadStatsFixture();
	const uses = matchStat('17 uses remaining', 'map.tablet');
	assert.equal(uses?.id, 'pseudo.pseudo_number_of_uses_remaining');
	assert.equal(uses.value, 17);
});

test('matches granted skills with and without a level', async () => {
	await loadStatsFixture();
	assert.equal(matchStat('Grants Skill: Level 1 Firebolt')?.id, 'skill.firebolt');
	const shield = matchStat('Grants Skill: Raise Shield');
	assert.equal(shield?.id, 'skill.shield_block');
	assert.equal(shield.value, null);
});
