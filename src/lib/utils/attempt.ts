type Attempt<T> = readonly [error: null, value: T] | readonly [error: Error, value: null];

export async function attempt<T>(promise: Promise<T>): Promise<Attempt<T>> {
	try {
		return [null, await promise];
	} catch (error) {
		return [error instanceof Error ? error : new Error(String(error), { cause: error }), null];
	}
}
