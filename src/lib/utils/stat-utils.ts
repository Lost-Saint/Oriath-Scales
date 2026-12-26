import type { StatGroup, StatOption } from '#lib/types/stats.types.js';
import type { StatFilter } from '#lib/types/trade-query.types.js';
import { attempt } from '#lib/utils/attempt.js';

function isStatsApiResponse(data: unknown): data is { result: StatGroup[]; error?: string } {
	return (
		typeof data === 'object' &&
		data !== null &&
		'result' in data &&
		Array.isArray((data as { result: unknown }).result)
	);
}

function isStatGroup(obj: unknown): obj is StatGroup {
	const candidate = obj as Record<string, unknown>;
	return (
		typeof obj === 'object' &&
		obj !== null &&
		'entries' in obj &&
		Array.isArray(candidate.entries) &&
		'label' in obj &&
		typeof candidate.label === 'string'
	);
}

function isStatEntry(
	obj: unknown
): obj is { id: string; text: string; option?: Record<string, unknown> } {
	const candidate = obj as Record<string, unknown>;
	return (
		typeof obj === 'object' &&
		obj !== null &&
		'id' in obj &&
		'text' in obj &&
		typeof candidate.id === 'string' &&
		typeof candidate.text === 'string'
	);
}

interface OptimizedStatsCache {
	allStats: StatOption[];
	statsByNamespace: Map<string, StatSearchConfiguration>;
	fallbackSearch: StatSearchConfiguration;
	timestamp: number;
}

interface StatSearchConfiguration {
	normalizedMap: Map<string, StatOption>;
	/** Looser wording -> stat. Null when several different stats share that wording. */
	variantMap: Map<string, StatOption | null>;
}

const MODIFIER_MARKER_TO_NAMESPACE: Record<string, string> = {
	implicit: 'implicit',
	fractured: 'fractured',
	crafted: 'crafted',
	enchant: 'enchant',
	rune: 'rune',
	augment: 'rune',
	desecrated: 'desecrated'
};

function statNamespace(stat: StatOption): string {
	return stat.id.split('.', 1)[0]?.toLowerCase() || 'unknown';
}

function requestedNamespace(statText: string): string {
	if (/^Grants Skill: Level \d/i.test(statText)) return 'skill';

	const marker = statText.match(
		/\((implicit|fractured|crafted|enchant|rune|augment|desecrated)\)\s*$/i
	)?.[1];

	return marker ? MODIFIER_MARKER_TO_NAMESPACE[marker.toLowerCase()]! : 'explicit';
}

class StatsManager {
	private cache: OptimizedStatsCache | null = null;
	private fetchPromise: Promise<StatOption[]> | null = null;

	private readonly CACHE_TTL = 300000; // 5 minutes

	async fetchStats(): Promise<StatOption[]> {
		if (this.fetchPromise) {
			return this.fetchPromise;
		}

		if (this.cache && this.isCacheValid()) {
			return this.cache.allStats;
		}

		this.fetchPromise = this.doFetchStats();

		try {
			const result = await this.fetchPromise;
			return result;
		} finally {
			this.fetchPromise = null;
		}
	}

	private async doFetchStats(): Promise<StatOption[]> {
		try {
			const response = await this.fetchStatsFromAPI();
			const statsData = await this.parseStatsResponse(response);
			const processedStats = this.processStatsData(statsData);

			this.cache = this.createOptimizedCache(processedStats);
			return this.cache.allStats;
		} catch (error) {
			this.clearCache();
			throw error;
		}
	}

	private async fetchStatsFromAPI(): Promise<Response> {
		const [fetchError, response] = await attempt(fetch('/api/poe/stats'));

		if (fetchError) {
			throw new Error(`Network failed: ${fetchError.message}`);
		}

		if (!response.ok) {
			throw new Error(`Server error: ${response.status}`);
		}

		return response;
	}

	private async parseStatsResponse(
		response: Response
	): Promise<{ result: StatGroup[]; error?: string }> {
		const [jsonError, data] = await attempt(response.json());

		if (jsonError) {
			throw new Error('Bad JSON from server');
		}

		// Type validation instead of assertion
		if (!isStatsApiResponse(data)) {
			throw new Error('Invalid response format from server');
		}

		if (data.error) {
			throw new Error(data.error);
		}

		if (!data.result || data.result.length === 0) {
			throw new Error('No stats data from server');
		}

		return data;
	}

	private processStatsData(data: { result: StatGroup[] }): StatOption[] {
		const allStats: StatOption[] = [];

		for (const group of data.result) {
			if (!isStatGroup(group)) {
				continue;
			}

			for (const entry of group.entries) {
				if (!isStatEntry(entry)) {
					continue;
				}

				const stat: StatOption = {
					id: entry.id,
					text: entry.text,
					type: group.label,
					option: entry.option
				};

				allStats.push(stat);
			}
		}

		if (allStats.length === 0) {
			throw new Error('No valid stats received');
		}

		return allStats;
	}

	private createOptimizedCache(allStats: StatOption[]): OptimizedStatsCache {
		const statsByNamespace = new Map<string, StatOption[]>();
		for (const stat of allStats) {
			const namespace = statNamespace(stat);
			const namespaceStats = statsByNamespace.get(namespace) ?? [];
			namespaceStats.push(stat);
			statsByNamespace.set(namespace, namespaceStats);
		}

		return {
			allStats,
			statsByNamespace: new Map(
				[...statsByNamespace].map(([namespace, stats]) => [
					namespace,
					this.createSearchConfiguration(stats)
				])
			),
			fallbackSearch: this.createSearchConfiguration(allStats),
			timestamp: Date.now()
		};
	}

	private createSearchConfiguration(stats: StatOption[]): StatSearchConfiguration {
		const normalizedMap = new Map<string, StatOption>();
		const variantMap = new Map<string, StatOption | null>();

		for (const stat of stats) {
			const normalized = normalizeStatText(stat.text);
			if (normalized && !normalizedMap.has(normalized)) {
				normalizedMap.set(normalized, stat);

				const variant = toVariantKey(normalized);
				variantMap.set(variant, variantMap.has(variant) ? null : stat);
			}
		}

		return {
			normalizedMap,
			variantMap
		};
	}

	buildStatFilter(statText: string): StatFilter | null {
		if (!this.cache) {
			console.error('Stats cache not ready');
			return null;
		}

		const cleanInput = normalizeStatText(statText);
		if (!cleanInput) {
			return null;
		}

		const namespace = requestedNamespace(statText);
		const searchConfig = this.getSearchConfiguration(namespace);
		const minimum = lowerRoll(extractValue(statText));

		const match = this.findMatch(cleanInput, searchConfig);
		if (match) {
			this.logMatch(cleanInput, match, namespace);
			return { id: match.id, value: { min: minimum } };
		}

		// The trade API lists most stats only as "increased"/"more", so "15% reduced X" has to be
		// searched as "at most -15% increased X".
		const inverse = invertStatText(cleanInput);
		const inverseMatch = inverse ? this.findMatch(inverse, searchConfig) : null;
		if (inverseMatch) {
			this.logMatch(cleanInput, inverseMatch, namespace);
			return { id: inverseMatch.id, value: { max: -minimum } };
		}

		this.logNoMatch(cleanInput, namespace, searchConfig.normalizedMap.size);
		return null;
	}

	private findMatch(cleanInput: string, config: StatSearchConfiguration): StatOption | null {
		return (
			config.normalizedMap.get(cleanInput) ??
			config.variantMap.get(toVariantKey(cleanInput)) ??
			null
		);
	}

	private getSearchConfiguration(namespace: string): StatSearchConfiguration {
		if (!this.cache) {
			throw new Error('Cache not available');
		}

		return this.cache.statsByNamespace.get(namespace) ?? this.cache.fallbackSearch;
	}

	private isCacheValid(): boolean {
		return this.cache !== null && Date.now() - this.cache.timestamp < this.CACHE_TTL;
	}

	private clearCache(): void {
		this.cache = null;
	}

	// Logging methods
	private logMatch(input: string, match: StatOption, namespace: string): void {
		if (process.env.NODE_ENV === 'development') {
			console.debug('Match found', {
				input: this.sanitizeForLogging(input),
				match: this.sanitizeForLogging(match.text),
				id: match.id,
				type: match.type,
				namespace
			});
		}
	}

	private logNoMatch(input: string, namespace: string, statsSearched: number): void {
		if (process.env.NODE_ENV === 'development') {
			console.debug('No match found:', {
				input: this.sanitizeForLogging(input),
				namespace,
				statsSearched
			});
		}
	}

	private sanitizeForLogging(text: string): string {
		return text.replace(/[<>]/g, '');
	}
}

const statsManager = new StatsManager();

// Public API exports
export const fetchStats = (): Promise<StatOption[]> => statsManager.fetchStats();
/** Builds the trade API filter for an item's modifier line, or null if the stat isn't searchable. */
export const buildStatFilter = (statText: string): StatFilter | null =>
	statsManager.buildStatFilter(statText);

export function normalizeStatText(text: string): string {
	if (!text || typeof text !== 'string') {
		return '';
	}

	return text
		.toLowerCase()
		.replace(
			/([+-]?\d+(?:\.\d+)?)\s*\(\s*[+-]?\d+(?:\.\d+)?(?:\s*-\s*[+-]?\d+(?:\.\d+)?)?\s*\)/g,
			'$1'
		) // Remove advanced-copy roll ranges, e.g. 104(100-119)
		.replace(/\s*\((?:implicit|fractured|crafted|enchant|rune|augment|desecrated)\)\s*$/i, '')
		.replace(/\+(?=\d)/g, '') // Remove plus signs before numbers
		.replace(/\[|\]/g, '') // Remove brackets
		.replace(/\|.*?(?=\s|$)/g, '') // Remove pipe sections
		.replace(/[+-]?\d+\.?\d*/g, '#') // Replace numbers with placeholder
		.replace(/\s+/g, ' ') // Normalize whitespace
		.replace(/^adds /, '') // Remove common prefixes
		.replace(/^gain /, '')
		.replace(/^you /, '')
		.trim();
}

/** Ignores singular/plural and "an additional" vs "# additional" differences. */
function toVariantKey(normalized: string): string {
	return normalized
		.replace(/\ban? additional\b/g, '# additional')
		.replace(/\b([a-z]{3,})s\b/g, '$1');
}

function invertStatText(normalized: string): string | null {
	if (/\breduced\b/.test(normalized)) return normalized.replace(/\breduced\b/, 'increased');
	if (/\bless\b/.test(normalized)) return normalized.replace(/\bless\b/, 'more');
	return null;
}

/** Allows rolls up to 10% worse, so searches find similar items and not only better ones. */
function lowerRoll(value: number): number {
	const lowered = value - Math.abs(value) / 10;
	return Number.isInteger(value) ? Math.ceil(lowered) : Number(lowered.toFixed(2));
}

function extractValue(statText: string): number {
	const match = statText.match(/[+-]?\d+\.?\d*/);
	if (match) return parseFloat(match[0]);
	return /\ban? additional\b/i.test(statText) ? 1 : 0;
}
