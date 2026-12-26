<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import type { SavedSearch } from '#lib/utils/saved-searches.js';

	type Props = {
		searches: SavedSearch[];
		onOpen: (search: SavedSearch) => void;
		onDelete: (search: SavedSearch) => void;
	};

	let { searches, onOpen, onDelete }: Props = $props();
</script>

<section class="panel" aria-labelledby="saved-searches-title">
	<h2 id="saved-searches-title">Saved searches</h2>
	<ul>
		{#each searches as search (search.id)}
			<li in:fade={{ duration: 200, easing: cubicOut }}>
				<button class="open" type="button" onclick={() => onOpen(search)}>{search.name}</button>
				<button
					class="delete quiet-button"
					type="button"
					aria-label={`Delete ${search.name}`}
					onclick={() => onDelete(search)}
				>
					Delete
				</button>
			</li>
		{/each}
	</ul>
</section>

<style>
	section {
		padding-bottom: 0.5rem;
	}

	h2 {
		margin-bottom: 0.75rem;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		gap: 0.5rem;
		border-top: 1px solid var(--ui-border);
	}

	.open {
		flex: 1;
		min-width: 0;
		min-height: 3rem;
		padding: 0.5rem 0;
		border: 0;
		background: none;
		color: var(--text-primary);
		font-size: var(--fs-sm);
		overflow-wrap: anywhere;
		text-align: left;
		cursor: pointer;
	}

	@media (hover: hover) {
		.open:hover {
			color: var(--primary-hover);
		}
	}

	.delete {
		align-self: center;
		margin-right: -0.75rem;
	}
</style>
