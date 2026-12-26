import { PUBLIC_EXILE_CONTACT_EMAIL } from '$app/env/private';
import { HttpError } from '#lib/server/services/http-error.js';

/** Loads JSON from Path of Exile. Rejects on any failure, so callers can keep their last value. */
export async function fetchPoeJson(url: string, timeoutMs: number): Promise<unknown> {
	const response = await fetch(url, {
		headers: {
			'User-Agent': `OAuth oriath-scales/1.0.0 (contact: ${PUBLIC_EXILE_CONTACT_EMAIL})`,
			Accept: 'application/json'
		},
		signal: AbortSignal.timeout(timeoutMs)
	});
	if (!response.ok) throw new HttpError(response);
	return response.json();
}
