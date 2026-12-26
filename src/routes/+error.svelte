<script lang="ts">
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const online = browser ? navigator.onLine : true;
</script>

<svelte:head>
	<title>{page.status}</title>
</svelte:head>

<div>
	{#if online}
		{#if page.status === 404}
			<h1>Not found!</h1>
			<p>Blame the exiles!</p>
			<p><a href={resolve('/')}>Back to the price checker</a></p>
		{:else}
			<h1>Yikes!</h1>
			<p>Something went wrong when we tried to render this page.</p>
			{#if page.error?.message}
				<p class="error">{page.status}: {page.error.message}</p>
			{:else}
				<p class="error">Encountered a {page.status} error.</p>
			{/if}
			<p>Please try reloading the page.</p>
			<p>
				If the error persists, please drop by Github and let us know, or raise an issue on
				<a
					href="https://github.com/Lost-Saint/Oriath-Scales"
					target="_blank"
					rel="noopener noreferrer"
					aria-label="View source code on GitHub"
				>
					GitHub
				</a>. Thanks!
			</p>
		{/if}
	{:else}
		<h1>It looks like you're offline</h1>
		<p>Reload the page once you've found the internet.</p>
	{/if}
</div>

<style>
	h1 {
		margin-bottom: 1rem;
	}
	p {
		margin: 1rem 0;
	}
	a {
		color: var(--primary-accent);
	}
	.error {
		padding: 0.75rem 1rem;
		background-color: var(--primary-bg);
		border-radius: var(--radius);
		font-family: var(--font-mono);
	}
</style>
