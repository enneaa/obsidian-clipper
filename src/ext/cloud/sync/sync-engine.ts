/**
 * Configuration sync orchestration.
 *
 * Only file-based cloud targets (Git, WebDAV, S3) are supported. Nothing is
 * written locally or remotely until the user confirms the merge preview.
 */

import { compressToUTF16 } from 'lz-string';
import browser from '../../../utils/browser-polyfill';
import {
	MIGRATION_SCHEMA_VERSION,
	MigrationPackage,
	MigrationPackageError,
	buildMigrationPackage,
	getAppVersion,
	parseMigrationPackage,
} from '../../../utils/migration-package';
import { generalSettings, loadSettings } from '../../../utils/storage-utils';
import { templates } from '../../../managers/template-manager';
import { RemoteClient, RemoteTarget } from '../types';
import { Template } from '../../../types/types';
import { gitRepoTarget } from '../adapters/git-repo';
import { webdavTarget } from '../adapters/webdav';
import { s3Target } from '../adapters/s3';
import { getSecret } from '../adapters/base';
import { decryptSyncPayload, encryptSyncPayload, SyncCryptoError } from './sync-crypto';
import {
	SyncSettings,
	loadSyncBaseline,
	loadSyncSettings,
	saveSyncBaseline,
	saveSyncSettings,
} from './sync-settings';
import { computeLocalTombstones, mergeSyncPackages, stableStringify, SyncPreview } from './sync-merge';
import {
	VaultItem,
	applyVaultSecrets,
	clearVaultRevocations,
	cloudTargetVaultKey,
	collectVaultItems,
	decryptVaultItems,
	encryptVaultItems,
	loadVaultSettings,
	mergeVaultItems,
} from './sync-vault';

export const SYNC_FILE_PATH = '.obsidian-web-clipper/sync.json';
const TEMPLATE_CHUNK_SIZE = 8000;

export const SYNC_TARGETS: RemoteTarget[] = [gitRepoTarget, webdavTarget, s3Target];

export type SyncErrorCode =
	| 'disabled'
	| 'not_configured'
	| 'unsupported_target'
	| 'passphrase_required'
	| 'wrong_passphrase'
	| 'network'
	| 'invalid_remote'
	| 'future_version'
	| 'invalid_state'
	| 'encryption_failed'
	| 'apply_failed';

export class SyncError extends Error {
	constructor(public code: SyncErrorCode, message?: string) {
		super(message || code);
		this.name = 'SyncError';
	}
}

export interface SyncTargetOption {
	type: string;
	id: string;
	name: string;
	label: string;
}

export interface SyncApplyResult {
	revision: number;
	updatedAt: string;
	preview: SyncPreview;
}

interface PendingSync {
	client: RemoteClient;
	merged: MigrationPackage;
	preview: SyncPreview;
	settings: SyncSettings;
	encryptPassphrase: string;
	vault: {
		enabled: boolean;
		items: VaultItem[];
		toApply: VaultItem[];
		revoked: string[];
	};
}

let pendingSync: PendingSync | null = null;

export function cancelPendingSync(): void {
	pendingSync = null;
}

export async function getSyncTargetOptions(): Promise<SyncTargetOption[]> {
	const options: SyncTargetOption[] = [];
	for (const adapter of SYNC_TARGETS) {
		const list = await adapter.list();
		for (const target of list) {
			options.push({
				type: adapter.type,
				id: target.id,
				name: target.name || target.id,
				label: `${target.name || target.id} (${adapter.typeLabel})`,
			});
		}
	}
	return options;
}

async function resolveSyncClient(settings: SyncSettings): Promise<RemoteClient> {
	if (!settings.enabled) throw new SyncError('disabled');
	if (!settings.targetType || !settings.targetId) throw new SyncError('not_configured');

	const adapter = SYNC_TARGETS.find(target => target.type === settings.targetType);
	if (!adapter) throw new SyncError('not_configured');

	const list = await adapter.list();
	const config = list.find(target => target.id === settings.targetId);
	if (!config) throw new SyncError('not_configured');

	const secret = await getSecret(adapter.secretPrefix, config.id);
	const client = adapter.createClient(config, secret);
	if (typeof client.download !== 'function') {
		throw new SyncError('unsupported_target');
	}
	return client;
}

async function buildLocalSyncPackage(
	settings: SyncSettings,
	baseline: MigrationPackage | undefined,
	now: string
): Promise<MigrationPackage> {
	const storage = await browser.storage.sync.get(null) as Record<string, unknown>;
	const local = buildMigrationPackage(storage, {
		appVersion: getAppVersion(),
		exportedAt: now,
		includeIds: true,
	});
	const tombstones = computeLocalTombstones(baseline, local);
	const changed = !baseline || stableStringify(local.data) !== stableStringify(baseline.data);
	const updatedAt = changed ? now : (settings.lastSyncAt || now);

	return {
		...local,
		sync: {
			deviceId: settings.deviceId,
			revision: settings.lastRevision || 0,
			updatedAt,
			tombstones,
		},
	};
}

function assertSyncPackage(migrationPackage: MigrationPackage): void {
	if (migrationPackage.schemaVersion !== MIGRATION_SCHEMA_VERSION || !migrationPackage.sync) {
		throw new SyncError('invalid_remote');
	}
	if (!Array.isArray(migrationPackage.data.templates)) {
		throw new SyncError('invalid_remote');
	}
	for (const template of migrationPackage.data.templates) {
		if (!template.id) throw new SyncError('invalid_remote');
	}
}

async function readRemotePackage(client: RemoteClient, passphrase: string): Promise<MigrationPackage | undefined> {
	let content: string | null;
	try {
		content = await client.download!(SYNC_FILE_PATH);
	} catch (error) {
		throw new SyncError('network', error instanceof Error ? error.message : undefined);
	}
	if (content === null || content === '') return undefined;

	let envelope: unknown;
	try {
		envelope = JSON.parse(content);
	} catch {
		throw new SyncError('invalid_remote');
	}

	let plaintext: string;
	try {
		plaintext = await decryptSyncPayload(envelope, passphrase);
	} catch (error) {
		if (error instanceof SyncCryptoError && error.code === 'decryption_failed') {
			throw new SyncError('wrong_passphrase');
		}
		throw new SyncError('invalid_remote');
	}

	let remotePackage: MigrationPackage;
	try {
		remotePackage = parseMigrationPackage(JSON.parse(plaintext));
	} catch (error) {
		if (error instanceof MigrationPackageError && error.code === 'future_version') {
			throw new SyncError('future_version');
		}
		throw new SyncError('invalid_remote');
	}

	assertSyncPackage(remotePackage);
	return remotePackage;
}

/**
 * Read the remote file and produce a merge preview. No local or remote state
 * is modified, so cancelling is always safe.
 */
export async function prepareSync(options: {
	decryptPassphrase: string;
	encryptPassphrase?: string;
}): Promise<SyncPreview> {
	if (!options.decryptPassphrase) throw new SyncError('passphrase_required');

	pendingSync = null;
	const settings = await loadSyncSettings();
	const client = await resolveSyncClient(settings);
	const baseline = await loadSyncBaseline();
	const now = new Date().toISOString();
	const local = await buildLocalSyncPackage(settings, baseline, now);
	const remote = await readRemotePackage(client, options.decryptPassphrase);

	const merged = mergeSyncPackages(local, remote, {
		deviceId: settings.deviceId,
		now,
		remoteExists: Boolean(remote),
	});

	const vaultSettings = await loadVaultSettings();
	let vaultItems: VaultItem[] = [];
	let vaultToApply: VaultItem[] = [];
	let vaultRemoved: string[] = [];

	if (vaultSettings.enabled) {
		const remoteVaultItems = await readRemoteVault(remote, options.decryptPassphrase);
		const localVaultItems = await collectVaultItems(vaultSettings.items, settings);
		// The transport target must never be written into the vault. Treat it
		// as revoked even if it was opted in before the user selected it.
		const transportKey = settings.targetType && settings.targetId
			? cloudTargetVaultKey(settings.targetType, settings.targetId)
			: null;
		const revoked = transportKey
			? [...new Set([...vaultSettings.revoked, transportKey])]
			: vaultSettings.revoked;
		const vaultMerge = mergeVaultItems({
			enabled: true,
			localEnabled: vaultSettings.items,
			localItems: localVaultItems,
			remoteItems: remoteVaultItems,
			revoked,
			remoteTombstones: remote?.sync?.tombstones.vault,
		});
		vaultItems = vaultMerge.items;
		vaultToApply = vaultMerge.toApply;
		vaultRemoved = vaultMerge.removed;

		const tombstones = merged.package.sync?.tombstones || { templates: [], properties: [] };
		if (tombstones) {
			tombstones.vault = [...new Set([...(tombstones.vault || []), ...revoked])];
		}

		merged.preview.vault = {
			enabled: true,
			items: vaultItems.map(item => item.key),
			removed: vaultRemoved,
		};
		if (stableStringify(vaultItems) !== stableStringify(remoteVaultItems)) {
			merged.preview.hasChanges = true;
		}
	} else {
		merged.preview.vault = { enabled: false, items: [], removed: [] };
	}

	pendingSync = {
		client,
		merged: merged.package,
		preview: merged.preview,
		settings,
		encryptPassphrase: options.encryptPassphrase || options.decryptPassphrase,
		vault: {
			enabled: vaultSettings.enabled,
			items: vaultItems,
			toApply: vaultToApply,
			revoked: vaultSettings.revoked,
		},
	};

	return merged.preview;
}

async function readRemoteVault(
	remote: MigrationPackage | undefined,
	passphrase: string
): Promise<VaultItem[]> {
	if (!remote?.vault) return [];
	try {
		return await decryptVaultItems(remote.vault, passphrase);
	} catch (error) {
		if (error instanceof SyncCryptoError && error.code === 'decryption_failed') {
			throw new SyncError('wrong_passphrase');
		}
		throw new SyncError('invalid_remote');
	}
}

function buildTemplateStorage(migrationPackage: MigrationPackage): {
	values: Record<string, unknown>;
	templateIds: string[];
} {
	const values: Record<string, unknown> = {};
	const templateIds: string[] = [];

	for (const template of migrationPackage.data.templates || []) {
		if (!template.id) continue;
		templateIds.push(template.id);
		const compressed = compressToUTF16(JSON.stringify(template));
		const chunks: string[] = [];
		for (let i = 0; i < compressed.length; i += TEMPLATE_CHUNK_SIZE) {
			chunks.push(compressed.slice(i, i + TEMPLATE_CHUNK_SIZE));
		}
		values[`template_${template.id}`] = chunks;
	}

	values.template_list = templateIds;
	return { values, templateIds };
}

function buildSettingsStorage(
	migrationPackage: MigrationPackage,
	existingProviders: { id: string; apiKey?: string }[]
): Record<string, unknown> {
	const values: Record<string, unknown> = {};
	const data = migrationPackage.data;

	if (data.general) {
		const general = data.general.generalSettings || {};
		values.general_settings = {
			showMoreActionsButton: general.showMoreActionsButton ?? generalSettings.showMoreActionsButton,
			betaFeatures: general.betaFeatures ?? generalSettings.betaFeatures,
			legacyMode: general.legacyMode ?? generalSettings.legacyMode,
			silentOpen: general.silentOpen ?? generalSettings.silentOpen,
			openBehavior: general.openBehavior ?? generalSettings.openBehavior,
			saveBehavior: general.saveBehavior ?? generalSettings.saveBehavior,
		};
		values.vaults = data.general.vaults ?? generalSettings.vaults;
		const highlighter = data.general.highlighterSettings || {};
		values.highlighter_settings = {
			highlighterEnabled: highlighter.highlighterEnabled ?? generalSettings.highlighterEnabled,
			alwaysShowHighlights: highlighter.alwaysShowHighlights ?? generalSettings.alwaysShowHighlights,
			highlightBehavior: highlighter.highlightBehavior ?? generalSettings.highlightBehavior,
		};
	}

	if (data.reader) {
		values.reader_settings = { ...generalSettings.readerSettings, ...data.reader };
	}

	if (data.interpreter) {
		const interpreter = data.interpreter;
		const providers = (interpreter.providers || []).map(provider => ({
			...provider,
			apiKey: existingProviders.find(existing => existing.id === provider.id)?.apiKey || '',
		}));
		values.interpreter_settings = {
			interpreterModel: interpreter.interpreterModel ?? generalSettings.interpreterModel,
			models: interpreter.models ?? generalSettings.models,
			providers,
			interpreterEnabled: interpreter.interpreterEnabled ?? generalSettings.interpreterEnabled,
			interpreterAutoRun: interpreter.interpreterAutoRun ?? generalSettings.interpreterAutoRun,
			defaultPromptContext: interpreter.defaultPromptContext ?? generalSettings.defaultPromptContext,
		};
	}

	if (data.properties) {
		values.property_types = data.properties;
	}

	return values;
}

async function writeLocalPackage(migrationPackage: MigrationPackage): Promise<void> {
	const snapshot = await browser.storage.sync.get(null) as Record<string, unknown>;
	const previousTemplateIds = Array.isArray(snapshot.template_list)
		? (snapshot.template_list as unknown[]).filter((id): id is string => typeof id === 'string')
		: [];
	const snapshotProviders = (snapshot.interpreter_settings as { providers?: { id: string; apiKey?: string }[] } | undefined)?.providers;
	const existingProviders = Array.isArray(snapshotProviders) ? snapshotProviders : generalSettings.providers;

	try {
		const { values, templateIds } = buildTemplateStorage(migrationPackage);
		const staleKeys = previousTemplateIds
			.filter(id => !templateIds.includes(id))
			.map(id => `template_${id}`);

		await browser.storage.sync.set({ ...buildSettingsStorage(migrationPackage, existingProviders), ...values });
		if (staleKeys.length > 0 && typeof browser.storage.sync.remove === 'function') {
			await browser.storage.sync.remove(staleKeys);
		}

		await loadSettings();
		const mergedTemplates = (migrationPackage.data.templates || [])
			.filter((template): template is Partial<Template> & { id: string } => Boolean(template.id)) as Template[];
		templates.splice(0, templates.length, ...mergedTemplates);
	} catch (error) {
		try {
			await browser.storage.sync.set(snapshot);
		} catch (restoreError) {
			console.error('Sync: failed to restore storage snapshot:', restoreError);
		}
		throw error;
	}
}

/**
 * Write the merged package to the remote target and then locally. The remote
 * write happens first so a network failure never changes local configuration.
 */
export async function applyPendingSync(): Promise<SyncApplyResult> {
	if (!pendingSync) throw new SyncError('invalid_state');
	const { client, merged, preview, settings, encryptPassphrase, vault } = pendingSync;

	if (vault.enabled && vault.items.length > 0) {
		try {
			merged.vault = await encryptVaultItems(vault.items, encryptPassphrase);
		} catch (error) {
			pendingSync = null;
			throw new SyncError('encryption_failed', error instanceof Error ? error.message : undefined);
		}
	} else {
		delete merged.vault;
	}

	let envelope;
	try {
		envelope = await encryptSyncPayload(JSON.stringify(merged), encryptPassphrase);
	} catch (error) {
		pendingSync = null;
		throw new SyncError('encryption_failed', error instanceof Error ? error.message : undefined);
	}

	try {
		if (typeof client.preparePath === 'function') {
			await client.preparePath(SYNC_FILE_PATH);
		}
		await client.upload(SYNC_FILE_PATH, JSON.stringify(envelope), 'overwrite');
	} catch (error) {
		pendingSync = null;
		await saveSyncSettings({ lastStatus: 'failed' });
		throw new SyncError('network', error instanceof Error ? error.message : undefined);
	}

	try {
		await writeLocalPackage(merged);
	} catch (error) {
		pendingSync = null;
		await saveSyncSettings({ lastStatus: 'failed' });
		throw new SyncError('apply_failed', error instanceof Error ? error.message : undefined);
	}

	if (vault.enabled) {
		try {
			await applyVaultSecrets(vault.toApply, settings);
			await clearVaultRevocations(vault.revoked);
		} catch (error) {
			console.error('Sync: failed to apply vault secrets:', error);
		}
	}

	await saveSyncBaseline({ ...merged, vault: undefined });
	await saveSyncSettings({
		lastSyncAt: preview.updatedAt,
		lastRevision: merged.sync?.revision || preview.revision,
		lastStatus: 'success',
	});
	pendingSync = null;

	return {
		revision: merged.sync?.revision || preview.revision,
		updatedAt: preview.updatedAt,
		preview,
	};
}

