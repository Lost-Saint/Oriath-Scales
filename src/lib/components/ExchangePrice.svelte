<script lang="ts">
	import {
		fetchPrices,
		formatChange,
		formatPayment,
		parseStackSize
	} from '#lib/utils/exchange-prices.js';

	type Props = {
		name: string;
		itemText: string;
		league: string;
	};

	let { name, itemText, league }: Props = $props();

	let prices = $derived(fetchPrices(league));
	const stackSize = $derived(parseStackSize(itemText));
</script>

<section aria-labelledby="price-title">
	<h2 id="price-title">{stackSize > 1 ? 'Price each' : 'Price'}</h2>
	<div role="status">
		{#await prices}
			<p>Loading prices…</p>
		{:then loaded}
			{const price = $derived(loaded.get(name))}
			{const [main, ...others] = $derived(price?.payments ?? [])}
			{#if price && main}
				<p class="main">{formatPayment(main)}</p>
				{#each others as payment (payment.currency)}
					<p>or {formatPayment(payment)}</p>
				{/each}
				{#if stackSize > 1 && main.amount * stackSize >= 1}
					<p class="fact">Your stack of {stackSize}: {formatPayment(main, stackSize)}</p>
				{/if}
				{#if price.change !== null}
					<p class="fact">{formatChange(price.change)}</p>
				{/if}
				{#if price.isRough}
					<p class="fact">Very few were sold, so this is only a rough guide</p>
				{/if}
				<p class="source">
					What players paid on the in-game currency exchange over the last few hours
				</p>
			{:else}
				<p>
					We don't have a price for {name} in {league}. It wasn't sold on the in-game currency
					exchange in the last few hours.
				</p>
			{/if}
		{:catch}
			<p>Couldn't load the prices. Check your connection and try again.</p>
			<button type="button" onclick={() => (prices = fetchPrices(league))}>Try again</button>
		{/await}
	</div>
</section>

<style>
	p {
		margin: 0.25rem 0 0;
		color: var(--text-secondary);
		overflow-wrap: anywhere;
	}

	h2 {
		margin-bottom: 0.5rem;
	}

	.main {
		margin-top: 0;
		color: var(--text-primary);
		font-size: var(--fs-xl);
		font-weight: var(--fw-semibold);
		line-height: 1.25;
	}

	.fact {
		color: var(--text-primary);
	}

	.main ~ .fact {
		margin-top: 0.75rem;
	}

	.fact + .fact {
		margin-top: 0.25rem;
	}

	.source {
		margin-top: 1rem;
		font-size: var(--fs-sm);
	}

	button {
		min-height: 2.75rem;
		margin-top: 0.75rem;
		padding: 0.5rem 1rem;
		border: 1px solid var(--ui-control-border);
		border-radius: var(--radius);
		background: none;
		color: var(--text-primary);
		cursor: pointer;
	}

	@media (hover: hover) {
		button:hover {
			background-color: var(--ui-hover-bg);
		}
	}
</style>
