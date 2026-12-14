import { test, expect, type ExtensionFixtures } from './fixtures';
import type { Page } from '@playwright/test';

async function horizontalOverflow(page: Page): Promise<number> {
	return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function useLanguage(setLocalStorage: ExtensionFixtures['setLocalStorage'], language: string): Promise<void> {
	await setLocalStorage({ language });
}

test('Arabic settings page lays out right to left without overflow', async ({ openPage, setLocalStorage }) => {
	await useLanguage(setLocalStorage, 'ar');

	const page = await openPage('settings.html');
	await expect(page.locator('#sidebar')).toBeVisible();

	await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
	await expect(page.locator('html')).toHaveClass(/mod-rtl/);
	expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

	const sidebar = await page.locator('#sidebar').boundingBox();
	const content = await page.locator('#content').boundingBox();
	expect(sidebar && content && sidebar.x > content.x).toBeTruthy();

	// Translated Arabic text stays inside its column.
	await expect(page.locator('#general-section h2')).toContainText(/[\u0600-\u06FF]/);
	const clipped = await page.locator('#general-section').evaluate(section =>
		Array.from(section.querySelectorAll('.setting-item-description'))
			.filter(element => element.scrollWidth > element.clientWidth + 1)
			.length
	);
	expect(clipped).toBe(0);
});

test('Arabic popup stays inside its viewport', async ({ openPage, setLocalStorage }) => {
	await useLanguage(setLocalStorage, 'ar');

	const page = await openPage('popup.html');
	await expect(page.locator('#popup-header')).toBeVisible();

	await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
	expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

	// The more menu is anchored to the inline-end edge, which is the left side in RTL.
	const insetEnd = await page.locator('#more-dropdown').evaluate(element =>
		getComputedStyle(element).insetInlineEnd || getComputedStyle(element).left
	);
	expect(insetEnd).toBe('0px');
});

test('Arabic template directory modal mirrors its panes', async ({ openPage, setLocalStorage }) => {
	await useLanguage(setLocalStorage, 'ar');

	const page = await openPage('settings.html');
	await page.locator('#template-directory-btn').click();
	const modal = page.locator('#template-directory-modal .modal');
	await expect(modal).toBeVisible();

	const list = await page.locator('#template-directory-list').boundingBox();
	const preview = await page.locator('#template-directory-preview').boundingBox();
	expect(list && preview && list.x > preview.x).toBeTruthy();

	const overflow = await modal.evaluate(element => element.scrollWidth - element.clientWidth);
	expect(overflow).toBeLessThanOrEqual(1);
});

test('Arabic sync section renders its controls and audit log', async ({ openPage, setLocalStorage }) => {
	await useLanguage(setLocalStorage, 'ar');

	const page = await openPage('settings.html');
	await page.locator('#sidebar li[data-section="sync"]').click();
	await expect(page.locator('#sync-section')).toHaveClass(/active/);

	for (const id of ['#sync-set-passphrase-btn', '#sync-now-btn']) {
		await expect(page.locator(id)).toBeVisible();
	}
	// Empty lists have no height, so the surrounding blocks and their empty
	// states are what must stay visible.
	await expect(page.locator('.sync-audit')).toBeVisible();
	await expect(page.locator('.sync-devices')).toBeVisible();
	await expect(page.locator('#sync-audit-empty')).toBeVisible();
	// The toggle input is hidden behind its switch.
	await expect(page.locator('#sync-enabled-toggle')).toBeHidden();
	await expect(page.locator('#sync-section .checkbox-container').first()).toBeVisible();

	expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
});

test('Hebrew and Persian also use the RTL layout', async ({ context, extensionId }) => {
	for (const language of ['he', 'fa']) {
		const page = await context.newPage();
		await page.goto(`chrome-extension://${extensionId}/popup.html`);
		await page.evaluate(async lang => {
			await chrome.storage.local.set({ language: lang });
		}, language);
		await page.reload();

		await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
		expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
		await page.close();
	}
});
