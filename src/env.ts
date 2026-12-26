import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_EXILE_CONTACT_EMAIL: {
		description: 'Contact address included in requests to the Path of Exile API.',
		// Optional: without a schema, SvelteKit refuses to start when the variable is unset.
		schema: (value) => value
	}
});
