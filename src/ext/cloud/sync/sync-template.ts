/**
 * DOM templates for the Sync settings section and its modals.
 * Injected at runtime by the cloud settings plugin.
 */

export const syncSettingsSectionTemplate = `
<div id="sync-section" class="settings-section">
	<div class="settings-section-header">
		<h2 data-i18n="sync">Sync</h2>
	</div>
	<form id="sync-settings-form">
		<div class="setting-group">
			<div class="setting-items">
				<div class="setting-item mod-horizontal mod-toggle">
					<div class="setting-item-info">
						<label for="sync-enabled-toggle" data-i18n="syncEnable">Enable sync</label>
						<div class="setting-item-description" data-i18n="syncEnableDescription">
							Sync templates, properties, reader, interpreter, and general settings across devices through a file-based cloud target.
						</div>
					</div>
					<div class="setting-item-control">
						<div class="checkbox-container">
							<input type="checkbox" id="sync-enabled-toggle" />
						</div>
					</div>
				</div>
				<div class="setting-item mod-horizontal">
					<div class="setting-item-info">
						<label for="sync-target-select" data-i18n="syncTarget">Sync target</label>
						<div class="setting-item-description" data-i18n="syncTargetDescription">
							Choose a configured Git, WebDAV, or S3 target. Other cloud targets are not supported.
						</div>
					</div>
					<div class="setting-item-control">
						<select id="sync-target-select" class="dropdown"></select>
					</div>
				</div>
				<div class="setting-item mod-horizontal">
					<div class="setting-item-info">
						<label data-i18n="syncPassphrase">Passphrase</label>
						<div class="setting-item-description" id="sync-passphrase-status">
							The passphrase is only kept in memory for this session.
						</div>
					</div>
					<div class="setting-item-control">
						<button type="button" id="sync-set-passphrase-btn" data-i18n="syncSetPassphrase">Set passphrase</button>
					</div>
				</div>
				<div class="setting-item mod-horizontal">
					<div class="setting-item-info">
						<label data-i18n="syncLastSync">Last sync</label>
						<div class="setting-item-description" id="sync-last-status">
							Never synced.
						</div>
					</div>
				</div>
				<div class="setting-item mod-horizontal">
					<div class="setting-item-info">
						<label data-i18n="syncNow">Sync now</label>
						<div class="setting-item-description" data-i18n="syncNowDescription">
							Read the encrypted remote file, preview the merge, then apply it.
						</div>
					</div>
					<div class="setting-item-control">
						<button type="button" id="sync-now-btn" class="mod-cta" data-i18n="syncNowButton">Sync now</button>
					</div>
				</div>
			</div>
		</div>
		<div class="sync-auto">
			<h3 data-i18n="syncAutoHeading">Automatic sync</h3>
			<div class="setting-item mod-horizontal">
				<div class="setting-item-info">
					<label data-i18n="syncSessionLabel">Session</label>
					<div class="setting-item-description" id="sync-session-status">
						Locked. The passphrase is only held in memory while the session is unlocked.
					</div>
				</div>
				<div class="setting-item-control">
					<button type="button" id="sync-unlock-btn" data-i18n="syncUnlock">Unlock</button>
					<button type="button" id="sync-lock-btn" data-i18n="syncLock">Lock</button>
				</div>
			</div>
			<div class="setting-item mod-horizontal mod-toggle">
				<div class="setting-item-info">
					<label for="sync-auto-enabled" data-i18n="syncAutoEnable">Enable automatic sync</label>
					<div class="setting-item-description" data-i18n="syncAutoEnableDescription">
						Sync automatically while the session is unlocked. Locking the session stops all automatic network access and decryption. The secret vault is never included.
					</div>
				</div>
				<div class="setting-item-control">
					<div class="checkbox-container">
						<input type="checkbox" id="sync-auto-enabled" />
					</div>
				</div>
			</div>
			<div class="setting-item mod-horizontal mod-toggle">
				<div class="setting-item-info">
					<label for="sync-auto-startup" data-i18n="syncAutoStartup">Sync after startup</label>
					<div class="setting-item-description" data-i18n="syncAutoStartupDescription">
						Run one sync as soon as an unlocked session is opened.
					</div>
				</div>
				<div class="setting-item-control">
					<div class="checkbox-container">
						<input type="checkbox" id="sync-auto-startup" />
					</div>
				</div>
			</div>
			<div class="setting-item mod-horizontal mod-toggle">
				<div class="setting-item-info">
					<label for="sync-auto-debounce" data-i18n="syncAutoDebounce">Sync after changes</label>
					<div class="setting-item-description" data-i18n="syncAutoDebounceDescription">
						Sync a few seconds after configuration changes settle.
					</div>
				</div>
				<div class="setting-item-control">
					<div class="checkbox-container">
						<input type="checkbox" id="sync-auto-debounce" />
					</div>
				</div>
			</div>
			<div class="setting-item mod-horizontal">
				<div class="setting-item-info">
					<label for="sync-auto-interval" data-i18n="syncAutoInterval">Sync interval</label>
					<div class="setting-item-description" data-i18n="syncAutoIntervalDescription">
						Minutes between automatic syncs. Empty or 0 turns the timer off.
					</div>
				</div>
				<div class="setting-item-control">
					<input type="number" id="sync-auto-interval" min="0" max="1440" step="5" value="0" />
				</div>
			</div>
			<div id="sync-auto-status" class="sync-action-status" role="status"></div>
		</div>
		<div class="sync-note" data-i18n="syncPassphraseWarning">
			The passphrase is never stored or sent to the cloud. If you lose it, the synced file cannot be recovered.
		</div>
		<div class="sync-note is-muted" data-i18n="syncOnlyFileTargets">
			Only Git, WebDAV, and S3 targets can transport sync. The target used for sync is never added to the secret vault.
		</div>
		<div class="sync-vault">
			<h3 data-i18n="syncVaultHeading">Secret vault</h3>
			<div class="setting-item mod-horizontal mod-toggle">
				<div class="setting-item-info">
					<label for="sync-vault-enabled" data-i18n="syncVaultEnable">Enable secret vault</label>
					<div class="setting-item-description" data-i18n="syncVaultEnableDescription">
						Optionally encrypt selected provider API keys and cloud target credentials into the sync file. Every item is off by default.
					</div>
				</div>
				<div class="setting-item-control">
					<div class="checkbox-container">
						<input type="checkbox" id="sync-vault-enabled" />
					</div>
				</div>
			</div>
			<div class="sync-note is-warning" data-i18n="syncVaultWarning">
				The vault uses a separate key derived from the sync passphrase. If you lose the passphrase, the vault cannot be recovered. Only enable secrets you are comfortable storing in the sync target.
			</div>
			<div id="sync-vault-list" class="sync-vault-list"></div>
			<div id="sync-vault-empty" class="sync-vault-empty" data-i18n="syncVaultEmpty">
				No provider or cloud target credentials are available.
			</div>
		</div>
		<div class="sync-audit">
			<h3 data-i18n="syncAuditHeading">Audit log</h3>
			<div class="sync-note is-muted" data-i18n="syncAuditDescription">
				Local record of recent sync attempts. It stores timestamps, revisions, changed sections, conflict counts, and error codes only — never passphrases or credentials.
			</div>
			<div class="sync-audit-actions">
				<button type="button" id="sync-audit-refresh-btn" data-i18n="syncAuditRefresh">Refresh</button>
				<button type="button" id="sync-audit-clear-btn" data-i18n="syncAuditClear">Clear</button>
			</div>
			<div id="sync-audit-list" class="sync-audit-list"></div>
			<div id="sync-audit-empty" class="sync-vault-empty" data-i18n="syncAuditEmpty">
				No sync activity has been recorded yet.
			</div>
		</div>
		<div class="sync-devices">
			<h3 data-i18n="syncDevicesHeading">Devices</h3>
			<div class="sync-note is-muted" data-i18n="syncDevicesDescription">
				Devices that have synced this configuration. This list is informational; a device cannot be revoked here.
			</div>
			<div id="sync-device-list" class="sync-device-list"></div>
			<div id="sync-device-empty" class="sync-vault-empty" data-i18n="syncDevicesEmpty">
				No devices have synced yet.
			</div>
		</div>
		<div id="sync-action-status" class="sync-action-status" role="status"></div>
	</form>
</div>
`;

export const syncSidebarNavItemTemplate = `
<li data-section="sync"><div class="nav-item-icon"><i data-lucide="refresh-cw"></i></div><span data-i18n="sync">Sync</span></li>
`;

export const syncPassphraseModalTemplate = `
<div id="sync-passphrase-modal" class="modal-container">
	<div class="modal-bg"></div>
	<div class="modal">
		<div class="modal-header">
			<div class="modal-title" data-i18n="syncPassphraseTitle">Sync passphrase</div>
		</div>
		<div class="modal-content">
			<div class="setting-item">
				<div class="setting-item-info">
					<label for="sync-current-passphrase" data-i18n="syncCurrentPassphrase">Current passphrase</label>
					<div class="setting-item-description" data-i18n="syncCurrentPassphraseDescription">
						Leave empty when setting up sync for the first time. Required to change an existing passphrase.
					</div>
				</div>
				<div class="setting-item-control">
					<input type="password" id="sync-current-passphrase" autocomplete="off" spellcheck="false" />
				</div>
			</div>
			<div class="setting-item">
				<div class="setting-item-info">
					<label for="sync-new-passphrase" data-i18n="syncNewPassphrase">New passphrase</label>
					<div class="setting-item-description" data-i18n="syncNewPassphraseDescription">
						At least 8 characters. It is never stored on disk or sent to the target.
					</div>
				</div>
				<div class="setting-item-control">
					<input type="password" id="sync-new-passphrase" autocomplete="new-password" spellcheck="false" />
				</div>
			</div>
			<div class="setting-item">
				<div class="setting-item-info">
					<label for="sync-confirm-passphrase" data-i18n="syncConfirmPassphrase">Confirm passphrase</label>
				</div>
				<div class="setting-item-control">
					<input type="password" id="sync-confirm-passphrase" autocomplete="new-password" spellcheck="false" />
				</div>
			</div>
			<div class="sync-note" data-i18n="syncPassphraseWarning">
				The passphrase is never stored or sent to the cloud. If you lose it, the synced file cannot be recovered.
			</div>
			<div id="sync-passphrase-modal-status" class="sync-action-status is-error" role="status"></div>
		</div>
		<div class="modal-button-container">
			<button type="button" id="sync-passphrase-cancel-btn" data-i18n="cancel">Cancel</button>
			<button type="button" id="sync-passphrase-save-btn" class="mod-cta" data-i18n="save">Save</button>
		</div>
	</div>
</div>
`;

export const syncPreviewModalTemplate = `
<div id="sync-preview-modal" class="modal-container">
	<div class="modal-bg"></div>
	<div class="modal sync-preview-modal">
		<div class="modal-header">
			<div class="modal-title" data-i18n="syncPreviewTitle">Review sync changes</div>
		</div>
		<div class="modal-content">
			<div id="sync-preview-summary" class="sync-preview-summary"></div>
			<div id="sync-preview-details" class="sync-preview-details"></div>
			<div id="sync-preview-conflicts" class="sync-preview-conflicts"></div>
			<div id="sync-preview-status" class="sync-action-status is-error" role="status"></div>
		</div>
		<div class="modal-button-container">
			<button type="button" id="sync-preview-cancel-btn" data-i18n="cancel">Cancel</button>
			<button type="button" id="sync-preview-confirm-btn" class="mod-cta" data-i18n="syncPreviewConfirm">Apply and sync</button>
		</div>
	</div>
</div>
`;
