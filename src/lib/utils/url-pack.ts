/** Longer than any real item, and short enough that a crafted link can't unpack to gigabytes. */
const MAX_PACKED_LENGTH = 20_000;

const pipe = (data: BlobPart, transform: CompressionStream | DecompressionStream) =>
	new Response(new Blob([data]).stream().pipeThrough(transform));

/** Turns a value into gzipped JSON that is safe to put in an address. */
export async function packForUrl(value: unknown): Promise<string> {
	const gzipped = pipe(JSON.stringify(value), new CompressionStream('gzip'));
	const bytes = new Uint8Array(await gzipped.arrayBuffer());
	return btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replaceAll('=', '');
}

/** Rejects when the text isn't something `packForUrl` made. */
export async function unpackFromUrl(packed: string): Promise<unknown> {
	if (packed.length > MAX_PACKED_LENGTH) throw new Error('Packed value is too long');
	const binary = atob(packed.replaceAll('-', '+').replaceAll('_', '/'));
	const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
	return pipe(bytes, new DecompressionStream('gzip')).json();
}
