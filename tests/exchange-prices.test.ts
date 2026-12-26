import assert from 'node:assert/strict';
import test from 'node:test';
import {
	calculatePrices,
	formatChange,
	formatPayment,
	parseStackSize
} from '../src/lib/utils/exchange-prices.js';

const DIVINE = 'Metadata/Items/Currency/CurrencyModValues';
const CHAOS = 'Metadata/Items/Currency/CurrencyRerollRare';
const EXALTED = 'Metadata/Items/Currency/CurrencyAddModToRare';
const WISDOM = 'Metadata/Items/Currency/CurrencyIdentification';
const NAMES = {
	[DIVINE]: 'Divine Orb',
	[CHAOS]: 'Chaos Orb',
	[EXALTED]: 'Exalted Orb',
	[WISDOM]: 'Scroll of Wisdom'
};

const hour = (...markets: Record<string, number>[]) => ({
	next_change_id: 1798318800,
	markets: markets.map((volume_traded) => ({
		league: 'Standard',
		market_id: Object.keys(volume_traded).join('|'),
		market_pair: Object.keys(volume_traded),
		volume_traded
	}))
});

test('prices an item in the currency that most of it sold for', () => {
	const today = [
		hour({ [DIVINE]: 14_000, [EXALTED]: 5_320_000 }, { [CHAOS]: 5_000_000, [DIVINE]: 200_000 }),
		hour({ [CHAOS]: 2_500_000, [DIVINE]: 100_000 }, { [EXALTED]: 100, [WISDOM]: 9400 })
	];
	const yesterday = [hour({ [CHAOS]: 2_000_000, [DIVINE]: 100_000 })];
	const prices = calculatePrices(today, yesterday, NAMES).get('Standard');

	assert.deepEqual(prices?.['Divine Orb'], {
		payments: [
			{ amount: 25, currency: 'Chaos Orb' },
			{ amount: 380, currency: 'Exalted Orb' }
		],
		change: 0.25,
		isRough: false
	});
	// Nobody pays a whole orb for one scroll
	assert.equal(formatPayment(prices!['Scroll of Wisdom']!.payments[0]!), '94 for 1 Exalted Orb');
	assert.equal(prices!['Scroll of Wisdom']!.change, null);
});

test('marks a price as rough when very few were sold', () => {
	const prices = calculatePrices([hour({ [WISDOM]: 3, [EXALTED]: 90 })], [], NAMES);
	assert.deepEqual(prices.get('Standard')?.['Scroll of Wisdom'], {
		payments: [{ amount: 30, currency: 'Exalted Orb' }],
		change: null,
		isRough: true
	});
});

test('rejects a response without markets, so the last prices are kept', () => {
	assert.throws(() => calculatePrices([{ error: 'down' }], [], NAMES));
});

test('writes prices and changes the way players say them', () => {
	assert.equal(formatPayment({ amount: 1, currency: 'Divine Orb' }), '1 Divine Orb');
	assert.equal(formatPayment({ amount: 2107.8, currency: 'Divine Orb' }), '2,110 Divine Orbs');
	assert.equal(formatPayment({ amount: 0.5, currency: 'Chaos Orb' }, 7), '3.5 Chaos Orbs');
	assert.equal(formatChange(0.124), 'Up 12% since yesterday');
	assert.equal(formatChange(-0.3), 'Down 30% since yesterday');
	assert.equal(formatChange(-0.02), 'About the same as yesterday');
});

test('reads the stack size', () => {
	assert.equal(parseStackSize('Divine Orb\n--------\nStack Size: 1,234/10\n--------'), 1234);
	assert.equal(parseStackSize('Rarity: Gem\nUhtred’s Exodus'), 1);
});
