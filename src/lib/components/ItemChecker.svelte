<script lang="ts">
	import { flushSync, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { fetchStats } from '#lib/utils/stat-utils.js';
	import { parseItemText } from '#lib/utils/item-parser.js';
	import { buildTradeQuery, createItemSearch } from '#lib/utils/trade-query.js';
	import { createTradeUrl } from '#lib/utils/trade-url.js';
	import {
		DEFAULT_SETTINGS,
		loadSavedSearches,
		MAX_SAVED_SEARCHES,
		ROLL_TOLERANCES,
		storeSavedSearches,
		type SavedSearch,
		type SearchSettings
	} from '#lib/utils/saved-searches.js';
	import { createShareHash, isShareHash, readShareHash } from '#lib/utils/share-link.js';
	import ExchangePrice from '#lib/components/ExchangePrice.svelte';
	import SavedSearches from '#lib/components/SavedSearches.svelte';
	import StatPicker from '#lib/components/StatPicker.svelte';
	import Tip from '#lib/components/tip.svelte';
	import { ITEM_CLASS_MAP } from '#lib/constants/item-class-map.js';

	type Props = {
		league: string;
		onLeagueChange: (league: string) => void;
	};

	let { league, onLeagueChange }: Props = $props();

	let itemText = $state('');
	let error = $state<string | null>(null);
	let statsStatus = $state<'loading' | 'ready' | 'failed'>('loading');
	let tradeUrl = $state<string | null>(null);
	let shareHash = $state<string | null>(null);
	let linkCopied = $state(false);
	let openedHash = '';
	let showItemText = $state(false);
	let itemPanel = $state<HTMLElement>();
	let itemDisplayHtml = $state('');
	let itemInput = $state<HTMLDivElement>();
	let settings = $state<SearchSettings>({ ...DEFAULT_SETTINGS });
	let savedSearches = $state.raw<SavedSearch[]>([]);

	const hasItem = $derived(itemText.trim() !== '');
	const parsedItem = $derived(parseItemText(itemText));
	const itemSearch = $derived(
		statsStatus === 'ready' && hasItem
			? createItemSearch(parsedItem, {
					rollTolerance: settings.rollTolerance,
					combineResistances: settings.combineResistances
				})
			: null
	);

	/** Currency, runes, gems and the like have no stats to search for, only a price. */
	const exchangeItem = $derived(
		parsedItem.itemClass && !ITEM_CLASS_MAP[parsedItem.itemClass] ? parsedItem.name : undefined
	);

	const tradeQuery = $derived(itemSearch && buildTradeQuery(parsedItem, itemSearch, settings));
	const searchProblem = $derived.by(() => {
		const { itemClass } = parsedItem;
		if (!itemSearch || exchangeItem) return null;
		if (itemClass && !ITEM_CLASS_MAP[itemClass]) {
			return `Item type "${itemClass}" is not supported yet`;
		}
		if (tradeQuery) return null;
		return itemSearch.options.length > 0
			? 'Tick at least one stat to search'
			: "We couldn't find anything to search for on this item";
	});

	// Items without a name of their own repeat the base type
	const itemNames = $derived(
		[...new Set([parsedItem.name, parsedItem.baseType])].filter((name) => name !== undefined)
	);
	const contents = $derived(searchContents(itemText, settings));
	const isSaved = $derived(
		savedSearches.some((saved) => searchContents(saved.itemText, saved.settings) === contents)
	);

	$effect(() => {
		if (!tradeQuery || searchProblem || exchangeItem) return;
		return keepCurrent(createTradeUrl(league, tradeQuery), (url) => (tradeUrl = url));
	});

	// Ready before the click, because Safari only allows copying right after one
	$effect(() => {
		if (!hasItem) return;
		const search = { league, itemText, settings: $state.snapshot(settings) };
		return keepCurrent(createShareHash(search), (hash) => (shareHash = hash));
	});

	$effect(() => {
		if (!linkCopied) return;
		const timer = setTimeout(() => (linkCopied = false), 2000);
		return () => clearTimeout(timer);
	});

	/** Browsers only compress asynchronously, and a link to an earlier search would be wrong. */
	function keepCurrent(link: Promise<string>, set: (link: string | null) => void) {
		let isCurrent = true;
		void link.then((value) => {
			if (isCurrent) set(value);
		});
		return () => {
			isCurrent = false;
			set(null);
		};
	}

	function searchContents(itemText: string, settings: SearchSettings) {
		return JSON.stringify([itemText, settings]);
	}

	async function loadStats() {
		statsStatus = 'loading';
		error = null;

		try {
			await fetchStats();
			statsStatus = 'ready';
		} catch (err) {
			statsStatus = 'failed';
			error = "Couldn't load the item stats. Check your connection and try again.";
			console.error('Failed to load stats:', err);
		}
	}

	onMount(() => {
		void loadStats();
		savedSearches = loadSavedSearches();
		void openSharedSearch();
	});

	function formatItemText(text: string): string {
		if (!text) return '';

		return text
			.split('\n')
			.map((line, i) => {
				const safeLine = escapeHtml(line);

				if (line.includes('--------')) {
					return `<div class="item-faint">${safeLine}</div>`;
				}
				if (i > 0 && i <= 3 && !line.includes(':')) {
					return `<div class="item-name">${safeLine}</div>`;
				}
				if (line.startsWith('{') || /^[A-Z][A-Za-z ]+:/.test(line)) {
					return `<div class="item-detail">${safeLine}</div>`;
				}
				return `<div>${safeLine || '<br>'}</div>`;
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
		showItemText = false;
		if (statsStatus !== 'failed') error = null;
		// The address would keep pointing at the item that was shared
		if (openedHash && openedHash === location.hash) {
			void goto(resolve('/'), { shallow: true, replace: true });
		}
		openedHash = '';
	}

	function updateSavedSearches(searches: SavedSearch[]) {
		savedSearches = searches;
		if (!storeSavedSearches(searches)) {
			error = "Your browser didn't let us keep your saved searches after you leave this page";
		}
	}

	function saveSearch() {
		const search: SavedSearch = {
			id: `${Date.now()}`,
			name: itemNames.join(', ') || parsedItem.itemClass || 'Item',
			itemText,
			settings: $state.snapshot(settings)
		};
		// Saving the same search twice only moves it to the top
		const others = savedSearches.filter(
			(saved) => searchContents(saved.itemText, saved.settings) !== contents
		);
		updateSavedSearches([search, ...others].slice(0, MAX_SAVED_SEARCHES));
	}

	function openSearch(search: Pick<SavedSearch, 'itemText' | 'settings'>) {
		setItemText(search.itemText);
		itemDisplayHtml = formatItemText(search.itemText);
		settings = structuredClone(search.settings);
		itemPanel?.focus({ preventScroll: true });
		itemPanel?.scrollIntoView({ block: 'nearest' });
	}

	async function openSharedSearch() {
		const { hash } = location;
		// Going back from a link on this page must not undo the user's changes
		if (!isShareHash(hash) || hash === openedHash) return;
		const shared = await readShareHash(hash);
		if (!shared) {
			error = "This link is incomplete, so we couldn't open the item. Ask for a new one.";
			return;
		}
		openSearch(shared);
		onLeagueChange(shared.league);
		openedHash = hash;
	}

	async function copyShareLink() {
		if (!shareHash) return;
		try {
			await navigator.clipboard.writeText(location.origin + resolve('/') + shareHash);
			linkCopied = true;
		} catch {
			error = "Your browser didn't let us copy the link";
		}
	}

	function clearItem() {
		setItemText('');
		itemDisplayHtml = '';
		// The box may still be hidden, and hidden elements can't take focus
		flushSync();
		itemInput?.focus();
	}

	function toggleItemText() {
		showItemText = !showItemText;
		flushSync();
		if (showItemText) itemInput?.focus();
	}

	async function retryStats() {
		await loadStats();
		if (!hasItem) itemInput?.focus();
	}

	function handlePaste(e: ClipboardEvent) {
		e.preventDefault();
		const text = e.clipboardData?.getData('text') || '';
		if (!text.trim()) return clearItem();
		setItemText(text);
		itemDisplayHtml = formatItemText(text);
		flushSync();
		// Phones hide the text now, so the panel takes over focus and the next paste
		if (!itemInput?.offsetHeight) itemPanel?.focus({ preventScroll: true });
	}

	function handleInput(e: Event) {
		const target = e.target;
		if (target instanceof HTMLDivElement) {
			// Browsers leave a <br> behind when the text is deleted by hand, which hides the placeholder
			if (!target.innerText.trim()) return clearItem();
			setItemText(target.innerText);
			showItemText = true;
		}
	}
</script>

<svelte:window onhashchange={openSharedSearch} />

<div class={['item-checker', { blank: !hasItem }]}>
	<section
		class={['item', 'panel', { collapsed: itemNames.length > 0 && !showItemText }]}
		aria-labelledby="item-title"
		data-rarity={parsedItem.rarity}
		tabindex="-1"
		bind:this={itemPanel}
		onpaste={handlePaste}
	>
		<div class="item-header">
			<h2 id="item-title">Item</h2>
			{#if itemNames.length > 0}
				<p class="item-summary">
					{#each itemNames as name (name)}<span>{name}</span>{/each}
				</p>
				<button class="show-text quiet-button" type="button" onclick={toggleItemText}>
					{showItemText ? 'Hide text' : 'Edit text'}
				</button>
			{/if}
			{#if hasItem}
				<button class="quiet-button" type="button" onclick={clearItem}>Clear</button>
			{/if}
		</div>
		<div
			class="item-input"
			contenteditable
			role="textbox"
			tabindex="0"
			bind:this={itemInput}
			bind:innerHTML={itemDisplayHtml}
			oninput={handleInput}
			aria-label="Path of Exile item data"
			aria-multiline="true"
			data-placeholder="Paste your item here"
			spellcheck="false"
		></div>
	</section>

	<div class="search">
		{#if hasItem || statsStatus === 'failed' || error}
			<div class="search-panel panel">
				{#if exchangeItem}
					<ExchangePrice name={exchangeItem} {itemText} {league} />
				{/if}

				{#if itemSearch && !exchangeItem && itemSearch.skippedStats.length > 0}
					<div class="notice" role="status">
						<h3>
							<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
								<path
									d="M9 2.25 16.5 15.5h-15L9 2.25ZM9 7v4M9 13.1v.1"
									stroke="currentColor"
									stroke-width="1.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</svg>
							Stats we couldn't search for
						</h3>
						<ul>
							{#each itemSearch.skippedStats as stat, i (i)}
								<li>{stat}</li>
							{/each}
						</ul>
					</div>
				{/if}

				{#if itemSearch && !exchangeItem && itemSearch.options.length > 0}
					<StatPicker
						search={itemSearch}
						bind:ticked={settings.ticked}
						bind:minimums={settings.minimums}
					/>
				{/if}

				{#if hasItem && !exchangeItem}
					<div class="settings" id="search-settings" tabindex="-1">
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
					<div class="toggles">
						{#if parsedItem.rarity !== 'Unique'}
							{@render toggle('Combine elemental resistances', 'combineResistances')}
						{/if}
						{@render toggle('Include item level', 'includeItemLevel')}
					</div>
				{/if}

				<div class={['footer', { failed: statsStatus === 'failed' }]}>
					{#if hasItem || statsStatus === 'failed'}
						<div class="actions">
							{#if itemSearch && !searchProblem && !exchangeItem}
								<a
									class="search-button"
									href={tradeUrl}
									target="_blank"
									rel="noopener noreferrer external"
								>
									Search on PoE Trade
								</a>
							{:else if !exchangeItem || statsStatus === 'failed'}
								<button
									class="search-button"
									type="button"
									onclick={retryStats}
									disabled={statsStatus !== 'failed'}
								>
									{#if statsStatus === 'loading'}
										Loading item stats…
									{:else if statsStatus === 'failed'}
										Retry loading item stats
									{:else}
										Search on PoE Trade
									{/if}
								</button>
							{/if}
							{#if itemSearch || exchangeItem}
								<button class="side-button" type="button" onclick={saveSearch}>
									<span aria-live="polite">{isSaved ? 'Saved' : 'Save'}</span>
								</button>
								<button class="side-button" type="button" onclick={copyShareLink}>
									<span aria-live="polite">{linkCopied ? 'Copied' : 'Share'}</span>
								</button>
							{/if}
						</div>
					{/if}

					{#if error}
						<div class="error-message" role="alert">
							{error}
						</div>
					{/if}

					{#if searchProblem}
						<div class="notice" role="status">{searchProblem}</div>
					{/if}
				</div>
			</div>
		{/if}

		{#if !hasItem}
			<Tip />
		{/if}
	</div>

	{#if savedSearches.length > 0}
		<div class="saved">
			<SavedSearches
				searches={savedSearches}
				onOpen={openSearch}
				onDelete={({ id }) =>
					updateSavedSearches(savedSearches.filter((search) => search.id !== id))}
			/>
		</div>
	{/if}
</div>

{#snippet toggle(label: string, setting: 'combineResistances' | 'includeItemLevel')}
	<label class="toggle">
		<button
			role="switch"
			type="button"
			aria-checked={settings[setting]}
			aria-label={label}
			onclick={() => (settings[setting] = !settings[setting])}
		></button>
		{label}
	</label>
{/snippet}

<style>
	.item-checker {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.25rem;
	}

	.item {
		display: flex;
		flex-direction: column;
		padding: 0;
		scroll-margin-block: 1rem;
	}

	.item-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 4rem;
		padding: 0.5rem 0.5rem 0.5rem 1.25rem;
	}

	.item-summary {
		flex: 1;
		margin: 0;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}

	.item-summary span {
		display: block;
	}

	.item-header button {
		flex-shrink: 0;
	}

	.item-input {
		max-height: 24rem;
		margin: 0 1.25rem 1.25rem;
		padding: 0.875rem 1rem;
		border: 1px solid var(--ui-control-border);
		border-radius: var(--radius);
		background-color: var(--primary-bg);
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
		line-height: 1.6;
		overflow: auto;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
		cursor: text;
		scrollbar-width: thin;
		scrollbar-color: var(--ui-control-border) transparent;
	}

	.item-input:empty {
		min-height: 11rem;
		border-style: dashed;
	}

	.item:focus-visible,
	.item-input:focus {
		border-color: var(--primary-accent);
		outline: none;
	}

	.item-input:empty::before {
		content: attr(data-placeholder);
		font-family: var(--font-secondary);
		font-size: var(--fs-base);
		color: var(--text-secondary);
		pointer-events: none;
	}

	.item-input :global(.item-detail) {
		color: var(--text-secondary);
	}

	.item-input :global(.item-faint) {
		color: var(--text-secondary);
		opacity: 0.4;
	}

	.item-summary,
	.item-input :global(.item-name) {
		color: var(--item-name, var(--rarity-normal));
		font-weight: var(--fw-semibold);
	}

	.item[data-rarity='Magic'] {
		--item-name: var(--rarity-magic);
	}

	.item[data-rarity='Rare'] {
		--item-name: var(--rarity-rare);
	}

	.item[data-rarity='Unique'] {
		--item-name: var(--rarity-unique);
	}

	.search {
		display: grid;
		gap: 1.25rem;
	}

	.search-panel {
		display: grid;
		/* Unlike hidden, clip lets the footer stick to the screen */
		overflow: clip;
		gap: 1.25rem;
	}

	.settings {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 1.25rem;
		scroll-margin-top: 1.25rem;
	}

	.setting {
		flex: 1 1 12rem;
		display: grid;
		gap: 0.375rem;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	/* Room for its longest option */
	.setting:first-child {
		flex-basis: 17rem;
	}

	.toggles {
		display: flex;
		flex-wrap: wrap;
		gap: 0 2rem;
		margin-block: -0.5rem;
	}

	.toggle {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		cursor: pointer;
	}

	.toggle button {
		flex-shrink: 0;
		width: 2.5rem;
		height: 1.5rem;
		padding: 0.125rem;
		border: 1px solid transparent;
		border-radius: 1rem;
		background-color: var(--ui-control-border);
		cursor: pointer;
	}

	.toggle button::before {
		content: '';
		display: block;
		width: 1.125rem;
		height: 1.125rem;
		border-radius: 50%;
		background-color: var(--text-primary);
		transition: transform var(--transition-standard);
	}

	.toggle button[aria-checked='true'] {
		background-color: var(--primary-accent);
	}

	.toggle button[aria-checked='true']::before {
		background-color: var(--on-accent);
		transform: translateX(1rem);
	}

	/* High contrast modes drop the knob's color */
	@media (forced-colors: active) {
		.toggle button[aria-checked]::before {
			background-color: ButtonText;
		}
	}

	.notice,
	.error-message {
		padding: 0.75rem 1rem;
		border: 1px solid var(--ui-control-border);
		border-radius: var(--radius);
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	.notice {
		border-color: transparent;
		background-color: var(--ui-hover-bg);
	}

	.notice h3 {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.375rem;
		font-family: inherit;
		font-size: var(--fs-base);
		line-height: 1.5;
	}

	.notice svg {
		color: var(--primary-accent);
	}

	a.search-button {
		color: var(--on-accent);
		text-decoration: none;
		transition:
			background-color var(--transition-standard),
			transform 160ms var(--ease-out);
	}

	.footer {
		position: sticky;
		bottom: 0;
		display: grid;
		gap: 0.75rem;
		margin: 0 -1.25rem -1.25rem;
		padding: 1rem 1.25rem 1.25rem;
		border-top: 1px solid var(--ui-control-border);
		background-color: var(--ui-element-bg);
	}

	/* The pinned footer must not cover a field that gets keyboard focus */
	.search-panel :is(select, button),
	.search-panel :global(input) {
		scroll-margin-bottom: 14rem;
	}

	.failed .actions {
		order: 1;
	}

	.footer:first-child {
		padding-top: 0;
		border-top: 0;
	}

	.footer > .notice,
	.footer > .error-message {
		transition:
			opacity 200ms var(--ease-out),
			transform 200ms var(--ease-out);

		@starting-style {
			opacity: 0;
			transform: translateY(-4px);
		}
	}

	.notice ul {
		margin: 0.375rem 0 0;
		padding: 0;
		color: var(--text-primary);
		list-style: none;
	}

	.error-message {
		background-color: var(--ui-error-bg);
		border-color: var(--ui-error-border);
		color: var(--ui-error-text);
	}

	.actions {
		display: flex;
		gap: 0.75rem;
	}

	.search-button,
	.side-button {
		min-height: 3rem;
		padding: 0.5rem 1rem;
		border: 1px solid transparent;
		border-radius: var(--radius);
		cursor: pointer;
	}

	.search-button {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		background-color: var(--primary-accent);
		color: var(--on-accent);
		font-weight: var(--fw-semibold);
	}

	.search-button:active {
		transform: scale(0.98);
	}

	.search-button:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.side-button {
		min-width: 5.25rem;
		border-color: var(--ui-control-border);
		background: none;
		color: var(--text-primary);
	}

	@media (hover: hover) {
		.search-button:hover {
			background-color: var(--primary-hover);
		}

		.side-button:hover {
			background-color: var(--ui-hover-bg);
		}
	}

	@media (max-width: 480px) {
		.actions {
			flex-wrap: wrap;
		}

		.search-button {
			flex-basis: 100%;
		}

		.side-button {
			flex: 1;
		}
	}

	@media (max-width: 859px) {
		.item-header:has(.item-summary) h2 {
			display: none;
		}

		/* iOS zooms the page when focusing text below 16px */
		.item-input {
			font-size: 1rem;
		}

		.collapsed .item-input {
			display: none;
		}

		/* A strip along the top of the panel leaves more room for the stats */
		.notice:first-child {
			margin: -1.25rem -1.25rem -0.25rem;
			padding: 0.5rem 1.25rem;
			border: 0;
			border-radius: 0;
		}

		.notice:first-child :is(h3, ul) {
			margin: 0;
			font-size: var(--fs-sm);
		}

		.blank:not(:has(.search-panel)) .item {
			order: -2;
		}

		.blank:not(:has(.search-panel)) .saved {
			order: -1;
		}
	}

	@media (min-width: 860px) {
		.item-summary,
		.show-text {
			display: none;
		}

		.item-checker {
			grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
			grid-template-rows: 1fr auto;
			row-gap: 0;
		}

		.search {
			grid-column: 2;
			grid-row: 1 / span 2;
			align-self: start;
		}

		.saved {
			margin-top: 1.25rem;
		}

		/* The item scrolls inside whatever height the search panel gives it */
		.item-input {
			flex: 1 1 0;
			min-height: 16rem;
			max-height: none;
		}
	}
</style>
