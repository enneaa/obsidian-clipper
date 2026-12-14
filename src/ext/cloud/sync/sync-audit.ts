/**
 * Local audit log for configuration sync.
 *
 * Entries are written to `storage.local` and never leave the device. Only
 * structured, whitelisted fields are stored: a timestamp, the trigger, the
 * outcome, the revision, the section names that changed, a conflict count, and
 * an error *code*. Free-form error messages are deliberately dropped because a
 * transport error can embed request URLs or credentials.
 */

import browser from '../../../utils/browser-polyfill';

export const SYNC_AUDIT_KEY = 'sync_audit_log';
export const SYNC_AUDIT_LIMIT = 50;

export type SyncAuditTrigger = 'manual' | 'auto-startup' | 'auto-change' | 'auto-interval';
export type SyncAuditStatus = 'success' | 'failed' | 'conflict' | 'skipped' | 'locked';

export const SYNC_AUDIT_TRIGGERS: SyncAuditTrigger[] = [
	'manual',
	'auto-startup',
	'auto-change',
	'auto-interval',
];

const SYNC_AUDIT_STATUSES: SyncAuditStatus[] = ['success', 'failed', 'conflict', 'skipped', 'locked'];

export interface SyncAuditEntry {
	/** ISO timestamp of the attempt. */
	at: string;
	trigger: SyncAuditTrigger;
	status: SyncAuditStatus;
	/** Revision that was written or read, when known. */
	revision: number | null;
	/** Section names that changed, e.g. `templates`. */
	sections: string[];
	/** Number of unresolved conflicts; 0 when the write was applied. */
	conflicts: number;
	/** Error code only, never a message. */
	error: string | null;
}

const SECTION_PATTERN = /^[a-z]+$/;
const CODE_PATTERN = /^[a-z_]+$/;

function sanitizeEntry(value: unknown): SyncAuditEntry | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const record = value as Record<string, unknown>;

	const at = typeof record.at === 'string' ? record.at : '';
	if (!at || Number.isNaN(Date.parse(at))) return null;

	const trigger = SYNC_AUDIT_TRIGGERS.includes(record.trigger as SyncAuditTrigger)
		? record.trigger as SyncAuditTrigger
		: 'manual';
	const status = SYNC_AUDIT_STATUSES.includes(record.status as SyncAuditStatus)
		? record.status as SyncAuditStatus
		: 'failed';

	const revision = typeof record.revision === 'number' && Number.isFinite(record.revision)
		? Math.max(0, Math.floor(record.revision))
		: null;

	const sections = Array.isArray(record.sections)
		? record.sections.filter((item): item is string => typeof item === 'string' && SECTION_PATTERN.test(item))
		: [];

	const conflicts = typeof record.conflicts === 'number' && Number.isFinite(record.conflicts) && record.conflicts > 0
		? Math.floor(record.conflicts)
		: 0;

	const error = typeof record.error === 'string' && CODE_PATTERN.test(record.error) ? record.error : null;

	return { at, trigger, status, revision, sections, conflicts, error };
}

export async function loadSyncAudit(): Promise<SyncAuditEntry[]> {
	try {
		const data = await browser.storage.local.get(SYNC_AUDIT_KEY);
		const value = data[SYNC_AUDIT_KEY];
		if (!Array.isArray(value)) return [];
		return value
			.map(sanitizeEntry)
			.filter((entry): entry is SyncAuditEntry => entry !== null);
	} catch {
		return [];
	}
}

/**
 * Append one entry. Returns the trimmed log so the caller can render it
 * without re-reading storage.
 */
export async function appendSyncAudit(
	entry: Omit<SyncAuditEntry, 'at' | 'sections' | 'conflicts' | 'error' | 'revision'> & {
		at?: string;
		revision?: number | null;
		sections?: string[];
		conflicts?: number;
		error?: string | null;
	}
): Promise<SyncAuditEntry[]> {
	const sanitized = sanitizeEntry({
		at: entry.at || new Date().toISOString(),
		trigger: entry.trigger,
		status: entry.status,
		revision: entry.revision ?? null,
		sections: entry.sections ?? [],
		conflicts: entry.conflicts ?? 0,
		error: entry.error ?? null,
	});
	if (!sanitized) return loadSyncAudit();

	const existing = await loadSyncAudit();
	const next = [...existing, sanitized].slice(-SYNC_AUDIT_LIMIT);
	try {
		await browser.storage.local.set({ [SYNC_AUDIT_KEY]: next });
	} catch (error) {
		console.error('Sync: failed to persist the audit log:', error);
	}
	return next;
}

export async function clearSyncAudit(): Promise<void> {
	await browser.storage.local.set({ [SYNC_AUDIT_KEY]: [] });
}

/**
 * Convenience wrapper for the engine: log the sections that actually changed
 * and the conflicts that were resolved.
 */
export function changedSections(sections: Array<{ section: string; status: string }>): string[] {
	return sections
		.filter(section => section.status !== 'unchanged')
		.map(section => section.section);
}
