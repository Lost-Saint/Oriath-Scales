import { ITEM_CLASS_MAP } from '#lib/constants/item-class-map.js';
import type { ParsedItem, SearchQuery, StatFilter } from '#lib/types/trade-query.types.js';
import { buildStatFilter } from '#lib/utils/stat-utils.js';

export type SearchableStat = {
	/** The modifier line as it appears on the item. */
	text: string;
	filter: StatFilter;
};

type MatchedStats = {
	stats: SearchableStat[];
	/** Modifier lines that have no matching trade stat. */
	skippedStats: string[];
};

type TradeQueryOptions = {
	includeItemLevel: boolean;
	/** Stats a listing must have, ignoring the others. When empty, most of the stats must match. */
	requiredStats?: readonly SearchableStat[];
};

/** Requires about two thirds of the stats, since almost no other rare has all of the same ones. */
export function getRequiredMatches(statCount: number): number {
	return Math.ceil((statCount * 2) / 3);
}

/** Whether an item is searched by its stats, and not by its name or base type. */
export function isSearchedByStats(item: ParsedItem): boolean {
	return !(item.baseType && (item.rarity === 'Unique' || item.rarity === 'Normal'));
}

export function matchStats(item: ParsedItem): MatchedStats {
	const stats: SearchableStat[] = [];
	const skippedStats: string[] = [];
	if (item.rarity === 'Unique' && item.baseType) return { stats, skippedStats };

	for (const text of item.stats) {
		const filter = buildStatFilter(text);
		if (!filter) skippedStats.push(text);
		// Buyers can socket their own runes, so they don't make an item similar
		else if (!filter.id.startsWith('rune.')) stats.push({ text, filter });
	}
	return { stats, skippedStats };
}

/** Returns null when nothing about the item can be searched. */
export function buildTradeQuery(
	item: ParsedItem,
	{ stats }: MatchedStats,
	{ includeItemLevel, requiredStats = [] }: TradeQueryOptions
): SearchQuery | null {
	const category = item.itemClass && ITEM_CLASS_MAP[item.itemClass];
	const typeFilters: SearchQuery['query']['filters']['type_filters']['filters'] = {
		...(category && { category: { option: category } }),
		...(includeItemLevel && item.itemLevel && { ilvl: { min: item.itemLevel } })
	};
	const createQuery = (
		identity: { name?: string; type?: string },
		filters: StatFilter[],
		minMatches = filters.length
	): SearchQuery => ({
		query: {
			status: { option: 'online' },
			...identity,
			stats: [
				{
					...(minMatches < filters.length
						? { type: 'count', value: { min: minMatches } }
						: { type: 'and' }),
					filters: filters.map((filter) => ({ ...filter, disabled: false })),
					disabled: false
				}
			],
			filters: { type_filters: { filters: typeFilters, disabled: false } }
		},
		sort: { price: 'asc' }
	});

	if (item.rarity === 'Unique' && item.name && item.baseType) {
		return createQuery({ name: item.name, type: item.baseType }, []);
	}

	const filters = stats.map((stat) => stat.filter);

	// Normal items rarely have stats, so what they're worth comes from their base type
	if (item.rarity === 'Normal' && item.baseType) {
		typeFilters.rarity = { option: 'normal' };
		return createQuery({ type: item.baseType.replace(/^Superior /, '') }, filters);
	}

	if (requiredStats.length > 0) {
		return createQuery(
			{},
			requiredStats.map((stat) => stat.filter)
		);
	}

	return filters.length > 0 ? createQuery({}, filters, getRequiredMatches(filters.length)) : null;
}
