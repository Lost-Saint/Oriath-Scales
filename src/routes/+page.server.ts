import { getLeagues } from '$lib/server/services/leagues/poe-leagues.api.js';
import { getDefaultLeague } from '$lib/utils/leagues.js';
import type { PageServerLoad } from './$types.js';

export const load: PageServerLoad = async () => {
	const leagues = await getLeagues();
	return { leagues, defaultLeague: getDefaultLeague(leagues) };
};
