<script lang="ts">
	type Props = {
		leagues: readonly string[];
		selectedLeague: string;
		onLeagueChange: (league: string) => void;
	};

	let { leagues, selectedLeague, onLeagueChange }: Props = $props();

	function handleChange(event: Event) {
		const target = event.currentTarget;
		if (target instanceof HTMLSelectElement) {
			onLeagueChange(target.value);
		}
	}
</script>

<label>
	<span>League</span>
	<select value={selectedLeague} onchange={handleChange}>
		{#each leagues as league (league)}
			<option value={league}>{league}</option>
		{/each}
	</select>
</label>

<style>
	label {
		display: grid;
		gap: 0.375rem;
		width: min(100%, 18rem);
	}

	span {
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	@media (max-width: 640px) {
		label {
			grid-template-columns: auto 1fr;
			align-items: center;
			gap: 0.75rem;
			width: 100%;
		}
	}
</style>
