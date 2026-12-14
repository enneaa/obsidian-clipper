import directoryData from '../templates/directory.json';
import { Template } from '../types/types';
import { saveTemplateSettings, templates } from './template-manager';
import { showTemplateEditor, updateTemplateList } from './template-ui';
import { processImportedTemplate, validateImportedTemplate } from '../utils/import-export';
import { getEffectiveLanguage, getMessage } from '../utils/i18n';
import { hideModal, showModal } from '../utils/modal-utils';
import {
	TemplateDirectoryEntry,
	TemplateDirectoryError,
	parseTemplateDirectory,
} from './template-directory-schema';
import {
	DirectoryInstallState,
	DirectoryInstalls,
	DirectoryLoadResult,
	getDirectoryInstallState,
	loadDirectory,
	loadDirectoryInstalls,
	loadDirectorySettings,
	recordDirectoryInstall,
	saveDirectorySettings,
} from './template-directory-remote';

export * from './template-directory-schema';

let bundledDirectory: TemplateDirectoryEntry[] | null = null;
let directoryEntries: TemplateDirectoryEntry[] = [];
let directoryStatus: DirectoryLoadResult | null = null;
let installs: DirectoryInstalls = {};
let activeLocale = 'en';
let selectedEntryId: string | null = null;

function getBundledDirectory(): TemplateDirectoryEntry[] {
	if (!bundledDirectory) {
		bundledDirectory = parseTemplateDirectory(directoryData);
	}
	return bundledDirectory;
}

/**
 * The entries currently shown in the directory. Starts as the bundled
 * directory and is replaced by {@link refreshTemplateDirectory}.
 */
export function getTemplateDirectory(): TemplateDirectoryEntry[] {
	if (directoryEntries.length === 0) {
		directoryEntries = getBundledDirectory();
	}
	return directoryEntries;
}

export function getTemplateDirectoryStatus(): DirectoryLoadResult | null {
	return directoryStatus;
}

export function getDirectoryInstalls(): DirectoryInstalls {
	return installs;
}

/**
 * Load the configured directory (remote, cached, or bundled) and remember the
 * resulting entries and install state. Safe to call when no URL is configured:
 * it reads the bundled directory and makes no request.
 */
export async function refreshTemplateDirectory(): Promise<DirectoryLoadResult> {
	const settings = await loadDirectorySettings();
	const result = await loadDirectory({ bundled: getBundledDirectory(), settings });
	directoryEntries = result.entries;
	directoryStatus = result;
	installs = await loadDirectoryInstalls();
	return result;
}

export function localizeDirectoryText(text: { en: string; [locale: string]: string | undefined }, locale: string): string {
	const normalized = (locale || 'en').replace('-', '_').toLowerCase();
	const candidates = [normalized];
	const base = normalized.split('_')[0];
	if (base !== normalized) candidates.push(base);
	if (base === 'zh') candidates.push('zh_cn');
	candidates.push('en');

	for (const candidate of candidates) {
		const key = Object.keys(text).find(k => k.toLowerCase() === candidate);
		if (key && text[key]) return text[key] as string;
	}
	return text.en;
}

export function resolveDirectoryTemplateName(baseName: string, existingNames: Iterable<string>): string {
	const names = new Set(existingNames);
	let name = baseName;
	let counter = 1;
	while (names.has(name)) {
		name = `${baseName} (${counter++})`;
	}
	return name;
}

function generateId(): string {
	return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

function toInstallableTemplate(entry: TemplateDirectoryEntry, locale: string): Partial<Template> {
	const clone = JSON.parse(JSON.stringify(entry.template)) as Partial<Template>;
	clone.name = localizeDirectoryText(entry.name, locale);
	return clone;
}

export function validateDirectoryEntry(entry: TemplateDirectoryEntry, locale: string = 'en'): boolean {
	return validateImportedTemplate(toInstallableTemplate(entry, locale));
}

/**
 * Build an installable template from a directory entry without touching
 * storage. Exposed so name de-duplication and validation can be tested in
 * isolation.
 */
export function prepareDirectoryTemplate(
	entry: TemplateDirectoryEntry,
	existingTemplates: Template[] = templates,
	locale: string = 'en'
): Template {
	const base = toInstallableTemplate(entry, locale);
	if (!validateImportedTemplate(base)) {
		throw new TemplateDirectoryError('invalid_template');
	}

	const name = resolveDirectoryTemplateName(
		base.name as string,
		existingTemplates.map(template => template.name)
	);

	return {
		id: generateId(),
		name,
		behavior: base.behavior as Template['behavior'],
		noteNameFormat: base.noteNameFormat as string,
		path: base.path as string,
		noteContentFormat: base.noteContentFormat as string,
		properties: (base.properties || []).map(property => ({
			id: generateId(),
			name: property.name,
			value: property.value,
			type: property.type || 'text',
		})),
		triggers: base.triggers || [],
		...(base.vault ? { vault: base.vault } : {}),
		...(base.context ? { context: base.context } : {}),
	};
}

/**
 * Install a directory entry through the existing template import pipeline.
 * The template is always added as a new template: existing templates are
 * never overwritten and there is no automatic update. The installed version
 * is remembered so the directory can show updates without applying them.
 */
export async function installDirectoryTemplate(
	entry: TemplateDirectoryEntry,
	locale: string = 'en'
): Promise<Template> {
	const prepared = prepareDirectoryTemplate(entry, templates, locale);
	const imported = await processImportedTemplate(prepared);

	templates.unshift(imported);
	await saveTemplateSettings();
	await recordDirectoryInstall(entry, imported);
	installs = await loadDirectoryInstalls();
	updateTemplateList();
	showTemplateEditor(imported);
	return imported;
}

function filteredEntries(search: string): TemplateDirectoryEntry[] {
	const query = search.trim().toLowerCase();
	const entries = getTemplateDirectory();
	if (!query) return entries;

	return entries.filter(entry => {
		const haystack = [
			localizeDirectoryText(entry.name, activeLocale),
			localizeDirectoryText(entry.description, activeLocale),
			entry.source.name,
			entry.source.url || '',
			...(entry.template.triggers || []),
		].join(' ').toLowerCase();
		return haystack.includes(query);
	});
}

function createElement(tag: string, className: string, text?: string): HTMLElement {
	const element = document.createElement(tag);
	element.className = className;
	if (text !== undefined) element.textContent = text;
	return element;
}

function installStateFor(entry: TemplateDirectoryEntry): DirectoryInstallState {
	return getDirectoryInstallState(entry, installs);
}

function directoryStatusMessage(): string {
	const status = directoryStatus;
	if (!status) return '';

	const messages: Partial<Record<DirectoryLoadResult['status'], string>> = {
		bundled: getMessage('templateDirectoryStatusBundled'),
		remote: getMessage('templateDirectoryStatusRemote'),
		cache: getMessage('templateDirectoryStatusCache'),
		offline: getMessage('templateDirectoryStatusOffline'),
		http_error: getMessage('templateDirectoryStatusHttpError'),
		invalid_url: getMessage('templateDirectoryStatusInvalidUrl'),
		invalid_response: getMessage('templateDirectoryStatusInvalidResponse'),
		killed: getMessage('templateDirectoryStatusKilled'),
	};

	const parts = [messages[status.status] || getMessage('templateDirectoryStatusBundled')];
	if (status.signature === 'verified') {
		parts.push(getMessage('templateDirectorySignatureVerified'));
	} else if (status.signature === 'unsigned' && status.origin !== 'bundled') {
		parts.push(getMessage('templateDirectorySignatureUnsigned'));
	}
	if (status.skipped > 0) {
		parts.push(getMessage('templateDirectoryStatusSkipped', [String(status.skipped)]));
	}
	return parts.filter(Boolean).join(' · ');
}

function renderDirectoryStatus(): void {
	const element = document.getElementById('template-directory-source-status');
	if (!element) return;
	element.textContent = directoryStatusMessage();
	element.classList.toggle('is-error', Boolean(directoryStatus && ['invalid_url', 'invalid_response', 'http_error', 'killed'].includes(directoryStatus.status)));
	element.classList.toggle('is-warning', directoryStatus?.signature === 'unsigned' && directoryStatus.origin !== 'bundled');
}

function renderDirectoryList(): void {
	const list = document.getElementById('template-directory-list');
	const preview = document.getElementById('template-directory-preview');
	if (!list || !preview) return;

	renderDirectoryStatus();

	const search = document.getElementById('template-directory-search') as HTMLInputElement | null;
	const entries = filteredEntries(search?.value || '');

	list.textContent = '';

	if (entries.length === 0) {
		list.appendChild(createElement('div', 'template-directory-empty', getMessage('templateDirectoryEmpty')));
		preview.textContent = '';
		preview.appendChild(createElement('div', 'template-directory-empty', getMessage('templateDirectorySelect')));
		return;
	}

	if (!entries.some(entry => entry.id === selectedEntryId)) {
		selectedEntryId = entries[0].id;
	}

	for (const entry of entries) {
		const item = document.createElement('li');
		item.className = 'template-directory-item';
		item.dataset.id = entry.id;
		if (entry.id === selectedEntryId) item.classList.add('is-selected');

		item.appendChild(createElement('div', 'template-directory-item-name', localizeDirectoryText(entry.name, activeLocale)));
		item.appendChild(createElement('div', 'template-directory-item-description', localizeDirectoryText(entry.description, activeLocale)));

		const state = installStateFor(entry);
		if (state !== 'not-installed') {
			item.dataset.installState = state;
			const badge = createElement(
				'div',
				`template-directory-badge ${state === 'update-available' ? 'is-update' : 'is-installed'}`,
				getMessage(state === 'update-available' ? 'templateDirectoryUpdateAvailable' : 'templateDirectoryInstalled')
			);
			item.appendChild(badge);
		}

		item.addEventListener('click', () => {
			selectedEntryId = entry.id;
			renderDirectoryList();
		});

		list.appendChild(item);
	}

	const selected = entries.find(entry => entry.id === selectedEntryId) || entries[0];
	renderDirectoryPreview(selected);
}

function renderDirectoryPreview(entry: TemplateDirectoryEntry): void {
	const preview = document.getElementById('template-directory-preview');
	if (!preview) return;

	preview.textContent = '';
	preview.appendChild(createElement('div', 'template-directory-preview-title', localizeDirectoryText(entry.name, activeLocale)));
	preview.appendChild(createElement('div', 'template-directory-preview-description', localizeDirectoryText(entry.description, activeLocale)));

	const source = createElement('div', 'template-directory-meta');
	source.appendChild(createElement('span', 'template-directory-meta-label', getMessage('templateDirectorySource')));
	if (entry.source.url) {
		const link = document.createElement('a');
		link.href = entry.source.url;
		link.target = '_blank';
		link.rel = 'noopener';
		link.textContent = entry.source.name;
		source.appendChild(link);
	} else {
		source.appendChild(createElement('span', '', entry.source.name));
	}
	preview.appendChild(source);

	if (entry.version) {
		const version = createElement('div', 'template-directory-meta');
		version.appendChild(createElement('span', 'template-directory-meta-label', getMessage('templateDirectoryVersion')));
		version.appendChild(createElement('span', '', entry.version));
		preview.appendChild(version);
	}

	if (directoryStatus && directoryStatus.origin !== 'bundled') {
		const verified = directoryStatus.signature === 'verified';
		const signature = createElement('div', 'template-directory-meta');
		signature.appendChild(createElement('span', 'template-directory-meta-label', getMessage('templateDirectorySignatureLabel')));
		signature.appendChild(createElement(
			'span',
			verified ? 'template-directory-signature is-verified' : 'template-directory-signature is-unsigned',
			getMessage(verified ? 'templateDirectorySignatureVerified' : 'templateDirectorySignatureUnsigned')
		));
		preview.appendChild(signature);

		if (!verified) {
			preview.appendChild(createElement('div', 'template-directory-hint', getMessage('templateDirectorySignatureUnsignedHint')));
		}
	}

	const triggers = createElement('div', 'template-directory-meta');
	triggers.appendChild(createElement('span', 'template-directory-meta-label', getMessage('templateDirectoryTriggers')));
	const triggerList = document.createElement('ul');
	triggerList.className = 'template-directory-triggers';
	const entryTriggers = entry.template.triggers || [];
	if (entryTriggers.length === 0) {
		triggerList.appendChild(createElement('li', 'template-directory-trigger', getMessage('templateDirectoryNoTriggers')));
	} else {
		entryTriggers.forEach(trigger => {
			const item = document.createElement('li');
			item.className = 'template-directory-trigger';
			const code = document.createElement('code');
			code.textContent = trigger;
			item.appendChild(code);
			triggerList.appendChild(item);
		});
	}
	triggers.appendChild(triggerList);
	preview.appendChild(triggers);

	const state = installStateFor(entry);

	if (state === 'update-available') {
		preview.appendChild(createElement('div', 'template-directory-hint is-update', getMessage('templateDirectoryUpdateNotice')));
	}

	const status = createElement('div', 'template-directory-status');
	status.setAttribute('role', 'status');
	preview.appendChild(status);

	const installBtn = document.createElement('button');
	installBtn.type = 'button';
	installBtn.className = 'mod-cta template-directory-install-btn';
	installBtn.textContent = getMessage(
		state === 'installed'
			? 'templateDirectoryInstalled'
			: state === 'update-available' ? 'templateDirectoryInstallUpdate' : 'templateDirectoryInstall'
	);
	installBtn.disabled = state === 'installed';

	installBtn.addEventListener('click', async () => {
		installBtn.disabled = true;
		status.className = 'template-directory-status';
		status.textContent = '';

		try {
			const installedTemplate = await installDirectoryTemplate(entry, activeLocale);
			renderDirectoryList();
			const freshStatus = document.querySelector('#template-directory-preview .template-directory-status');
			if (freshStatus) {
				freshStatus.classList.add('is-success');
				freshStatus.textContent = getMessage('templateDirectoryInstallSuccess', [installedTemplate.name]);
			}
		} catch (error) {
			console.error('Failed to install template from directory:', error);
			installBtn.disabled = false;
			status.classList.add('is-error');
			status.textContent = error instanceof TemplateDirectoryError && error.code === 'invalid_template'
				? getMessage('templateDirectoryInvalid')
				: getMessage('templateDirectoryInstallFailed');
		}
	});

	preview.appendChild(installBtn);
}

function initializeDirectorySettings(): void {
	const urlInput = document.getElementById('template-directory-url') as HTMLInputElement | null;
	const keyInput = document.getElementById('template-directory-public-key') as HTMLInputElement | null;
	if (!urlInput && !keyInput) return;

	void loadDirectorySettings().then(settings => {
		if (urlInput) urlInput.value = settings.url;
		if (keyInput) keyInput.value = settings.publicKey;
	});

	const persist = () => {
		void saveDirectorySettings({
			url: urlInput?.value.trim() ?? '',
			publicKey: keyInput?.value.trim() ?? '',
		});
	};

	urlInput?.addEventListener('change', persist);
	keyInput?.addEventListener('change', persist);
}

async function refreshAndRender(): Promise<void> {
	const modal = document.getElementById('template-directory-modal');
	const refreshBtn = document.getElementById('template-directory-refresh-btn') as HTMLButtonElement | null;
	const statusElement = document.getElementById('template-directory-source-status');
	if (refreshBtn) refreshBtn.disabled = true;
	if (statusElement) {
		statusElement.classList.remove('is-error', 'is-warning');
		statusElement.textContent = getMessage('templateDirectoryRefreshing');
	}
	if (modal) modal.classList.add('is-loading');

	try {
		await refreshTemplateDirectory();
	} catch (error) {
		console.error('Failed to refresh the template directory:', error);
	} finally {
		if (refreshBtn) refreshBtn.disabled = false;
		if (modal) modal.classList.remove('is-loading');
		renderDirectoryList();
	}
}

/**
 * Wire the sidebar entry, the directory modal, and the directory settings
 * inputs. Called once from the settings page bootstrap.
 */
export function initializeTemplateDirectory(): void {
	const openBtn = document.getElementById('template-directory-btn');
	const modal = document.getElementById('template-directory-modal');

	initializeDirectorySettings();

	if (!openBtn || !modal) return;

	openBtn.addEventListener('click', () => {
		void openTemplateDirectoryModal();
	});

	modal.querySelector('#template-directory-close-btn')?.addEventListener('click', () => {
		hideModal(modal);
	});

	modal.querySelector('#template-directory-refresh-btn')?.addEventListener('click', () => {
		void refreshAndRender();
	});

	const search = document.getElementById('template-directory-search') as HTMLInputElement | null;
	search?.addEventListener('input', () => renderDirectoryList());
}

export async function openTemplateDirectoryModal(): Promise<void> {
	const modal = document.getElementById('template-directory-modal');
	if (!modal) return;

	try {
		const { code } = await getEffectiveLanguage();
		activeLocale = code || 'en';
	} catch {
		activeLocale = 'en';
	}

	const search = document.getElementById('template-directory-search') as HTMLInputElement | null;
	if (search) search.value = '';

	selectedEntryId = getTemplateDirectory()[0]?.id || null;
	renderDirectoryList();
	showModal(modal);
	search?.focus();

	await refreshAndRender();
	selectedEntryId = selectedEntryId || getTemplateDirectory()[0]?.id || null;
	renderDirectoryList();
}
