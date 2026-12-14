import { test, expect, looksLikeKey } from './fixtures';

test('settings page loads the sections and switches between them', async ({ openPage }) => {
	const page = await openPage('settings.html');

	await expect(page.locator('#sidebar')).toBeVisible();
	await expect(page.locator('#general-section')).toHaveClass(/active/);

	await page.locator('#sidebar li[data-section="reader"]').click();
	await expect(page.locator('#reader-section')).toHaveClass(/active/);

	await page.locator('#sidebar li[data-section="general"]').click();
	await expect(page.locator('#general-section')).toHaveClass(/active/);
});

test('settings page translates labels and keeps them inside the layout', async ({ openPage }) => {
	const page = await openPage('settings.html');

	const bareKeys = await page.evaluate(() =>
		Array.from(document.querySelectorAll('[data-i18n]'))
			// Hidden sections and closed modals translate when they are shown.
			.filter(element => element.getClientRects().length > 0)
			.map(element => ({ key: element.getAttribute('data-i18n') || '', text: element.textContent || '' }))
			.filter(({ key, text }) => text.trim() === key.trim())
			.map(({ key }) => key)
	);
	expect(bareKeys.filter(looksLikeKey)).toEqual([]);

	const overflow = await page.evaluate(() =>
		document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(1);
});

test('the template editor opens for a template', async ({ openPage }) => {
	const page = await openPage('settings.html');

	await expect.poll(async () => page.locator('#template-list li').count()).toBeGreaterThan(0);
	await page.locator('#template-list li').first().click();

	await expect(page.locator('.knap-editor').first()).toBeVisible();
});
