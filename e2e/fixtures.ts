import { test as base, chromium, expect, type BrowserContext, type Page } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

/** The unpacked Chromium build. Run `npm run build:chrome` before the tests. */
export const EXTENSION_PATH = path.join(__dirname, '..', 'dist');

export interface ExtensionFixtures {
	context: BrowserContext;
	extensionId: string;
	openPage: (file: string) => Promise<Page>;
	/** Write extension-local keys as the user's profile would. */
	setLocalStorage: (values: Record<string, unknown>) => Promise<void>;
	setSyncStorage: (values: Record<string, unknown>) => Promise<void>;
}

export const test = base.extend<ExtensionFixtures>({
	// eslint-disable-next-line no-empty-pattern
	context: async ({}, use) => {
		if (!fs.existsSync(path.join(EXTENSION_PATH, 'manifest.json'))) {
			throw new Error(`Missing ${EXTENSION_PATH}/manifest.json. Run "npm run build:chrome" first.`);
		}

		const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'owc-e2e-'));
		const context = await chromium.launchPersistentContext(userDataDir, {
			// CI downloads the bundled Chromium (new headless supports extensions).
			// PW_CHANNEL / PW_EXECUTABLE_PATH point the same tests at a local build.
			channel: process.env.PW_EXECUTABLE_PATH ? undefined : process.env.PW_CHANNEL || 'chromium',
			executablePath: process.env.PW_EXECUTABLE_PATH || undefined,
			args: [
				`--disable-extensions-except=${EXTENSION_PATH}`,
				`--load-extension=${EXTENSION_PATH}`,
				'--no-sandbox',
			],
		});

		await use(context);

		await context.close();
		fs.rmSync(userDataDir, { recursive: true, force: true });
	},

	extensionId: async ({ context }, use) => {
		const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
		await use(new URL(worker.url()).host);
	},

	openPage: async ({ context, extensionId }, use) => {
		const pages: Page[] = [];
		await use(async (file: string) => {
			const page = await context.newPage();
			pages.push(page);
			await page.goto(`chrome-extension://${extensionId}/${file}`);
			return page;
		});
		for (const page of pages) await page.close();
	},

	setLocalStorage: async ({ openPage }, use) => {
		await use(async (values: Record<string, unknown>) => {
			const page = await openPage('popup.html');
			await page.evaluate(async (entries) => {
				await chrome.storage.local.set(entries);
			}, values);
			await page.close();
		});
	},

	setSyncStorage: async ({ openPage }, use) => {
		await use(async (values: Record<string, unknown>) => {
			const page = await openPage('popup.html');
			await page.evaluate(async (entries) => {
				await chrome.storage.sync.set(entries);
			}, values);
			await page.close();
		});
	},
});

export { expect };

/** Text that would appear if a translation key was rendered verbatim. */
export function looksLikeKey(text: string): boolean {
	return /^[a-z]+(?:[A-Z][a-z0-9]*)+$/.test(text.trim());
}
