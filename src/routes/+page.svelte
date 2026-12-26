<script lang="ts">
	import ItemChecker from '#lib/components/ItemChecker.svelte';
	import LeagueSelector from '#lib/components/LeagueSelector.svelte';

	let { data } = $props();
	let selectedLeague = $derived(data.defaultLeague);

	function handleLeagueChange(league: string) {
		// A shared link can name a league that has ended
		if (data.leagues.includes(league)) selectedLeague = league;
	}
</script>

<div class="intro">
	<div>
		<h1>Price check an item</h1>
		<p>Paste an item from Path of Exile 2 to find similar ones on the official trade site.</p>
	</div>
	<LeagueSelector leagues={data.leagues} {selectedLeague} onLeagueChange={handleLeagueChange} />
</div>

<ItemChecker league={selectedLeague} onLeagueChange={handleLeagueChange} />

<style>
	.intro {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: 1.25rem 2rem;
		margin-bottom: 1.5rem;
	}

	p {
		margin-top: 0.5rem;
		color: var(--text-secondary);
	}

	/* Leaves more of the first screen for the stats */
	@media (max-width: 640px) {
		.intro:has(+ :global(.item-checker:not(.blank))) p {
			display: none;
		}
	}
</style>
