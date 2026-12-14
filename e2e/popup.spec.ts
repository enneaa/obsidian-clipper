import { test, expect, looksLikeKey } from './fixtures';

test('popup renders the clip form with translated labels', async ({ openPage }) => {
	const page = await openPage('popup.html');

	await expect(page.locator('#popup-header')).toBeVisible();
	await expect(page.locator('#clip-btn')).toBeVisible();
	await expect(page.locator('#note-name-field')).toHaveAttribute('placeholder', /.+/);

	// An extension page cannot be clipped, so the popup either fills the template
	// picker or explains why this page is not supported. Both paths prove the
	// popup initialized instead of failing silently.
	await expect.poll(async () => {
		const count = await page.locator('#template-select option').count();
		const error = (await page.locator('.error-message').first().textContent())?.trim() || '';
		return count > 1 || error.length > 0;
	}, { timeout: 15_000 }).toBeTruthy();

	// Labels come from the locale files, never from raw keys.
	const bareKeys = await page.evaluate(() =>
		Array.from(document.querySelectorAll('[data-i18n]'))
			.filter(element => element.getClientRects().length > 0)
			.map(element => ({ key: element.getAttribute('data-i18n') || '', text: element.textContent || '' }))
			.filter(({ key, text }) => text.trim() === key.trim())
			.map(({ key }) => key)
	);
	expect(bareKeys.filter(looksLikeKey)).toEqual([]);

	// The form stays inside the popup viewport.
	const overflow = await page.evaluate(() =>
		document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(1);
});

test('popup exposes the page actions in the header', async ({ openPage }) => {
	const page = await openPage('popup.html');

	for (const id of ['#highlighter-mode', '#reader-mode', '#embedded-mode', '#open-settings']) {
		await expect(page.locator(id)).toBeVisible();
	}
});
