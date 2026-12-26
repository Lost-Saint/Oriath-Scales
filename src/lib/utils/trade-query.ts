import { ITEM_CLASS_MAP } from '#lib/constants/item-class-map.js';
import type { ParsedItem, SearchQuery, StatFilter } from '#lib/types/trade-query.types.js';
import { buildStatFilter } from '#lib/utils/stat-utils.js';

type TradeQueryResult = {
	/** Null when nothing about the item can be searched. */
	query: SearchQuery | null;
	/** Modifier lines that have no matching trade stat. */
	skippedStats: string[];
};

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
		filters: StatFilter[]
	): SearchQuery => ({
		query: {
			status: { option: 'online' },
			...identity,
			stats: [
				{ type: 'and', filters: filters.map((f) => ({ ...f, disabled: false })), disabled: false }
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
		if (filter) filters.push(filter);
		else skippedStats.push(stat);
	}

	// Normal items rarely have stats, so what they're worth comes from their base type
	if (item.rarity === 'Normal' && item.baseType) {
		typeFilters.rarity = { option: 'normal' };
		const type = item.baseType.replace(/^Superior /, '');
		return { query: createQuery({ type }, filters), skippedStats };
	}

	return { query: filters.length > 0 ? createQuery({}, filters) : null, skippedStats };
}
