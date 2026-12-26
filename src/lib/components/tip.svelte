<section class="panel" aria-labelledby="guide-title">
	<h2 id="guide-title">How it works</h2>
	<ol>
		<li>
			<h3>Copy</h3>
			<p>Hover over an item in Path of Exile 2 and press <kbd>Ctrl+C</kbd></p>
		</li>
		<li>
			<h3>Paste</h3>
			<p>Put the item text into the item box on this page</p>
		</li>
		<li>
			<h3>Choose</h3>
			<p>Tick the stats that matter most, and change any value you like</p>
		</li>
		<li>
			<h3>Search</h3>
			<p>
				See prices for items that share most of its stats, with similar or better rolls, on the
				official trade site. Currency, runes and gems show their price right away. Use Share to send
				someone a link to your item
			</p>
		</li>
	</ol>
</section>

<style>
	ol {
		display: grid;
		gap: 1.25rem;
		margin: 1.25rem 0 0;
		padding: 0;
		list-style: none;
		counter-reset: step;
	}

	li {
		display: grid;
		grid-template-columns: 2rem 1fr;
		column-gap: 0.875rem;
		counter-increment: step;
	}

	li::before {
		content: counter(step);
		grid-row: 1 / span 2;
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border: 1px solid var(--ui-border);
		border-radius: 50%;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		font-weight: var(--fw-semibold);
	}

	h3 {
		font-family: inherit;
		font-size: var(--fs-base);
		line-height: 1.5;
	}

	p {
		margin: 0.125rem 0 0;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	kbd {
		padding: 0.125rem 0.375rem;
		border: 1px solid var(--ui-control-border);
		border-radius: 0.25rem;
		color: var(--text-primary);
		font-family: inherit;
		font-size: var(--fs-xs);
	}
</style>
