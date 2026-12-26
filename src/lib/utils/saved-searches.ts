import type { Seller } from '#lib/utils/trade-query.js';

/** Everything the user can change about a search. */
export type SearchSettings = {
	seller: Seller;
	rollTolerance: number;
	combineResistances: boolean;
	includeItemLevel: boolean;
	ticked: string[];
	minimums: Record<string, number | null>;
};

export type SavedSearch = {
	id: string;
	name: string;
	itemText: string;
	settings: SearchSettings;
};

export const DEFAULT_SETTINGS: SearchSettings = {
	seller: 'available',
	rollTolerance: 10,
	combineResistances: true,
	includeItemLevel: false,
	ticked: [],
	minimums: {}
};

export const ROLL_TOLERANCES = [
	{ percent: 0, label: 'Same or better' },
	{ percent: 10, label: 'Up to 10% worse' },
	{ percent: 20, label: 'Up to 20% worse' }
];

export const MAX_SAVED_SEARCHES = 30;
const STORAGE_KEY = 'saved-searches';

export const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const isSeller = (value: unknown): value is Seller =>
	value === 'available' || value === 'securable' || value === 'online';

/** Reads stored settings, using the default for anything missing or invalid. */
export function parseSettings(value: unknown): SearchSettings {
	const stored = isObject(value) ? value : {};
	const minimums = isObject(stored.minimums) ? Object.entries(stored.minimums) : [];
	const flag = (key: 'combineResistances' | 'includeItemLevel') => {
		const setting = stored[key];
		return typeof setting === 'boolean' ? setting : DEFAULT_SETTINGS[key];
	};

	return {
		seller: isSeller(stored.seller) ? stored.seller : DEFAULT_SETTINGS.seller,
		rollTolerance:
			ROLL_TOLERANCES.find(({ percent }) => percent === stored.rollTolerance)?.percent ??
			DEFAULT_SETTINGS.rollTolerance,
		combineResistances: flag('combineResistances'),
		includeItemLevel: flag('includeItemLevel'),
		ticked: Array.isArray(stored.ticked)
			? stored.ticked.filter((key): key is string => typeof key === 'string')
			: [],
		minimums: Object.fromEntries(
			minimums.filter(
				(entry): entry is [string, number | null] => entry[1] === null || Number.isFinite(entry[1])
			)
		)
	};
}

export function parseSavedSearches(json: string | null): SavedSearch[] {
	let stored: unknown;
	try {
		stored = JSON.parse(json ?? '[]');
	} catch {
		return [];
	}
	if (!Array.isArray(stored)) return [];

	return stored
		.filter(isObject)
		.flatMap(({ id, name, itemText, settings }) =>
			typeof id === 'string' && typeof name === 'string' && typeof itemText === 'string'
				? [{ id, name, itemText, settings: parseSettings(settings) }]
				: []
		);
}

export function loadSavedSearches(): SavedSearch[] {
	try {
		return parseSavedSearches(localStorage.getItem(STORAGE_KEY));
	} catch {
		return []; // Storage can be blocked by the browser
	}
}

/** Returns false when the browser refuses to store them. */
export function storeSavedSearches(searches: SavedSearch[]): boolean {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(searches));
		return true;
	} catch {
		return false;
	}
}
