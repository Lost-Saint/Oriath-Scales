import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { before } from 'node:test';
import type { ParsedItem } from '../src/lib/types/trade-query.types.js';
import { parseItemText } from '../src/lib/utils/item-parser.js';
import { buildTradeQuery, matchStats } from '../src/lib/utils/trade-query.js';
import { loadStatsFixture } from './load-stats.js';

const parseFixture = async (name: string) =>
	parseItemText(await readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

before(loadStatsFixture);

function search(item: ParsedItem, includeItemLevel = false) {
	const matched = matchStats(item);
	return {
		query: buildTradeQuery(item, matched, { includeItemLevel }),
		skippedStats: matched.skippedStats
	};
}

test('searches normal items by base type, rarity and granted skill', async () => {
	const item = await parseFixture('poe2-normal-staff.txt');
	const { query, skippedStats } = search(item);

	assert.deepEqual(skippedStats, []);
	assert.equal(query?.query.type, 'Ashen Staff');
	assert.deepEqual(query.query.filters.type_filters.filters, {
		category: { option: 'weapon.staff' },
		rarity: { option: 'normal' }
	});
	assert.deepEqual(query.query.stats[0]?.filters, [
		{ id: 'skill.firebolt', value: { min: 1 }, disabled: false }
	]);
});

test('ignores the quality prefix of normal items', () => {
	const item = { rarity: 'Normal', baseType: 'Superior Ashen Staff', stats: [] };
	const { query } = search(item);
	assert.equal(query?.query.type, 'Ashen Staff');
});

test('searches rare items by stats, with item level only when asked', async () => {
	const item = await parseFixture('poe2-rare-gloves.txt');
	const { query } = search(item, true);
	assert.equal(query?.query.type, undefined);
	assert.deepEqual(query?.query.filters.type_filters.filters.ilvl, { min: 62 });
});

test('matches most stats of a rare item and ignores its runes', async () => {
	const item = await parseFixture('poe2-rare-gloves.txt');
	const { query, skippedStats } = search(item);
	const group = query?.query.stats[0];
	assert.equal(group?.type, 'count');
	assert.deepEqual(group.value, { min: 4 });
	assert.equal(group.filters.length, 5);
	assert.ok(group.filters.every((filter) => filter.id.startsWith('explicit.')));
	assert.deepEqual(skippedStats, []);
});

test('requires every stat when there are only one or two', () => {
	const stats = ['+100 to maximum Life', '+30% to Cold Resistance'];
	for (const count of [1, 2]) {
		const item = { rarity: 'Magic', stats: stats.slice(0, count) };
		const group = search(item).query?.query.stats[0];
		assert.equal(group?.type, 'and');
		assert.equal(group.filters.length, count);
	}
});

test('searches unique items by name', () => {
	const item = { rarity: 'Unique', name: 'Some Unique', baseType: 'Ruby Ring', stats: ['x'] };
	const { query, skippedStats } = search(item);
	assert.equal(query?.query.name, 'Some Unique');
	assert.equal(query?.query.type, 'Ruby Ring');
	assert.deepEqual(skippedStats, []);
});

test('returns no query when a rare item has no known stats', () => {
	const item = { rarity: 'Rare', stats: ['Some brand new modifier'] };
	assert.deepEqual(search(item), {
		query: null,
		skippedStats: ['Some brand new modifier']
	});
});

test('requires only the picked stats', async () => {
	const item = await parseFixture('poe2-rare-gloves.txt');
	const matched = matchStats(item);
	const requiredStats = matched.stats.filter((stat) => /maximum (Life|Mana)/.test(stat.text));
	const query = buildTradeQuery(item, matched, { includeItemLevel: false, requiredStats });
	const group = query?.query.stats[0];
	assert.equal(group?.type, 'and');
	assert.deepEqual(
		group.filters.map((filter) => filter.id),
		['explicit.stat_3299347043', 'explicit.stat_1050105434']
	);
});
