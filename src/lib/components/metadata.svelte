<script lang="ts">
	import { page } from '$app/state';
	import { useSiteConfig, type SiteConfig } from '#lib/utils/use-site-config.svelte.js';

	const siteConfig = useSiteConfig();

	let {
		title = siteConfig.current.name,
		ogImage = siteConfig.current.ogImage,
		description = siteConfig.current.description,
		keywords = siteConfig.current.keywords
	}: {
		title?: string;
		ogImage?: SiteConfig['ogImage'];
		description?: string;
		keywords?: string[];
	} = $props();

	const trueTitle = $derived(
		title === siteConfig.current.name
			? siteConfig.current.name
			: `${title} - ${siteConfig.current.name}`
	);
</script>

<svelte:head>
	<title>{trueTitle}</title>
	<meta name="description" content={description} />
	<meta name="keywords" content={keywords?.join(',')} />
	<meta name="author" content="lost-saint" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:site" content={siteConfig.current.url} />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={ogImage?.url} />
	<meta name="twitter:image:alt" content={title} />
	<meta name="twitter:creator" content="lost-saint" />
	<meta property="og:title" content={title} />
	<meta property="og:type" content="website" />
	<meta property="og:url" content={siteConfig.current.url + page.url.pathname} />
	<meta property="og:image" content={ogImage?.url} />
	<meta property="og:image:alt" content={title} />
	<meta property="og:image:width" content={ogImage?.width} />
	<meta property="og:image:height" content={ogImage?.height} />
	<meta property="og:description" content={description} />
	<meta property="og:site_name" content={siteConfig.current.name} />
	<meta property="og:locale" content="EN_US" />

	<meta name="mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-status-bar-style" content="default" />
	<meta name="apple-mobile-web-app-title" content={siteConfig.current.name} />
	<meta name="application-name" content={siteConfig.current.name} />
	<link rel="canonical" href={siteConfig.current.url + page.url.pathname} />
	<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" />
</svelte:head>
