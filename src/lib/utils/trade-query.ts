import { ITEM_CLASS_MAP } from '#lib/constants/item-class-map.js';
import type { ParsedItem, SearchQuery, StatFilter } from '#lib/types/trade-query.types.js';
import { getItemProperties, type ItemProperty } from '#lib/utils/item-properties.js';
import { matchStat, type StatMatch } from '#lib/utils/stat-utils.js';

/** The trade site's seller filters: instant buyout and in person, only buyout, or only in person. */
export type Seller = 'available' | 'securable' | 'online';

export type SearchOption = {
	key: string;
	label: string;
	/** Lowest accepted value, or null when the stat has no number. */
	min: number | null;
	/** How the option is used while nothing is ticked. */
	auto: 'required' | 'most' | 'unused';
	target:
		| { kind: 'stat'; id: string; inverted: boolean }
		| { kind: 'property'; group: ItemProperty['group']; id: string };
};

export type ItemSearch = {
	name?: string;
	type?: string;
	rarity?: 'normal' | 'unique';
	options: SearchOption[];
	/** Modifier lines that have no matching trade stat. */
	skippedStats: string[];
};

type ItemSearchSettings = {
	/** How much worse than the item's own rolls a listing may be, in percent. */
	rollTolerance: number;
	/** Search fire, cold and lightning resistance as one total. */
	combineResistances: boolean;
};

type TradeQuerySettings = {
	seller: Seller;
	includeItemLevel: boolean;
	/** Keys of the options a listing must have. The other options are then ignored. */
	ticked?: readonly string[];
	/** Minimums edited by the user, by option key. */
	minimums?: Readonly<Record<string, number | null>>;
};

/** Items whose price depends on their base type, which magic items hide inside their name. */
const BASE_TYPE_BY_CLASS: Record<string, RegExp> = {
	Waystones: /Waystone \(Tier \d+\)/,
	Tablet: /\S+ Tablet/,
	Tablets: /\S+ Tablet/,
	Charms: /\S+ Charm/,
	Relics: /\S+ Relic/
};

const TOTAL_ELEMENTAL_RESISTANCE = 'pseudo.pseudo_total_elemental_resistance';

/** These are already part of a weapon's DPS. */
const WEAPON_DAMAGE_STAT =
	/^(# to # (physical|fire|cold|lightning|chaos) damage|#% increased (physical damage|attack speed))$/;

const MAX_STAT_LINES = 4;

/** Requires about two thirds of the stats, since almost no other rare has all of the same ones. */
export function getRequiredMatches(statCount: number): number {
	return Math.ceil((statCount * 2) / 3);
}

function lowerRoll(value: number, tolerance: number): number {
	// Rounding first hides floating point errors, e.g. 27.000000000000004
	const lowered = Number((value - (Math.abs(value) * tolerance) / 100).toFixed(4));
	return Number.isInteger(value) ? Math.ceil(lowered) : Number(lowered.toFixed(2));
}

/** How many elemental resistances a stat raises, or 0 if it's another kind of stat. */
function countElementalResistances({ normalizedText }: StatMatch): number {
	if (normalizedText === '#% to all elemental resistances') return 3;
	const match = normalizedText.match(
		/^#% to (?:fire|cold|lightning)( and (?:fire|cold|lightning))? resistances?$/
	);
	if (!match) return 0;
	return match[1] ? 2 : 1;
}

/** Finds the stat of each line, or returns the line itself when no stat matches. */
function matchLines(lines: string[], category?: string): (StatMatch | string)[] {
	const results: (StatMatch | string)[] = [];
	for (let start = 0; start < lines.length;) {
		// The game splits long stats over several lines, and the first one can be a stat by itself
		let length = Math.min(MAX_STAT_LINES, lines.length - start);
		let match: StatMatch | null = null;
		for (; length > 0; length--) {
			const text = lines.slice(start, start + length).join(' ');
			match = matchStat(text.replace(/ \(implicit\)(?=.* \(implicit\)$)/g, ''), category);
			if (match) break;
		}
		results.push(match ?? lines[start]!);
		start += Math.max(length, 1);
	}
	return results;
}

/** Adds up lines with the same stat, as the game does when it shows an item without details. */
function combineSameStats(matches: StatMatch[]): StatMatch[] {
	const combined: StatMatch[] = [];
	for (const match of matches) {
		const index = combined.findIndex(
			({ id, normalizedText }) => id === match.id && normalizedText === match.normalizedText
		);
		const same = combined[index];
		const isSingleNumber = match.normalizedText.split('#').length === 2;
		if (!same || same.value === null || match.value === null || !isSingleNumber) {
			combined.push(match);
			continue;
		}
		const value = Number((same.value + match.value).toFixed(2));
		combined[index] = {
			...same,
			value,
			text: same.text.replace(/\d+(?:\.\d+)?/, `${Math.abs(value)}`)
		};
	}
	return combined;
}

/** Buyers can add runes and anointments themselves, so they don't make an item similar. */
function isAddedByBuyers({ id, normalizedText }: StatMatch): boolean {
	return (
		id.startsWith('rune.') || (id.startsWith('enchant.') && /^allocates /.test(normalizedText))
	);
}

function getIdentity(item: ParsedItem): Pick<ItemSearch, 'name' | 'type' | 'rarity'> {
	const { rarity, name, baseType } = item;
	if (!baseType) return {};

	if (rarity === 'Unique') {
		// Unidentified uniques only show their base type
		return name && name !== baseType
			? { name, type: baseType }
			: { type: baseType, rarity: 'unique' };
	}

	const typePattern = item.itemClass ? BASE_TYPE_BY_CLASS[item.itemClass] : undefined;
	const type = typePattern?.exec(baseType)?.[0] ?? baseType.replace(/^Superior /, '');
	if (rarity === 'Normal') return { type, rarity: 'normal' };
	return typePattern ? { type } : {};
}

/** Works out everything about an item that the trade site can search for. */
export function createItemSearch(
	item: ParsedItem,
	{ rollTolerance, combineResistances }: ItemSearchSettings
): ItemSearch {
	const category = item.itemClass ? ITEM_CLASS_MAP[item.itemClass] : undefined;
	const identity = getIdentity(item);
	const isUnique = item.rarity === 'Unique';
	const options: SearchOption[] = [];
	const skippedStats: string[] = [];
	const addOption = (option: Omit<SearchOption, 'key'>) => {
		const copies = options.filter(({ label }) => label === option.label).length;
		options.push({ ...option, key: copies ? `${option.label} (${copies + 1})` : option.label });
	};

	const properties = getItemProperties(item);
	const hasDps = properties.some((property) => property.id === 'dps');
	for (const { label, value, group, id } of properties) {
		addOption({
			label,
			min: lowerRoll(value, rollTolerance),
			auto: id === 'dps' && !isUnique ? 'required' : 'unused',
			target: { kind: 'property', group, id }
		});
	}

	const matches: StatMatch[] = [];
	const { stats, closingLines = [] } = item;
	const closing = matchLines(closingLines, category);
	// Flavour text matches nothing, while the stats of a unique without any do
	const isFlavourText = closing.every((result) => typeof result === 'string');
	for (const result of [...matchLines(stats, category), ...(isFlavourText ? [] : closing)]) {
		if (typeof result === 'string') skippedStats.push(result);
		else if (!isAddedByBuyers(result)) matches.push(result);
	}

	const totalResistance =
		combineResistances && !isUnique
			? matches.reduce(
					(total, match) => total + (match.value ?? 0) * countElementalResistances(match),
					0
				)
			: 0;
	let hasTotalResistance = false;

	for (const match of combineSameStats(matches)) {
		if (totalResistance > 0 && countElementalResistances(match) > 0) {
			if (hasTotalResistance) continue;
			hasTotalResistance = true;
			addOption({
				label: `+${totalResistance}% total Elemental Resistance`,
				min: lowerRoll(totalResistance, rollTolerance),
				auto: 'most',
				target: { kind: 'stat', id: TOTAL_ELEMENTAL_RESISTANCE, inverted: false }
			});
			continue;
		}

		let auto: SearchOption['auto'] = 'most';
		if (identity.rarity === 'normal') auto = 'required';
		else if (isUnique || category === 'map.waystone') auto = 'unused';
		else if (hasDps && WEAPON_DAMAGE_STAT.test(match.normalizedText)) auto = 'unused';

		addOption({
			label: match.text,
			min: match.value === null ? null : lowerRoll(match.value, rollTolerance),
			auto,
			target: { kind: 'stat', id: match.id, inverted: match.inverted }
		});
	}

	return { ...identity, options, skippedStats };
}

/** Describes what is searched while nothing is ticked, e.g. "312 DPS and any 3 of 4 stats". */
export function describeAutoSearch({ name, type, options }: ItemSearch): string {
	const required = options.filter(({ auto }) => auto === 'required').map(({ label }) => label);
	const most = options.filter(({ auto }) => auto === 'most');
	const mostCount = most.length;
	const needed = getRequiredMatches(mostCount);
	const parts = [name ?? type, ...required].filter((part) => part !== undefined);
	if (most[0] && mostCount === 1) parts.push(most[0].label);
	else if (mostCount === 2 && needed === 2) parts.push('both stats');
	else if (mostCount > 1) {
		parts.push(
			needed === mostCount ? `all ${mostCount} stats` : `any ${needed} of ${mostCount} stats`
		);
	}
	return new Intl.ListFormat('en').format(parts);
}

/** Returns null when nothing about the item can be searched. */
export function buildTradeQuery(
	item: ParsedItem,
	search: ItemSearch,
	{ seller, includeItemLevel, ticked = [], minimums = {} }: TradeQuerySettings
): SearchQuery | null {
	const tickedOptions = search.options.filter(({ key }) => ticked.includes(key));
	const hasTicked = tickedOptions.length > 0;
	const required = hasTicked
		? tickedOptions
		: search.options.filter(({ auto }) => auto === 'required');
	const most = hasTicked ? [] : search.options.filter(({ auto }) => auto === 'most');
	if (!search.type && required.length === 0 && most.length === 0) return null;

	const getMin = ({ key, min }: SearchOption) => (key in minimums ? minimums[key] : min) ?? null;
	const toStatFilters = (options: SearchOption[]) =>
		options.flatMap((option): (StatFilter & { disabled: boolean })[] => {
			if (option.target.kind !== 'stat') return [];
			const { id, inverted } = option.target;
			const min = getMin(option);
			if (min === null) return [{ id, disabled: false }];
			return [{ id, value: inverted ? { max: -min } : { min }, disabled: false }];
		});

	const category = item.itemClass && ITEM_CLASS_MAP[item.itemClass];
	const filters: SearchQuery['query']['filters'] = {
		type_filters: {
			filters: {
				...(category && { category: { option: category } }),
				...(search.rarity && { rarity: { option: search.rarity } }),
				...(includeItemLevel && item.itemLevel && { ilvl: { min: item.itemLevel } })
			},
			disabled: false
		}
	};
	for (const option of required) {
		const min = getMin(option);
		if (option.target.kind !== 'property' || min === null) continue;
		const { group, id } = option.target;
		(filters[group] ??= { filters: {}, disabled: false }).filters[id] = { min };
	}

	const mostFilters = toStatFilters(most);
	const stats: SearchQuery['query']['stats'] = [
		{ type: 'and', filters: toStatFilters(required), disabled: false }
	];
	if (mostFilters.length > 0) {
		stats.push({
			type: 'count',
			value: { min: getRequiredMatches(mostFilters.length) },
			filters: mostFilters,
			disabled: false
		});
	}

	return {
		query: {
			status: { option: seller },
			...(search.name && { name: search.name }),
			...(search.type && { type: search.type }),
			stats,
			filters
		},
		sort: { price: 'asc' }
	};
}
