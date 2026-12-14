/**
 * Optional secret vault for configuration sync.
 *
 * Secrets are opt-in per item and are never part of the ordinary package.
 * When enabled, the vault payload is encrypted with a key derived from the
 * same passphrase but a separate random salt, and stored in its own envelope.
 */

import browser from '../../../utils/browser-polyfill';
import { generalSettings } from '../../../utils/storage-utils';
import { Provider } from '../../../types/types';
import { CloudTarget, RemoteTarget } from '../types';
import { getSecret, setSecret } from '../adapters/base';
import { fastNoteTarget } from '../adapters/fast-note';
import { gitRepoTarget } from '../adapters/git-repo';
import { s3Target } from '../adapters/s3';
import { siyuanTarget } from '../adapters/siyuan';
import { ticktickTarget } from '../adapters/ticktick';
import { webdavTarget } from '../adapters/webdav';
import { SyncSettings } from './sync-settings';
import {
	VaultEnvelope,
	decryptVaultPayload,
	encryptVaultPayload,
	isVaultEnvelope,
} from './sync-crypto';

export const VAULT_SETTINGS_KEY = 'vault_settings';

/** All targets can hold a secret; only file-based targets can transport sync. */
export const VAULT_TARGETS: RemoteTarget[] = [
	gitRepoTarget,
	webdavTarget,
	s3Target,
	ticktickTarget,
	siyuanTarget,
	fastNoteTarget,
];

export type VaultItemKind = 'provider' | 'cloudTarget';

export interface VaultItem {
	/** Stable identity: `provider:<id>` or `cloudTarget:<type>:<id>`. */
	key: string;
	kind: VaultItemKind;
	id: string;
	/** Cloud target type, absent for providers. */
	targetType?: string;
	secret: string;
}

export interface VaultItemDescriptor {
	key: string;
	kind: VaultItemKind;
	id: string;
	name: string;
	targetType?: string;
	hasSecret: boolean;
	enabled: boolean;
	/** True when this item is the target currently used to transport sync. */
	isSyncTarget: boolean;
}

export interface VaultSettings {
	enabled: boolean;
	/** Item keys the user opted in on this device. */
	items: string[];
	/** Item keys revoked locally; their remote ciphertext is removed next sync. */
	revoked: string[];
}

export interface VaultPayload {
	version: 1;
	items: VaultItem[];
}

export interface VaultMergeOptions {
	enabled: boolean;
	localEnabled: string[];
	localItems: VaultItem[];
	remoteItems: VaultItem[];
	revoked: string[];
	remoteTombstones?: string[];
}

export interface VaultMergeResult {
	items: VaultItem[];
	/** Items whose secret should be written locally after a successful sync. */
	toApply: VaultItem[];
	removed: string[];
}

function defaultVaultSettings(): VaultSettings {
	return { enabled: false, items: [], revoked: [] };
}

function normalizeKeys(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return [...new Set(value.filter((item): item is string => typeof item === 'string' && item !== ''))];
}

export async function loadVaultSettings(): Promise<VaultSettings> {
	const raw = (await browser.storage.local.get(VAULT_SETTINGS_KEY))[VAULT_SETTINGS_KEY] as Record<string, unknown> | undefined;
	const defaults = defaultVaultSettings();
	if (!raw || typeof raw !== 'object') return defaults;
	return {
		enabled: typeof raw.enabled === 'boolean' ? raw.enabled : false,
		items: normalizeKeys(raw.items),
		revoked: normalizeKeys(raw.revoked),
	};
}

export async function saveVaultSettings(patch: Partial<VaultSettings>): Promise<VaultSettings> {
	const current = await loadVaultSettings();
	const next: VaultSettings = {
		enabled: patch.enabled ?? current.enabled,
		items: patch.items ?? current.items,
		revoked: patch.revoked ?? current.revoked,
	};
	await browser.storage.local.set({ [VAULT_SETTINGS_KEY]: next });
	return next;
}

/**
 * Opt an item in or out. Opting out records a revocation so the next sync
 * removes its ciphertext from the remote vault.
 */
export async function setVaultItemEnabled(key: string, enabled: boolean): Promise<VaultSettings> {
	const current = await loadVaultSettings();
	const items = new Set(current.items);
	const revoked = new Set(current.revoked);
	if (enabled) {
		items.add(key);
		revoked.delete(key);
	} else {
		items.delete(key);
		revoked.add(key);
	}
	return saveVaultSettings({ items: [...items], revoked: [...revoked] });
}

export async function clearVaultRevocations(keys: string[]): Promise<void> {
	if (keys.length === 0) return;
	const current = await loadVaultSettings();
	const remaining = current.revoked.filter(key => !keys.includes(key));
	if (remaining.length === current.revoked.length) return;
	await saveVaultSettings({ revoked: remaining });
}

export function providerVaultKey(id: string): string {
	return `provider:${id}`;
}

export function cloudTargetVaultKey(type: string, id: string): string {
	return `cloudTarget:${type}:${id}`;
}

export function isSyncTransportTarget(
	targetType: string,
	targetId: string,
	settings: SyncSettings
): boolean {
	return settings.targetType === targetType && settings.targetId === targetId;
}

function providerSecret(provider: Provider): string {
	return typeof provider.apiKey === 'string' ? provider.apiKey : '';
}

async function readProviders(): Promise<Provider[]> {
	const data = await browser.storage.sync.get('interpreter_settings') as Record<string, unknown>;
	const settings = data.interpreter_settings as { providers?: Provider[] } | undefined;
	if (Array.isArray(settings?.providers)) return settings.providers;
	return Array.isArray(generalSettings.providers) ? generalSettings.providers : [];
}

function targetLabel(target: CloudTarget): string {
	return target.name || target.id;
}

/**
 * List every secret that could be included in the vault. The target currently
 * used for sync transport is excluded to avoid a bootstrap credential leak.
 */
export async function listVaultItems(settings: SyncSettings): Promise<VaultItemDescriptor[]> {
	const vaultSettings = await loadVaultSettings();
	const enabled = new Set(vaultSettings.items);
	const descriptors: VaultItemDescriptor[] = [];

	for (const provider of await readProviders()) {
		if (!provider || typeof provider.id !== 'string' || !provider.id) continue;
		const key = providerVaultKey(provider.id);
		descriptors.push({
			key,
			kind: 'provider',
			id: provider.id,
			name: provider.name || provider.id,
			hasSecret: providerSecret(provider) !== '',
			enabled: enabled.has(key),
			isSyncTarget: false,
		});
	}

	for (const adapter of VAULT_TARGETS) {
		const targets = await adapter.list();
		for (const target of targets) {
			if (!target || typeof target.id !== 'string' || !target.id) continue;
			const isSyncTarget = isSyncTransportTarget(adapter.type, target.id, settings);
			if (isSyncTarget) continue;
			const key = cloudTargetVaultKey(adapter.type, target.id);
			const secret = await getSecret(adapter.secretPrefix, target.id);
			descriptors.push({
				key,
				kind: 'cloudTarget',
				id: target.id,
				name: targetLabel(target),
				targetType: adapter.type,
				hasSecret: secret !== '',
				enabled: enabled.has(key),
				isSyncTarget,
			});
		}
	}

	return descriptors;
}

/** Read the actual secret values for the opted-in keys. */
export async function collectVaultItems(
	keys: string[],
	settings: SyncSettings
): Promise<VaultItem[]> {
	const wanted = new Set(keys);
	const items: VaultItem[] = [];

	if (wanted.size === 0) return items;

	for (const provider of await readProviders()) {
		const key = providerVaultKey(provider.id);
		if (!wanted.has(key)) continue;
		const secret = providerSecret(provider);
		if (!secret) continue;
		items.push({ key, kind: 'provider', id: provider.id, secret });
	}

	for (const adapter of VAULT_TARGETS) {
		const targets = await adapter.list();
		for (const target of targets) {
			const key = cloudTargetVaultKey(adapter.type, target.id);
			if (!wanted.has(key)) continue;
			if (isSyncTransportTarget(adapter.type, target.id, settings)) continue;
			const secret = await getSecret(adapter.secretPrefix, target.id);
			if (!secret) continue;
			items.push({
				key,
				kind: 'cloudTarget',
				id: target.id,
				targetType: adapter.type,
				secret,
			});
		}
	}

	return items;
}

/**
 * Merge vault items by key. Locally opted-in values win so this device can
 * rotate a secret; remote-only items are preserved for other devices. Locally
 * revoked keys are removed from the merged vault.
 */
export function mergeVaultItems(options: VaultMergeOptions): VaultMergeResult {
	if (!options.enabled) {
		return { items: [], toApply: [], removed: [] };
	}

	const revoked = new Set(options.revoked);
	const remoteTombstones = new Set(options.remoteTombstones || []);
	const merged = new Map<string, VaultItem>();

	for (const item of options.remoteItems) {
		if (revoked.has(item.key) || remoteTombstones.has(item.key)) continue;
		merged.set(item.key, item);
	}

	const localEnabled = new Set(options.localEnabled);
	for (const item of options.localItems) {
		if (revoked.has(item.key)) continue;
		merged.set(item.key, item);
	}

	const removed = [...revoked];

	return {
		items: [...merged.values()],
		toApply: [...merged.values()].filter(item => localEnabled.has(item.key)),
		removed,
	};
}

export async function encryptVaultItems(
	items: VaultItem[],
	passphrase: string,
	iterations?: number
): Promise<VaultEnvelope> {
	const payload: VaultPayload = { version: 1, items };
	return encryptVaultPayload(JSON.stringify(payload), passphrase, iterations);
}

/**
 * Decrypt and validate a vault envelope. Throws SyncCryptoError when the
 * passphrase is wrong or the envelope was tampered with.
 */
export async function decryptVaultItems(envelope: unknown, passphrase: string): Promise<VaultItem[]> {
	if (!isVaultEnvelope(envelope)) {
		throw new Error('Invalid vault envelope');
	}
	const plaintext = await decryptVaultPayload(envelope, passphrase);

	let raw: unknown;
	try {
		raw = JSON.parse(plaintext);
	} catch {
		throw new Error('Invalid vault payload');
	}
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		throw new Error('Invalid vault payload');
	}
	const itemsValue = (raw as Record<string, unknown>).items;
	if (!Array.isArray(itemsValue)) {
		throw new Error('Invalid vault payload');
	}

	const items: VaultItem[] = [];
	for (const value of itemsValue) {
		if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
		const record = value as Record<string, unknown>;
		if (record.kind !== 'provider' && record.kind !== 'cloudTarget') continue;
		if (typeof record.key !== 'string' || !record.key) continue;
		if (typeof record.id !== 'string' || !record.id) continue;
		if (typeof record.secret !== 'string' || !record.secret) continue;
		if (record.targetType !== undefined && typeof record.targetType !== 'string') continue;
		items.push({
			key: record.key,
			kind: record.kind,
			id: record.id,
			...(record.targetType ? { targetType: record.targetType as string } : {}),
			secret: record.secret,
		});
	}
	return items;
}

/**
 * Write received secrets to local storage for items this device opted in to.
 * The sync transport target is skipped even if a remote package contains it.
 */
export async function applyVaultSecrets(items: VaultItem[], settings: SyncSettings): Promise<void> {
	const providerItems = items.filter(item => item.kind === 'provider');
	if (providerItems.length > 0) {
		const data = await browser.storage.sync.get('interpreter_settings') as Record<string, unknown>;
		const interpreter = (data.interpreter_settings || {}) as Record<string, unknown>;
		const providers = Array.isArray(interpreter.providers)
			? (interpreter.providers as Provider[]).map(provider => ({ ...provider }))
			: generalSettings.providers.map(provider => ({ ...provider }));
		let changed = false;
		for (const item of providerItems) {
			const provider = providers.find(entry => entry.id === item.id);
			if (!provider || provider.apiKey === item.secret) continue;
			provider.apiKey = item.secret;
			changed = true;
		}
		if (changed) {
			await browser.storage.sync.set({
				interpreter_settings: { ...interpreter, providers },
			});
			generalSettings.providers = providers;
		}
	}

	for (const item of items.filter(entry => entry.kind === 'cloudTarget')) {
		if (!item.targetType) continue;
		if (isSyncTransportTarget(item.targetType, item.id, settings)) continue;
		const adapter = VAULT_TARGETS.find(target => target.type === item.targetType);
		if (!adapter) continue;
		await setSecret(adapter.secretPrefix, item.id, item.secret);
	}
}
