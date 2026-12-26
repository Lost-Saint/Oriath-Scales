<script lang="ts">
	import { describeAutoSearch, type ItemSearch } from '#lib/utils/trade-query.js';

	type Props = {
		search: ItemSearch;
		ticked: string[];
		minimums: Record<string, number | null>;
	};

	let { search, ticked = $bindable(), minimums = $bindable() }: Props = $props();

	const tickedCount = $derived(search.options.filter(({ key }) => ticked.includes(key)).length);
	const autoDescription = $derived(describeAutoSearch(search));

	function setMinimum(key: string, value: number | null | undefined) {
		minimums = { ...minimums, [key]: value ?? null };
	}
</script>

<fieldset>
	<legend>Which stats matter?</legend>
	<p class="hint" id="stat-picker-hint" aria-live="polite">
		{#if tickedCount > 0}
			Listings must have {tickedCount === 1
				? 'the ticked stat'
				: `all ${tickedCount} ticked stats`}. The rest are ignored.
		{:else if autoDescription}
			Tick what a listing must have, or leave everything empty to match {autoDescription}.
		{:else}
			Tick what a listing must have.
		{/if}
	</p>

	<div class="options">
		{#each search.options as option (option.key)}
			<div class="option">
				<label>
					<input
						type="checkbox"
						bind:group={ticked}
						value={option.key}
						aria-describedby="stat-picker-hint"
					/>
					{option.label}
				</label>
				{#if option.min !== null}
					<input
						type="number"
						step="any"
						inputmode="decimal"
						placeholder="any"
						aria-label={`Minimum for ${option.label}`}
						bind:value={
							() => (option.key in minimums ? minimums[option.key] : option.min),
							(value) => setMinimum(option.key, value)
						}
					/>
				{/if}
			</div>
		{/each}
	</div>
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0.75rem;
		background-color: var(--ui-element-bg);
		border: 1px solid var(--ui-border);
		border-radius: 0.5rem;
		font-family: var(--font-secondary);
		font-size: var(--font-size-sm);
	}

	legend {
		padding: 0 0.25rem;
		color: var(--text-accent);
		font-weight: var(--fw-medium);
	}

	.hint {
		margin: 0 0 0.5rem;
		color: var(--text-secondary);
	}

	.option {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		border-radius: 0.375rem;
	}

	.option:hover {
		background-color: var(--ui-hover-bg);
	}

	label {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
		min-height: 2.75rem;
		padding: 0.25rem 0.5rem;
		overflow-wrap: anywhere;
		cursor: pointer;
	}

	input[type='checkbox'] {
		flex-shrink: 0;
		width: 1.125rem;
		height: 1.125rem;
		margin: 0;
		accent-color: var(--primary-accent);
		cursor: pointer;
	}

	input[type='number'] {
		width: 5rem;
		padding: 0.375rem 0.5rem;
		border: 1px solid var(--ui-border);
		border-radius: 0.375rem;
		background-color: var(--primary-bg);
		color: var(--text-primary);
		/* iOS zooms the page when focusing inputs below 16px */
		font: 1rem var(--font-secondary);
	}

	input:focus-visible {
		outline: 2px solid var(--primary-accent);
		outline-offset: 2px;
	}
</style>
