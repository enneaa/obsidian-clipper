import { expect, test, vi } from 'vitest';
import browser from './browser-polyfill';
import { loadSettings } from './storage-utils';

type Store = Record<string, unknown>;

function storageArea(store: Store) {
	return {
		get: vi.fn(async (keys: string | string[] | null) => {
			if (keys === null) return { ...store };
			const list = Array.isArray(keys) ? keys : [keys];
			return Object.fromEntries(list.map(key => [key, store[key]]));
		}),
		set: vi.fn(async (items: Store) => {
			Object.assign(store, items);
		}),
		remove: vi.fn(async (keys: string | string[]) => {
			const list = Array.isArray(keys) ? keys : [keys];
			for (const key of list) delete store[key];
		}),
	};
}

test('migrates the removed saveToCloud behavior to addToObsidian', async () => {
	const sync: Store = {
		vaults: ['My Vault'],
		general_settings: {
			saveBehavior: 'saveToCloud',
			silentOpen: true,
		},
	};
	Object.assign(browser.storage.sync, storageArea(sync));
	Object.assign(browser.storage.local, storageArea({}));

	const settings = await loadSettings();

	expect(settings.saveBehavior).toBe('addToObsidian');
	// Other settings are preserved.
	expect(settings.vaults).toEqual(['My Vault']);
	expect(settings.silentOpen).toBe(true);
	// The legacy value is rewritten so the settings page shows the new value.
	expect((sync.general_settings as Record<string, unknown>).saveBehavior).toBe('addToObsidian');
});

test('keeps a cloud target save behavior as stored', async () => {
	const sync: Store = {
		vaults: ['My Vault'],
		general_settings: {
			saveBehavior: 'cloud:wd-1',
		},
	};
	Object.assign(browser.storage.sync, storageArea(sync));
	Object.assign(browser.storage.local, storageArea({}));

	const settings = await loadSettings();

	expect(settings.saveBehavior).toBe('cloud:wd-1');
	// The value is not rewritten on load; the cloud plugin validates the target.
	expect((sync.general_settings as Record<string, unknown>).saveBehavior).toBe('cloud:wd-1');
});
