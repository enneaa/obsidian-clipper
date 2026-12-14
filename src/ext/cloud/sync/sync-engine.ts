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
import { RemoteClient, RemoteConflictError, RemoteTarget, RemoteTargetCapabilities } from '../types';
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
import {
	SyncConflictResolution,
	SyncPreview,
	computeLocalTombstones,
	mergeSyncPackages,
	stableStringify,
} from './sync-merge';
import {
	SyncAuditTrigger,
	appendSyncAudit,
	changedSections,
} from './sync-audit';
import { mergeDeviceRecords, loadDeviceRecords, saveDeviceRecords, withSelfDevice } from './sync-devices';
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
	| 'unsupported_capability'
	| 'passphrase_required'
	| 'wrong_passphrase'
	| 'network'
	| 'remote_changed'
	| 'file_too_large'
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
	capabilities: RemoteTargetCapabilities;
	merged: MigrationPackage;
	preview: SyncPreview;
	settings: SyncSettings;
	encryptPassphrase: string;
	/** Revision token read before the merge; the write must still match it. */
	remoteRevision: string | null;
	trigger: SyncAuditTrigger;
	/** Inputs kept so conflict choices can be applied without another download. */
	mergeInput: {
		local: MigrationPackage;
		remote: MigrationPackage | undefined;
		deviceId: string;
		now: string;
		remoteExists: boolean;
	};
	/** `passthrough` keeps the remote vault untouched during automatic sync. */
	vault: {
		mode: 'disabled' | 'enabled' | 'passthrough';
		envelope?: MigrationPackage['vault'];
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

interface ResolvedSyncClient {
	client: RemoteClient;
	capabilities: RemoteTargetCapabilities;
}

async function resolveSyncClient(settings: SyncSettings): Promise<ResolvedSyncClient> {
	if (!settings.enabled) throw new SyncError('disabled');
	if (!settings.targetType || !settings.targetId) throw new SyncError('not_configured');

	const adapter = SYNC_TARGETS.find(target => target.type === settings.targetType);
	if (!adapter) throw new SyncError('not_configured');

	const list = await adapter.list();
	const config = list.find(target => target.id === settings.targetId);
	if (!config) throw new SyncError('not_configured');

	const secret = await getSecret(adapter.secretPrefix, config.id);
	const client = adapter.createClient(config, secret);
	const capabilities = adapter.capabilities;

	if (typeof client.download !== 'function') {
		throw new SyncError('unsupported_target');
	}
	// Fail closed: without a revision token and a conditional write the engine
	// cannot prove the remote is unchanged, so it refuses to write at all.
	if (
		!capabilities.download
		|| !capabilities.conditionalWrite
		|| typeof client.getFileRevision !== 'function'
		|| typeof client.uploadIfUnchanged !== 'function'
	) {
		throw new SyncError('unsupported_capability');
	}

	return { client, capabilities };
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

export interface PrepareSyncOptions {
	decryptPassphrase: string;
	encryptPassphrase?: string;
	/**
	 * Automatic sync runs without a preview, so it must never decrypt or upload
	 * secrets. When false the remote vault envelope is passed through untouched.
	 */
	includeVault?: boolean;
	trigger?: SyncAuditTrigger;
}

/**
 * Read the remote file and produce a merge preview. No local or remote state
 * is modified, so cancelling is always safe.
 */
export async function prepareSync(options: PrepareSyncOptions): Promise<SyncPreview> {
	if (!options.decryptPassphrase) throw new SyncError('passphrase_required');

	const trigger = options.trigger || 'manual';
	const includeVault = options.includeVault !== false;

	pendingSync = null;
	try {
		const settings = await loadSyncSettings();
		const { client, capabilities } = await resolveSyncClient(settings);

		// Record the remote revision before reading the body so the later write
		// can prove the file did not move underneath the merge.
		let revision: Awaited<ReturnType<NonNullable<RemoteClient['getFileRevision']>>>;
		try {
			revision = await client.getFileRevision!(SYNC_FILE_PATH);
		} catch (error) {
			throw new SyncError('network', error instanceof Error ? error.message : undefined);
		}
		if (revision && !revision.token) {
			// The backend claims conditional writes but reported no token.
			throw new SyncError('unsupported_capability');
		}

		const baseline = await loadSyncBaseline();
		const now = new Date().toISOString();
		const local = await buildLocalSyncPackage(settings, baseline, now);
		const remote = await readRemotePackage(client, options.decryptPassphrase);

		if (Boolean(revision) !== Boolean(remote)) {
			// The file appeared or disappeared between the HEAD and the GET.
			throw new SyncError('remote_changed');
		}

		const merged = mergeSyncPackages(local, remote, {
			deviceId: settings.deviceId,
			now,
			remoteExists: Boolean(remote),
		});

		const vaultSettings = await loadVaultSettings();
		let vaultItems: VaultItem[] = [];
		let vaultToApply: VaultItem[] = [];
		let vaultRemoved: string[] = [];
		let vaultMode: PendingSync['vault']['mode'] = 'disabled';

		if (!includeVault) {
			// Automatic sync never sees secret plaintext: keep the ciphertext
			// that is already on the target instead of re-encrypting or deleting it.
			vaultMode = remote?.vault ? 'passthrough' : 'disabled';
			merged.preview.vault = { enabled: false, items: [], removed: [] };
		} else if (vaultSettings.enabled) {
			vaultMode = 'enabled';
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
			capabilities,
			merged: merged.package,
			preview: merged.preview,
			settings,
			encryptPassphrase: options.encryptPassphrase || options.decryptPassphrase,
			remoteRevision: revision?.token || null,
			mergeInput: {
				local,
				remote,
				deviceId: settings.deviceId,
				now,
				remoteExists: Boolean(remote),
			},
			trigger,
			vault: {
				mode: vaultMode,
				envelope: remote?.vault,
				items: vaultItems,
				toApply: vaultToApply,
				revoked: vaultSettings.revoked,
			},
		};

		return merged.preview;
	} catch (error) {
		await appendSyncAudit({
			trigger,
			status: 'failed',
			error: error instanceof SyncError ? error.code : 'unknown',
		});
		throw error;
	}
}

/**
 * Re-run the merge with per-item conflict choices. The remote file is not
 * downloaded again; the same recorded revision is used by the write guard.
 */
export async function resolvePendingSyncConflicts(
	resolutions: Record<string, SyncConflictResolution>
): Promise<SyncPreview> {
	if (!pendingSync) throw new SyncError('invalid_state');
	const pending = pendingSync;

	const merged = mergeSyncPackages(pending.mergeInput.local, pending.mergeInput.remote, {
		deviceId: pending.mergeInput.deviceId,
		now: pending.mergeInput.now,
		remoteExists: pending.mergeInput.remoteExists,
		resolutions,
	});

	if (pending.preview.vault) {
		merged.preview.vault = pending.preview.vault;
		if (pending.preview.vault.enabled
			&& (pending.preview.vault.items.length > 0 || pending.preview.vault.removed.length > 0)) {
			merged.preview.hasChanges = true;
		}
	}

	const vaultTombstones = pending.merged.sync?.tombstones.vault;
	if (vaultTombstones && merged.package.sync) {
		merged.package.sync.tombstones.vault = vaultTombstones;
	}

	pendingSync = { ...pending, merged: merged.package, preview: merged.preview };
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
 *
 * The write is conditional: the revision recorded before the merge must still
 * be the current one, and the backend enforces the same precondition. If the
 * remote moved, nothing is written and the caller must re-read and merge.
 */
export async function applyPendingSync(): Promise<SyncApplyResult> {
	if (!pendingSync) throw new SyncError('invalid_state');
	const {
		client,
		capabilities,
		merged,
		preview,
		settings,
		encryptPassphrase,
		vault,
		remoteRevision,
		trigger,
	} = pendingSync;

	const fail = async (code: SyncErrorCode, options: { network?: boolean } = {}): Promise<never> => {
		pendingSync = null;
		if (options.network) {
			await saveSyncSettings({ lastStatus: 'failed' });
		}
		await appendSyncAudit({ trigger, status: 'failed', revision: preview.revision, error: code });
		throw new SyncError(code);
	};

	// 1. Re-check the revision. The conditional write below is the real guard;
	//    this pre-check turns a race into a clear "remote changed" result.
	let currentToken: string;
	try {
		const current = await client.getFileRevision!(SYNC_FILE_PATH);
		currentToken = current?.token || '';
	} catch {
		return fail('network', { network: true });
	}
	if (currentToken !== (remoteRevision || '')) {
		return fail('remote_changed');
	}

	// 2. Publish this device's sync record alongside the merged package.
	const syncedAt = new Date().toISOString();
	const revision = merged.sync?.revision || preview.revision;
	const knownDevices = mergeDeviceRecords(
		await loadDeviceRecords(),
		pendingSync.mergeInput.remote?.sync?.devices || []
	);
	const devices = withSelfDevice(knownDevices, {
		id: settings.deviceId,
		name: settings.deviceName,
		lastSyncAt: syncedAt,
		revision,
	});
	if (merged.sync) {
		merged.sync.devices = devices;
	}

	// 3. Vault: encrypt opt-in items, pass through existing ciphertext during
	//    automatic sync, or drop the block when the vault is off.
	if (vault.mode === 'enabled' && vault.items.length > 0) {
		try {
			merged.vault = await encryptVaultItems(vault.items, encryptPassphrase);
		} catch {
			return fail('encryption_failed');
		}
	} else if (vault.mode === 'passthrough' && vault.envelope) {
		merged.vault = vault.envelope;
	} else {
		delete merged.vault;
	}

	let payload: string;
	try {
		payload = JSON.stringify(await encryptSyncPayload(JSON.stringify(merged), encryptPassphrase));
	} catch {
		return fail('encryption_failed');
	}

	if (capabilities.maxFile > 0 && payload.length > capabilities.maxFile) {
		return fail('file_too_large');
	}

	// 4. Conditional remote write: never overwrite a file that changed.
	try {
		if (capabilities.preparePath && typeof client.preparePath === 'function') {
			await client.preparePath(SYNC_FILE_PATH);
		}
		await client.uploadIfUnchanged!(SYNC_FILE_PATH, payload, remoteRevision);
	} catch (error) {
		if (error instanceof RemoteConflictError) {
			return fail('remote_changed');
		}
		return fail('network', { network: true });
	}

	try {
		await writeLocalPackage(merged);
	} catch {
		return fail('apply_failed', { network: true });
	}

	if (vault.mode === 'enabled') {
		try {
			await applyVaultSecrets(vault.toApply, settings);
			await clearVaultRevocations(vault.revoked);
		} catch (error) {
			console.error('Sync: failed to apply vault secrets:', error);
		}
	}

	await saveDeviceRecords(devices);
	await saveSyncBaseline({ ...merged, vault: undefined });
	await saveSyncSettings({
		lastSyncAt: preview.updatedAt,
		lastRevision: revision,
		lastStatus: 'success',
	});
	pendingSync = null;

	await appendSyncAudit({
		trigger,
		status: 'success',
		revision,
		sections: changedSections(preview.sections),
		conflicts: preview.conflicts.length,
	});

	return {
		revision,
		updatedAt: preview.updatedAt,
		preview,
	};
}

