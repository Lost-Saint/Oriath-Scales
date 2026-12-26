import type { ParsedItem } from '#lib/types/trade-query.types.js';

export type ItemProperty = {
	label: string;
	value: number;
	/** Filter group and id on the trade site. */
	group: 'equipment_filters' | 'map_filters';
	id: string;
};

/** Trade filters by the property's name on the item, in lower case. */
const TRADE_FILTERS: Record<string, Pick<ItemProperty, 'group' | 'id'>> = {
	armour: { group: 'equipment_filters', id: 'ar' },
	'evasion rating': { group: 'equipment_filters', id: 'ev' },
	'energy shield': { group: 'equipment_filters', id: 'es' },
	'runic ward': { group: 'equipment_filters', id: 'ward' },
	'block chance': { group: 'equipment_filters', id: 'block' },
	spirit: { group: 'equipment_filters', id: 'spirit' },
	'critical hit chance': { group: 'equipment_filters', id: 'crit' },
	'attacks per second': { group: 'equipment_filters', id: 'aps' },
	'pack size': { group: 'map_filters', id: 'map_packsize' },
	'item rarity': { group: 'map_filters', id: 'map_iir' },
	'monster rarity': { group: 'map_filters', id: 'map_rare_monsters' },
	'monster effectiveness': { group: 'map_filters', id: 'map_magic_monsters' },
	'waystone drop chance': { group: 'map_filters', id: 'map_bonus' },
	'revives available': { group: 'map_filters', id: 'map_revives' }
};

/** Average hit of a damage line. Elemental lines can hold several ranges, one per element. */
function averageDamage(text = ''): number {
	return [...text.matchAll(/([\d.]+)-([\d.]+)/g)].reduce(
		(total, [, low, high]) => total + (Number(low) + Number(high)) / 2,
		0
	);
}

function getWeaponDps(properties: ParsedItem['properties'] = {}): ItemProperty[] {
	const attacksPerSecond = parseFloat(properties['Attacks per Second'] ?? '');
	if (!attacksPerSecond) return [];

	const dps = (...names: string[]) =>
		attacksPerSecond * names.reduce((sum, name) => sum + averageDamage(properties[name]), 0);
	const physical = dps('Physical Damage');
	const elemental = dps('Elemental Damage', 'Fire Damage', 'Cold Damage', 'Lightning Damage');
	const total = physical + elemental + dps('Chaos Damage');

	const result: ItemProperty[] = [];
	const add = (value: number, name: string, id: string) => {
		const rounded = Math.round(value);
		if (rounded === 0) return;
		result.push({ label: `${rounded} ${name}`, value: rounded, group: 'equipment_filters', id });
	};
	add(total, 'DPS', 'dps');
	if (physical < total) add(physical, 'physical DPS', 'pdps');
	if (elemental < total) add(elemental, 'elemental DPS', 'edps');
	return result;
}

/** Searchable properties from the top of an item, like DPS, armour or a waystone's pack size. */
export function getItemProperties({ properties = {} }: ParsedItem): ItemProperty[] {
	const listed = Object.entries(properties).flatMap(([name, text]) => {
		const filter = TRADE_FILTERS[name.toLowerCase()];
		const value = parseFloat(text);
		return filter && value ? [{ ...filter, value, label: `${name}: ${text}` }] : [];
	});
	return [...getWeaponDps(properties), ...listed];
}
