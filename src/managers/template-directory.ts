import directoryData from '../templates/directory.json';
import { Template } from '../types/types';
import { saveTemplateSettings, templates } from './template-manager';
import { showTemplateEditor, updateTemplateList } from './template-ui';
import { processImportedTemplate, validateImportedTemplate } from '../utils/import-export';
import { getEffectiveLanguage, getMessage } from '../utils/i18n';
import { hideModal, showModal } from '../utils/modal-utils';

export interface LocalizedText {
	en: string;
	[locale: string]: string | undefined;
}

export interface TemplateDirectorySource {
	name: string;
	url?: string;
}

export interface TemplateDirectoryEntry {
	id: string;
	name: LocalizedText;
	description: LocalizedText;
	source: TemplateDirectorySource;
	template: Partial<Template>;
}

export type TemplateDirectoryErrorCode = 'invalid_directory' | 'invalid_template';

export class TemplateDirectoryError extends Error {
	constructor(public code: TemplateDirectoryErrorCode, message?: string) {
		super(message || code);
		this.name = 'TemplateDirectoryError';
	}
}

let cachedDirectory: TemplateDirectoryEntry[] | null = null;
let activeLocale = 'en';
let selectedEntryId: string | null = null;
const installedEntryIds = new Set<string>();

function toLocalizedText(value: unknown): LocalizedText | null {
	if (typeof value === 'string') {
		const text = value.trim();
		return text ? { en: text } : null;
	}
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

	const entries = Object.entries(value as Record<string, unknown>)
		.filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim() !== '')
		.map(([key, text]) => [key, text.trim()] as const);

	if (entries.length === 0) return null;

	const localized = Object.fromEntries(entries) as LocalizedText;
	if (!localized.en) {
		localized.en = entries[0][1];
	}
	return localized;
}

function toSource(value: unknown): TemplateDirectorySource | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const record = value as Record<string, unknown>;
	if (typeof record.name !== 'string' || record.name.trim() === '') return null;
	return {
		name: record.name.trim(),
		url: typeof record.url === 'string' && record.url.trim() !== '' ? record.url.trim() : undefined,
	};
}

/**
 * Parse and validate the bundled template directory file.
 * Structurally invalid entries are skipped so one bad entry cannot break the
 * whole directory; an invalid root throws.
 */
export function parseTemplateDirectory(raw: unknown): TemplateDirectoryEntry[] {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		throw new TemplateDirectoryError('invalid_directory');
	}
	const record = raw as Record<string, unknown>;
	if (typeof record.schemaVersion !== 'number' || !Array.isArray(record.templates)) {
		throw new TemplateDirectoryError('invalid_directory');
	}

	const seen = new Set<string>();
	const entries: TemplateDirectoryEntry[] = [];

	for (const item of record.templates) {
		if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
		const entry = item as Record<string, unknown>;
		const id = typeof entry.id === 'string' ? entry.id.trim() : '';
		const name = toLocalizedText(entry.name);
		const description = toLocalizedText(entry.description);
		const source = toSource(entry.source);
		const template = entry.template;

		if (!id || !name || !source || !template || typeof template !== 'object' || Array.isArray(template)) {
			continue;
		}
		if (seen.has(id)) continue;
		seen.add(id);

		entries.push({
			id,
			name,
			description: description || { en: '' },
			source,
			template: template as Partial<Template>,
		});
	}

	return entries;
}

export function getTemplateDirectory(): TemplateDirectoryEntry[] {
	if (!cachedDirectory) {
		cachedDirectory = parseTemplateDirectory(directoryData);
	}
	return cachedDirectory;
}

export function localizeDirectoryText(text: LocalizedText, locale: string): string {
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
 * never overwritten and there is no automatic update.
 */
export async function installDirectoryTemplate(
	entry: TemplateDirectoryEntry,
	locale: string = 'en'
): Promise<Template> {
	const prepared = prepareDirectoryTemplate(entry, templates, locale);
	const imported = await processImportedTemplate(prepared);

	templates.unshift(imported);
	await saveTemplateSettings();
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

function renderDirectoryList(): void {
	const list = document.getElementById('template-directory-list');
	const preview = document.getElementById('template-directory-preview');
	if (!list || !preview) return;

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

	const status = createElement('div', 'template-directory-status');
	status.setAttribute('role', 'status');
	preview.appendChild(status);

	const installed = installedEntryIds.has(entry.id);
	const installBtn = document.createElement('button');
	installBtn.type = 'button';
	installBtn.className = 'mod-cta template-directory-install-btn';
	installBtn.textContent = getMessage(installed ? 'templateDirectoryInstalled' : 'templateDirectoryInstall');
	installBtn.disabled = installed;

	installBtn.addEventListener('click', async () => {
		installBtn.disabled = true;
		status.className = 'template-directory-status';
		status.textContent = '';

		try {
			const installedTemplate = await installDirectoryTemplate(entry, activeLocale);
			installedEntryIds.add(entry.id);
			installBtn.textContent = getMessage('templateDirectoryInstalled');
			status.classList.add('is-success');
			status.textContent = getMessage('templateDirectoryInstallSuccess', [installedTemplate.name]);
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

/**
 * Wire the sidebar entry and the directory modal. Called once from the
 * settings page bootstrap.
 */
export function initializeTemplateDirectory(): void {
	const openBtn = document.getElementById('template-directory-btn');
	const modal = document.getElementById('template-directory-modal');
	if (!openBtn || !modal) return;

	openBtn.addEventListener('click', () => {
		void openTemplateDirectoryModal();
	});

	modal.querySelector('#template-directory-close-btn')?.addEventListener('click', () => {
		hideModal(modal);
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
}
