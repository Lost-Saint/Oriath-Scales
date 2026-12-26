<script lang="ts">
	import type { SavedSearch } from '#lib/utils/saved-searches.js';

	type Props = {
		searches: SavedSearch[];
		onOpen: (search: SavedSearch) => void;
		onDelete: (search: SavedSearch) => void;
	};

	let { searches, onOpen, onDelete }: Props = $props();
</script>

<section aria-labelledby="saved-searches-title">
	<h2 id="saved-searches-title">Saved searches</h2>
	<ul>
		{#each searches as search (search.id)}
			<li>
				<button class="open" type="button" onclick={() => onOpen(search)}>{search.name}</button>
				<button
					class="delete"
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
		padding: 0.75rem;
		background-color: var(--ui-element-bg);
		border: 1px solid var(--ui-border);
		border-radius: 0.5rem;
		font-family: var(--font-secondary);
		font-size: var(--font-size-sm);
	}

	h2 {
		margin: 0 0 0.5rem;
		color: var(--text-accent);
		font-family: inherit;
		font-size: inherit;
		font-weight: var(--fw-medium);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		gap: 0.5rem;
	}

	button {
		min-height: 2.75rem;
		padding: 0.25rem 0.5rem;
		border: 0;
		border-radius: 0.375rem;
		background: none;
		color: var(--text-primary);
		font: inherit;
		cursor: pointer;
	}

	button:hover {
		background-color: var(--ui-hover-bg);
	}

	button:focus-visible {
		outline: 2px solid var(--primary-accent);
		outline-offset: -2px;
	}

	.open {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		text-align: left;
	}

	.delete {
		color: var(--text-secondary);
	}
</style>
