import { HttpError } from '#lib/server/services/http-error.js';
import { attempt } from '#lib/utils/attempt.js';

type Options<T> = {
	name: string;
	/** Served until the first successful load. */
	fallback: T;
	load: () => Promise<T>;
	ttlMs: number;
	/**
	 * How long to wait after a failed load, so an outage doesn't slow every request. A longer
	 * `Retry-After` wins.
	 */
	retryMs?: number;
};

/**
 * In-memory cache that reloads when it expires. Concurrent callers share one load, and a failed
 * load keeps the last good value, so the returned function never rejects.
 */
export function createRefreshingCache<T>({
	name,
	fallback,
	load,
	ttlMs,
	retryMs = 60 * 1000
}: Options<T>): () => Promise<T> {
	let value = fallback;
	let refreshAt = 0;
	let pending: Promise<void> | null = null;

	async function refresh(): Promise<void> {
		const [error, fresh] = await attempt(load());
		if (error) {
			console.error(`Failed to refresh ${name}:`, error);
			const requiredMs = error instanceof HttpError ? error.retryAfterMs : 0;
			refreshAt = Date.now() + Math.max(retryMs, requiredMs);
			return;
		}
		value = fresh;
		refreshAt = Date.now() + ttlMs;
	}

	return async () => {
		if (Date.now() >= refreshAt) {
			pending ??= refresh().finally(() => {
				pending = null;
			});
			await pending;
		}
		return value;
	};
}
