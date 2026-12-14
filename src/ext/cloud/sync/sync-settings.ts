/**
 * Persisted (non-secret) state for configuration sync.
 *
 * The encryption passphrase is intentionally absent: it only lives in memory
 * for the current settings-page session.
 */

import browser from '../../../utils/browser-polyfill';
import { generateId } from '../adapters/base';
import { MigrationPackage } from '../../../utils/migration-package';
import { detectDeviceName } from './sync-devices';

export const SYNC_SETTINGS_KEY = 'sync_settings';
export const SYNC_BASELINE_KEY = 'sync_baseline';

export type SyncTargetType = 'gitRepo' | 'webdav' | 's3';
export type SyncLastStatus = 'never' | 'success' | 'failed';

export interface SyncSettings {
	enabled: boolean;
	targetType: SyncTargetType | null;
	targetId: string | null;
	deviceId: string;
	/** Display-only device name shown in the device list. */
	deviceName: string;
	lastSyncAt: string;
	lastRevision: number;
	lastStatus: SyncLastStatus;
}

const SYNC_TARGET_TYPES: SyncTargetType[] = ['gitRepo', 'webdav', 's3'];

export function isSyncTargetType(value: unknown): value is SyncTargetType {
	return typeof value === 'string' && SYNC_TARGET_TYPES.includes(value as SyncTargetType);
}

function defaultSettings(): SyncSettings {
	return {
		enabled: false,
		targetType: null,
		targetId: null,
		deviceId: generateId(),
		deviceName: detectDeviceName(),
		lastSyncAt: '',
		lastRevision: 0,
		lastStatus: 'never',
	};
}

export async function loadSyncSettings(): Promise<SyncSettings> {
	let raw: Record<string, unknown> = {};
	try {
		// Device-local: deviceId, revision, and last status must not be synced
		// across devices by the browser's extension sync.
		raw = (await browser.storage.local.get(SYNC_SETTINGS_KEY))[SYNC_SETTINGS_KEY] as Record<string, unknown> || {};
	} catch {
		raw = {};
	}

	const defaults = defaultSettings();
	const settings: SyncSettings = {
		enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
		targetType: isSyncTargetType(raw.targetType) ? raw.targetType : null,
		targetId: typeof raw.targetId === 'string' && raw.targetId ? raw.targetId : null,
		deviceId: typeof raw.deviceId === 'string' && raw.deviceId ? raw.deviceId : defaults.deviceId,
		deviceName: typeof raw.deviceName === 'string' && raw.deviceName ? raw.deviceName : defaults.deviceName,
		lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt : '',
		lastRevision: typeof raw.lastRevision === 'number' && Number.isFinite(raw.lastRevision) ? raw.lastRevision : 0,
		lastStatus: raw.lastStatus === 'success' || raw.lastStatus === 'failed' ? raw.lastStatus : 'never',
	};

	if (settings.deviceId !== raw.deviceId || settings.deviceName !== raw.deviceName) {
		await browser.storage.local.set({ [SYNC_SETTINGS_KEY]: settings });
	}
	return settings;
}

export async function saveSyncSettings(patch: Partial<SyncSettings>): Promise<SyncSettings> {
	const current = await loadSyncSettings();
	const next: SyncSettings = { ...current, ...patch };
	await browser.storage.local.set({ [SYNC_SETTINGS_KEY]: next });
	return next;
}

export async function loadSyncBaseline(): Promise<MigrationPackage | undefined> {
	try {
		const data = await browser.storage.local.get(SYNC_BASELINE_KEY);
		const value = data[SYNC_BASELINE_KEY];
		if (!value) return undefined;
		const parsed = typeof value === 'string' ? JSON.parse(value) : value;
		if (!parsed || typeof parsed !== 'object') return undefined;
		return parsed as MigrationPackage;
	} catch {
		return undefined;
	}
}

export async function saveSyncBaseline(migrationPackage: MigrationPackage): Promise<void> {
	await browser.storage.local.set({ [SYNC_BASELINE_KEY]: JSON.stringify(migrationPackage) });
}
