import { defineConfig } from '@playwright/test';

// Chromium end-to-end tests load the built extension from `dist`, so run
// `npm run build:chrome` first.
export default defineConfig({
	testDir: './e2e',
	timeout: 60_000,
	expect: { timeout: 10_000 },
	// Extensions need a persistent profile, so each worker owns a browser. One
	// worker keeps the profile setup predictable on CI runners.
	workers: 1,
	fullyParallel: false,
	reporter: process.env.CI ? 'line' : 'list',
	use: {
		trace: 'retain-on-failure',
	},
});
