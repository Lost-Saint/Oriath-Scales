export interface ParsedItem {
	itemClass?: string;
	itemLevel?: number;
	stats: string[];
	/** The last section of a unique: flavour text, or its stats when it has no flavour text. */
	closingLines?: string[];
	rarity?: string;
	name?: string;
	baseType?: string;
	/** Values above the item level, e.g. `Energy Shield` -> `34`, without "(augmented)". */
	properties?: Record<string, string>;
}

export interface StatFilter {
	id: string;
	/** Left out for stats without a number. */
	value?: { min: number } | { max: number };
}

type PropertyFilters = { filters: Record<string, { min: number }>; disabled: boolean };

export interface SearchQuery {
	query: {
		status: { option: string };
		stats: Array<{
			type: 'and' | 'count';
			/** For `count`: how many of the filters have to match. */
			value?: { min: number };
			filters: Array<StatFilter & { disabled: boolean }>;
			disabled: boolean;
		}>;
		name?: string;
		type?: string;
		filters: {
			type_filters: {
				filters: {
					category?: { option: string };
					rarity?: { option: string };
					ilvl?: { min: number };
				};
				disabled: boolean;
			};
			equipment_filters?: PropertyFilters;
			map_filters?: PropertyFilters;
		};
	};
	sort: { price: string };
}
