const PERMANENT_LEAGUES = ['Standard', 'Hardcore'];

/** Used only when the league list has never been fetched successfully. */
export const FALLBACK_LEAGUES: readonly string[] = PERMANENT_LEAGUES;

/** Extracts PoE 2 league ids from the trade API's `/data/leagues` response. */
export function parseLeagues(body: unknown): string[] {
	const result = (body as { result?: unknown } | null)?.result;
	if (!Array.isArray(result)) {
		throw new Error('Invalid leagues response: missing "result" array');
	}

	const ids = result
		.filter((league) => league?.realm === 'poe2' && typeof league.id === 'string' && league.id)
		.map((league) => league.id as string);
	if (ids.length === 0) {
		throw new Error('Invalid leagues response: no PoE 2 leagues');
	}

	return [...new Set(ids)];
}

/** Picks the first softcore challenge league, or Standard between leagues. */
export function getDefaultLeague(leagues: readonly string[]): string {
	const current = leagues.find(
		(league) => !PERMANENT_LEAGUES.includes(league) && !/^(HC|Hardcore)\b/i.test(league)
	);
	return current ?? 'Standard';
}
