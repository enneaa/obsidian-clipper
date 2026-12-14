// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compressToUTF16 } from 'lz-string';
import browser from '../../../utils/browser-polyfill';
import { templates } from '../../../managers/template-manager';
import { gitRepoTarget } from '../adapters/git-repo';
import { RemoteClient, RemoteConflictError } from '../types';
import { decryptSyncPayload, encryptSyncPayload } from './sync-crypto';
import { decryptVaultItems, encryptVaultItems } from './sync-vault';
import { loadSyncAudit } from './sync-audit';
import { loadDeviceRecords } from './sync-devices';
import {
	SYNC_FILE_PATH,
	SyncError,
	applyPendingSync,
	cancelPendingSync,
	prepareSync,
	resolvePendingSyncConflicts,
} from './sync-engine';

const PASSPHRASE = 'correct horse battery staple';
const ITERATIONS = 10_000;

function templateFixture() {
	return {
		id: 't1',
		name: 'Article',
		behavior: 'create',
		noteNameFormat: '{{title}}',
		path: 'Clippings',
		noteContentFormat: '{{content}}',
		properties: [{ id: 'p1', name: 'title', value: '{{title}}', type: 'text' }],
		triggers: ['example.com'],
	};
}

function syncSettings(overrides: Record<string, unknown> = {}) {
	return {
		enabled: true,
		targetType: 'gitRepo',
		targetId: 'g1',
		deviceId: 'device-a',
		deviceName: 'Test device',
		lastSyncAt: '',
		lastRevision: 0,
		lastStatus: 'never',
		...overrides,
	};
}

function storageFixture(settingsOverrides: Record<string, unknown> = {}) {
	return {
		general_settings: {
			showMoreActionsButton: true,
			betaFeatures: false,
			legacyMode: false,
			silentOpen: false,
			openBehavior: 'popup',
			saveBehavior: 'addToObsidian',
		},
		vaults: ['My Vault'],
		highlighter_settings: {
			highlighterEnabled: true,
			alwaysShowHighlights: false,
			highlightBehavior: 'highlight-inline',
		},
		reader_settings: {
			fontSize: 16,
			lineHeight: 1.6,
			maxWidth: 38,
			appearance: 'auto',
			fonts: [],
			defaultFont: '',
			blendImages: true,
			colorLinks: false,
			followLinks: true,
			pinPlayer: true,
			autoScroll: true,
			highlightActiveLine: true,
			customCss: '',
		},
		interpreter_settings: {
			interpreterModel: '',
			models: [],
			providers: [{ id: 'p1', name: 'OpenAI', baseUrl: 'https://api.example.com', apiKey: 'sk-local' }],
			interpreterEnabled: false,
			interpreterAutoRun: false,
			defaultPromptContext: '',
		},
		property_types: [{ name: 'title', type: 'text' }],
		template_list: ['t1'],
		template_t1: [compressToUTF16(JSON.stringify(templateFixture()))],
		sync_settings: syncSettings(settingsOverrides),
	};
}

function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

function mockStorage(
	fixture: Record<string, any> = storageFixture(),
	localOverrides: Record<string, any> = {}
) {
	let syncData = clone(fixture);
	let localData: Record<string, any> = {};
	if (syncData.sync_settings) {
		localData.sync_settings = clone(syncData.sync_settings);
		delete syncData.sync_settings;
	}
	Object.assign(localData, clone(localOverrides));

	const syncGet = vi.spyOn(browser.storage.sync, 'get').mockImplementation(async (keys?: any) => {
		if (keys === null || keys === undefined) return clone(syncData);
		const requested = Array.isArray(keys) ? keys : [keys];
		const result: Record<string, any> = {};
		for (const key of requested) {
			if (key in syncData) result[key] = clone(syncData[key]);
		}
		return result;
	});
	const syncSet = vi.spyOn(browser.storage.sync, 'set').mockImplementation(async (items: any) => {
		Object.assign(syncData, clone(items));
	});
	const syncRemove = vi.fn(async (keys: string[]) => {
		for (const key of keys) delete syncData[key];
	});
	(browser.storage.sync as any).remove = syncRemove;

	const localGet = vi.spyOn(browser.storage.local, 'get').mockImplementation(async (keys?: any) => {
		if (keys === null || keys === undefined) return clone(localData);
		const requested = Array.isArray(keys) ? keys : [keys];
		const result: Record<string, any> = {};
		for (const key of requested) {
			if (key in localData) result[key] = clone(localData[key]);
		}
		return result;
	});
	const localSet = vi.spyOn(browser.storage.local, 'set').mockImplementation(async (items: any) => {
		Object.assign(localData, clone(items));
	});

	return {
		syncGet,
		syncSet,
		syncRemove,
		localGet,
		localSet,
		getSync: () => syncData,
		getLocal: () => localData,
	};
}

function mockGitTarget(client: Partial<RemoteClient>) {
	vi.spyOn(gitRepoTarget, 'list').mockResolvedValue([{
		type: 'gitRepo',
		id: 'g1',
		name: 'Git',
		provider: 'github',
		owner: 'owner',
		repo: 'repo',
		branch: 'main',
	}] as any);
	return vi.spyOn(gitRepoTarget, 'createClient').mockReturnValue({
		upload: vi.fn(async () => {}),
		ping: vi.fn(async () => {}),
		getFileRevision: vi.fn(async () => null),
		uploadIfUnchanged: vi.fn(async () => {}),
		...client,
	} as RemoteClient);
}

async function encryptedRemotePayload(pkg: unknown, passphrase = PASSPHRASE): Promise<string> {
	return JSON.stringify(await encryptSyncPayload(JSON.stringify(pkg), passphrase, ITERATIONS));
}

function remotePackageFixture(overrides: Record<string, unknown> = {}) {
	return {
		schemaVersion: 2,
		exportedAt: '2026-12-14T09:00:00.000Z',
		appVersion: '2.0.0',
		sync: {
			deviceId: 'device-b',
			revision: 1,
			updatedAt: '2026-12-14T09:00:00.000Z',
			tombstones: { templates: [], properties: [] },
		},
		data: { general: { vaults: ['Remote'] }, templates: [], properties: [] },
		...overrides,
	};
}

beforeEach(() => {
	templates.splice(0, templates.length);
	cancelPendingSync();
});

afterEach(() => {
	vi.restoreAllMocks();
	delete (browser.storage.sync as any).remove;
	templates.splice(0, templates.length);
	cancelPendingSync();
});

describe('sync engine configuration guards', () => {
	it('does not contact the target when sync is disabled', async () => {
		mockStorage(storageFixture({ enabled: false }));
		const listSpy = vi.spyOn(gitRepoTarget, 'list');
		const download = vi.fn();

		await expect(prepareSync({ decryptPassphrase: PASSPHRASE })).rejects.toMatchObject({ code: 'disabled' });
		expect(listSpy).not.toHaveBeenCalled();
		expect(download).not.toHaveBeenCalled();
	});

	it('does not contact the target when no target is configured', async () => {
		mockStorage(storageFixture({ targetId: null }));
		const listSpy = vi.spyOn(gitRepoTarget, 'list');
		const download = vi.fn();

		await expect(prepareSync({ decryptPassphrase: PASSPHRASE })).rejects.toMatchObject({ code: 'not_configured' });
		expect(listSpy).not.toHaveBeenCalled();
		expect(download).not.toHaveBeenCalled();
	});

	it('fails closed when the client cannot report a revision or write conditionally', async () => {
		mockStorage();
		const download = vi.fn(async () => null);
		const upload = vi.fn(async () => {});
		vi.spyOn(gitRepoTarget, 'list').mockResolvedValue([{
			type: 'gitRepo', id: 'g1', name: 'Git', provider: 'github',
			owner: 'owner', repo: 'repo', branch: 'main',
		}] as any);
		vi.spyOn(gitRepoTarget, 'createClient').mockReturnValue({
			upload,
			ping: vi.fn(async () => {}),
			download,
		} as RemoteClient);

		await expect(prepareSync({ decryptPassphrase: PASSPHRASE })).rejects.toMatchObject({
			code: 'unsupported_capability',
		});
		expect(download).not.toHaveBeenCalled();
		expect(upload).not.toHaveBeenCalled();
	});

	it('requires a passphrase before any target request', async () => {
		mockStorage();
		const createClient = vi.spyOn(gitRepoTarget, 'createClient');

		await expect(prepareSync({ decryptPassphrase: '' })).rejects.toMatchObject({ code: 'passphrase_required' });
		expect(createClient).not.toHaveBeenCalled();
	});
});

describe('sync engine prepare and apply', () => {
	it('does not write locally or remotely before the user confirms', async () => {
		const storage = mockStorage();
		const download = vi.fn(async () => null);
		const uploadIfUnchanged = vi.fn(async () => {});
		mockGitTarget({ download, uploadIfUnchanged });

		const preview = await prepareSync({ decryptPassphrase: PASSPHRASE });

		expect(preview.remoteExists).toBe(false);
		expect(preview.revision).toBe(1);
		expect(download).toHaveBeenCalledWith(SYNC_FILE_PATH);
		expect(uploadIfUnchanged).not.toHaveBeenCalled();
		expect(storage.syncSet).not.toHaveBeenCalled();
		expect(storage.getSync().general_settings).toEqual(storageFixture().general_settings);
	});

	it('uploads an encrypted v2 package with the recorded revision and then applies it locally', async () => {
		const storage = mockStorage();
		const uploaded: Array<{ content: string; expected: string | null }> = [];
		mockGitTarget({
			download: vi.fn(async () => null),
			uploadIfUnchanged: vi.fn(async (_path: string, content: string, expected: string | null) => {
				uploaded.push({ content, expected });
			}),
		});

		await prepareSync({ decryptPassphrase: PASSPHRASE });
		const result = await applyPendingSync();

		expect(result.revision).toBe(1);
		expect(uploaded).toHaveLength(1);
		// First sync: the write asserts that the file still does not exist.
		expect(uploaded[0].expected).toBeNull();

		// The remote payload must not contain plaintext configuration.
		expect(uploaded[0].content).not.toContain('My Vault');
		expect(uploaded[0].content).not.toContain('Article');
		expect(uploaded[0].content).not.toContain('sk-local');

		const decrypted = await decryptSyncPayload(JSON.parse(uploaded[0].content), PASSPHRASE);
		const remotePackage = JSON.parse(decrypted);
		expect(remotePackage.schemaVersion).toBe(2);
		expect(remotePackage.sync.deviceId).toBe('device-a');
		expect(remotePackage.data.general.vaults).toEqual(['My Vault']);
		expect(remotePackage.data.templates[0].id).toBe('t1');
		expect(remotePackage.data.interpreter.providers[0].apiKey).toBeUndefined();
		// The vault is opt-in: no vault block is emitted by default.
		expect(remotePackage.vault).toBeUndefined();

		expect(storage.getLocal().sync_settings.lastStatus).toBe('success');
		expect(storage.getSync().template_list).toEqual(['t1']);
		expect(storage.getSync().interpreter_settings.providers[0].apiKey).toBe('sk-local');
		expect(storage.getLocal().sync_baseline).toBeTruthy();
	});

	it('passes the recorded remote revision into the conditional write', async () => {
		mockStorage();
		const remote = await encryptedRemotePayload(remotePackageFixture({ data: { general: { vaults: ['Remote'] }, templates: [], properties: [] } }));
		let expectedToken: string | null | undefined;
		const uploadIfUnchanged = vi.fn(async (_path: string, _content: string, expected: string | null) => {
			expectedToken = expected;
		});
		mockGitTarget({
			getFileRevision: vi.fn(async () => ({ token: 'sha-1', size: remote.length })),
			download: vi.fn(async () => remote),
			uploadIfUnchanged,
		});

		await prepareSync({ decryptPassphrase: PASSPHRASE });
		await applyPendingSync();

		expect(uploadIfUnchanged).toHaveBeenCalledTimes(1);
		expect(expectedToken).toBe('sha-1');
	});

	it('refuses to write when the remote changed after the merge', async () => {
		const storage = mockStorage();
		const remote = await encryptedRemotePayload(remotePackageFixture());
		const getFileRevision = vi.fn()
			.mockResolvedValueOnce({ token: 'sha-1', size: 10 })
			.mockResolvedValueOnce({ token: 'sha-2', size: 20 });
		const uploadIfUnchanged = vi.fn(async () => {});
		mockGitTarget({ getFileRevision, download: vi.fn(async () => remote), uploadIfUnchanged });

		await prepareSync({ decryptPassphrase: PASSPHRASE });
		await expect(applyPendingSync()).rejects.toMatchObject({ code: 'remote_changed' });

		expect(uploadIfUnchanged).not.toHaveBeenCalled();
		expect(storage.syncSet).not.toHaveBeenCalled();
	});

	it('maps a conditional-write conflict to a remote change instead of overwriting', async () => {
		const storage = mockStorage();
		const remote = await encryptedRemotePayload(remotePackageFixture());
		mockGitTarget({
			getFileRevision: vi.fn(async () => ({ token: 'sha-1', size: 10 })),
			download: vi.fn(async () => remote),
			uploadIfUnchanged: vi.fn(async () => {
				throw new RemoteConflictError();
			}),
		});

		await prepareSync({ decryptPassphrase: PASSPHRASE });
		await expect(applyPendingSync()).rejects.toMatchObject({ code: 'remote_changed' });
		expect(storage.getSync().general_settings).toEqual(storageFixture().general_settings);
	});

	it('records device information after a successful sync', async () => {
		mockStorage();
		mockGitTarget({ download: vi.fn(async () => null) });

		await prepareSync({ decryptPassphrase: PASSPHRASE });
		await applyPendingSync();

		const devices = await loadDeviceRecords();
		expect(devices).toHaveLength(1);
		expect(devices[0].name).toBe('Test device');
		expect(devices[0].revision).toBe(1);
	});

	it('uploads only opted-in secrets in the vault', async () => {
		mockStorage(storageFixture(), {
			vault_settings: { enabled: true, items: ['provider:p1'], revoked: [] },
		});
		const uploaded: string[] = [];
		mockGitTarget({
			download: vi.fn(async () => null),
			uploadIfUnchanged: vi.fn(async (_path: string, content: string) => {
				uploaded.push(content);
			}),
		});

		await prepareSync({ decryptPassphrase: PASSPHRASE });
		await applyPendingSync();

		const remotePackage = JSON.parse(await decryptSyncPayload(JSON.parse(uploaded[0]), PASSPHRASE));
		expect(remotePackage.vault).toBeTruthy();
		await expect(decryptVaultItems(remotePackage.vault, PASSPHRASE)).resolves.toEqual([
			{ key: 'provider:p1', kind: 'provider', id: 'p1', secret: 'sk-local' },
		]);
	});

	it('passes the remote vault through untouched during automatic sync', async () => {
		mockStorage(storageFixture(), {
			vault_settings: { enabled: true, items: ['provider:p1'], revoked: [] },
		});
		const vault = await encryptVaultItems([
			{ key: 'provider:p1', kind: 'provider', id: 'p1', secret: 'remote-secret' },
		], PASSPHRASE, ITERATIONS);
		const remote = await encryptedRemotePayload(remotePackageFixture({ vault }));
		const uploaded: string[] = [];
		mockGitTarget({
			getFileRevision: vi.fn(async () => ({ token: 'sha-1', size: remote.length })),
			download: vi.fn(async () => remote),
			uploadIfUnchanged: vi.fn(async (_path: string, content: string) => {
				uploaded.push(content);
			}),
		});

		await prepareSync({ decryptPassphrase: PASSPHRASE, includeVault: false, trigger: 'auto-interval' });
		await applyPendingSync();

		// Automatic sync must not decrypt, re-encrypt, or drop the vault block.
		const remotePackage = JSON.parse(await decryptSyncPayload(JSON.parse(uploaded[0]), PASSPHRASE));
		expect(remotePackage.vault).toEqual(vault);
	});

	it('rejects a vault encrypted with a different passphrase without writing', async () => {
		const storage = mockStorage(storageFixture(), {
			vault_settings: { enabled: true, items: ['provider:p1'], revoked: [] },
		});
		const remotePackage = remotePackageFixture({
			vault: await encryptVaultItems([
				{ key: 'provider:p1', kind: 'provider', id: 'p1', secret: 'remote-secret' },
			], 'another passphrase', ITERATIONS),
		});
		const remote = await encryptedRemotePayload(remotePackage);
		mockGitTarget({
			getFileRevision: vi.fn(async () => ({ token: 'sha-1', size: remote.length })),
			download: vi.fn(async () => remote),
		});

		await expect(prepareSync({ decryptPassphrase: PASSPHRASE })).rejects.toMatchObject({
			code: 'wrong_passphrase',
		});
		expect(storage.syncSet).not.toHaveBeenCalled();
		expect(storage.getSync().general_settings).toEqual(storageFixture().general_settings);
	});

	it('rejects a tampered vault envelope without writing', async () => {
		const storage = mockStorage(storageFixture(), {
			vault_settings: { enabled: true, items: ['provider:p1'], revoked: [] },
		});
		const vault = await encryptVaultItems([
			{ key: 'provider:p1', kind: 'provider', id: 'p1', secret: 'remote-secret' },
		], PASSPHRASE, ITERATIONS);
		const remotePackage = remotePackageFixture({
			vault: { ...vault, ciphertext: `${vault.ciphertext.slice(0, -4)}AAAA` },
		});
		const remote = await encryptedRemotePayload(remotePackage);
		mockGitTarget({
			getFileRevision: vi.fn(async () => ({ token: 'sha-1', size: remote.length })),
			download: vi.fn(async () => remote),
		});

		await expect(prepareSync({ decryptPassphrase: PASSPHRASE })).rejects.toMatchObject({
			code: 'wrong_passphrase',
		});
		expect(storage.syncSet).not.toHaveBeenCalled();
	});

	it('rejects a wrong passphrase and changes nothing', async () => {
		const storage = mockStorage();
		const remote = await encryptedRemotePayload({ schemaVersion: 2, data: {} }, 'a different passphrase');
		mockGitTarget({ download: vi.fn(async () => remote) });

		await expect(prepareSync({ decryptPassphrase: PASSPHRASE })).rejects.toMatchObject({
			code: 'wrong_passphrase',
		});
		expect(storage.syncSet).not.toHaveBeenCalled();
	});

	it('rejects remote packages created by a newer schema version', async () => {
		const storage = mockStorage();
		const remote = await encryptedRemotePayload({
			schemaVersion: 3,
			exportedAt: '2026-12-14T00:00:00.000Z',
			appVersion: '9.0.0',
			data: { templates: [] },
			sync: {
				deviceId: 'future',
				revision: 1,
				updatedAt: '2026-12-14T00:00:00.000Z',
				tombstones: { templates: [], properties: [] },
			},
		});
		mockGitTarget({ download: vi.fn(async () => remote) });

		await expect(prepareSync({ decryptPassphrase: PASSPHRASE })).rejects.toMatchObject({
			code: 'future_version',
		});
		expect(storage.syncSet).not.toHaveBeenCalled();
	});

	it('does not modify local configuration when the upload fails', async () => {
		const storage = mockStorage();
		mockGitTarget({
			download: vi.fn(async () => null),
			uploadIfUnchanged: vi.fn(async () => {
				throw new Error('offline');
			}),
		});

		await prepareSync({ decryptPassphrase: PASSPHRASE });
		const before = clone(storage.getSync());
		await expect(applyPendingSync()).rejects.toMatchObject({ code: 'network' });

		const after = storage.getSync();
		expect(after.general_settings).toEqual(before.general_settings);
		expect(after.reader_settings).toEqual(before.reader_settings);
		expect(after.template_list).toEqual(before.template_list);
		expect(after.property_types).toEqual(before.property_types);
		expect(storage.getLocal().sync_settings.lastStatus).toBe('failed');
	});

	it('does not modify local configuration when reading the remote file fails', async () => {
		const storage = mockStorage();
		mockGitTarget({
			download: vi.fn(async () => {
				throw new Error('network down');
			}),
		});

		await expect(prepareSync({ decryptPassphrase: PASSPHRASE })).rejects.toBeInstanceOf(SyncError);
		expect(storage.syncSet).not.toHaveBeenCalled();
	});
});

describe('sync conflict handling', () => {
	async function prepareConflict() {
		const storage = mockStorage();
		const remoteTemplate = { ...templateFixture(), name: 'Remote article' };
		const remote = await encryptedRemotePayload(remotePackageFixture({
			data: {
				general: { vaults: ['Remote'] },
				templates: [remoteTemplate],
				properties: [{ name: 'title', type: 'text' }],
			},
		}));
		const uploaded: string[] = [];
		const uploadIfUnchanged = vi.fn(async (_path: string, content: string) => {
			uploaded.push(content);
		});
		mockGitTarget({
			getFileRevision: vi.fn(async () => ({ token: 'sha-1', size: remote.length })),
			download: vi.fn(async () => remote),
			uploadIfUnchanged,
		});
		const preview = await prepareSync({ decryptPassphrase: PASSPHRASE });
		return { storage, preview, uploaded };
	}

	it('lists each conflicting item as a resolvable entry', async () => {
		const { preview } = await prepareConflict();

		const templateConflict = preview.conflicts.find(item => item.id === 'templates:t1');
		expect(templateConflict).toMatchObject({
			id: 'templates:t1',
			section: 'templates',
			key: 't1',
		});
		expect(['local', 'remote']).toContain(templateConflict?.defaultResolution);
		// Every entry has a stable id and a default so the UI can render it.
		for (const conflict of preview.conflicts) {
			expect(conflict.id).toContain(':');
			expect(['local', 'remote', 'merge']).toContain(conflict.defaultResolution);
		}
	});

	it('applies a per-item keep-remote choice', async () => {
		const { preview, uploaded } = await prepareConflict();

		const resolved = await resolvePendingSyncConflicts({ 'templates:t1': 'remote' });
		expect(resolved.conflicts[0].defaultResolution).toBe(preview.conflicts[0].defaultResolution);
		expect(resolved.sections.find(section => section.section === 'templates')?.status).toBe('merged');

		await applyPendingSync();
		const remotePackage = JSON.parse(await decryptSyncPayload(JSON.parse(uploaded[0]), PASSPHRASE));
		expect(remotePackage.data.templates[0].name).toBe('Remote article');
	});

	it('applies a per-item merge choice that keeps local fields and remote extras', async () => {
		const { uploaded } = await prepareConflict();

		await resolvePendingSyncConflicts({ 'templates:t1': 'merge' });
		await applyPendingSync();

		const remotePackage = JSON.parse(await decryptSyncPayload(JSON.parse(uploaded[0]), PASSPHRASE));
		expect(remotePackage.data.templates[0].name).toBe('Article');
	});

	it('keeps the newest side by default when no choice is made', async () => {
		const { uploaded } = await prepareConflict();

		await applyPendingSync();

		const remotePackage = JSON.parse(await decryptSyncPayload(JSON.parse(uploaded[0]), PASSPHRASE));
		expect(remotePackage.data.templates[0].name).toBe('Remote article');
	});
});

describe('sync audit log', () => {
	it('records sections and errors without any secret material', async () => {
		mockStorage(storageFixture(), {
			vault_settings: { enabled: true, items: ['provider:p1'], revoked: [] },
		});
		mockGitTarget({
			download: vi.fn(async () => {
				throw new Error(`network failed for https://api.example.com?token=${PASSPHRASE}`);
			}),
		});

		await expect(prepareSync({ decryptPassphrase: PASSPHRASE })).rejects.toBeInstanceOf(SyncError);

		const entries = await loadSyncAudit();
		expect(entries).toHaveLength(1);
		expect(entries[0]).toMatchObject({ trigger: 'manual', status: 'failed', error: 'network' });

		const serialized = JSON.stringify(entries);
		expect(serialized).not.toContain(PASSPHRASE);
		expect(serialized).not.toContain('sk-local');
		expect(serialized).not.toContain('token=');
	});

	it('records a successful sync with the changed sections', async () => {
		mockStorage();
		mockGitTarget({ download: vi.fn(async () => null) });

		await prepareSync({ decryptPassphrase: PASSPHRASE });
		await applyPendingSync();

		const entries = await loadSyncAudit();
		expect(entries).toHaveLength(1);
		expect(entries[0].status).toBe('success');
		expect(entries[0].revision).toBe(1);
		expect(entries[0].sections.length).toBeGreaterThan(0);
		expect(JSON.stringify(entries)).not.toContain('sk-local');
	});
});
