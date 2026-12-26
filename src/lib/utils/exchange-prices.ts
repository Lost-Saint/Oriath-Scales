import { isObject } from '#lib/utils/saved-searches.js';

/** What players paid for one item, in one currency. */
type Payment = { amount: number; currency: string };

export type ItemPrice = {
	/** The currency that most of the item sold for comes first. */
	payments: Payment[];
	/** Share gained or lost since yesterday, or null when too few sold to tell. */
	change: number | null;
	isRough: boolean;
};

const CURRENCIES: Record<string, string> = {
	'Metadata/Items/Currency/CurrencyModValues': 'Divine Orb',
	'Metadata/Items/Currency/CurrencyRerollRare': 'Chaos Orb',
	'Metadata/Items/Currency/CurrencyAddModToRare': 'Exalted Orb'
};

/** Below this, one odd trade can move the price a lot. */
const FEW_SOLD = 50;
/** Below this, prices swing between hours as much as they do between days. */
const ENOUGH_FOR_CHANGE = 500;

type Sales = { sold: number; paid: number };
/** League -> item id -> currency id -> sales. */
type SalesByLeague = Map<string, Map<string, Map<string, Sales>>>;

function getOrCreate<K, V>(map: Map<K, V>, key: K, create: () => V): V {
	let value = map.get(key);
	if (value === undefined) map.set(key, (value = create()));
	return value;
}

function addUpSales(hours: unknown[]): SalesByLeague {
	const leagues: SalesByLeague = new Map();
	for (const hour of hours) {
		if (!isObject(hour) || !Array.isArray(hour.markets)) {
			throw new Error('Unexpected currency exchange response');
		}
		for (const market of hour.markets) {
			if (!isObject(market) || !isObject(market.volume_traded)) continue;
			const { league, volume_traded: volumes } = market;
			const [first, second] = Object.entries(volumes);
			if (typeof league !== 'string' || !first || !second) continue;

			for (const [[item, sold], [currency, paid]] of [
				[first, second],
				[second, first]
			] as const) {
				if (!(currency in CURRENCIES) || typeof sold !== 'number' || typeof paid !== 'number') {
					continue;
				}
				const items = getOrCreate(leagues, league, () => new Map());
				const currencies = getOrCreate(items, item, () => new Map());
				const sales = getOrCreate(currencies, currency, () => ({ sold: 0, paid: 0 }));
				sales.sold += sold;
				sales.paid += paid;
			}
		}
	}
	return leagues;
}

/** Keeps the download small. */
const round = (value: number) => Number(value.toPrecision(4));

/**
 * Prices every item in the currencies it really sold for. Converting them all to one currency gives
 * a wrong price, because hardly anyone trades some of the pairs.
 */
export function calculatePrices(
	today: unknown[],
	yesterday: unknown[],
	itemNames: Record<string, string>
): Map<string, Record<string, ItemPrice>> {
	const earlierSales = addUpSales(yesterday);
	const prices = new Map<string, Record<string, ItemPrice>>();

	for (const [league, items] of addUpSales(today)) {
		const leaguePrices: Record<string, ItemPrice> = {};
		for (const [item, currencies] of items) {
			const name = itemNames[item];
			const byMostSold = [...currencies]
				.filter(([, { sold, paid }]) => sold > 0 && paid > 0)
				.map(([id, { sold, paid }]) => ({ id, sold, amount: paid / sold }))
				.sort((a, b) => b.sold - a.sold);
			// "5 Exalted Orbs" is easier to read than "0.01 Divine Orbs"
			const main = byMostSold.find(({ amount }) => amount >= 1) ?? byMostSold[0];
			if (!name || !main) continue;

			const others = byMostSold.filter(
				(payment) => payment !== main && payment.amount >= 1 && payment.sold >= FEW_SOLD
			);
			const earlier = earlierSales.get(league)?.get(item)?.get(main.id);
			const canCompare =
				earlier && Math.min(main.sold, earlier.sold) >= ENOUGH_FOR_CHANGE && earlier.paid > 0;
			leaguePrices[name] = {
				payments: [main, ...others].map(({ id, amount }) => ({
					amount: round(amount),
					currency: CURRENCIES[id]!
				})),
				change: canCompare ? round(main.amount / (earlier.paid / earlier.sold) - 1) : null,
				isRough: main.sold < FEW_SOLD
			};
		}
		prices.set(league, leaguePrices);
	}
	return prices;
}

function isItemPrice(value: unknown): value is ItemPrice {
	return (
		isObject(value) &&
		Array.isArray(value.payments) &&
		value.payments.length > 0 &&
		value.payments.every(
			(payment) =>
				isObject(payment) &&
				typeof payment.amount === 'number' &&
				typeof payment.currency === 'string'
		) &&
		(value.change === null || typeof value.change === 'number') &&
		typeof value.isRough === 'boolean'
	);
}

/** Loads the prices of a league by item name. The browser keeps them, so later calls are instant. */
export async function fetchPrices(league: string): Promise<Map<string, ItemPrice>> {
	const response = await fetch(`/api/poe/prices?${new URLSearchParams({ league })}`);
	if (!response.ok) throw new Error(`Server error: ${response.status}`);
	const prices: unknown = await response.json();
	if (!isObject(prices)) throw new Error('Unexpected prices from server');
	return new Map(
		Object.entries(prices).filter((entry): entry is [string, ItemPrice] => isItemPrice(entry[1]))
	);
}

const numberFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });

/** Writes the price of a number of items, e.g. "25.2 Chaos Orbs" or "94 for 1 Exalted Orb". */
export function formatPayment({ amount, currency }: Payment, count = 1): string {
	const total = amount * count;
	if (total < 1) return `${numberFormat.format(count / total)} for 1 ${currency}`;
	const text = numberFormat.format(total);
	return `${text} ${currency}${text === '1' ? '' : 's'}`;
}

export function formatChange(change: number): string {
	const percent = Math.round(Math.abs(change) * 100);
	if (percent < 5) return 'About the same as yesterday';
	return `${change > 0 ? 'Up' : 'Down'} ${percent}% since yesterday`;
}

/** Reads how many items are in a copied stack, e.g. 3 from "Stack Size: 3/10". */
export function parseStackSize(itemText: string): number {
	const digits = itemText.match(/^Stack Size: ([\d.,\s]+)\//m)?.[1]?.replace(/\D/g, '');
	return Number(digits) || 1;
}
