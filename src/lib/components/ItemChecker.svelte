<script lang="ts">
	import { onMount } from 'svelte';
	import { fetchStats } from '#lib/utils/stat-utils.js';
	import { parseItemText } from '#lib/utils/item-parser.js';
	import { buildTradeQuery, createItemSearch } from '#lib/utils/trade-query.js';
	import {
		DEFAULT_SETTINGS,
		loadSavedSearches,
		MAX_SAVED_SEARCHES,
		ROLL_TOLERANCES,
		storeSavedSearches,
		type SavedSearch,
		type SearchSettings
	} from '#lib/utils/saved-searches.js';
	import SavedSearches from '#lib/components/SavedSearches.svelte';
	import StatPicker from '#lib/components/StatPicker.svelte';
	import { ITEM_CLASS_MAP } from '#lib/constants/item-class-map.js';

	type Props = {
		league: string;
	};

	let { league }: Props = $props();

	let itemText = $state('');
	let error = $state<string | null>(null);
	let loading = $state(false);
	let statsStatus = $state<'loading' | 'ready' | 'failed'>('loading');
	let blockedTradeUrl = $state<string | null>(null);
	let itemDisplayHtml = $state('');
	let settings = $state<SearchSettings>({ ...DEFAULT_SETTINGS });
	let savedSearches = $state.raw<SavedSearch[]>([]);

	const parsedItem = $derived(parseItemText(itemText));
	const itemSearch = $derived(
		statsStatus === 'ready' && itemText.trim()
			? createItemSearch(parsedItem, {
					rollTolerance: settings.rollTolerance,
					combineResistances: settings.combineResistances
				})
			: null
	);

	async function loadStats() {
		statsStatus = 'loading';
		error = null;

		try {
			await fetchStats();
			statsStatus = 'ready';
		} catch (err) {
			statsStatus = 'failed';
			error = 'Failed to load item stats database';
			console.error('Failed to load stats:', err);
		}
	}

	onMount(() => {
		void loadStats();
		savedSearches = loadSavedSearches();
	});

	async function handleSearch() {
		blockedTradeUrl = null;

		if (!itemSearch) {
			error = 'Please paste an item first';
			return;
		}

		loading = true;
		error = null;

		try {
			if (parsedItem.itemClass && !ITEM_CLASS_MAP[parsedItem.itemClass]) {
				error = `Item type "${parsedItem.itemClass}" is not supported yet`;
				return;
			}

			const query = buildTradeQuery(parsedItem, itemSearch, settings);

			if (!query) {
				error = 'No valid stats found to search for';
				return;
			}

			const response = await fetch('/api/poe/search', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ query, league })
			});

			if (!response.ok) {
				const errorData: { error?: string; retryAfter?: number } = await response.json();
				if (response.status === 429) {
					const wait = errorData.retryAfter ? `${errorData.retryAfter} seconds` : 'a moment';
					throw new Error(`Too many requests. Please wait ${wait} and try again.`);
				}
				throw new Error(errorData.error || 'Search failed');
			}

			type SearchResponse = { id: string };
			const data: SearchResponse = await response.json();

			if (data.id) {
				const tradeUrl = `https://www.pathofexile.com/trade2/search/${encodeURIComponent(league)}/${data.id}`;
				const newWindow = window.open(tradeUrl, '_blank');
				if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
					blockedTradeUrl = tradeUrl;
				}
			} else {
				throw new Error('No search ID returned');
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'An error occurred';
			console.error('Search error:', err);
		} finally {
			loading = false;
		}
	}

	function formatItemText(text: string): string {
		if (!text) return '';

		return text
			.split('\n')
			.map((line, i) => {
				const safeLine = escapeHtml(line);

				if (line.includes('--------')) {
					return `<div class="separator">${safeLine}</div>`;
				}
				if (line.startsWith('Item Class:')) {
					return `<div class="item-class">${safeLine}</div>`;
				}
				if (line.startsWith('Item Level:')) {
					return `<div class="item-level">${safeLine}</div>`;
				}
				if (line.startsWith('Rarity:')) {
					return `<div class="rarity">${safeLine}</div>`;
				}
				if (line.match(/[0-9]+/)) {
					return `<div class="stat">${safeLine}</div>`;
				}
				if (line.includes('Requires')) {
					return `<div class="requirement">${safeLine}</div>`;
				}
				if (i <= 2 && line.trim() && !line.includes(':')) {
					return `<div class="item-name">${safeLine}</div>`;
				}
				return `<div class="regular-text">${safeLine || '<br>'}</div>`;
			})
			.join('');
	}

	function escapeHtml(text: string): string {
		return text.replace(
			/[&<>"']/g,
			(character) =>
				({
					'&': '&amp;',
					'<': '&lt;',
					'>': '&gt;',
					'"': '&quot;',
					"'": '&#039;'
				})[character] ?? character
		);
	}

	function setItemText(text: string) {
		itemText = text;
		settings.ticked = [];
		settings.minimums = {};
		blockedTradeUrl = null;
		if (statsStatus !== 'failed') error = null;
	}

	function updateSavedSearches(searches: SavedSearch[]) {
		savedSearches = searches;
		if (!storeSavedSearches(searches)) {
			error = "Your browser didn't let us keep your saved searches after you leave this page";
		}
	}

	function saveSearch() {
		const { name, baseType, itemClass } = parsedItem;
		const search: SavedSearch = {
			id: `${Date.now()}`,
			name: [...new Set([name, baseType])].filter(Boolean).join(', ') || itemClass || 'Item',
			itemText,
			settings: $state.snapshot(settings)
		};
		// Saving the same search twice only moves it to the top
		const contents = ({ itemText, settings }: SavedSearch) => JSON.stringify([itemText, settings]);
		const others = savedSearches.filter((saved) => contents(saved) !== contents(search));
		updateSavedSearches([search, ...others].slice(0, MAX_SAVED_SEARCHES));
	}

	function openSavedSearch(search: SavedSearch) {
		setItemText(search.itemText);
		itemDisplayHtml = formatItemText(search.itemText);
		settings = structuredClone(search.settings);
	}

	function handlePaste(e: ClipboardEvent) {
		e.preventDefault();
		const text = e.clipboardData?.getData('text') || '';
		setItemText(text);
		itemDisplayHtml = formatItemText(text);
	}

	function handleInput(e: Event) {
		const target = e.target;
		if (target instanceof HTMLDivElement) {
			setItemText(target.innerText || '');
		}
	}
</script>

<div class="item-checker">
	<div class="item-input-container">
		<div
			class="item-input"
			contenteditable
			role="textbox"
			tabindex="0"
			bind:innerHTML={itemDisplayHtml}
			onpaste={handlePaste}
			oninput={handleInput}
			aria-label="Path of Exile item data"
			aria-multiline="true"
			data-placeholder="Paste copied item data here"
			spellcheck="false"
		></div>
	</div>

	{#if error}
		<div class="error-message" role="alert">
			{error}
		</div>
	{/if}

	{#if blockedTradeUrl}
		<div class="notice" role="status">
			Your browser blocked the popup.
			<a href={blockedTradeUrl} target="_blank" rel="noopener noreferrer external">
				Open the results on PoE Trade
			</a>
		</div>
	{/if}

	{#if itemSearch && itemSearch.options.length > 0}
		<StatPicker
			search={itemSearch}
			bind:ticked={settings.ticked}
			bind:minimums={settings.minimums}
		/>
	{/if}

	{#if itemSearch && itemSearch.skippedStats.length > 0}
		<div class="notice" role="status">
			<p>These lines couldn't be matched, so they aren't part of the search:</p>
			<ul>
				{#each itemSearch.skippedStats as stat, i (i)}
					<li>{stat}</li>
				{/each}
			</ul>
		</div>
	{/if}

	<div class="settings">
		<label class="setting">
			<span>Sellers</span>
			<select bind:value={settings.seller}>
				<option value="available">Instant buyout and in person</option>
				<option value="securable">Instant buyout only</option>
				<option value="online">In person only</option>
			</select>
		</label>
		<label class="setting">
			<span>Rolls</span>
			<select bind:value={settings.rollTolerance} onchange={() => (settings.minimums = {})}>
				{#each ROLL_TOLERANCES as { percent, label } (percent)}
					<option value={percent}>{label}</option>
				{/each}
			</select>
		</label>
	</div>

	{@render toggle('Combine elemental resistances', 'combineResistances')}
	{@render toggle('Include item level in search', 'includeItemLevel')}

	<button
		class="search-button"
		onclick={statsStatus === 'failed' ? loadStats : handleSearch}
		disabled={loading || statsStatus === 'loading'}
	>
		{#if loading}
			<div class="loading-indicator">
				<svg class="spinner" viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
					<path
						fill="currentColor"
						d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
					/>
				</svg>
				Searching...
			</div>
		{:else if statsStatus === 'loading'}
			Loading item stats…
		{:else if statsStatus === 'failed'}
			Retry loading item stats
		{:else}
			Search on PoE Trade
		{/if}
	</button>

	{#if itemSearch}
		<button class="save-button" type="button" onclick={saveSearch}>Save this search</button>
	{/if}

	{#if savedSearches.length > 0}
		<SavedSearches
			searches={savedSearches}
			onOpen={openSavedSearch}
			onDelete={({ id }) => updateSavedSearches(savedSearches.filter((search) => search.id !== id))}
		/>
	{/if}
</div>

{#snippet toggle(label: string, setting: 'combineResistances' | 'includeItemLevel')}
	<div class="option-container">
		<span id={`${setting}-label`} class="option-label">{label}</span>
		<button
			role="switch"
			type="button"
			id={setting}
			aria-checked={settings[setting]}
			aria-labelledby={`${setting}-label`}
			class={['toggle-switch', { active: settings[setting] }]}
			onclick={() => (settings[setting] = !settings[setting])}
		>
			<span class="toggle-knob"></span>
		</button>
	</div>
{/snippet}

<style>
	.item-checker {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		border-radius: 0.75rem;
		width: 100%;
		font-family: var(--font-secondary);
		color: var(--text-primary);
	}

	.item-input-container {
		position: relative;
		isolation: isolate;
	}

	.item-input-container::before {
		content: '';
		position: absolute;
		inset: -4px;
		background: var(--primary-gradient);
		border-radius: 0.75rem;
		opacity: 0.15;
		z-index: -1;
		transition: opacity var(--transition-standard);
	}

	.item-input-container:hover::before {
		opacity: 0.25;
		transition-duration: 800ms;
	}

	.item-input {
		position: relative;
		width: 100%;
		height: 16rem;
		padding: 1rem;
		background-color: var(--primary-bg);
		border: 1px solid var(--ui-border);
		border-radius: 0.75rem;
		color: var(--text-primary);
		font-family: var(--font-mono);
		font-size: var(--font-size-sm);
		line-height: var(--line-height-base);
		overflow: auto;
		white-space: pre-wrap;
		transition:
			border-color var(--transition-standard),
			box-shadow var(--transition-standard);
	}

	.item-input:empty::before {
		content: attr(data-placeholder);
		color: var(--text-secondary);
		pointer-events: none;
	}

	.item-input:focus {
		outline: none;
		border-color: rgba(209, 123, 70, 0.5);
		box-shadow: 0 0 0 1px rgba(209, 123, 70, 0.3);
	}

	.error-message {
		text-align: center;
		padding: 0.75rem;
		background-color: var(--ui-error-bg);
		border: 1px solid var(--ui-error-border);
		border-radius: 0.5rem;
		color: var(--ui-error-text);
		font-size: var(--font-size-sm);
	}

	.settings {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
		gap: 0.75rem;
	}

	.setting {
		display: grid;
		gap: 0.25rem;
		color: var(--text-secondary);
		font-size: var(--font-size-sm);
	}

	.setting select {
		width: 100%;
		min-height: 2.75rem;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--ui-border);
		border-radius: 0.5rem;
		background-color: var(--ui-element-bg);
		color: var(--text-primary);
		font: 1rem var(--font-secondary);
		cursor: pointer;
	}

	.setting select:focus-visible,
	.save-button:focus-visible {
		outline: 2px solid var(--primary-accent);
		outline-offset: 2px;
	}

	.save-button {
		min-height: 2.75rem;
		border: 1px solid var(--ui-border);
		border-radius: 0.5rem;
		background: none;
		color: var(--text-primary);
		font: inherit;
		font-size: var(--font-size-sm);
		cursor: pointer;
	}

	.save-button:hover {
		background-color: var(--ui-hover-bg);
	}

	.notice {
		padding: 0.75rem;
		background-color: var(--ui-element-bg);
		border: 1px solid var(--ui-border);
		border-radius: 0.5rem;
		color: var(--text-secondary);
		font-family: var(--font-secondary);
		font-size: var(--font-size-sm);
	}

	.notice a {
		color: var(--text-accent);
	}

	.notice ul {
		margin: 0.5rem 0 0;
		padding-left: 1.25rem;
	}

	.option-container {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		color: var(--text-secondary);
		padding: 0.25rem 0;
	}

	.option-label {
		font-size: var(--font-size-sm);
		font-family: var(--font-secondary);
		user-select: none;
	}

	.toggle-switch {
		position: relative;
		display: inline-flex;
		align-items: center;
		height: 1.5rem;
		width: 2.75rem;
		border-radius: 9999px;
		background-color: var(--ui-toggle-bg);
		transition: background-color var(--transition-standard);
		border: 1px solid var(--ui-border);
	}

	.toggle-switch:focus-visible {
		outline: 2px solid var(--primary-accent);
		outline-offset: 2px;
	}

	.toggle-switch.active {
		background: var(--primary-gradient);
		border-color: transparent;
	}

	.toggle-knob {
		position: absolute;
		left: 0.25rem;
		display: inline-block;
		height: 0.9rem;
		width: 0.9rem;
		border-radius: 50%;
		background-color: white;
		transform: translateX(0);
		transition: transform var(--transition-standard);
		box-shadow: var(--shadow-sm);
	}

	.toggle-switch.active .toggle-knob {
		transform: translateX(1.25rem);
	}

	.search-button {
		position: relative;
		width: 100%;
		padding: 0.9rem 1.5rem;
		border: none;
		border-radius: 0.75rem;
		background: var(--primary-gradient);
		color: white;
		font-family: var(--font-primary);
		font-size: var(--fs-base);
		font-weight: var(--fw-medium);
		letter-spacing: var(--ls-wide);
		cursor: pointer;
		transition:
			filter var(--transition-standard),
			box-shadow var(--transition-standard);
		box-shadow: var(--shadow-md);
		overflow: hidden;
		isolation: isolate;
	}

	.search-button::before {
		content: '';
		position: absolute;
		inset: 0;
		background: radial-gradient(
			circle at 30% 107%,
			rgba(255, 255, 255, 0.2) 0%,
			rgba(255, 255, 255, 0) 80%
		);
		opacity: 0.6;
		z-index: -1;
	}

	.search-button:hover {
		filter: brightness(1.1);
		box-shadow: var(--shadow-lg), var(--glow-accent);
	}

	.search-button:disabled {
		opacity: 0.5;
		cursor: not-allowed;
		box-shadow: var(--shadow-md);
	}

	.loading-indicator {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
	}

	.spinner {
		animation: spin 1.2s cubic-bezier(0.5, 0.1, 0.5, 0.9) infinite;
		height: 1.25rem;
		width: 1.25rem;
	}

	@keyframes spin {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}

	/* Using modern CSS layout features */
	@supports (display: grid) {
		.item-checker {
			display: grid;
			grid-gap: 1rem;
		}
	}

	/* Using container queries where supported */
	@supports (container-type: inline-size) {
		.item-checker {
			container-type: inline-size;
			container-name: checker;
		}

		@container checker (min-width: 480px) {
			.option-container {
				justify-content: space-between;
			}
		}
	}
</style>
