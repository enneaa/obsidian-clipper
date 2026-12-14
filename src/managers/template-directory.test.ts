// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	TemplateDirectoryError,
	getTemplateDirectory,
	initializeTemplateDirectory,
	installDirectoryTemplate,
	localizeDirectoryText,
	openTemplateDirectoryModal,
	parseTemplateDirectory,
	prepareDirectoryTemplate,
	resolveDirectoryTemplateName,
	validateDirectoryEntry,
	type TemplateDirectoryEntry,
} from './template-directory';
import { templates } from './template-manager';

afterEach(() => {
	document.body.replaceChildren();
});

function invalidEntry(): TemplateDirectoryEntry {
	const entry = getTemplateDirectory()[0];
	return {
		...entry,
		id: 'invalid',
		template: { behavior: 'create', properties: [] },
	};
}

describe('template directory parsing', () => {
	it('parses the bundled directory', () => {
		const entries = getTemplateDirectory();

		expect(entries.length).toBeGreaterThanOrEqual(5);
		expect(entries.length).toBeLessThanOrEqual(8);
		expect(new Set(entries.map(entry => entry.id)).size).toBe(entries.length);

		for (const entry of entries) {
			expect(entry.name.en).toBeTruthy();
			expect(entry.description.en).toBeTruthy();
			expect(entry.source.name).toBeTruthy();
			expect(validateDirectoryEntry(entry, 'en')).toBe(true);
			expect(validateDirectoryEntry(entry, 'zh_CN')).toBe(true);
		}
	});

	it('skips structurally invalid entries', () => {
		const entries = parseTemplateDirectory({
			schemaVersion: 1,
			templates: [
				{ id: 'ok', name: 'OK', description: 'Fine', source: { name: 'Source' }, template: {} },
				{ id: 'no-name', description: 'Missing name', source: { name: 'Source' }, template: {} },
				{ name: 'No id', description: 'Missing id', source: { name: 'Source' }, template: {} },
				{ id: 'no-source', name: 'No source', description: 'Missing source', template: {} },
				{ id: 'no-template', name: 'No template', description: 'Missing template', source: { name: 'Source' } },
				{ id: 'ok', name: 'Duplicate id', description: 'Duplicate', source: { name: 'Source' }, template: {} },
			],
		});

		expect(entries.map(entry => entry.id)).toEqual(['ok']);
	});

	it('rejects a malformed directory root', () => {
		expect(() => parseTemplateDirectory(null)).toThrow(TemplateDirectoryError);
		expect(() => parseTemplateDirectory({ templates: [] })).toThrow(TemplateDirectoryError);
		expect(() => parseTemplateDirectory({ schemaVersion: 1 })).toThrow(TemplateDirectoryError);
	});
});

describe('template directory localization', () => {
	it('resolves locales with a fallback to English', () => {
		const text = { en: 'Article', zh_CN: '文章' };

		expect(localizeDirectoryText(text, 'zh_CN')).toBe('文章');
		expect(localizeDirectoryText(text, 'zh-TW')).toBe('文章');
		expect(localizeDirectoryText(text, 'fr')).toBe('Article');
	});

	it('de-duplicates installed template names', () => {
		expect(resolveDirectoryTemplateName('Article', [])).toBe('Article');
		expect(resolveDirectoryTemplateName('Article', ['Article'])).toBe('Article (1)');
		expect(resolveDirectoryTemplateName('Article', ['Article', 'Article (1)'])).toBe('Article (2)');
	});
});

describe('template directory UI', () => {
	it('renders the list, preview, and filters by search', async () => {
		document.body.innerHTML = `
			<button type="button" id="template-directory-btn"></button>
			<div id="template-directory-modal" class="modal-container">
				<div class="modal-bg"></div>
				<div class="modal">
					<input type="text" id="template-directory-search" />
					<ul id="template-directory-list"></ul>
					<div id="template-directory-preview"></div>
					<button type="button" id="template-directory-close-btn"></button>
				</div>
			</div>`;

		initializeTemplateDirectory();
		await openTemplateDirectoryModal();

		expect(document.querySelectorAll('.template-directory-item').length).toBe(getTemplateDirectory().length);
		expect(document.querySelector('.template-directory-preview-title')?.textContent).toBeTruthy();
		expect(document.querySelector('.template-directory-meta-label')?.textContent).toBe('Source');
		expect(document.querySelector('.template-directory-install-btn')).not.toBeNull();

		const search = document.getElementById('template-directory-search') as HTMLInputElement;
		search.value = 'recipe';
		search.dispatchEvent(new Event('input'));

		const filtered = document.querySelectorAll('.template-directory-item');
		expect(filtered.length).toBe(1);
		expect(filtered[0].textContent).toContain('Recipe');
	});

	it('shows installed badges from persisted install state', async () => {
		const polyfill = (await import('../utils/browser-polyfill')).default;
		const local = polyfill.storage.local as unknown as { get: unknown; set: unknown };
		const originalGet = local.get;
		const originalSet = local.set;
		const storage: Record<string, unknown> = {
			template_directory_installs: {
				article: { installedAt: 1, templateId: 'template-1', name: 'Article' },
			},
		};

		local.get = async (key?: string | string[]) => {
			if (typeof key === 'string') return { [key]: storage[key] };
			if (Array.isArray(key)) return Object.fromEntries(key.map(item => [item, storage[item]]));
			return { ...storage };
		};
		local.set = async (items: Record<string, unknown>) => {
			Object.assign(storage, items);
		};

		try {
			document.body.innerHTML = `
				<button type="button" id="template-directory-btn"></button>
				<div id="template-directory-modal" class="modal-container">
					<div class="modal-bg"></div>
					<div class="modal">
						<div id="template-directory-source-status"></div>
						<input type="text" id="template-directory-search" />
						<button type="button" id="template-directory-refresh-btn"></button>
						<ul id="template-directory-list"></ul>
						<div id="template-directory-preview"></div>
						<button type="button" id="template-directory-close-btn"></button>
					</div>
				</div>`;

			initializeTemplateDirectory();
			await openTemplateDirectoryModal();

			const installedItem = document.querySelector('.template-directory-item[data-id="article"]');
			expect(installedItem?.getAttribute('data-install-state')).toBe('installed');
			expect(installedItem?.textContent).toContain('Installed');

			const installBtn = document.querySelector('.template-directory-install-btn') as HTMLButtonElement;
			expect(installBtn.disabled).toBe(true);
			expect(installBtn.textContent).toBe('Installed');
			expect(document.getElementById('template-directory-source-status')?.textContent).toBeTruthy();
		} finally {
			local.get = originalGet;
			local.set = originalSet;
		}
	});
});

describe('template directory installation', () => {
	it('prepares a new template without mutating the directory entry', () => {
		const entry = getTemplateDirectory()[0];
		const existing = [
			{ name: 'Article' },
			{ name: 'Article (1)' },
		] as never;

		const prepared = prepareDirectoryTemplate(entry, existing, 'en');
		expect(prepared.name).toBe('Article (2)');
		expect(prepared.id).toBeTruthy();
		expect(prepared.id).not.toBe(entry.id);
		expect(prepared.properties.every(property => Boolean(property.id))).toBe(true);

		prepared.properties[0].value = 'changed';
		expect(entry.template.properties?.[0].value).not.toBe('changed');
	});

	it('rejects an invalid template before touching the template list', async () => {
		const before = templates.length;

		expect(validateDirectoryEntry(invalidEntry(), 'en')).toBe(false);
		await expect(installDirectoryTemplate(invalidEntry())).rejects.toMatchObject({
			code: 'invalid_template',
		});
		expect(templates.length).toBe(before);
	});

	it('installs through the import pipeline as a new template', async () => {
		vi.resetModules();
		const existing = {
			id: 'existing',
			name: 'Article',
			behavior: 'create',
			noteNameFormat: '{{title}}',
			path: 'Clippings',
			noteContentFormat: '{{content}}',
			properties: [],
			triggers: [],
		};
		const processImportedTemplate = vi.fn(async (template: unknown) => template);

		vi.doMock('../utils/import-export', () => ({
			validateImportedTemplate: () => true,
			processImportedTemplate,
		}));
		vi.doMock('./template-ui', () => ({
			updateTemplateList: vi.fn(),
			showTemplateEditor: vi.fn(),
		}));
		vi.doMock('./template-manager', () => ({
			templates: [existing],
			saveTemplateSettings: vi.fn(async () => []),
		}));

		try {
			const directory = await import('./template-directory');
			const entry = directory.getTemplateDirectory()[0];
			const installed = await directory.installDirectoryTemplate(entry, 'en');

			expect(processImportedTemplate).toHaveBeenCalledTimes(1);
			expect(installed.name).toBe('Article (1)');
			expect(installed.id).not.toBe('existing');

			const manager = await import('./template-manager');
			const installedTemplates = manager.templates as typeof existing[];
			expect(installedTemplates.filter(template => template.name === 'Article')).toHaveLength(1);
			expect(installedTemplates.some(template => template.name === 'Article (1)')).toBe(true);

			const reinstalled = await directory.installDirectoryTemplate(entry, 'en');
			expect(processImportedTemplate).toHaveBeenCalledTimes(2);
			expect(reinstalled.name).toBe('Article (2)');
			expect(installedTemplates.filter(template => template.name === 'Article')).toHaveLength(1);
		} finally {
			vi.doUnmock('../utils/import-export');
			vi.doUnmock('./template-ui');
			vi.doUnmock('./template-manager');
			vi.resetModules();
		}
	});
});
