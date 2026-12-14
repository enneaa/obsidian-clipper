/**
 * Sync settings UI: section controls, passphrase modal, and merge preview.
 */

import { updateUrl } from '../../../utils/routing';
import { updatePropertyTypesList } from '../../../managers/property-types-manager';
import { updateTemplateList } from '../../../managers/template-ui';
import { hideModal, showModal } from '../../../utils/modal-utils';
import { t } from '../cloud-i18n';
import {
	SyncError,
	applyPendingSync,
	cancelPendingSync,
	getSyncTargetOptions,
	prepareSync,
} from './sync-engine';
import { loadSyncSettings, saveSyncSettings, SyncSettings } from './sync-settings';
import { SyncSectionName, SyncSectionStatus, SyncPreview } from './sync-merge';
import {
	VaultItemDescriptor,
	cloudTargetVaultKey,
	listVaultItems,
	loadVaultSettings,
	saveVaultSettings,
	setVaultItemEnabled,
} from './sync-vault';

let mounted = false;
let decryptPassphrase = '';
let encryptPassphrase = '';
const vaultLabels = new Map<string, string>();

const SECTION_LABEL_KEYS: Record<SyncSectionName, string> = {
	general: 'syncSectionGeneral',
	reader: 'syncSectionReader',
	interpreter: 'syncSectionInterpreter',
	templates: 'syncSectionTemplates',
	properties: 'syncSectionProperties',
};

const STATUS_LABEL_KEYS: Record<SyncSectionStatus, string> = {
	unchanged: 'syncPreviewUnchanged',
	local: 'syncPreviewLocalWins',
	remote: 'syncPreviewRemoteWins',
	merged: 'syncPreviewMerged',
};

const ERROR_LABEL_KEYS: Record<string, string> = {
	disabled: 'syncErrorDisabled',
	not_configured: 'syncErrorNotConfigured',
	unsupported_target: 'syncErrorUnsupportedTarget',
	passphrase_required: 'syncErrorPassphraseRequired',
	wrong_passphrase: 'syncErrorWrongPassphrase',
	network: 'syncErrorNetwork',
	invalid_remote: 'syncErrorInvalidRemote',
	future_version: 'syncErrorFutureVersion',
	invalid_state: 'syncErrorInvalidState',
	encryption_failed: 'syncErrorEncryption',
	apply_failed: 'syncErrorApplyFailed',
};

function syncErrorMessage(error: unknown): string {
	if (error instanceof SyncError) {
		return t(ERROR_LABEL_KEYS[error.code] || 'syncErrorGeneric');
	}
	return t('syncErrorGeneric');
}

function createElement(tag: string, className: string, text?: string): HTMLElement {
	const element = document.createElement(tag);
	if (className) element.className = className;
	if (text !== undefined) element.textContent = text;
	return element;
}

function formatTimestamp(value: string): string {
	if (!value) return '';
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	return date.toISOString().slice(0, 16).replace('T', ' ');
}

function setActionStatus(message: string, kind: 'info' | 'success' | 'error' = 'info'): void {
	const element = document.getElementById('sync-action-status');
	if (!element) return;
	element.className = `sync-action-status${kind === 'success' ? ' is-success' : kind === 'error' ? ' is-error' : ''}`;
	element.textContent = message;
}

function updatePassphraseStatus(): void {
	const element = document.getElementById('sync-passphrase-status');
	if (!element) return;
	element.textContent = decryptPassphrase ? t('syncPassphraseSet') : t('syncPassphraseNotSet');
}

async function updateLastSyncStatus(settings: SyncSettings): Promise<void> {
	const element = document.getElementById('sync-last-status');
	if (!element) return;
	if (settings.lastStatus === 'never' || !settings.lastSyncAt) {
		element.textContent = t('syncNeverSynced');
		return;
	}
	const label = settings.lastStatus === 'success' ? t('syncStatusSuccess') : t('syncStatusFailed');
	element.textContent = `${label} · ${formatTimestamp(settings.lastSyncAt)}`;
}

async function refreshTargetOptions(settings: SyncSettings): Promise<void> {
	const select = document.getElementById('sync-target-select') as HTMLSelectElement | null;
	if (!select) return;

	const options = await getSyncTargetOptions();
	select.textContent = '';

	const placeholder = document.createElement('option');
	placeholder.value = '';
	placeholder.textContent = options.length > 0 ? t('syncSelectTarget') : t('syncNoTargets');
	select.appendChild(placeholder);

	for (const option of options) {
		const element = document.createElement('option');
		element.value = `${option.type}:${option.id}`;
		element.textContent = option.label;
		select.appendChild(element);
	}

	if (settings.targetType && settings.targetId) {
		select.value = `${settings.targetType}:${settings.targetId}`;
		if (select.value !== `${settings.targetType}:${settings.targetId}`) {
			select.value = '';
		}
	}
}

async function refreshVaultSection(settings: SyncSettings): Promise<void> {
	const toggle = document.getElementById('sync-vault-enabled') as HTMLInputElement | null;
	const list = document.getElementById('sync-vault-list');
	const empty = document.getElementById('sync-vault-empty');
	if (!toggle || !list) return;

	const vaultSettings = await loadVaultSettings();
	toggle.checked = vaultSettings.enabled;

	let descriptors: VaultItemDescriptor[] = [];
	try {
		descriptors = await listVaultItems(settings);
	} catch (error) {
		console.error('Sync: failed to list vault items:', error);
	}

	vaultLabels.clear();
	list.textContent = '';
	if (empty) empty.style.display = descriptors.length === 0 ? '' : 'none';

	for (const descriptor of descriptors) {
		vaultLabels.set(descriptor.key, descriptor.name);

		const row = createElement('label', 'sync-vault-item');
		const checkbox = document.createElement('input');
		checkbox.type = 'checkbox';
		checkbox.checked = descriptor.enabled;
		checkbox.disabled = !vaultSettings.enabled || (!descriptor.hasSecret && !descriptor.enabled);
		checkbox.addEventListener('change', async () => {
			await setVaultItemEnabled(descriptor.key, checkbox.checked);
			await refreshVaultSection(settings);
			setActionStatus(
				checkbox.checked ? t('syncVaultOptedIn') : t('syncVaultRevokedHint'),
				checkbox.checked ? 'success' : 'info'
			);
		});

		const info = createElement('div', 'sync-vault-item-info');
		info.appendChild(createElement('span', 'sync-vault-item-name', descriptor.name));
		const kind = descriptor.kind === 'provider' ? t('syncVaultProviderLabel') : t('syncVaultTargetLabel');
		const secretState = descriptor.hasSecret ? t('syncVaultKeySet') : t('syncVaultKeyMissing');
		info.appendChild(createElement('span', 'sync-vault-item-meta', `${kind} · ${secretState}`));

		row.appendChild(checkbox);
		row.appendChild(info);
		list.appendChild(row);
	}
}

function vaultLabel(key: string): string {
	return vaultLabels.get(key) || key;
}

async function refreshSyncSection(): Promise<void> {
	try {
		const settings = await loadSyncSettings();
		const toggle = document.getElementById('sync-enabled-toggle') as HTMLInputElement | null;
		if (toggle) toggle.checked = settings.enabled;
		await refreshTargetOptions(settings);
		await refreshVaultSection(settings);
		updatePassphraseStatus();
		await updateLastSyncStatus(settings);
	} catch (error) {
		console.error('Sync: failed to load sync settings:', error);
	}
}

function openPassphraseModal(): void {
	const modal = document.getElementById('sync-passphrase-modal');
	if (!modal) return;

	const currentInput = document.getElementById('sync-current-passphrase') as HTMLInputElement | null;
	const newInput = document.getElementById('sync-new-passphrase') as HTMLInputElement | null;
	const confirmInput = document.getElementById('sync-confirm-passphrase') as HTMLInputElement | null;
	if (currentInput) currentInput.value = '';
	if (newInput) newInput.value = '';
	if (confirmInput) confirmInput.value = '';
	const status = document.getElementById('sync-passphrase-modal-status');
	if (status) {
		status.className = 'sync-action-status is-error';
		status.textContent = '';
	}
	showModal(modal);
}

function savePassphraseFromModal(): void {
	const current = (document.getElementById('sync-current-passphrase') as HTMLInputElement | null)?.value || '';
	const next = (document.getElementById('sync-new-passphrase') as HTMLInputElement | null)?.value || '';
	const confirmValue = (document.getElementById('sync-confirm-passphrase') as HTMLInputElement | null)?.value || '';
	const status = document.getElementById('sync-passphrase-modal-status');

	const fail = (message: string): void => {
		if (status) {
			status.className = 'sync-action-status is-error';
			status.textContent = message;
		}
	};

	if (next.length < 8) {
		fail(t('syncPassphraseTooShort'));
		return;
	}
	if (next !== confirmValue) {
		fail(t('syncPassphraseMismatch'));
		return;
	}

	decryptPassphrase = current || next;
	encryptPassphrase = next;
	updatePassphraseStatus();
	clearPassphraseInputs();
	hideModal(document.getElementById('sync-passphrase-modal'));
	setActionStatus(t('syncPassphraseSet'), 'success');
}

function clearPassphraseInputs(): void {
	for (const id of ['sync-current-passphrase', 'sync-new-passphrase', 'sync-confirm-passphrase']) {
		const input = document.getElementById(id) as HTMLInputElement | null;
		if (input) input.value = '';
	}
}

function appendLine(container: HTMLElement, text: string, className = 'sync-preview-line'): void {
	container.appendChild(createElement('div', className, text));
}

function appendNames(container: HTMLElement, label: string, names: string[]): void {
	if (names.length === 0) return;
	appendLine(container, `${label}: ${names.join(', ')}`);
}

function renderPreview(preview: SyncPreview): void {
	const summary = document.getElementById('sync-preview-summary');
	const details = document.getElementById('sync-preview-details');
	const status = document.getElementById('sync-preview-status');
	if (!summary || !details) return;

	summary.textContent = `${t('syncPreviewRevision')} ${preview.revision} · ${preview.remoteExists ? t('syncPreviewRemoteExists') : t('syncPreviewFirstSync')}`;
	details.textContent = '';
	if (status) status.textContent = '';

	for (const section of preview.sections) {
		const block = createElement('div', 'sync-preview-section');
		const title = createElement('h3', '', t(SECTION_LABEL_KEYS[section.section]));
		title.appendChild(createElement('span', 'sync-preview-status-label', t(STATUS_LABEL_KEYS[section.status])));
		block.appendChild(title);
		appendNames(block, t('syncPreviewAdded'), section.added);
		appendNames(block, t('syncPreviewRemoved'), section.removed);
		appendNames(block, t('syncPreviewUpdated'), section.updated);
		appendNames(block, t('syncPreviewConflicts'), section.conflicts);
		if (section.added.length === 0 && section.removed.length === 0
			&& section.updated.length === 0 && section.conflicts.length === 0) {
			appendLine(block, t(STATUS_LABEL_KEYS[section.status]), 'sync-preview-muted');
		}
		details.appendChild(block);
	}

	if (preview.tombstones.templates.length > 0 || preview.tombstones.properties.length > 0
		|| (preview.tombstones.vault?.length || 0) > 0) {
		const block = createElement('div', 'sync-preview-section');
		block.appendChild(createElement('h3', '', t('syncTombstones')));
		appendNames(block, t('syncTombstoneTemplates'), preview.tombstones.templates);
		appendNames(block, t('syncTombstoneProperties'), preview.tombstones.properties);
		appendNames(block, t('syncTombstoneVault'), (preview.tombstones.vault || []).map(vaultLabel));
		details.appendChild(block);
	}

	if (preview.vault?.enabled) {
		const block = createElement('div', 'sync-preview-section sync-preview-vault');
		block.appendChild(createElement('h3', '', t('syncVaultHeading')));
		if (preview.vault.items.length === 0 && preview.vault.removed.length === 0) {
			appendLine(block, t('syncVaultNoItems'), 'sync-preview-muted');
		} else {
			appendNames(block, t('syncPreviewVaultItems'), preview.vault.items.map(vaultLabel));
			appendNames(block, t('syncPreviewVaultRemoved'), preview.vault.removed.map(vaultLabel));
		}
		details.appendChild(block);
	}

	if (!preview.hasChanges) {
		appendLine(details, t('syncPreviewNoChanges'), 'sync-preview-muted');
	}

	const confirmBtn = document.getElementById('sync-preview-confirm-btn') as HTMLButtonElement | null;
	const cancelBtn = document.getElementById('sync-preview-cancel-btn') as HTMLButtonElement | null;
	if (confirmBtn) confirmBtn.disabled = false;
	if (cancelBtn) cancelBtn.disabled = false;
}

async function runSync(): Promise<void> {
	const settings = await loadSyncSettings();
	if (!settings.enabled) {
		setActionStatus(t('syncErrorDisabled'), 'error');
		return;
	}
	if (!settings.targetType || !settings.targetId) {
		setActionStatus(t('syncErrorNotConfigured'), 'error');
		return;
	}
	if (!decryptPassphrase) {
		setActionStatus(t('syncErrorPassphraseRequired'), 'error');
		openPassphraseModal();
		return;
	}

	const syncBtn = document.getElementById('sync-now-btn') as HTMLButtonElement | null;
	if (syncBtn) syncBtn.disabled = true;
	setActionStatus(t('syncSyncing'));

	try {
		const preview = await prepareSync({
			decryptPassphrase,
			encryptPassphrase: encryptPassphrase || decryptPassphrase,
		});
		renderPreview(preview);
		showModal(document.getElementById('sync-preview-modal'));
		setActionStatus('');
	} catch (error) {
		console.error('Sync preparation failed:', error);
		setActionStatus(syncErrorMessage(error), 'error');
	} finally {
		if (syncBtn) syncBtn.disabled = false;
	}
}

async function confirmSync(): Promise<void> {
	const confirmBtn = document.getElementById('sync-preview-confirm-btn') as HTMLButtonElement | null;
	const cancelBtn = document.getElementById('sync-preview-cancel-btn') as HTMLButtonElement | null;
	const status = document.getElementById('sync-preview-status');
	if (confirmBtn) confirmBtn.disabled = true;
	if (cancelBtn) cancelBtn.disabled = true;
	if (status) status.textContent = '';

	try {
		const result = await applyPendingSync();
		decryptPassphrase = encryptPassphrase || decryptPassphrase;
		encryptPassphrase = decryptPassphrase;
		hideModal(document.getElementById('sync-preview-modal'));
		updateTemplateList();
		updatePropertyTypesList();
		updatePassphraseStatus();
		await updateLastSyncStatus(await loadSyncSettings());
		setActionStatus(`${t('syncStatusSuccess')} · ${formatTimestamp(result.updatedAt)}`, 'success');
	} catch (error) {
		console.error('Sync apply failed:', error);
		if (confirmBtn) confirmBtn.disabled = false;
		if (cancelBtn) cancelBtn.disabled = false;
		if (status) status.textContent = syncErrorMessage(error);
	}
}

function cancelPreview(): void {
	cancelPendingSync();
	hideModal(document.getElementById('sync-preview-modal'));
}

export function showSyncSection(): void {
	document.querySelectorAll('.settings-section').forEach(section => section.classList.remove('active'));
	document.querySelectorAll('#sidebar li[data-section]').forEach(item => item.classList.remove('active'));

	document.getElementById('sync-section')?.classList.add('active');
	document.querySelector('#sidebar li[data-section="sync"]')?.classList.add('active');

	try { updateUrl('sync'); } catch { /* ignore */ }
}

/**
 * Bind the injected Sync section. Called once from the cloud settings plugin.
 */
export function mountSyncSettings(): void {
	if (mounted) return;
	mounted = true;

	const toggle = document.getElementById('sync-enabled-toggle') as HTMLInputElement | null;
	toggle?.addEventListener('change', async () => {
		await saveSyncSettings({ enabled: Boolean(toggle.checked) });
		await updateLastSyncStatus(await loadSyncSettings());
	});

	const targetSelect = document.getElementById('sync-target-select') as HTMLSelectElement | null;
	targetSelect?.addEventListener('change', async () => {
		const value = targetSelect.value;
		if (!value) {
			await saveSyncSettings({ targetType: null, targetId: null });
			await refreshVaultSection(await loadSyncSettings());
			return;
		}
		const [type, id] = value.split(':');
		await saveSyncSettings({ targetType: type as SyncSettings['targetType'], targetId: id });

		// A target that becomes the sync transport must not stay in the vault.
		const vaultSettings = await loadVaultSettings();
		const transportKey = cloudTargetVaultKey(type, id);
		if (vaultSettings.items.includes(transportKey)) {
			await setVaultItemEnabled(transportKey, false);
		}
		await refreshVaultSection(await loadSyncSettings());
	});

	const vaultToggle = document.getElementById('sync-vault-enabled') as HTMLInputElement | null;
	vaultToggle?.addEventListener('change', async () => {
		if (vaultToggle.checked && !window.confirm(t('syncVaultConfirm'))) {
			vaultToggle.checked = false;
			return;
		}
		await saveVaultSettings({ enabled: vaultToggle.checked });
		await refreshVaultSection(await loadSyncSettings());
	});

	document.getElementById('sync-set-passphrase-btn')?.addEventListener('click', openPassphraseModal);
	document.getElementById('sync-passphrase-save-btn')?.addEventListener('click', savePassphraseFromModal);
	document.getElementById('sync-passphrase-cancel-btn')?.addEventListener('click', () => {
		clearPassphraseInputs();
		hideModal(document.getElementById('sync-passphrase-modal'));
	});
	document.getElementById('sync-now-btn')?.addEventListener('click', () => {
		void runSync();
	});
	document.getElementById('sync-preview-confirm-btn')?.addEventListener('click', () => {
		void confirmSync();
	});
	document.getElementById('sync-preview-cancel-btn')?.addEventListener('click', cancelPreview);

	void refreshSyncSection().catch(error => {
		console.error('Sync: failed to refresh sync settings:', error);
	});
}
