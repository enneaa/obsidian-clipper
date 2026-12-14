import { test, expect } from './fixtures';

test('template directory lists, previews, and filters templates', async ({ openPage }) => {
	const page = await openPage('settings.html');

	await page.locator('#template-directory-btn').click();
	const modal = page.locator('#template-directory-modal');
	await expect(modal).toBeVisible();

	const items = page.locator('#template-directory-list li');
	await expect.poll(async () => items.count()).toBeGreaterThan(0);

	// The bundled directory is used when no URL is configured.
	await expect(page.locator('#template-directory-source-status')).not.toBeEmpty();

	await items.first().click();
	await expect(page.locator('#template-directory-preview')).not.toBeEmpty();
	await expect(page.locator('#template-directory-preview')).toContainText(/./);

	// A search that matches nothing shows the empty state.
	await page.locator('#template-directory-search').fill('zzz-no-such-template');
	await expect(page.locator('#template-directory-list .template-directory-empty')).toBeVisible();

	await page.locator('#template-directory-search').fill('');
	await expect.poll(async () => items.count()).toBeGreaterThan(0);

	// Refresh keeps the directory usable.
	await page.locator('#template-directory-refresh-btn').click();
	await expect.poll(async () => items.count()).toBeGreaterThan(0);
});
