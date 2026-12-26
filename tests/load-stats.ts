import { readFile } from 'node:fs/promises';
import { fetchStats } from '../src/lib/utils/stat-utils.js';

/** Loads the built-in stats snapshot into the stat matcher. */
export async function loadStatsFixture() {
	const cache = JSON.parse(
		await readFile(new URL('../src/lib/server/cache/stats.json', import.meta.url), 'utf8')
	) as { data: unknown };
	const originalFetch = globalThis.fetch;
	globalThis.fetch = async () => new Response(JSON.stringify(cache.data));

	try {
		await fetchStats();
	} finally {
		globalThis.fetch = originalFetch;
	}
}
