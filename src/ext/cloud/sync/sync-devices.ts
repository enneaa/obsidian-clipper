/**
 * Device registry shown in the Sync section.
 *
 * Records are display-only: a device can see which other devices synced last
 * and at which revision, but nothing here can revoke or sign out a device. No
 * credential, hostname, or account identifier is stored beyond the local sync
 * device id.
 */

import browser from '../../../utils/browser-polyfill';
import { SyncDeviceRecord } from '../../../utils/migration-package';

export const SYNC_DEVICES_KEY = 'sync_devices';
export const SYNC_DEVICE_LIMIT = 20;

const UNKNOWN_NAME = 'Unknown device';

function detectBrowserName(userAgent: string): string {
	if (/Edg\//.test(userAgent)) return 'Edge';
	if (/OPR\//.test(userAgent)) return 'Opera';
	if (/Firefox\//.test(userAgent)) return 'Firefox';
	if (/Chrome\//.test(userAgent)) return 'Chrome';
	if (/Safari\//.test(userAgent)) return 'Safari';
	return 'Browser';
}

function detectOsName(userAgent: string): string {
	if (/Android/.test(userAgent)) return 'Android';
	if (/iPhone|iPad|iPod/.test(userAgent)) return 'iOS';
	if (/Windows/.test(userAgent)) return 'Windows';
	if (/Mac OS X|Macintosh/.test(userAgent)) return 'macOS';
	if (/Linux/.test(userAgent)) return 'Linux';
	return 'Unknown';
}

/** Human-readable, non-identifying device name such as `Chrome · Linux`. */
export function detectDeviceName(): string {
	const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
	if (!userAgent) return UNKNOWN_NAME;
	return `${detectBrowserName(userAgent)} · ${detectOsName(userAgent)}`;
}

function isValidRecord(value: unknown): value is SyncDeviceRecord {
	if (!value || typeof value !== 'object') return false;
	const record = value as Record<string, unknown>;
	return typeof record.id === 'string' && record.id !== ''
		&& typeof record.name === 'string'
		&& typeof record.lastSyncAt === 'string'
		&& typeof record.revision === 'number' && Number.isFinite(record.revision);
}

function normalize(records: SyncDeviceRecord[]): SyncDeviceRecord[] {
	return records
		.filter(isValidRecord)
		.map(record => ({
			id: record.id,
			name: record.name || UNKNOWN_NAME,
			lastSyncAt: record.lastSyncAt,
			revision: Math.max(0, Math.floor(record.revision)),
		}))
		.sort((left, right) => (Date.parse(right.lastSyncAt) || 0) - (Date.parse(left.lastSyncAt) || 0))
		.slice(0, SYNC_DEVICE_LIMIT);
}

/**
 * Merge device lists by id, keeping the record with the newest sync timestamp.
 */
export function mergeDeviceRecords(...lists: SyncDeviceRecord[][]): SyncDeviceRecord[] {
	const byId = new Map<string, SyncDeviceRecord>();
	for (const list of lists) {
		for (const record of list) {
			if (!isValidRecord(record)) continue;
			const existing = byId.get(record.id);
			if (!existing) {
				byId.set(record.id, record);
				continue;
			}
			const existingTime = Date.parse(existing.lastSyncAt) || 0;
			const nextTime = Date.parse(record.lastSyncAt) || 0;
			if (nextTime >= existingTime && record.revision >= existing.revision) {
				byId.set(record.id, record);
			}
		}
	}
	return normalize([...byId.values()]);
}

export async function loadDeviceRecords(): Promise<SyncDeviceRecord[]> {
	try {
		const data = await browser.storage.local.get(SYNC_DEVICES_KEY);
		const value = data[SYNC_DEVICES_KEY];
		if (!Array.isArray(value)) return [];
		return normalize(value as SyncDeviceRecord[]);
	} catch {
		return [];
	}
}

export async function saveDeviceRecords(records: SyncDeviceRecord[]): Promise<SyncDeviceRecord[]> {
	const normalized = normalize(records);
	await browser.storage.local.set({ [SYNC_DEVICES_KEY]: normalized });
	return normalized;
}

/**
 * Record this device after a successful sync and return the merged list that
 * should be published in the package.
 */
export function withSelfDevice(
	records: SyncDeviceRecord[],
	self: { id: string; name: string; lastSyncAt: string; revision: number }
): SyncDeviceRecord[] {
	return mergeDeviceRecords(records, [{
		id: self.id,
		name: self.name || UNKNOWN_NAME,
		lastSyncAt: self.lastSyncAt,
		revision: self.revision,
	}]);
}
