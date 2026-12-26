export interface ParsedItem {
	itemClass?: string;
	itemLevel?: number;
	stats: string[];
	rarity?: string;
	name?: string;
	baseType?: string;
}

export interface StatFilter {
	id: string;
	value: { min: number } | { max: number };
}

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
		};
	};
	sort: { price: string };
}
