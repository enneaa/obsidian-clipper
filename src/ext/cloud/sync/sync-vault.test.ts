// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import browser from '../../../utils/browser-polyfill';
import { gitRepoTarget } from '../adapters/git-repo';
import { webdavTarget } from '../adapters/webdav';
import { SyncSettings } from './sync-settings';
import { SyncCryptoError } from './sync-crypto';
import {
	collectVaultItems,
	decryptVaultItems,
	encryptVaultItems,
	listVaultItems,
	loadVaultSettings,
	mergeVaultItems,
	setVaultItemEnabled,
	VaultItem,
} from './sync-vault';

const ITERATIONS = 10_000;

const settings: SyncSettings = {
	enabled: true,
	targetType: 'gitRepo',
	targetId: 'g1',
	deviceId: 'device-a',
	deviceName: 'Test device',
	lastSyncAt: '',
	lastRevision: 0,
	lastStatus: 'never',
};

const providers = [
	{ id: 'p1', name: 'OpenAI', baseUrl: 'https://api.openai.com', apiKey: 'sk-one' },
	{ id: 'p2', name: 'Local', baseUrl: 'http://localhost', apiKey: 'sk-two' },
];

function mockStorage(vaultSettings: Record<string, unknown> = {}) {
	let localData: Record<string, any> = {
		sync_settings: settings,
		vault_settings: vaultSettings,
		webdav_w1: 'webdav-password',
		git_repo_g1: 'git-token',
	};

	vi.spyOn(browser.storage.sync, 'get').mockImplementation(async () => ({
		interpreter_settings: { providers },
	}));
	vi.spyOn(browser.storage.local, 'get').mockImplementation(async (keys?: any) => {
		if (keys === null || keys === undefined) return { ...localData };
		const requested = Array.isArray(keys) ? keys : [keys];
		const result: Record<string, any> = {};
		for (const key of requested) {
			if (key in localData) result[key] = localData[key];
		}
		return result;
	});
	vi.spyOn(browser.storage.local, 'set').mockImplementation(async (items: any) => {
		Object.assign(localData, items);
	});
	return { getLocal: () => localData };
}

beforeEach(() => {
	vi.spyOn(gitRepoTarget, 'list').mockResolvedValue([{
		type: 'gitRepo', id: 'g1', name: 'Sync repo', provider: 'github', owner: 'o', repo: 'r', branch: 'main',
	}]);
	vi.spyOn(webdavTarget, 'list').mockResolvedValue([{
		type: 'webdav', id: 'w1', name: 'Notes WebDAV', url: 'https://dav.example.com', username: 'u',
	}]);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('secret vault opt-in', () => {
	it('is disabled with no items by default', async () => {
		mockStorage();

		expect(await loadVaultSettings()).toEqual({ enabled: false, items: [], revoked: [] });
		expect(await collectVaultItems([], settings)).toEqual([]);
		expect(mergeVaultItems({
			enabled: false,
			localEnabled: ['provider:p1'],
			localItems: [{ key: 'provider:p1', kind: 'provider', id: 'p1', secret: 'sk-one' }],
			remoteItems: [],
			revoked: [],
		})).toEqual({ items: [], toApply: [], removed: [] });
	});

	it('lists only non-transport secrets and collects only opted-in items', async () => {
		mockStorage({ enabled: true, items: ['provider:p1', 'cloudTarget:webdav:w1', 'cloudTarget:gitRepo:g1'], revoked: [] });

		const descriptors = await listVaultItems(settings);
		expect(descriptors.map(item => item.key)).toEqual([
			'provider:p1',
			'provider:p2',
			'cloudTarget:webdav:w1',
		]);
		expect(descriptors.find(item => item.key === 'cloudTarget:gitRepo:g1')).toBeUndefined();
		expect(descriptors.find(item => item.key === 'provider:p1')?.enabled).toBe(true);

		const items = await collectVaultItems(
			['provider:p1', 'provider:p2', 'cloudTarget:webdav:w1', 'cloudTarget:gitRepo:g1'],
			settings
		);
		expect(items).toEqual([
			{ key: 'provider:p1', kind: 'provider', id: 'p1', secret: 'sk-one' },
			{ key: 'provider:p2', kind: 'provider', id: 'p2', secret: 'sk-two' },
			{ key: 'cloudTarget:webdav:w1', kind: 'cloudTarget', id: 'w1', targetType: 'webdav', secret: 'webdav-password' },
		]);
	});

	it('never collects the credentials of the sync transport target', async () => {
		mockStorage({ enabled: true, items: ['cloudTarget:gitRepo:g1'], revoked: [] });

		expect(await collectVaultItems(['cloudTarget:gitRepo:g1'], settings)).toEqual([]);
	});

	it('removes revoked items from the merged vault', async () => {
		mockStorage({ enabled: true, items: [], revoked: ['provider:p1'] });

		const result = mergeVaultItems({
			enabled: true,
			localEnabled: [],
			localItems: [],
			remoteItems: [
				{ key: 'provider:p1', kind: 'provider', id: 'p1', secret: 'sk-one' },
				{ key: 'provider:p2', kind: 'provider', id: 'p2', secret: 'sk-two' },
			],
			revoked: ['provider:p1'],
		});

		expect(result.items.map(item => item.key)).toEqual(['provider:p2']);
		expect(result.removed).toEqual(['provider:p1']);
	});

	it('records a revocation when an item is turned off', async () => {
		const storage = mockStorage({ enabled: true, items: ['provider:p1'], revoked: [] });

		await setVaultItemEnabled('provider:p1', true);
		expect(storage.getLocal().vault_settings.items).toContain('provider:p1');

		await setVaultItemEnabled('provider:p1', false);
		expect(storage.getLocal().vault_settings.items).not.toContain('provider:p1');
		expect(storage.getLocal().vault_settings.revoked).toContain('provider:p1');
	});
});

describe('secret vault encryption', () => {
	const items: VaultItem[] = [
		{ key: 'provider:p1', kind: 'provider', id: 'p1', secret: 'sk-secret-value' },
		{ key: 'cloudTarget:webdav:w1', kind: 'cloudTarget', id: 'w1', targetType: 'webdav', secret: 'dav-password' },
	];

	it('round-trips opted-in items without plaintext in the envelope', async () => {
		const envelope = await encryptVaultItems(items, 'passphrase-123', ITERATIONS);
		expect(envelope.format).toBe('obsidian-web-clipper-vault');
		expect(JSON.stringify(envelope)).not.toContain('sk-secret-value');
		expect(JSON.stringify(envelope)).not.toContain('dav-password');

		await expect(decryptVaultItems(envelope, 'passphrase-123')).resolves.toEqual(items);
	});

	it('rejects a wrong passphrase', async () => {
		const envelope = await encryptVaultItems(items, 'passphrase-123', ITERATIONS);
		await expect(decryptVaultItems(envelope, 'wrong-passphrase')).rejects.toMatchObject({
			code: 'decryption_failed',
		});
	});

	it('rejects tampered vault envelopes', async () => {
		const envelope = await encryptVaultItems(items, 'passphrase-123', ITERATIONS);
		const tampered = { ...envelope, ciphertext: `${envelope.ciphertext.slice(0, -4)}AAAA` };

		await expect(decryptVaultItems(tampered, 'passphrase-123')).rejects.toBeInstanceOf(SyncCryptoError);
	});
});
