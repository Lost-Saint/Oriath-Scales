import { isObject, parseSettings, type SearchSettings } from '#lib/utils/saved-searches.js';
import { packForUrl, unpackFromUrl } from '#lib/utils/url-pack.js';

export type SharedSearch = {
	league: string;
	itemText: string;
	settings: SearchSettings;
};

// Browsers don't send the part after "#", so shared items never reach the server
const HASH_START = '#item=';

export const isShareHash = (hash: string): boolean => hash.startsWith(HASH_START);

export async function createShareHash(search: SharedSearch): Promise<string> {
	return HASH_START + (await packForUrl(search));
}

/** Returns null when the link is broken, for example because it was cut off. */
export async function readShareHash(hash: string): Promise<SharedSearch | null> {
	let shared: unknown;
	try {
		shared = await unpackFromUrl(hash.slice(HASH_START.length));
	} catch {
		return null;
	}
	if (!isObject(shared)) return null;
	const { league, itemText, settings } = shared;
	if (typeof league !== 'string' || typeof itemText !== 'string' || !itemText.trim()) return null;
	return { league, itemText, settings: parseSettings(settings) };
}
