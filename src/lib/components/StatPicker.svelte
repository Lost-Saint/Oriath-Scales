<script lang="ts">
	import {
		describeAutoSearch,
		type ItemSearch,
		type SearchOption
	} from '#lib/utils/trade-query.js';

	type Props = {
		search: ItemSearch;
		ticked: string[];
		minimums: Record<string, number | null>;
	};

	let { search, ticked = $bindable(), minimums = $bindable() }: Props = $props();

	const tickedCount = $derived(search.options.filter(({ key }) => ticked.includes(key)).length);
	const autoDescription = $derived(describeAutoSearch(search));
	const hasAutoStats = $derived(search.options.some(({ auto }) => auto !== 'unused'));

	function isIgnored({ key, auto }: SearchOption) {
		return tickedCount > 0 ? !ticked.includes(key) : auto === 'unused';
	}

	function setMinimum(key: string, value: number | null | undefined) {
		minimums = { ...minimums, [key]: value ?? null };
	}
</script>

<fieldset>
	<legend>Which stats matter?</legend>
	<a href="#search-settings">Settings ↓</a>
	<div class="hint" id="stat-picker-hint" aria-live="polite">
		{#if autoDescription}
			<p class={{ replaced: tickedCount > 0 }}>
				Tick the must-haves, or tick nothing to {hasAutoStats ? 'match' : 'find any'}
				{autoDescription}.
			</p>
		{/if}
		{#if tickedCount > 0}
			<p>
				Listings must have {tickedCount === 1
					? 'the ticked stat'
					: tickedCount === 2
						? 'both ticked stats'
						: `all ${tickedCount} ticked stats`}. The rest are ignored.
			</p>
		{:else if !autoDescription}
			<p>Tick what a listing must have.</p>
		{/if}
	</div>

	<div class="options">
		<div class="columns" aria-hidden="true"><span>On your item</span><span>Minimum</span></div>
		{#each search.options as option (option.key)}
			<div class={['option', { ignored: (tickedCount > 0 || hasAutoStats) && isIgnored(option) }]}>
				<label>
					<input
						type="checkbox"
						bind:group={ticked}
						value={option.key}
						aria-describedby="stat-picker-hint"
					/>
					<span>
						{option.label}
						{#if hasAutoStats && option.auto === 'unused'}
							<small>Only if ticked</small>
						{/if}
					</span>
				</label>
				{#if option.min !== null}
					<input
						type="number"
						step="any"
						inputmode="decimal"
						placeholder="any"
						disabled={isIgnored(option)}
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
		position: relative;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		padding: 0;
		font-family: var(--font-primary);
		font-size: var(--fs-lg);
		font-weight: var(--fw-semibold);
		line-height: 1.1;
	}

	/* On phones the pinned Search button can hide that settings follow the list */
	a {
		display: none;
		position: absolute;
		/* Measured from below the legend */
		top: -2.25rem;
		right: -0.75rem;
		padding: 0.75rem;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		text-decoration: none;
	}

	/* Narrower screens have no room beside the legend */
	@media (min-width: 350px) and (max-width: 859px) {
		a {
			display: block;
		}
	}

	/* Both hints share one cell, so ticking a stat doesn't move the rows under the pointer */
	.hint {
		display: grid;
		margin-top: 0.5rem;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	.hint p {
		grid-area: 1 / 1;
		max-width: none;
		margin: 0;
	}

	.replaced {
		visibility: hidden;
	}

	.columns {
		display: flex;
		justify-content: space-between;
		padding: 1rem 0 0.375rem;
		color: var(--text-secondary);
		font-size: var(--fs-xs);
	}

	.option {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		/* Rows reach the edges of the panel */
		margin-inline: -1.25rem;
		padding-inline: 1.25rem;
		border-top: 1px solid var(--ui-border);
	}

	@media (hover: hover) {
		.option:hover {
			background-color: var(--ui-hover-bg);
		}
	}

	.option:has(:checked) {
		background-color: var(--accent-tint);
	}

	.ignored {
		color: var(--text-secondary);
	}

	small {
		display: block;
		font-size: var(--fs-xs);
	}

	label {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
		min-height: 2.875rem;
		padding-block: 0.375rem;
		line-height: 1.35;
		overflow-wrap: anywhere;
		cursor: pointer;
	}

	/* The whole row ticks the stat, apart from a minimum that can be edited */
	label::before {
		content: '';
		position: absolute;
		inset: 0;
	}

	input[type='checkbox'] {
		position: relative;
		flex-shrink: 0;
		width: 1.25rem;
		height: 1.25rem;
		margin: 0;
		border: 1px solid var(--ui-control-border);
		border-radius: 0.25rem;
		appearance: none;
		background: var(--primary-bg) center / 0.875rem no-repeat;
		cursor: pointer;
	}

	input[type='checkbox']:checked {
		border-color: var(--primary-accent);
		background-color: var(--primary-accent);
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 14' fill='none' stroke='%231d1509' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m2.5 7.5 3 3 6-7'/%3E%3C/svg%3E");
	}

	/* High contrast modes drop the drawn tick */
	@media (forced-colors: active) {
		input[type='checkbox'] {
			appearance: auto;
		}
	}

	input[type='number'] {
		position: relative;
		width: 4.75rem;
		height: 2.25rem;
		padding: 0 0.5rem;
		border: 1px solid var(--ui-control-border);
		border-radius: 0.375rem;
		appearance: textfield;
		background-color: var(--primary-bg);
		color: inherit;
		/* iOS zooms the page when focusing inputs below 16px */
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}

	input[type='number']:disabled {
		pointer-events: none;
		border-color: transparent;
		background: none;
		color: var(--text-secondary);
		/* Safari fades disabled text by itself */
		-webkit-text-fill-color: currentColor;
		opacity: 1;
	}

	input[type='number']::-webkit-inner-spin-button {
		appearance: none;
	}

	@media (max-width: 1100px) {
		.hint {
			min-height: 2lh;
		}
	}

	@media (pointer: coarse) {
		label {
			min-height: 3.25rem;
		}

		input[type='number'] {
			height: 2.75rem;
		}
	}
</style>
