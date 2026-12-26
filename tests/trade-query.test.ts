import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { before } from 'node:test';
import { parseItemText } from '../src/lib/utils/item-parser.js';
import {
	buildTradeQuery,
	createItemSearch,
	describeAutoSearch
} from '../src/lib/utils/trade-query.js';
import { loadStatsFixture } from './load-stats.js';

const parseFixture = async (name: string) =>
	parseItemText(await readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

const itemText = (itemClass: string, rarity: string, names: string[], ...sections: string[][]) =>
	[[`Item Class: ${itemClass}`, `Rarity: ${rarity}`, ...names], ...sections]
		.map((section) => section.join('\n'))
		.join('\n--------\n');

type Settings = Partial<
	Parameters<typeof createItemSearch>[1] & Parameters<typeof buildTradeQuery>[2]
>;

function search(item: ReturnType<typeof parseItemText>, settings: Settings = {}) {
	const itemSearch = createItemSearch(item, {
		rollTolerance: 10,
		combineResistances: true,
		...settings
	});
	const request = buildTradeQuery(item, itemSearch, {
		seller: 'available',
		includeItemLevel: false,
		...settings
	});
	return {
		...itemSearch,
		query: request?.query,
		description: describeAutoSearch(itemSearch),
		required: request?.query.stats[0]?.filters,
		most: request?.query.stats[1]
	};
}

before(loadStatsFixture);

test('searches normal items by base type, rarity and granted skill', async () => {
	const result = search(await parseFixture('poe2-normal-staff.txt'));
	assert.deepEqual(result.skippedStats, []);
	assert.equal(result.query?.type, 'Ashen Staff');
	assert.deepEqual(result.query.filters.type_filters.filters, {
		category: { option: 'weapon.staff' },
		rarity: { option: 'normal' }
	});
	assert.deepEqual(result.required, [{ id: 'skill.firebolt', value: { min: 1 }, disabled: false }]);
});

test('ignores the quality prefix of normal items', () => {
	const item = { rarity: 'Normal', baseType: 'Superior Ashen Staff', stats: [] };
	assert.equal(search(item).query?.type, 'Ashen Staff');
});

test('includes the seller choice, and the item level only when asked', async () => {
	const item = await parseFixture('poe2-rare-gloves.txt');
	assert.equal(search(item).query?.status.option, 'available');
	assert.equal(search(item).query?.filters.type_filters.filters.ilvl, undefined);
	const { query } = search(item, { seller: 'securable', includeItemLevel: true });
	assert.equal(query?.status.option, 'securable');
	assert.deepEqual(query.filters.type_filters.filters.ilvl, { min: 62 });
});

test('matches most stats of a rare item and ignores its runes', async () => {
	const { required, most, query, skippedStats, description } = search(
		await parseFixture('poe2-rare-gloves.txt')
	);
	assert.deepEqual(required, []);
	assert.equal(most?.type, 'count');
	assert.deepEqual(most.value, { min: 4 });
	assert.equal(most.filters.length, 5);
	assert.ok(most.filters.every(({ id }) => !id.startsWith('rune.')));
	assert.equal(query?.type, undefined);
	assert.equal(query?.filters.equipment_filters, undefined);
	assert.deepEqual(skippedStats, []);
	assert.equal(description, 'any 4 of 5 stats');
});

test('combines elemental resistances into one total', () => {
	const stats = [
		'+20% to Fire Resistance',
		'+100 to maximum Life',
		'+10% to Cold and Lightning Resistances',
		'+5% to all Elemental Resistances (implicit)',
		'+15% to Chaos Resistance'
	];
	const combined = search({ rarity: 'Rare', stats });
	assert.deepEqual(
		combined.options.map(({ label }) => label),
		['+55% total Elemental Resistance', '+100 to maximum Life', '+15% to Chaos Resistance']
	);
	assert.deepEqual(combined.most?.filters[0], {
		id: 'pseudo.pseudo_total_elemental_resistance',
		value: { min: 50 },
		disabled: false
	});
	assert.equal(search({ rarity: 'Rare', stats }, { combineResistances: false }).options.length, 5);
});

test('adds up lines with the same stat', () => {
	const stats = ['60(50-70)% increased Armour', '41% increased Armour', '+5 to Strength'];
	const { options } = search({ itemClass: 'Body Armours', rarity: 'Rare', stats });
	assert.deepEqual(
		options.map(({ label, min }) => [label, min]),
		[
			['101% increased Armour', 91],
			['+5 to Strength', 5]
		]
	);
});

test('requires only the ticked options', async () => {
	const { required, most } = search(await parseFixture('poe2-rare-gloves.txt'), {
		ticked: ['+104 to maximum Life', '+13 to Intelligence', 'not on this item']
	});
	assert.equal(most, undefined);
	assert.deepEqual(required, [
		{ id: 'explicit.stat_3299347043', value: { min: 94 }, disabled: false },
		{ id: 'explicit.stat_328541901', value: { min: 12 }, disabled: false }
	]);
});

test('uses edited minimums, and any value when one is cleared', async () => {
	const { required } = search(await parseFixture('poe2-rare-gloves.txt'), {
		ticked: ['+104 to maximum Life', '+79 to maximum Mana'],
		minimums: { '+104 to maximum Life': 80, '+79 to maximum Mana': null }
	});
	assert.deepEqual(required, [
		{ id: 'explicit.stat_3299347043', value: { min: 80 }, disabled: false },
		{ id: 'explicit.stat_1050105434', disabled: false }
	]);
});

test('lowers rolls by the chosen tolerance but keeps small values exact', () => {
	const minimum = (stat: string, rollTolerance: number) =>
		search({ rarity: 'Rare', stats: [stat] }, { rollTolerance, combineResistances: false }).most
			?.filters[0]?.value;
	assert.deepEqual(minimum('+104(100-119) to maximum Life', 0), { min: 104 });
	assert.deepEqual(minimum('+104(100-119) to maximum Life', 10), { min: 94 });
	assert.deepEqual(minimum('+30% to Cold Resistance', 20), { min: 24 });
	assert.deepEqual(minimum('-10% to Cold Resistance', 10), { min: -11 });
	assert.deepEqual(minimum('+1 to Level of all Minion Skills', 20), { min: 1 });
	assert.deepEqual(minimum('15% reduced Attribute Requirements', 10), { max: -14 });
});

test('searches weapons by DPS instead of the stats that make it up', () => {
	const item = parseItemText(
		itemText(
			'Bows',
			'Rare',
			['Test Song', 'Rider Bow'],
			[
				'Physical Damage: 100-1,100 (augmented)',
				'Elemental Damage: 10-30 (fire), 20-60 (cold)',
				'Critical Hit Chance: 5.00%',
				'Attacks per Second: 1.50 (augmented)'
			],
			['Item Level: 80'],
			[
				'Adds 10 to 30 Fire Damage',
				'100% increased Physical Damage',
				'10% increased Attack Speed',
				'+20 to Dexterity'
			]
		)
	);
	const { options, query, most, description } = search(item);
	assert.deepEqual(
		options.slice(0, 3).map(({ label }) => label),
		['990 DPS', '900 physical DPS', '90 elemental DPS']
	);
	assert.deepEqual(query?.filters.equipment_filters?.filters, { dps: { min: 891 } });
	assert.equal(most?.filters.length, 1);
	assert.equal(description, '990 DPS and +20 to Dexterity');

	const ticked = search(item, { ticked: ['900 physical DPS'] });
	assert.deepEqual(ticked.query?.filters.equipment_filters?.filters, { pdps: { min: 810 } });
	assert.equal(ticked.most, undefined);
});

test('searches waystones by tier, with their properties available to tick', () => {
	const item = parseItemText(
		itemText(
			'Waystones',
			'Magic',
			['Tough Waystone (Tier 15) of Testing'],
			['Pack Size: +20% (augmented)', 'Waystone Drop Chance: +90% (augmented)'],
			['Item Level: 80'],
			['{ Prefix Modifier "Tough" (Tier: 1) }', 'Test curse — Unscalable Value'],
			['Can be used in a Map Device, allowing you to enter a Map.']
		)
	);
	assert.deepEqual(item.stats, ['Test curse']);
	const { query, required, most, options } = search(item);
	assert.equal(query?.type, 'Waystone (Tier 15)');
	assert.deepEqual([required, most, query.filters.map_filters], [[], undefined, undefined]);

	const ticked = search(item, { ticked: [options[0]?.key ?? ''] });
	assert.deepEqual(ticked.query?.filters.map_filters?.filters, { map_packsize: { min: 18 } });
});

test('finds the base type of magic charms', () => {
	const item = {
		itemClass: 'Charms',
		rarity: 'Magic',
		baseType: 'Big Silver Charm of X',
		stats: []
	};
	assert.equal(search(item).query?.type, 'Silver Charm');
});

test('searches unique items by name, with stats only when ticked', () => {
	const item = {
		rarity: 'Unique',
		name: 'Some Unique',
		baseType: 'Ruby Ring',
		stats: ['+50 to maximum Life']
	};
	const { query, required, most } = search(item);
	assert.deepEqual([query?.name, query?.type], ['Some Unique', 'Ruby Ring']);
	assert.deepEqual([required, most], [[], undefined]);
	assert.equal(search(item, { ticked: ['+50 to maximum Life'] }).required?.length, 1);
});

test('reports the stats of a unique that have no trade stat, but not its flavour text', async () => {
	const { skippedStats, options } = search(await parseFixture('poe2-unique-helmet.txt'));
	assert.deepEqual(skippedStats, ['Require 4(4-2) fewer enemies to be Surrounded']);
	assert.equal(options.length, 4);
});

test('tells flavour text from stats when a unique is copied without details', () => {
	const ring = (...sections: string[][]) =>
		search(
			parseItemText(
				itemText(
					'Rings',
					'Unique',
					['Andvarius', 'Gold Ring'],
					['Item Level: 74'],
					['8% increased Rarity of Items found (implicit)'],
					...sections
				)
			)
		);
	const stats = ['Some future modifier', '-10% to all Elemental Resistances'];
	const flavour = ['It is said that the greatest treasure is the one never found.'];

	for (const sections of [[stats, flavour], [stats, flavour, ['Foil Unique']], [stats]]) {
		const { skippedStats, options } = ring(...sections);
		assert.deepEqual(skippedStats, ['Some future modifier']);
		assert.deepEqual(
			options.map(({ target }) => target.id),
			['implicit.stat_3917489142', 'explicit.stat_2901986750']
		);
	}
});

test('matches stats that the game splits over several lines', () => {
	const { options, skippedStats } = search({
		itemClass: 'Jewels',
		rarity: 'Unique',
		name: 'The Adorned',
		baseType: 'Diamond',
		stats: [
			'10(0-75)% increased Effect of Jewel Socket Passive Skills',
			'containing Corrupted Rare Jewels',
			'19(-30-+30)% reduced Cold Damage'
		]
	});
	assert.deepEqual(skippedStats, []);
	assert.deepEqual(
		options.map(({ label, target }) => [label, target.id]),
		[
			[
				'10% increased Effect of Jewel Socket Passive Skills containing Corrupted Rare Jewels',
				'explicit.stat_3128077011'
			],
			['19% reduced Cold Damage', 'explicit.stat_3291658075']
		]
	);
});

test('uses the implicit trade stat when the detailed copy marks it only in a header', () => {
	const item = parseItemText(
		itemText(
			'Tablet',
			'Unique',
			['Freedom of Faith', 'Ritual Tablet'],
			['Item Level: 81'],
			['{ Implicit Modifier }', 'Adds Ritual Altars to a Map', '5 uses remaining'],
			[
				'{ Unique Modifier }',
				'Favours at Ritual Altars in Area costs 13(10-15)% increased Tribute'
			],
			['When darkness comes, we pray for light.'],
			['Can be used in a personal Map Device to add modifiers to a Map.']
		)
	);
	const { options, skippedStats } = search(item);
	assert.deepEqual(skippedStats, []);
	assert.deepEqual(
		options.map(({ target }) => target.id),
		['implicit.stat_3166002380', 'explicit.stat_1228222525']
	);
});

test('uses the enchant trade stat for corruptions, and the explicit one for other modifier kinds', () => {
	const item = parseItemText(
		itemText(
			'Amulets',
			'Rare',
			['Pandemonium Beads', 'Solar Amulet'],
			['Item Level: 78'],
			['{ Corruption Enhancement — Attribute }', '+6(4-6) to Intelligence'],
			[
				'{ Prefix Modifier "Virile" (Tier: 4) — Life }',
				'+116(100-119) to maximum Life',
				'{ Desecrated Suffix Modifier "of Amanamu" (Tier: 1) — Elemental, Fire, Chaos, Resistance }',
				'+16(13-17)% to Fire and Chaos Resistances',
				'{ Fractured Crafted Suffix Modifier "of the Hunt" (Tier: 1) }',
				'+2 to Level of all Projectile Skills',
				'{ Crafted Suffix Modifier "of the Essence" — Attack }',
				'+3 to Level of all Attack Skills'
			]
		)
	);
	const { options, skippedStats } = search(item, { combineResistances: false });
	assert.deepEqual(skippedStats, []);
	assert.deepEqual(
		options.map(({ target }) => target.id),
		[
			'enchant.stat_328541901',
			'explicit.stat_3299347043',
			'explicit.stat_378817135',
			'explicit.stat_1202301673',
			'explicit.stat_3035140377'
		]
	);
});

test('uses the same trade stats when modifier kinds are marked on the line', () => {
	const { options, skippedStats } = search(
		{
			itemClass: 'Amulets',
			rarity: 'Rare',
			name: 'Pandemonium Beads',
			baseType: 'Solar Amulet',
			stats: [
				'+6 to Intelligence (enchant)',
				'+16% to Fire and Chaos Resistances (desecrated)',
				'+2 to Level of all Projectile Skills (fractured)',
				'+3 to Level of all Attack Skills (crafted)'
			]
		},
		{ combineResistances: false }
	);
	assert.deepEqual(skippedStats, []);
	assert.deepEqual(
		options.map(({ target }) => target.id),
		[
			'enchant.stat_328541901',
			'explicit.stat_378817135',
			'explicit.stat_1202301673',
			'explicit.stat_3035140377'
		]
	);
});

test('searches unidentified uniques by base type', () => {
	const item = { rarity: 'Unique', name: 'Ruby Ring', baseType: 'Ruby Ring', stats: [] };
	const { query } = search(item);
	assert.equal(query?.name, undefined);
	assert.deepEqual(query?.filters.type_filters.filters.rarity, { option: 'unique' });
});

test('returns no query when a rare item has no known stats', () => {
	const { query, skippedStats } = search({ rarity: 'Rare', stats: ['Some brand new modifier'] });
	assert.equal(query, undefined);
	assert.deepEqual(skippedStats, ['Some brand new modifier']);
});
