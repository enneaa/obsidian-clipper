import { test, expect } from './fixtures';
import { startWebdavMock } from './webdav-mock';

const PASSPHRASE = 'correct horse battery staple';

test('sync writes an encrypted file through a WebDAV target', async ({ openPage, setLocalStorage, setSyncStorage }) => {
	const mock = await startWebdavMock();

	try {
		await setSyncStorage({
			webdavs: [{ type: 'webdav', id: 'e2e', name: 'E2E WebDAV', url: mock.url, username: 'user' }],
			active_webdav_id: 'e2e',
		});
		await setLocalStorage({
			webdav_e2e: 'secret',
			sync_settings: {
				enabled: true,
				targetType: 'webdav',
				targetId: 'e2e',
				deviceId: 'e2e-device',
				deviceName: 'E2E device',
				lastSyncAt: '',
				lastRevision: 0,
				lastStatus: 'never',
			},
		});

		const page = await openPage('settings.html');
		await page.locator('#sidebar li[data-section="sync"]').click();
		await expect(page.locator('#sync-section')).toHaveClass(/active/);
		await expect(page.locator('#sync-enabled-toggle')).toBeChecked();
		await expect.poll(async () => page.locator('#sync-target-select option').count()).toBeGreaterThan(1);

		// Unlock the session with a passphrase.
		await page.locator('#sync-set-passphrase-btn').click();
		await page.locator('#sync-new-passphrase').fill(PASSPHRASE);
		await page.locator('#sync-confirm-passphrase').fill(PASSPHRASE);
		await page.locator('#sync-passphrase-save-btn').click();
		await expect(page.locator('#sync-passphrase-modal')).toBeHidden();

		// First sync reads an empty remote, previews the merge, then writes.
		await page.locator('#sync-now-btn').click();
		await expect(page.locator('#sync-preview-modal')).toBeVisible();
		await page.locator('#sync-preview-confirm-btn').click();

		await expect(page.locator('#sync-action-status')).toHaveClass(/is-success/);

		const put = mock.requests.find(request => request.startsWith('PUT'));
		expect(put).toBeTruthy();
		const remote = mock.files.get('/dav/.obsidian-web-clipper/sync.json');
		expect(remote).toBeTruthy();
		// The remote file is ciphertext: the passphrase never leaves the device.
		expect(remote).not.toContain(PASSPHRASE);

		// The audit log records the run without secrets.
		const entry = page.locator('#sync-audit-list .sync-audit-entry').first();
		await expect(entry).toBeVisible();
		await expect(entry).not.toContainText(PASSPHRASE);
	} finally {
		await mock.close();
	}
});

test('a locked session does not touch the network', async ({ openPage, setLocalStorage, setSyncStorage }) => {
	const mock = await startWebdavMock();

	try {
		await setSyncStorage({
			webdavs: [{ type: 'webdav', id: 'e2e', name: 'E2E WebDAV', url: mock.url, username: 'user' }],
			active_webdav_id: 'e2e',
		});
		await setLocalStorage({
			webdav_e2e: 'secret',
			sync_settings: {
				enabled: true,
				targetType: 'webdav',
				targetId: 'e2e',
				deviceId: 'e2e-device',
				deviceName: 'E2E device',
				lastSyncAt: '',
				lastRevision: 0,
				lastStatus: 'never',
			},
		});

		const page = await openPage('settings.html');
		await page.locator('#sidebar li[data-section="sync"]').click();
		await expect(page.locator('#sync-enabled-toggle')).toBeChecked();

		const before = mock.requests.length;
		await page.locator('#sync-now-btn').click();

		// Without a passphrase the engine stops before any request is made.
		await expect(page.locator('#sync-passphrase-modal')).toBeVisible();
		expect(mock.requests.length).toBe(before);
	} finally {
		await mock.close();
	}
});
