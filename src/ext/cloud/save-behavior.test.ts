// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

async function loadModules(findResult: unknown) {
	const findCloudTargetById = vi.fn().mockResolvedValue(findResult);
	vi.doMock('./upload', () => ({ findCloudTargetById }));
	const saveBehavior = await import('./save-behavior');
	const storage = await import('../../utils/storage-utils');
	return { ...saveBehavior, storage, findCloudTargetById };
}

beforeEach(() => {
	vi.resetModules();
	document.documentElement.lang = 'en';
});

afterEach(() => {
	vi.doUnmock('./upload');
	vi.restoreAllMocks();
});

it('keeps a cloud save behavior whose target still exists', async () => {
	const { ensureCloudSaveBehaviorTarget, storage } = await loadModules({
		target: { id: 'wd-1', name: 'Alpha' },
		adapter: { typeLabel: 'WebDAV' },
	});
	await storage.saveSettings({ saveBehavior: 'cloud:wd-1' });

	expect(await ensureCloudSaveBehaviorTarget()).toBe('cloud:wd-1');
	expect(storage.generalSettings.saveBehavior).toBe('cloud:wd-1');
});

it('falls back to addToObsidian and writes it back when the target is gone', async () => {
	const { ensureCloudSaveBehaviorTarget, storage } = await loadModules(null);
	await storage.saveSettings({ saveBehavior: 'cloud:deleted' });

	expect(await ensureCloudSaveBehaviorTarget()).toBe('addToObsidian');
	expect(storage.generalSettings.saveBehavior).toBe('addToObsidian');
});

it('parses only cloud-prefixed values', async () => {
	const { getCloudTargetId, isCloudSaveBehavior, formatCloudSaveTargetLabel } =
		await loadModules(null);

	expect(isCloudSaveBehavior('cloud:wd-1')).toBe(true);
	expect(isCloudSaveBehavior('addToObsidian')).toBe(false);
	expect(getCloudTargetId('cloud:wd-1')).toBe('wd-1');
	expect(getCloudTargetId('cloud:')).toBeNull();
	expect(getCloudTargetId('saveFile')).toBeNull();
	expect(formatCloudSaveTargetLabel('Alpha')).toBe('Save to Alpha');
});
