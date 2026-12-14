/**
 * Automatic configuration sync controller.
 *
 * Runs only inside an extension page whose session has been unlocked, because
 * the passphrase lives in memory (see sync-session.ts) and is never persisted.
 * Every scheduled run therefore fails closed once the session is locked.
 *
 * Automatic sync never includes the secret vault: it has no preview step, so
 * decrypting or uploading secrets would bypass the user's opt-in review.
 */

import browser from '../../../utils/browser-polyfill';
import { appendSyncAudit, changedSections, SyncAuditTrigger } from './sync-audit';
import {
	SyncError,
	SyncErrorCode,
	applyPendingSync,
	cancelPendingSync,
	prepareSync,
} from './sync-engine';
import {
	getSyncSessionPassphrase,
	isSyncSessionUnlocked,
	loadAutoSyncSettings,
	SyncAutoSettings,
} from './sync-session';
import { loadSyncSettings } from './sync-settings';

export const AUTO_SYNC_DEBOUNCE_MS = 8_000;
/** Ignore storage events caused by the sync write itself. */
const SELF_WRITE_WINDOW_MS = 5_000;

export type AutoSyncOutcome = 'synced' | 'conflict' | 'locked' | 'skipped' | 'failed';

export interface AutoSyncResult {
	trigger: SyncAuditTrigger;
	outcome: AutoSyncOutcome;
	revision?: number;
	conflicts?: number;
	error?: SyncErrorCode | 'unknown';
}

export interface SyncAutoControllerOptions {
	/** Called for every attempted run so the UI can render a status line. */
	onResult?: (result: AutoSyncResult) => void;
	debounceMs?: number;
	setTimeoutFn?: typeof setTimeout;
	clearTimeoutFn?: typeof clearTimeout;
	setIntervalFn?: typeof setInterval;
	clearIntervalFn?: typeof clearInterval;
}

type TimerHandle = ReturnType<typeof setTimeout>;

export class SyncAutoController {
	private timer: ReturnType<typeof setInterval> | null = null;
	private debounceHandle: TimerHandle | null = null;
	private started = false;
	private running = false;
	private suppressUntil = 0;
	private settings: SyncAutoSettings | null = null;

	private readonly debounceMs: number;
	private readonly setTimeoutFn: typeof setTimeout;
	private readonly clearTimeoutFn: typeof clearTimeout;
	private readonly setIntervalFn: typeof setInterval;
	private readonly clearIntervalFn: typeof clearInterval;

	constructor(private readonly options: SyncAutoControllerOptions = {}) {
		this.debounceMs = options.debounceMs ?? AUTO_SYNC_DEBOUNCE_MS;
		this.setTimeoutFn = options.setTimeoutFn ?? setTimeout;
		this.clearTimeoutFn = options.clearTimeoutFn ?? clearTimeout;
		this.setIntervalFn = options.setIntervalFn ?? setInterval;
		this.clearIntervalFn = options.clearIntervalFn ?? clearInterval;
	}

	private readonly onStorageChanged = (
		_changes: Record<string, unknown>,
		areaName: string
	): void => {
		if (!this.started || areaName !== 'sync') return;
		if (!this.settings?.debounceChanges) return;
		if (Date.now() < this.suppressUntil) return;
		this.scheduleDebounced();
	};

	/** Start listening and run the startup sync when configured and unlocked. */
	async start(): Promise<void> {
		if (this.started) {
			await this.reschedule();
			return;
		}
		this.attach();
		await this.reschedule();
		if (this.settings?.onStartup) {
			await this.runOnce('auto-startup');
		}
	}

	private attach(): void {
		this.started = true;
		browser.storage.onChanged.addListener(this.onStorageChanged);
	}

	stop(): void {
		if (!this.started) return;
		this.started = false;
		browser.storage.onChanged.removeListener(this.onStorageChanged);
		this.clearTimers();
	}

	/** Re-read the options after the user changes them. */
	async refresh(): Promise<void> {
		await this.reschedule();
	}

	/** Run the startup sync after the user unlocks the session. */
	async handleSessionUnlock(): Promise<void> {
		if (!this.started) this.attach();
		await this.reschedule();
		if (this.settings?.onStartup) {
			await this.runOnce('auto-startup');
		}
	}

	private clearTimers(): void {
		if (this.timer !== null) {
			this.clearIntervalFn(this.timer);
			this.timer = null;
		}
		if (this.debounceHandle !== null) {
			this.clearTimeoutFn(this.debounceHandle);
			this.debounceHandle = null;
		}
	}

	private async reschedule(): Promise<void> {
		this.clearTimers();
		this.settings = await loadAutoSyncSettings();
		const interval = this.settings.intervalMinutes;
		if (!this.started || !this.settings.enabled || interval <= 0) return;
		this.timer = this.setIntervalFn(() => {
			void this.runOnce('auto-interval');
		}, interval * 60_000);
	}

	private scheduleDebounced(): void {
		if (this.debounceHandle !== null) {
			this.clearTimeoutFn(this.debounceHandle);
		}
		this.debounceHandle = this.setTimeoutFn(() => {
			this.debounceHandle = null;
			void this.runOnce('auto-change');
		}, this.debounceMs);
	}

	/**
	 * Run one automatic sync. Returns the outcome instead of throwing so
	 * callers can render a status line without special-casing errors.
	 */
	async runOnce(trigger: SyncAuditTrigger): Promise<AutoSyncResult> {
		const result = await this.run(trigger);
		this.options.onResult?.(result);
		return result;
	}

	private async run(trigger: SyncAuditTrigger): Promise<AutoSyncResult> {
		if (this.running) return { trigger, outcome: 'skipped' };

		// Locked: stop before any target lookup, decryption, or network call.
		if (!isSyncSessionUnlocked()) {
			if (trigger !== 'auto-interval') {
				await appendSyncAudit({ trigger, status: 'locked' });
			}
			return { trigger, outcome: 'locked' };
		}

		const auto = await loadAutoSyncSettings();
		if (!auto.enabled) return { trigger, outcome: 'skipped' };

		const settings = await loadSyncSettings();
		if (!settings.enabled || !settings.targetType || !settings.targetId) {
			return { trigger, outcome: 'skipped' };
		}

		const passphrase = getSyncSessionPassphrase();
		if (!passphrase) {
			await appendSyncAudit({ trigger, status: 'locked' });
			return { trigger, outcome: 'locked' };
		}

		this.running = true;
		this.suppressUntil = Date.now() + SELF_WRITE_WINDOW_MS;
		try {
			const preview = await prepareSync({
				decryptPassphrase: passphrase,
				encryptPassphrase: passphrase,
				includeVault: false,
				trigger,
			});

			if (preview.conflicts.length > 0) {
				// Conflicts need a human decision; leave the remote untouched.
				cancelPendingSync();
				await appendSyncAudit({
					trigger,
					status: 'conflict',
					revision: preview.revision,
					sections: changedSections(preview.sections),
					conflicts: preview.conflicts.length,
				});
				return {
					trigger,
					outcome: 'conflict',
					revision: preview.revision,
					conflicts: preview.conflicts.length,
				};
			}

			if (!preview.hasChanges) {
				cancelPendingSync();
				return { trigger, outcome: 'synced', revision: preview.revision };
			}

			const applied = await applyPendingSync();
			return {
				trigger,
				outcome: 'synced',
				revision: applied.revision,
			};
		} catch (error) {
			return {
				trigger,
				outcome: 'failed',
				error: error instanceof SyncError ? error.code : 'unknown',
			};
		} finally {
			this.running = false;
			this.suppressUntil = Date.now() + SELF_WRITE_WINDOW_MS;
		}
	}
}
