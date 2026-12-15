import { defineConfig } from 'vitest/config';

// Template fixtures assert a frozen instant formatted in the timezone the
// upstream tests were written in. Pin it before any worker starts so the suite
// gives the same result on every machine.
process.env.TZ = 'America/Los_Angeles';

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
