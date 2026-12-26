import { ITEM_CLASS_MAP } from '#lib/constants/item-class-map.js';
import type { ParsedItem, SearchQuery, StatFilter } from '#lib/types/trade-query.types.js';
import { buildStatFilter } from '#lib/utils/stat-utils.js';

type TradeQueryResult = {
	/** Null when nothing about the item can be searched. */
	query: SearchQuery | null;
	/** Modifier lines that have no matching trade stat. */
	skippedStats: string[];
};

/** Requires about two thirds of the stats, since almost no other rare has all of the same ones. */
function requiredMatches(statCount: number): number {
	return Math.ceil((statCount * 2) / 3);
}

export function buildTradeQuery(
	item: ParsedItem,
	{ includeItemLevel }: { includeItemLevel: boolean }
): TradeQueryResult {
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
		return { query: createQuery({ name: item.name, type: item.baseType }, []), skippedStats: [] };
	}

	const filters: StatFilter[] = [];
	const skippedStats: string[] = [];
	for (const stat of item.stats) {
		const filter = buildStatFilter(stat);
		if (!filter) skippedStats.push(stat);
		// Buyers can socket their own runes, so they don't make an item similar
		else if (!filter.id.startsWith('rune.')) filters.push(filter);
	}

	// Normal items rarely have stats, so what they're worth comes from their base type
	if (item.rarity === 'Normal' && item.baseType) {
		typeFilters.rarity = { option: 'normal' };
		const type = item.baseType.replace(/^Superior /, '');
		return { query: createQuery({ type }, filters), skippedStats };
	}

	return {
		query: filters.length > 0 ? createQuery({}, filters, requiredMatches(filters.length)) : null,
		skippedStats
	};
}
