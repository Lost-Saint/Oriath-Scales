/** A failed response, with the wait that Path of Exile requires after rate limiting us. */
export class HttpError extends Error {
	readonly retryAfterMs: number;

	constructor({ status, statusText, headers }: Response) {
		super(`HTTP ${status}: ${statusText}`);
		this.retryAfterMs = (Number(headers.get('Retry-After')) || 0) * 1000;
	}
}
