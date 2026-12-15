import http from 'http';
import type { AddressInfo } from 'net';
import { test, expect } from './fixtures';

const ARTICLE = `<!DOCTYPE html>
<html>
	<head><title>Menu clipping fixture</title></head>
	<body>
		<article>
			<h1>Menu clipping fixture</h1>
			<p>${'A paragraph of article text the clipper can extract. '.repeat(20)}</p>
			<p>${'Another paragraph so the content area has height. '.repeat(20)}</p>
		</article>
	</body>
</html>`;

test('the more menu opens above the content area instead of being clipped', async ({ context, extensionId }) => {
	const server = http.createServer((_request, response) => {
		response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
		response.end(ARTICLE);
	});
	await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as AddressInfo;

	try {
		const article = await context.newPage();
		await article.goto(`http://127.0.0.1:${port}/article.html`);

		const popupUrl = `chrome-extension://${extensionId}/popup.html`;
		const popup = await context.newPage();
		await popup.setViewportSize({ width: 400, height: 600 });
		await popup.goto(popupUrl);

		// A popup opened as a tab is its own active tab. Activate the article tab,
		// then reload the popup while it is in the background so it initializes
		// against the clipable page.
		await popup.evaluate(async () => {
			const tabs = await chrome.tabs.query({});
			const target = tabs.find(tab => tab.url?.startsWith('http://'));
			if (target?.id) await chrome.tabs.update(target.id, { active: true });
		});
		await popup.reload();

		await expect.poll(async () => popup.locator('#more-dropdown .menu-item').count(), { timeout: 20_000 })
			.toBeGreaterThan(1);

		await popup.bringToFront();
		await popup.locator('#more-btn').click();

		const menu = popup.locator('#more-dropdown');
		await expect(menu).toBeVisible();

		const items = menu.locator('.menu-item');
		const itemCount = await items.count();
		expect(itemCount).toBeGreaterThanOrEqual(2);

		// Every action has to stay fully visible. A clipped ancestor removes the
		// top rows from the viewport, which fails this check.
		for (let index = 0; index < itemCount; index += 1) {
			await expect(items.nth(index)).toBeInViewport({ ratio: 1 });
		}

		// Hit-testing proves the menu paints above the note content: a clipped or
		// covered point resolves to the textarea instead of the menu.
		const points = await popup.evaluate(() => {
			const menuElement = document.querySelector('#more-dropdown') as HTMLElement;
			const footer = document.querySelector('.clipper-footer') as HTMLElement;
			const rect = menuElement.getBoundingClientRect();
			const corners = [
				[rect.left + 4, rect.top + 4],
				[rect.right - 4, rect.top + 4],
				[rect.left + 4, rect.bottom - 4],
				[rect.right - 4, rect.bottom - 4],
				[(rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2],
			];

			return {
				footerOverflow: getComputedStyle(footer).overflow,
				corners: corners.map(([x, y]) => {
					const element = document.elementFromPoint(x, y);
					return { x: Math.round(x), y: Math.round(y), insideMenu: !!element && menuElement.contains(element) };
				}),
			};
		});

		expect(points.footerOverflow).toBe('visible');
		for (const corner of points.corners) {
			expect(corner.insideMenu, `menu is covered at ${corner.x},${corner.y}`).toBeTruthy();
		}
	} finally {
		// The browser keeps the article page connection alive; close it so the
		// server can shut down.
		server.closeAllConnections();
		await new Promise<void>(resolve => server.close(() => resolve()));
	}
});
