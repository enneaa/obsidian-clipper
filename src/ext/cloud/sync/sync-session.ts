/**
 * Session unlock state for configuration sync.
 *
 * The passphrase is held in a module variable only. It is never written to
 * `storage.local`, `storage.sync`, `storage.session`, or the remote target, so
 * closing the settings page (or locking explicitly) ends the session and no
 * further decryption or network access can happen until it is unlocked again.
 */

import browser from '../../../utils/browser-polyfill';

export const SYNC_AUTO_SETTINGS_KEY = 'sync_auto_settings';
export const SYNC_AUTO_MIN_INTERVAL = 5;
export const SYNC_AUTO_MAX_INTERVAL = 1440;
export const SYNC_AUTO_DEFAULT_INTERVAL = 30;

export interface SyncAutoSettings {
	/** Automatic sync is off until the user enables it on an unlocked session. */
	enabled: boolean;
	/** Sync once when an unlocked session is (re)opened. */
	onStartup: boolean;
	/** Sync shortly after local configuration changes. */
	debounceChanges: boolean;
	/** Periodic sync interval in minutes; 0 disables the timer. */
	intervalMinutes: number;
}

let sessionPassphrase = '';
let sessionUnlockedAt = '';

export function defaultAutoSettings(): SyncAutoSettings {
	return {
		enabled: false,
		onStartup: false,
		debounceChanges: false,
		intervalMinutes: 0,
	};
}

/** Unlock the session. An empty passphrase is rejected and keeps it locked. */
export function unlockSyncSession(passphrase: string): boolean {
	if (!passphrase) return false;
	sessionPassphrase = passphrase;
	sessionUnlockedAt = new Date().toISOString();
	return true;
}

/** Forget the passphrase and end the session. */
export function lockSyncSession(): void {
	sessionPassphrase = '';
	sessionUnlockedAt = '';
}

export function isSyncSessionUnlocked(): boolean {
	return sessionPassphrase !== '';
}

export function getSyncSessionUnlockedAt(): string {
	return sessionUnlockedAt;
}

/**
 * The in-memory passphrase. Returns an empty string while locked so callers
 * naturally fail closed instead of syncing without a key.
 */
export function getSyncSessionPassphrase(): string {
	return sessionPassphrase;
}

function clampInterval(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
	const rounded = Math.floor(value);
	if (rounded <= 0) return 0;
	return Math.min(SYNC_AUTO_MAX_INTERVAL, Math.max(SYNC_AUTO_MIN_INTERVAL, rounded));
}

export async function loadAutoSyncSettings(): Promise<SyncAutoSettings> {
	const defaults = defaultAutoSettings();
	try {
		const data = await browser.storage.local.get(SYNC_AUTO_SETTINGS_KEY);
		const raw = data[SYNC_AUTO_SETTINGS_KEY] as Record<string, unknown> | undefined;
		if (!raw || typeof raw !== 'object') return defaults;
		return {
			enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
			onStartup: typeof raw.onStartup === 'boolean' ? raw.onStartup : defaults.onStartup,
			debounceChanges: typeof raw.debounceChanges === 'boolean' ? raw.debounceChanges : defaults.debounceChanges,
			intervalMinutes: clampInterval(raw.intervalMinutes),
		};
	} catch {
		return defaults;
	}
}

export async function saveAutoSyncSettings(patch: Partial<SyncAutoSettings>): Promise<SyncAutoSettings> {
	const current = await loadAutoSyncSettings();
	const next: SyncAutoSettings = {
		enabled: patch.enabled ?? current.enabled,
		onStartup: patch.onStartup ?? current.onStartup,
		debounceChanges: patch.debounceChanges ?? current.debounceChanges,
		intervalMinutes: patch.intervalMinutes === undefined
			? current.intervalMinutes
			: clampInterval(patch.intervalMinutes),
	};
	await browser.storage.local.set({ [SYNC_AUTO_SETTINGS_KEY]: next });
	return next;
}
