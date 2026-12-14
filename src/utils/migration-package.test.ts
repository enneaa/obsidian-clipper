// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compressToUTF16 } from 'lz-string';
import browser from './browser-polyfill';
import { generalSettings, loadSettings } from './storage-utils';
import { loadTemplates, templates } from '../managers/template-manager';
import {
	MIGRATION_SCHEMA_VERSION,
	MigrationPackage,
	MigrationPackageError,
	applyMigrationPackage,
	buildMigrationFileName,
	buildMigrationPackage,
	createMigrationPackage,
	findSecretKeys,
	parseMigrationPackage,
	previewMigrationPackage,
	serializeMigrationPackage,
} from './migration-package';

function baseTemplate(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 't1',
		name: 'Article',
		behavior: 'create',
		noteNameFormat: '{{title}}',
		path: 'Clippings',
		noteContentFormat: '{{content}}',
		properties: [{ id: 'p1', name: 'title', value: '{{title}}', type: 'text' }],
		triggers: ['example.com'],
		apiKey: 'template-secret',
		...overrides,
	};
}

function storageFixture(): Record<string, any> {
	return {
		general_settings: {
			showMoreActionsButton: true,
			betaFeatures: false,
			legacyMode: false,
			silentOpen: true,
			openBehavior: 'popup',
			saveBehavior: 'addToObsidian',
			apiKey: 'general-secret',
		},
		vaults: ['My Vault'],
		highlighter_settings: {
			highlighterEnabled: true,
			alwaysShowHighlights: false,
			highlightBehavior: 'highlight-inline',
			token: 'highlighter-token',
		},
		reader_settings: {
			fontSize: 18,
			lineHeight: 1.7,
			maxWidth: 40,
			lightTheme: 'default',
			darkTheme: 'same',
			appearance: 'dark',
			fonts: ['Inter'],
			defaultFont: 'Inter',
			blendImages: false,
			colorLinks: true,
			followLinks: false,
			pinPlayer: false,
			autoScroll: false,
			highlightActiveLine: true,
			customCss: 'body {}',
		},
		interpreter_settings: {
			interpreterModel: 'model-1',
			models: [{
				id: 'model-1',
				providerId: 'provider-1',
				providerModelId: 'gpt-4o-mini',
				name: 'Model One',
				enabled: true,
				apiKey: 'model-secret',
			}],
			providers: [{
				id: 'provider-1',
				name: 'OpenAI',
				baseUrl: 'https://api.example.com',
				apiKey: 'sk-live-secret',
				token: 'token-secret',
				secret: 'secret-value',
				password: 'password-value',
			}],
			interpreterEnabled: true,
			interpreterAutoRun: false,
			defaultPromptContext: 'ctx',
			chatSettings: { apiKey: 'chat-secret' },
		},
		property_types: [{ name: 'title', type: 'text' }, { name: 'author', type: 'text' }],
		template_list: ['t1'],
		template_t1: [compressToUTF16(JSON.stringify(baseTemplate()))],
		stats: { addToObsidian: 5, saveFile: 1 },
		history: [{ datetime: '2026-12-01', url: 'https://example.com', action: 'addToObsidian' }],
		ratings: [],
		cloud_settings: { apiKey: 'cloud-secret' },
		chat_settings: { token: 'chat-secret' },
		migrationVersion: 1,
	};
}

function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

function mockStorage(fixture: Record<string, any> = storageFixture()) {
	const get = vi.spyOn(browser.storage.sync, 'get').mockImplementation(async (keys?: any) => {
		if (keys === null || keys === undefined) return clone(fixture);
		const requested = Array.isArray(keys) ? keys : [keys];
		const result: Record<string, any> = {};
		for (const key of requested) {
			if (key in fixture) result[key] = clone(fixture[key]);
		}
		return result;
	});
	const set = vi.spyOn(browser.storage.sync, 'set').mockImplementation(async (items: any) => {
		Object.assign(fixture, clone(items));
	});
	const remove = vi.fn(async () => {});
	(browser.storage.sync as any).remove = remove;
	return { get, set, remove, fixture };
}

async function prepareSettings(): Promise<void> {
	await loadSettings();
	await loadTemplates();
}

beforeEach(() => {
	templates.splice(0, templates.length);
});

afterEach(() => {
	vi.restoreAllMocks();
	delete (browser.storage.sync as any).remove;
	templates.splice(0, templates.length);
});

describe('migration package export', () => {
	it('builds a versioned package with the supported sections only', () => {
		const migrationPackage = buildMigrationPackage(storageFixture(), {
			appVersion: '1.8.6',
			exportedAt: '2026-12-14T09:00:00.000Z',
		});

		expect(migrationPackage.schemaVersion).toBe(MIGRATION_SCHEMA_VERSION);
		expect(migrationPackage.exportedAt).toBe('2026-12-14T09:00:00.000Z');
		expect(migrationPackage.appVersion).toBe('1.8.6');
		expect(migrationPackage.data.general?.vaults).toEqual(['My Vault']);
		expect(migrationPackage.data.general?.generalSettings?.showMoreActionsButton).toBe(true);
		expect(migrationPackage.data.general?.highlighterSettings?.alwaysShowHighlights).toBe(false);
		expect(migrationPackage.data.reader?.fontSize).toBe(18);
		expect(migrationPackage.data.interpreter?.interpreterModel).toBe('model-1');
		expect(migrationPackage.data.properties?.map(propertyType => propertyType.name)).toEqual(['title', 'author']);
		expect(migrationPackage.data.templates).toHaveLength(1);
		expect(migrationPackage.data.templates?.[0].id).toBeUndefined();
		expect(migrationPackage.data.templates?.[0].properties?.[0].id).toBeUndefined();
		expect(migrationPackage.data).not.toHaveProperty('stats');
		expect(migrationPackage.data).not.toHaveProperty('history');
		expect(migrationPackage.data).not.toHaveProperty('ratings');
		expect(migrationPackage.data).not.toHaveProperty('cloud_settings');
		expect(migrationPackage.data).not.toHaveProperty('chat_settings');
	});

	it('never includes secrets or API keys', () => {
		const migrationPackage = buildMigrationPackage(storageFixture(), { appVersion: '1.8.6' });

		expect(findSecretKeys(migrationPackage)).toEqual([]);
		expect(migrationPackage.data.interpreter?.providers?.[0]).not.toHaveProperty('apiKey');

		const serialized = serializeMigrationPackage(migrationPackage);
		for (const secret of [
			'sk-live-secret',
			'token-secret',
			'secret-value',
			'password-value',
			'general-secret',
			'template-secret',
			'cloud-secret',
			'chat-secret',
			'model-secret',
			'highlighter-token',
		]) {
			expect(serialized).not.toContain(secret);
		}
	});

	it('names the file with the app version and date', () => {
		expect(buildMigrationFileName('1.8.6', new Date('2026-12-14T10:00:00.000Z')))
			.toBe('obsidian-web-clipper-migration-1.8.6-2026-12-14.json');
		expect(buildMigrationFileName('1.8.6+42', new Date('2026-01-02T10:00:00.000Z')))
			.toBe('obsidian-web-clipper-migration-1.8.6-42-2026-01-02.json');
	});

	it('reads storage without writing anything', async () => {
		const { set } = mockStorage();

		const migrationPackage = await createMigrationPackage();

		expect(migrationPackage.data.templates).toHaveLength(1);
		expect(set).not.toHaveBeenCalled();
	});
});

describe('migration package parsing and versions', () => {
	it('accepts the current schema version', () => {
		const exported = buildMigrationPackage(storageFixture(), { appVersion: '1.8.6' });
		const parsed = parseMigrationPackage(JSON.parse(serializeMigrationPackage(exported)));

		expect(parsed.schemaVersion).toBe(MIGRATION_SCHEMA_VERSION);
		expect(parsed.data.templates).toHaveLength(1);
		expect(parsed.data.templates?.[0].id).toBeUndefined();
	});

	it('migrates older packages that have no schema version', () => {
		const parsed = parseMigrationPackage({
			templates: [baseTemplate()],
			properties: [{ name: 'title', type: 'text' }],
		});

		expect(parsed.schemaVersion).toBe(0);
		expect(parsed.data.templates?.[0].name).toBe('Article');
		expect(parsed.data.templates?.[0].id).toBeUndefined();

		const preview = previewMigrationPackage(parsed, { templates: [], propertyTypes: [], providers: [] });
		expect(preview.migratedFrom).toBe(0);
		expect(preview.templates.items[0].finalName).toBe('Article');
	});

	it('rejects packages from a future schema version', () => {
		expect.assertions(2);
		try {
			parseMigrationPackage({ schemaVersion: MIGRATION_SCHEMA_VERSION + 1, data: { templates: [] } });
		} catch (error) {
			expect(error).toBeInstanceOf(MigrationPackageError);
			expect((error as MigrationPackageError).code).toBe('future_version');
		}
	});

	it('rejects malformed packages', () => {
		const malformed: unknown[] = [
			null,
			[],
			{},
			{ schemaVersion: 1 },
			{ schemaVersion: 1, data: { unknown: true } },
			{ schemaVersion: '1', data: {} },
			{ schemaVersion: -1, data: {} },
		];

		for (const value of malformed) {
			expect(() => parseMigrationPackage(value)).toThrow(MigrationPackageError);
		}
	});
});

describe('migration schema v2', () => {
	it('keeps template and property ids plus sync metadata for sync packages', () => {
		const sync = {
			deviceId: 'device-a',
			revision: 3,
			updatedAt: '2026-12-14T09:00:00.000Z',
			tombstones: { templates: ['deleted-template'], properties: ['oldProperty'] },
		};
		const migrationPackage = buildMigrationPackage(storageFixture(), {
			appVersion: '2.0.0',
			includeIds: true,
			sync,
		});

		expect(migrationPackage.schemaVersion).toBe(2);
		expect(migrationPackage.data.templates?.[0].id).toBe('t1');
		expect(migrationPackage.data.templates?.[0].properties?.[0].id).toBe('p1');

		const parsed = parseMigrationPackage(JSON.parse(serializeMigrationPackage(migrationPackage)));
		expect(parsed.schemaVersion).toBe(2);
		expect(parsed.sync).toEqual(sync);
		expect(parsed.data.templates?.[0].id).toBe('t1');
	});

	it('still reads v1 packages and strips ids', () => {
		const parsed = parseMigrationPackage({
			schemaVersion: 1,
			data: { templates: [baseTemplate()], properties: [{ name: 'title', type: 'text' }] },
		});

		expect(parsed.schemaVersion).toBe(1);
		expect(parsed.sync).toBeUndefined();
		expect(parsed.data.templates?.[0].id).toBeUndefined();
	});

	it('rejects malformed v2 sync metadata', () => {
		expect(() => parseMigrationPackage({
			schemaVersion: 2,
			data: { templates: [] },
			sync: { deviceId: 'device-a' },
		})).toThrow(MigrationPackageError);

		expect(() => parseMigrationPackage({
			schemaVersion: 2,
			data: { templates: [] },
			sync: {
				deviceId: 'device-a',
				revision: 1,
				updatedAt: '2026-12-14T09:00:00.000Z',
				tombstones: { templates: 'nope', properties: [] },
			},
		})).toThrow(MigrationPackageError);
	});
});

describe('migration package preview', () => {
	it('previews template de-duplication and property changes', () => {
		const migrationPackage = parseMigrationPackage({
			schemaVersion: 1,
			exportedAt: '2026-12-14T09:00:00.000Z',
			appVersion: '1.8.6',
			data: {
				templates: [baseTemplate(), baseTemplate()],
				properties: [{ name: 'title', type: 'text' }, { name: 'category', type: 'text' }],
				interpreter: { providers: [{ id: 'provider-2', name: 'Local', baseUrl: 'https://local' }] },
				general: { vaults: ['Other Vault'] },
			},
		});

		const preview = previewMigrationPackage(migrationPackage, {
			templates: [{ ...baseTemplate(), id: 'existing' } as any],
			propertyTypes: [{ name: 'title', type: 'text' }],
			providers: [],
		});

		expect(preview.templates.items.map(item => item.finalName)).toEqual(['Article (1)', 'Article (2)']);
		expect(preview.templates.items.every(item => item.renamed)).toBe(true);
		expect(preview.properties).toEqual({ added: ['category'], overwritten: ['title'] });
		expect(preview.providersRequiringKey.map(provider => provider.id)).toEqual(['provider-2']);
		expect(preview.settings.general).toBe(true);
		expect(preview.settings.reader).toBe(false);
		expect(preview.settings.interpreter).toBe(true);
		expect(preview.migratedFrom).toBe(1);
	});

	it('flags invalid templates instead of planning them', () => {
		const migrationPackage = parseMigrationPackage({
			schemaVersion: 1,
			data: { templates: [{ behavior: 'create', properties: [] }] },
		});

		const preview = previewMigrationPackage(migrationPackage, {
			templates: [],
			propertyTypes: [],
			providers: [],
		});

		expect(preview.templates.invalid).toEqual(['']);
		expect(preview.templates.items).toEqual([]);
	});
});

describe('migration package apply', () => {
	it('does not write anything before the user confirms', async () => {
		const { set } = mockStorage();
		const exported = await createMigrationPackage();
		const parsed = parseMigrationPackage(JSON.parse(serializeMigrationPackage(exported)));

		previewMigrationPackage(parsed);

		expect(set).not.toHaveBeenCalled();
	});

	it('overwrites settings, preserves local API keys, and adds templates as copies', async () => {
		const { set } = mockStorage();
		await prepareSettings();

		const exported = buildMigrationPackage(storageFixture(), { appVersion: '1.8.6' });
		const migrationPackage = parseMigrationPackage({
			...exported,
			data: {
				...exported.data,
				templates: [...(exported.data.templates || []), baseTemplate({ name: 'Recipe' })],
				properties: [...(exported.data.properties || []), { name: 'category', type: 'text' }],
			},
		});

		const result = await applyMigrationPackage(migrationPackage);

		expect(result.templatesAdded).toEqual(['Article (1)', 'Recipe']);
		expect(result.propertiesAdded).toEqual(['category']);
		expect(result.propertiesOverwritten).toEqual(['title', 'author']);
		expect(templates.map(template => template.name)).toEqual(['Article (1)', 'Recipe', 'Article']);

		const settingsWrite = set.mock.calls
			.map(call => call[0])
			.find((value: any) => value && value.interpreter_settings) as any;
		expect(settingsWrite.general_settings.showMoreActionsButton).toBe(true);
		expect(settingsWrite.general_settings.apiKey).toBeUndefined();
		expect(settingsWrite.interpreter_settings.providers[0].apiKey).toBe('sk-live-secret');
		expect(settingsWrite.property_types.map((propertyType: any) => propertyType.name)).toContain('category');
	});

	it('rejects invalid templates without touching storage or templates', async () => {
		const { set } = mockStorage();
		await prepareSettings();

		const migrationPackage = parseMigrationPackage({
			schemaVersion: 1,
			data: { templates: [{ name: 'Broken', behavior: 'create', properties: [] }] },
		});

		await expect(applyMigrationPackage(migrationPackage)).rejects.toMatchObject({ code: 'invalid_template' });
		expect(set).not.toHaveBeenCalled();
		expect(templates.map(template => template.name)).toEqual(['Article']);
	});

	it('restores settings and templates when a write fails', async () => {
		const { set } = mockStorage();
		await prepareSettings();

		const exported = buildMigrationPackage(storageFixture(), { appVersion: '1.8.6' });
		const migrationPackage = parseMigrationPackage({
			...exported,
			data: {
				...exported.data,
				general: {
					...exported.data.general,
					generalSettings: { showMoreActionsButton: false },
					vaults: ['Other Vault'],
				},
				templates: [baseTemplate({ name: 'Recipe' })],
			},
		});

		set.mockRejectedValueOnce(new Error('quota exceeded'));

		await expect(applyMigrationPackage(migrationPackage)).rejects.toMatchObject({ code: 'apply_failed' });

		expect(templates.map(template => template.name)).toEqual(['Article']);
		expect(generalSettings.showMoreActionsButton).toBe(true);
		expect(generalSettings.vaults).toEqual(['My Vault']);

		const snapshotWrite = set.mock.calls[set.mock.calls.length - 1][0] as Record<string, any>;
		expect(snapshotWrite.general_settings.showMoreActionsButton).toBe(true);
		expect(snapshotWrite.vaults).toEqual(['My Vault']);
	});
});
