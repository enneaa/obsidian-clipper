// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compressToUTF16 } from 'lz-string';
import browser from '../../../utils/browser-polyfill';
import { templates } from '../../../managers/template-manager';
import { gitRepoTarget } from '../adapters/git-repo';
import { RemoteClient } from '../types';
import { decryptSyncPayload, encryptSyncPayload } from './sync-crypto';
import { encryptVaultItems } from './sync-vault';
import { SyncAutoController } from './sync-auto';
import { cancelPendingSync } from './sync-engine';
import { loadSyncAudit } from './sync-audit';
import { lockSyncSession, saveAutoSyncSettings, unlockSyncSession } from './sync-session';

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
		properties: [],
		triggers: [],
	};
}

function mockStorage(syncOverrides: Record<string, any> = {}, localOverrides: Record<string, any> = {}) {
	const syncData: Record<string, any> = {
		general_settings: {
			showMoreActionsButton: true,
			betaFeatures: false,
			legacyMode: false,
			silentOpen: false,
			openBehavior: 'popup',
			saveBehavior: 'addToObsidian',
		},
		vaults: ['My Vault'],
		reader_settings: { fontSize: 16, lineHeight: 1.6, maxWidth: 38 },
		interpreter_settings: {
			interpreterModel: '',
			models: [],
			providers: [{ id: 'p1', name: 'OpenAI', baseUrl: 'https://api.example.com', apiKey: 'sk-local' }],
			interpreterEnabled: false,
			interpreterAutoRun: false,
			defaultPromptContext: '',
		},
		property_types: [],
		template_list: ['t1'],
		template_t1: [compressToUTF16(JSON.stringify(templateFixture()))],
		...syncOverrides,
	};
	const localData: Record<string, any> = {
		sync_settings: {
			enabled: true,
			targetType: 'gitRepo',
			targetId: 'g1',
			deviceId: 'device-a',
			deviceName: 'Test device',
			lastSyncAt: '',
			lastRevision: 0,
			lastStatus: 'never',
		},
		sync_auto_settings: {
			enabled: true,
			onStartup: false,
			debounceChanges: false,
			intervalMinutes: 0,
		},
		...localOverrides,
	};

	vi.spyOn(browser.storage.sync, 'get').mockImplementation(async (keys?: any) => {
		if (keys === null || keys === undefined) return JSON.parse(JSON.stringify(syncData));
		const requested = Array.isArray(keys) ? keys : [keys];
		const result: Record<string, any> = {};
		for (const key of requested) {
			if (key in syncData) result[key] = JSON.parse(JSON.stringify(syncData[key]));
		}
		return result;
	});
	vi.spyOn(browser.storage.sync, 'set').mockImplementation(async (items: any) => {
		Object.assign(syncData, JSON.parse(JSON.stringify(items)));
	});
	vi.spyOn(browser.storage.local, 'get').mockImplementation(async (keys?: any) => {
		if (keys === null || keys === undefined) return JSON.parse(JSON.stringify(localData));
		const requested = Array.isArray(keys) ? keys : [keys];
		const result: Record<string, any> = {};
		for (const key of requested) {
			if (key in localData) result[key] = JSON.parse(JSON.stringify(localData[key]));
		}
		return result;
	});
	vi.spyOn(browser.storage.local, 'set').mockImplementation(async (items: any) => {
		Object.assign(localData, JSON.parse(JSON.stringify(items)));
	});

	return { getSync: () => syncData, getLocal: () => localData };
}

function mockGitTarget(client: Partial<RemoteClient>) {
	vi.spyOn(gitRepoTarget, 'list').mockResolvedValue([{
		type: 'gitRepo', id: 'g1', name: 'Git', provider: 'github',
		owner: 'owner', repo: 'repo', branch: 'main',
	}] as any);
	return vi.spyOn(gitRepoTarget, 'createClient').mockReturnValue({
		upload: vi.fn(async () => {}),
		ping: vi.fn(async () => {}),
		getFileRevision: vi.fn(async () => null),
		uploadIfUnchanged: vi.fn(async () => {}),
		...client,
	} as RemoteClient);
}

async function encryptedRemotePayload(pkg: unknown): Promise<string> {
	return JSON.stringify(await encryptSyncPayload(JSON.stringify(pkg), PASSPHRASE, ITERATIONS));
}

function remoteFixture(overrides: Record<string, unknown> = {}) {
	return {
		schemaVersion: 2,
		exportedAt: '2026-01-01T00:00:00.000Z',
		appVersion: '2.0.0',
		sync: {
			deviceId: 'device-b',
			revision: 4,
			updatedAt: '2026-01-01T00:00:00.000Z',
			tombstones: { templates: [], properties: [] },
		},
		data: { general: { vaults: ['Remote'] }, templates: [], properties: [] },
		...overrides,
	};
}

beforeEach(() => {
	templates.splice(0, templates.length);
	cancelPendingSync();
	lockSyncSession();
});

afterEach(() => {
	vi.restoreAllMocks();
	lockSyncSession();
	cancelPendingSync();
	templates.splice(0, templates.length);
});

describe('automatic sync session lock', () => {
	it('does not touch the network while the session is locked', async () => {
		mockStorage();
		const list = vi.spyOn(gitRepoTarget, 'list');

		const controller = new SyncAutoController();
		const result = await controller.runOnce('auto-interval');

		expect(result.outcome).toBe('locked');
		expect(list).not.toHaveBeenCalled();
		const audit = await loadSyncAudit();
		expect(audit.length).toBe(0);
	});

	it('stops immediately after the session is locked again', async () => {
		mockStorage();
		unlockSyncSession(PASSPHRASE);
		const list = vi.spyOn(gitRepoTarget, 'list');

		lockSyncSession();
		const controller = new SyncAutoController();
		const result = await controller.runOnce('auto-startup');

		expect(result.outcome).toBe('locked');
		expect(list).not.toHaveBeenCalled();
	});

	it('records a locked attempt when triggered by startup', async () => {
		mockStorage();

		const controller = new SyncAutoController();
		await controller.runOnce('auto-startup');

		const audit = await loadSyncAudit();
		expect(audit).toHaveLength(1);
		expect(audit[0].status).toBe('locked');
	});
});

describe('automatic sync runs', () => {
	it('skips when automatic sync is disabled', async () => {
		mockStorage();
		unlockSyncSession(PASSPHRASE);
		await saveAutoSyncSettings({ enabled: false });
		const list = vi.spyOn(gitRepoTarget, 'list');

		const controller = new SyncAutoController();
		const result = await controller.runOnce('auto-interval');

		expect(result.outcome).toBe('skipped');
		expect(list).not.toHaveBeenCalled();
	});

	it('syncs without prompting and reports the new revision', async () => {
		mockStorage();
		unlockSyncSession(PASSPHRASE);
		const uploadIfUnchanged = vi.fn(async () => {});
		mockGitTarget({ download: vi.fn(async () => null), uploadIfUnchanged });

		const controller = new SyncAutoController();
		const result = await controller.runOnce('auto-interval');

		expect(result.outcome).toBe('synced');
		expect(uploadIfUnchanged).toHaveBeenCalledTimes(1);
		const audit = await loadSyncAudit();
		expect(audit).toHaveLength(1);
		expect(audit[0]).toMatchObject({ trigger: 'auto-interval', status: 'success' });
		expect(JSON.stringify(audit)).not.toContain('sk-local');
	});

	it('never includes the vault, and keeps remote ciphertext untouched', async () => {
		mockStorage({}, {
			vault_settings: { enabled: true, items: ['provider:p1'], revoked: [] },
		});
		unlockSyncSession(PASSPHRASE);
		const vault = await encryptVaultItems([
			{ key: 'provider:p1', kind: 'provider', id: 'p1', secret: 'remote-secret' },
		], PASSPHRASE, ITERATIONS);
		const remote = await encryptedRemotePayload(remoteFixture({
			vault,
			data: {
				templates: [],
				properties: [{ name: 'remoteOnly', type: 'text' }],
			},
		}));
		const uploaded: string[] = [];
		mockGitTarget({
			getFileRevision: vi.fn(async () => ({ token: 'sha-1', size: remote.length })),
			download: vi.fn(async () => remote),
			uploadIfUnchanged: vi.fn(async (_path: string, content: string) => {
				uploaded.push(content);
			}),
		});

		const controller = new SyncAutoController();
		const result = await controller.runOnce('auto-interval');

		expect(result.outcome).toBe('synced');
		const remotePackage = JSON.parse(await decryptSyncPayload(JSON.parse(uploaded[0]), PASSPHRASE));
		expect(remotePackage.vault).toEqual(vault);
	});

	it('does not write when the merge has unresolved conflicts', async () => {
		mockStorage();
		unlockSyncSession(PASSPHRASE);
		const remote = await encryptedRemotePayload(remoteFixture({
			data: {
				general: { vaults: ['Remote'] },
				templates: [{ ...templateFixture(), name: 'Remote article' }],
				properties: [],
			},
		}));
		const uploadIfUnchanged = vi.fn(async () => {});
		mockGitTarget({
			getFileRevision: vi.fn(async () => ({ token: 'sha-1', size: remote.length })),
			download: vi.fn(async () => remote),
			uploadIfUnchanged,
		});

		const controller = new SyncAutoController();
		const result = await controller.runOnce('auto-interval');

		expect(result.outcome).toBe('conflict');
		expect(result.conflicts).toBeGreaterThan(0);
		expect(uploadIfUnchanged).not.toHaveBeenCalled();
		const audit = await loadSyncAudit();
		expect(audit[0].status).toBe('conflict');
	});

	it('reports a failed run without leaking secrets into the audit log', async () => {
		mockStorage();
		unlockSyncSession(PASSPHRASE);
		mockGitTarget({
			download: vi.fn(async () => {
				throw new Error(`boom https://example.com/?access_token=${PASSPHRASE}`);
			}),
		});

		const controller = new SyncAutoController();
		const result = await controller.runOnce('auto-interval');

		expect(result.outcome).toBe('failed');
		expect(result.error).toBe('network');
		const audit = await loadSyncAudit();
		expect(audit[0]).toMatchObject({ status: 'failed', error: 'network' });
		expect(JSON.stringify(audit)).not.toContain(PASSPHRASE);
		expect(JSON.stringify(audit)).not.toContain('access_token');
	});
});
