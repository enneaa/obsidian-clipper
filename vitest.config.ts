// Template date fixtures must not depend on the machine timezone. Pin the test
// process (and its workers) to UTC so `npm test` is deterministic everywhere.
process.env.TZ = 'UTC';

import { defineConfig } from 'vitest/config';

export default defineConfig({
	define: {
		DEBUG_MODE: false,
	},
	test: {
		include: ['src/**/*.test.ts'],
		globals: true,
		alias: {
			'webextension-polyfill': new URL('./src/utils/__mocks__/webextension-polyfill.ts', import.meta.url).pathname,
		},
	},
});
