import { decompressFromUTF16 } from 'lz-string';
import { ModelConfig, PropertyType, Provider, ReaderSettings, Settings, Template } from '../types/types';
import { generalSettings, saveSettings } from './storage-utils';
import { saveTemplateSettings, templates } from '../managers/template-manager';
import { processImportedTemplate, validateImportedTemplate } from './import-export';
import { resolveDirectoryTemplateName } from '../managers/template-directory';
import browser from './browser-polyfill';

export const MIGRATION_SCHEMA_VERSION = 2;

export type MigrationErrorCode =
	| 'invalid_package'
	| 'future_version'
	| 'invalid_template'
	| 'apply_failed';

export class MigrationPackageError extends Error {
	constructor(public code: MigrationErrorCode, message?: string) {
		super(message || code);
		this.name = 'MigrationPackageError';
	}
}

export interface MigrationGeneralSettings {
	showMoreActionsButton?: boolean;
	betaFeatures?: boolean;
	legacyMode?: boolean;
	silentOpen?: boolean;
	openBehavior?: Settings['openBehavior'];
	saveBehavior?: Settings['saveBehavior'];
}

export interface MigrationHighlighterSettings {
	highlighterEnabled?: boolean;
	alwaysShowHighlights?: boolean;
	highlightBehavior?: string;
}

export type SafeProvider = Omit<Provider, 'apiKey'>;

export interface MigrationGeneralData {
	generalSettings?: MigrationGeneralSettings;
	vaults?: string[];
	highlighterSettings?: MigrationHighlighterSettings;
}

export interface MigrationInterpreterData {
	interpreterModel?: string;
	models?: ModelConfig[];
	providers?: SafeProvider[];
	interpreterEnabled?: boolean;
	interpreterAutoRun?: boolean;
	defaultPromptContext?: string;
}

export interface MigrationPackageData {
	general?: MigrationGeneralData;
	reader?: Partial<ReaderSettings>;
	interpreter?: MigrationInterpreterData;
	properties?: PropertyType[];
	templates?: Partial<Template>[];
}

export interface SyncTombstones {
	/** Template ids that were deleted. */
	templates: string[];
	/** Property type names that were deleted. */
	properties: string[];
	/** Secret vault item keys that were revoked. */
	vault?: string[];
}

/**
 * Independently encrypted secret vault used by configuration sync. The
 * payload is encrypted with a key derived from the sync passphrase using its
 * own random salt; no other part of the package contains these secrets.
 */
export interface VaultEnvelopeData {
	format: 'obsidian-web-clipper-vault';
	version: 1;
	algorithm: 'AES-GCM';
	kdf: 'PBKDF2';
	hash: 'SHA-256';
	iterations: number;
	salt: string;
	iv: string;
	ciphertext: string;
}

/**
 * Display-only record of a device that has synced this configuration. Names
 * are derived from the browser/OS; no identifier beyond the sync device id and
 * no credential is ever stored here.
 */
export interface SyncDeviceRecord {
	id: string;
	name: string;
	lastSyncAt: string;
	revision: number;
}

/**
 * Sync metadata added in schema v2. A v2 package without this block is still
 * accepted for manual imports, but sync refuses to read it.
 */
export interface MigrationSyncMetadata {
	deviceId: string;
	revision: number;
	updatedAt: string;
	tombstones: SyncTombstones;
	/** Devices that have synced, including this one. Display only. */
	devices?: SyncDeviceRecord[];
}

export interface MigrationPackage {
	schemaVersion: number;
	exportedAt: string;
	appVersion: string;
	data: MigrationPackageData;
	sync?: MigrationSyncMetadata;
	vault?: VaultEnvelopeData;
}

export interface TemplatePreviewItem {
	name: string;
	finalName: string;
	renamed: boolean;
}

export interface MigrationPreview {
	schemaVersion: number;
	migratedFrom: number | null;
	exportedAt: string;
	appVersion: string;
	templates: {
		items: TemplatePreviewItem[];
		invalid: string[];
	};
	properties: {
		added: string[];
		overwritten: string[];
	};
	settings: {
		general: boolean;
		reader: boolean;
		interpreter: boolean;
	};
	providersRequiringKey: { id: string; name: string }[];
}

export interface MigrationPreviewContext {
	templates?: Template[];
	propertyTypes?: PropertyType[];
	providers?: Provider[];
}

export interface MigrationApplyResult {
	templatesAdded: string[];
	propertiesAdded: string[];
	propertiesOverwritten: string[];
}

const SECRET_KEY_PATTERN = /^(api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|password)$/i;

const OPEN_BEHAVIORS: Settings['openBehavior'][] = ['popup', 'embedded', 'reader'];
const SAVE_BEHAVIORS: Settings['saveBehavior'][] = ['addToObsidian', 'copyToClipboard', 'saveFile', 'saveToCloud'];

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasKeys(value: object): boolean {
	return Object.keys(value).length > 0;
}

function pickString(record: Record<string, unknown>, key: string): string | undefined {
	const value = record[key];
	return typeof value === 'string' ? value : undefined;
}

function pickBoolean(record: Record<string, unknown>, key: string): boolean | undefined {
	const value = record[key];
	return typeof value === 'boolean' ? value : undefined;
}

function pickNumber(record: Record<string, unknown>, key: string): number | undefined {
	const value = record[key];
	return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function pickStringArray(value: unknown): string[] | undefined {
	if (!Array.isArray(value)) return undefined;
	return value.filter((item): item is string => typeof item === 'string');
}

function pickGeneralSettings(value: unknown): MigrationGeneralSettings {
	const result: MigrationGeneralSettings = {};
	if (!isRecord(value)) return result;

	for (const key of ['showMoreActionsButton', 'betaFeatures', 'legacyMode', 'silentOpen'] as const) {
		const picked = pickBoolean(value, key);
		if (picked !== undefined) result[key] = picked;
	}

	const openBehavior = pickString(value, 'openBehavior');
	if (openBehavior && OPEN_BEHAVIORS.includes(openBehavior as Settings['openBehavior'])) {
		result.openBehavior = openBehavior as Settings['openBehavior'];
	}

	const saveBehavior = pickString(value, 'saveBehavior');
	if (saveBehavior && SAVE_BEHAVIORS.includes(saveBehavior as Settings['saveBehavior'])) {
		result.saveBehavior = saveBehavior as Settings['saveBehavior'];
	}

	return result;
}

function pickHighlighterSettings(value: unknown): MigrationHighlighterSettings {
	const result: MigrationHighlighterSettings = {};
	if (!isRecord(value)) return result;

	const enabled = pickBoolean(value, 'highlighterEnabled');
	if (enabled !== undefined) result.highlighterEnabled = enabled;
	const alwaysShow = pickBoolean(value, 'alwaysShowHighlights');
	if (alwaysShow !== undefined) result.alwaysShowHighlights = alwaysShow;
	const behavior = pickString(value, 'highlightBehavior');
	if (behavior !== undefined) result.highlightBehavior = behavior;

	return result;
}

const READER_STRING_KEYS: (keyof ReaderSettings)[] = [
	'lightTheme', 'darkTheme', 'defaultFont', 'customCss'
];
const READER_NUMBER_KEYS: (keyof ReaderSettings)[] = ['fontSize', 'lineHeight', 'maxWidth'];
const READER_BOOLEAN_KEYS: (keyof ReaderSettings)[] = [
	'blendImages', 'colorLinks', 'followLinks', 'pinPlayer', 'autoScroll', 'highlightActiveLine'
];

function pickReaderSettings(value: unknown): Partial<ReaderSettings> {
	const result: Partial<ReaderSettings> = {};
	if (!isRecord(value)) return result;

	for (const key of READER_NUMBER_KEYS) {
		const picked = pickNumber(value, key);
		if (picked !== undefined) (result as Record<string, unknown>)[key] = picked;
	}
	for (const key of READER_STRING_KEYS) {
		const picked = pickString(value, key);
		if (picked !== undefined) (result as Record<string, unknown>)[key] = picked;
	}
	for (const key of READER_BOOLEAN_KEYS) {
		const picked = pickBoolean(value, key);
		if (picked !== undefined) (result as Record<string, unknown>)[key] = picked;
	}

	const appearance = pickString(value, 'appearance');
	if (appearance === 'auto' || appearance === 'light' || appearance === 'dark') {
		result.appearance = appearance;
	}

	const fonts = pickStringArray(value.fonts);
	if (fonts) result.fonts = fonts;

	return result;
}

function sanitizeModel(value: unknown): ModelConfig | null {
	if (!isRecord(value)) return null;
	const id = pickString(value, 'id');
	const providerId = pickString(value, 'providerId');
	const providerModelId = pickString(value, 'providerModelId');
	const name = pickString(value, 'name');
	const enabled = pickBoolean(value, 'enabled');
	if (!id || !providerId || !providerModelId || !name || enabled === undefined) return null;
	return { id, providerId, providerModelId, name, enabled };
}

/**
 * Only keep non-secret provider fields. API keys and any token/secret/password
 * values never leave the device, even if they are present in storage.
 */
export function sanitizeProvider(value: unknown): SafeProvider | null {
	if (!isRecord(value)) return null;
	const id = pickString(value, 'id');
	if (!id) return null;

	const provider: SafeProvider = {
		id,
		name: pickString(value, 'name') || '',
		baseUrl: pickString(value, 'baseUrl') || '',
	};
	const apiKeyRequired = pickBoolean(value, 'apiKeyRequired');
	if (apiKeyRequired !== undefined) provider.apiKeyRequired = apiKeyRequired;
	const presetId = pickString(value, 'presetId');
	if (presetId !== undefined) provider.presetId = presetId;

	return provider;
}

function pickInterpreterSettings(value: unknown): MigrationInterpreterData {
	const result: MigrationInterpreterData = {};
	if (!isRecord(value)) return result;

	const model = pickString(value, 'interpreterModel');
	if (model !== undefined) result.interpreterModel = model;
	const promptContext = pickString(value, 'defaultPromptContext');
	if (promptContext !== undefined) result.defaultPromptContext = promptContext;
	const enabled = pickBoolean(value, 'interpreterEnabled');
	if (enabled !== undefined) result.interpreterEnabled = enabled;
	const autoRun = pickBoolean(value, 'interpreterAutoRun');
	if (autoRun !== undefined) result.interpreterAutoRun = autoRun;

	if (Array.isArray(value.models)) {
		result.models = value.models
			.map(sanitizeModel)
			.filter((modelConfig): modelConfig is ModelConfig => modelConfig !== null);
	}
	if (Array.isArray(value.providers)) {
		result.providers = value.providers
			.map(sanitizeProvider)
			.filter((provider): provider is SafeProvider => provider !== null);
	}

	return result;
}

function sanitizePropertyType(value: unknown): PropertyType | null {
	if (!isRecord(value)) return null;
	const name = pickString(value, 'name');
	const type = pickString(value, 'type');
	if (!name || !type) return null;
	const propertyType: PropertyType = { name, type };
	const defaultValue = pickString(value, 'defaultValue');
	if (defaultValue !== undefined) propertyType.defaultValue = defaultValue;
	return propertyType;
}

function sanitizeProperties(value: unknown): PropertyType[] | undefined {
	if (!Array.isArray(value)) return undefined;
	return value
		.map(sanitizePropertyType)
		.filter((propertyType): propertyType is PropertyType => propertyType !== null);
}

function sanitizeTemplate(value: unknown, includeIds = false): Partial<Template> {
	if (!isRecord(value)) return {};
	const template: Partial<Template> = {};

	if (includeIds) {
		const id = pickString(value, 'id');
		if (id) template.id = id;
	}

	const name = pickString(value, 'name');
	if (name !== undefined) template.name = name;
	const behavior = pickString(value, 'behavior');
	if (behavior !== undefined) template.behavior = behavior as Template['behavior'];
	const noteNameFormat = pickString(value, 'noteNameFormat');
	if (noteNameFormat !== undefined) template.noteNameFormat = noteNameFormat;
	const path = pickString(value, 'path');
	if (path !== undefined) template.path = path;
	const noteContentFormat = pickString(value, 'noteContentFormat');
	if (noteContentFormat !== undefined) template.noteContentFormat = noteContentFormat;
	const vault = pickString(value, 'vault');
	if (vault !== undefined) template.vault = vault;
	const context = pickString(value, 'context');
	if (context !== undefined) template.context = context;

	const triggers = pickStringArray(value.triggers);
	if (triggers) template.triggers = triggers;

	if (Array.isArray(value.properties)) {
		template.properties = value.properties.map(property => {
			const record = isRecord(property) ? property : {};
			const propertyType: { id?: string; name: string; value: string; type?: string } = {
				name: pickString(record, 'name') || '',
				value: pickString(record, 'value') || '',
			};
			if (includeIds) {
				const id = pickString(record, 'id');
				if (id) propertyType.id = id;
			}
			const type = pickString(record, 'type');
			if (type !== undefined) propertyType.type = type;
			return propertyType;
		});
	}

	return template;
}

function parseDeviceRecords(value: unknown): SyncDeviceRecord[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const devices: SyncDeviceRecord[] = [];
	for (const item of value) {
		if (!isRecord(item)) continue;
		const id = pickString(item, 'id');
		const lastSyncAt = pickString(item, 'lastSyncAt');
		const revision = pickNumber(item, 'revision');
		if (!id || !lastSyncAt || revision === undefined) continue;
		devices.push({
			id,
			name: pickString(item, 'name') || id,
			lastSyncAt,
			revision: Math.max(0, Math.floor(revision)),
		});
	}
	return devices;
}

/**
 * Validate and normalize sync metadata. Returns undefined when the block is
 * missing or malformed so callers can decide whether that is fatal.
 */
export function parseSyncMetadata(value: unknown): MigrationSyncMetadata | undefined {
	if (!isRecord(value)) return undefined;
	const deviceId = pickString(value, 'deviceId');
	const updatedAt = pickString(value, 'updatedAt');
	const revision = pickNumber(value, 'revision');
	if (!deviceId || !updatedAt || revision === undefined || !Number.isInteger(revision) || revision < 0) {
		return undefined;
	}

	const tombstonesValue = value.tombstones;
	if (!isRecord(tombstonesValue)) return undefined;
	const templateTombstones = pickStringArray(tombstonesValue.templates);
	const propertyTombstones = pickStringArray(tombstonesValue.properties);
	if (!templateTombstones || !propertyTombstones) return undefined;
	const vaultTombstones = tombstonesValue.vault === undefined
		? undefined
		: pickStringArray(tombstonesValue.vault);
	if (tombstonesValue.vault !== undefined && !vaultTombstones) return undefined;

	const devices = parseDeviceRecords(value.devices);

	return {
		deviceId,
		revision,
		updatedAt,
		tombstones: {
			templates: templateTombstones,
			properties: propertyTombstones,
			...(vaultTombstones ? { vault: vaultTombstones } : {}),
		},
		...(devices && devices.length > 0 ? { devices } : {}),
	};
}

function parseVaultEnvelope(value: unknown): VaultEnvelopeData | undefined {
	if (!isRecord(value)) return undefined;
	if (value.format !== 'obsidian-web-clipper-vault' || value.version !== 1) return undefined;
	if (value.algorithm !== 'AES-GCM' || value.kdf !== 'PBKDF2' || value.hash !== 'SHA-256') return undefined;
	const iterations = value.iterations;
	if (typeof iterations !== 'number' || !Number.isInteger(iterations)
		|| iterations < 10_000 || iterations > 1_000_000) {
		return undefined;
	}
	for (const key of ['salt', 'iv', 'ciphertext'] as const) {
		if (typeof value[key] !== 'string' || value[key] === '') return undefined;
	}
	return {
		format: 'obsidian-web-clipper-vault',
		version: 1,
		algorithm: 'AES-GCM',
		kdf: 'PBKDF2',
		hash: 'SHA-256',
		iterations,
		salt: value.salt as string,
		iv: value.iv as string,
		ciphertext: value.ciphertext as string,
	};
}

function decompressTemplate(compressed: unknown): unknown {
	if (!Array.isArray(compressed)) return null;
	try {
		return JSON.parse(decompressFromUTF16(compressed.join('')));
	} catch (error) {
		console.warn('Skipping template that could not be decompressed during migration export:', error);
		return null;
	}
}

export function getAppVersion(): string {
	try {
		const manifest = (browser.runtime as unknown as { getManifest?: () => { version?: string } }).getManifest?.();
		return manifest?.version || 'unknown';
	} catch {
		return 'unknown';
	}
}

export function buildMigrationFileName(appVersion: string, date: Date = new Date()): string {
	const safeVersion = (appVersion || 'unknown').replace(/[^A-Za-z0-9._-]/g, '-');
	const day = date.toISOString().slice(0, 10);
	return `obsidian-web-clipper-migration-${safeVersion}-${day}.json`;
}

/**
 * Build a migration package from raw storage data. Only whitelisted settings
 * are copied; Cloud/Chat configuration, history, stats, and every kind of
 * secret stay out of the package.
 */
export function buildMigrationPackage(
	storage: Record<string, unknown>,
	options: {
		appVersion?: string;
		exportedAt?: string;
		/** Keep template/property ids (required for sync merge-by-id). */
		includeIds?: boolean;
		sync?: MigrationSyncMetadata;
	} = {}
): MigrationPackage {
	const general: MigrationGeneralData = {};
	const generalSettingsData = pickGeneralSettings(storage.general_settings);
	if (hasKeys(generalSettingsData)) general.generalSettings = generalSettingsData;
	const vaults = pickStringArray(storage.vaults);
	if (vaults) general.vaults = vaults;
	const highlighterSettings = pickHighlighterSettings(storage.highlighter_settings);
	if (hasKeys(highlighterSettings)) general.highlighterSettings = highlighterSettings;

	const reader = pickReaderSettings(storage.reader_settings);
	const interpreter = pickInterpreterSettings(storage.interpreter_settings);

	const templateIds = pickStringArray(storage.template_list) || [];
	const exportedTemplates: Partial<Template>[] = [];
	for (const id of templateIds) {
		const template = decompressTemplate(storage[`template_${id}`]);
		if (template) exportedTemplates.push(sanitizeTemplate(template, Boolean(options.includeIds)));
	}

	return {
		schemaVersion: MIGRATION_SCHEMA_VERSION,
		exportedAt: options.exportedAt || new Date().toISOString(),
		appVersion: options.appVersion || getAppVersion(),
		...(options.sync ? { sync: options.sync } : {}),
		data: {
			...(hasKeys(general) ? { general } : {}),
			...(hasKeys(reader) ? { reader } : {}),
			...(hasKeys(interpreter) ? { interpreter } : {}),
			properties: sanitizeProperties(storage.property_types) || [],
			templates: exportedTemplates,
		},
	};
}

export async function createMigrationPackage(): Promise<MigrationPackage> {
	const storage = await browser.storage.sync.get(null) as Record<string, unknown>;
	return buildMigrationPackage(storage, { appVersion: getAppVersion() });
}

export function serializeMigrationPackage(migrationPackage: MigrationPackage): string {
	return JSON.stringify(migrationPackage, null, '\t');
}

function buildGeneralSection(value: unknown): MigrationGeneralData | undefined {
	if (!isRecord(value)) return undefined;
	const general: MigrationGeneralData = {};
	const generalSettingsData = pickGeneralSettings(value.generalSettings);
	if (hasKeys(generalSettingsData)) general.generalSettings = generalSettingsData;
	const vaults = pickStringArray(value.vaults);
	if (vaults) general.vaults = vaults;
	const highlighterSettings = pickHighlighterSettings(value.highlighterSettings);
	if (hasKeys(highlighterSettings)) general.highlighterSettings = highlighterSettings;
	return hasKeys(general) ? general : undefined;
}

/**
 * Parse and normalize a migration package. Packages from older schema
 * versions are upgraded in memory; packages from newer versions are rejected
 * so an older extension never silently drops data.
 */
export function parseMigrationPackage(raw: unknown): MigrationPackage {
	if (!isRecord(raw)) {
		throw new MigrationPackageError('invalid_package');
	}

	const version = raw.schemaVersion === undefined ? 0 : raw.schemaVersion;
	if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
		throw new MigrationPackageError('invalid_package');
	}
	if (version > MIGRATION_SCHEMA_VERSION) {
		throw new MigrationPackageError('future_version');
	}

	const dataSource = isRecord(raw.data) ? raw.data : (version === 0 ? raw : undefined);
	if (!dataSource) {
		throw new MigrationPackageError('invalid_package');
	}

	const data: MigrationPackageData = {};
	const general = buildGeneralSection(dataSource.general);
	if (general) data.general = general;
	const reader = pickReaderSettings(dataSource.reader);
	if (hasKeys(reader)) data.reader = reader;
	const interpreter = pickInterpreterSettings(dataSource.interpreter);
	if (hasKeys(interpreter)) data.interpreter = interpreter;
	const properties = sanitizeProperties(dataSource.properties);
	if (properties) data.properties = properties;
	// v2 packages keep template/property ids so sync can merge by id.
	const includeIds = version >= 2;
	if (Array.isArray(dataSource.templates)) {
		data.templates = dataSource.templates.map(template => sanitizeTemplate(template, includeIds));
	}

	if (!data.general && !data.reader && !data.interpreter && !data.properties && !data.templates) {
		throw new MigrationPackageError('invalid_package');
	}

	let sync: MigrationSyncMetadata | undefined;
	if (version >= 2 && raw.sync !== undefined) {
		sync = parseSyncMetadata(raw.sync);
		if (!sync) throw new MigrationPackageError('invalid_package');
	}

	let vault: VaultEnvelopeData | undefined;
	if (version >= 2 && raw.vault !== undefined) {
		vault = parseVaultEnvelope(raw.vault);
		if (!vault) throw new MigrationPackageError('invalid_package');
	}

	return {
		schemaVersion: version,
		exportedAt: pickString(raw, 'exportedAt') || '',
		appVersion: pickString(raw, 'appVersion') || '',
		data,
		...(sync ? { sync } : {}),
		...(vault ? { vault } : {}),
	};
}

function localProviders(context: MigrationPreviewContext): Provider[] {
	return context.providers || generalSettings.providers || [];
}

/**
 * Describe what an import would add or overwrite without touching storage.
 * Template names are resolved against the current templates and against the
 * other templates in the same package.
 */
export function previewMigrationPackage(
	migrationPackage: MigrationPackage,
	context: MigrationPreviewContext = {}
): MigrationPreview {
	const existingTemplates = context.templates || templates;
	const existingProperties = context.propertyTypes || generalSettings.propertyTypes || [];
	const providers = localProviders(context);

	const plannedNames = new Set(existingTemplates.map(template => template.name));
	const items: TemplatePreviewItem[] = [];
	const invalid: string[] = [];

	for (const template of migrationPackage.data.templates || []) {
		const name = typeof template.name === 'string' ? template.name : '';
		if (!validateImportedTemplate(template)) {
			invalid.push(name);
			continue;
		}
		const finalName = resolveDirectoryTemplateName(name, plannedNames);
		items.push({ name, finalName, renamed: finalName !== name });
		plannedNames.add(finalName);
	}

	const added: string[] = [];
	const overwritten: string[] = [];
	for (const propertyType of migrationPackage.data.properties || []) {
		if (existingProperties.some(existing => existing.name === propertyType.name)) {
			overwritten.push(propertyType.name);
		} else {
			added.push(propertyType.name);
		}
	}

	const providersRequiringKey = (migrationPackage.data.interpreter?.providers || [])
		.filter(provider => {
			const local = providers.find(existing => existing.id === provider.id);
			return !local?.apiKey;
		})
		.map(provider => ({ id: provider.id, name: provider.name || provider.id }));

	return {
		schemaVersion: migrationPackage.schemaVersion,
		migratedFrom: migrationPackage.schemaVersion < MIGRATION_SCHEMA_VERSION
			? migrationPackage.schemaVersion
			: null,
		exportedAt: migrationPackage.exportedAt,
		appVersion: migrationPackage.appVersion,
		templates: { items, invalid },
		properties: { added, overwritten },
		settings: {
			general: Boolean(migrationPackage.data.general),
			reader: Boolean(migrationPackage.data.reader),
			interpreter: Boolean(migrationPackage.data.interpreter),
		},
		providersRequiringKey,
	};
}

function mergeProviders(local: Provider[], imported: SafeProvider[]): Provider[] {
	const merged: Provider[] = imported.map(provider => ({
		...provider,
		apiKey: local.find(existing => existing.id === provider.id)?.apiKey || '',
	}));
	const importedIds = new Set(imported.map(provider => provider.id));
	for (const provider of local) {
		if (!importedIds.has(provider.id)) {
			merged.push({ ...provider });
		}
	}
	return merged;
}

function mergePropertyTypes(local: PropertyType[], imported: PropertyType[]): PropertyType[] {
	const merged = local.map(propertyType => ({ ...propertyType }));
	for (const propertyType of imported) {
		const index = merged.findIndex(existing => existing.name === propertyType.name);
		if (index === -1) {
			merged.push({ ...propertyType });
		} else {
			merged[index] = { ...propertyType };
		}
	}
	return merged;
}

function mergePackageIntoSettings(migrationPackage: MigrationPackage, current: Settings): Settings {
	const data = migrationPackage.data;
	const merged: Settings = {
		...current,
		readerSettings: { ...current.readerSettings },
		propertyTypes: current.propertyTypes.map(propertyType => ({ ...propertyType })),
		models: current.models.map(model => ({ ...model })),
		providers: current.providers.map(provider => ({ ...provider })),
	};

	if (data.general) {
		const general = data.general.generalSettings;
		if (general) {
			if (general.showMoreActionsButton !== undefined) merged.showMoreActionsButton = general.showMoreActionsButton;
			if (general.betaFeatures !== undefined) merged.betaFeatures = general.betaFeatures;
			if (general.legacyMode !== undefined) merged.legacyMode = general.legacyMode;
			if (general.silentOpen !== undefined) merged.silentOpen = general.silentOpen;
			if (general.openBehavior !== undefined) merged.openBehavior = general.openBehavior;
			if (general.saveBehavior !== undefined) merged.saveBehavior = general.saveBehavior;
		}
		if (data.general.vaults) merged.vaults = [...data.general.vaults];

		const highlighter = data.general.highlighterSettings;
		if (highlighter) {
			if (highlighter.highlighterEnabled !== undefined) merged.highlighterEnabled = highlighter.highlighterEnabled;
			if (highlighter.alwaysShowHighlights !== undefined) merged.alwaysShowHighlights = highlighter.alwaysShowHighlights;
			if (highlighter.highlightBehavior !== undefined) merged.highlightBehavior = highlighter.highlightBehavior;
		}
	}

	if (data.reader) {
		merged.readerSettings = { ...current.readerSettings, ...data.reader };
	}

	if (data.interpreter) {
		const interpreter = data.interpreter;
		if (interpreter.interpreterModel !== undefined) merged.interpreterModel = interpreter.interpreterModel;
		if (interpreter.defaultPromptContext !== undefined) merged.defaultPromptContext = interpreter.defaultPromptContext;
		if (interpreter.interpreterEnabled !== undefined) merged.interpreterEnabled = interpreter.interpreterEnabled;
		if (interpreter.interpreterAutoRun !== undefined) merged.interpreterAutoRun = interpreter.interpreterAutoRun;
		if (interpreter.models) merged.models = interpreter.models.map(model => ({ ...model }));
		if (interpreter.providers) merged.providers = mergeProviders(current.providers, interpreter.providers);
	}

	if (data.properties) {
		merged.propertyTypes = mergePropertyTypes(current.propertyTypes, data.properties);
	}

	return merged;
}

function cloneJson<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

function restoreSettings(snapshot: Settings): void {
	for (const key of Object.keys(generalSettings)) {
		delete (generalSettings as unknown as Record<string, unknown>)[key];
	}
	Object.assign(generalSettings, snapshot);
}

function restoreTemplates(snapshot: Template[]): void {
	templates.splice(0, templates.length, ...snapshot);
}

async function restoreStorage(snapshot: Record<string, unknown>): Promise<void> {
	try {
		const current = await browser.storage.sync.get(null) as Record<string, unknown>;
		const addedKeys = Object.keys(current).filter(key => !(key in snapshot));
		await browser.storage.sync.set(snapshot);
		const storage = browser.storage.sync as unknown as { remove?: (keys: string[]) => Promise<void> };
		if (addedKeys.length > 0 && typeof storage.remove === 'function') {
			await storage.remove(addedKeys);
		}
	} catch (error) {
		console.error('Failed to restore storage after a failed migration import:', error);
	}
}

/**
 * Apply a parsed package. Templates go through the existing import pipeline
 * (new ids, de-duplicated names, existing templates untouched), settings are
 * overwritten, and any failure restores the previous storage and in-memory
 * state.
 */
export async function applyMigrationPackage(migrationPackage: MigrationPackage): Promise<MigrationApplyResult> {
	const preview = previewMigrationPackage(migrationPackage);
	if (preview.templates.invalid.length > 0) {
		throw new MigrationPackageError('invalid_template', preview.templates.invalid.join(', '));
	}

	const storageSnapshot = await browser.storage.sync.get(null) as Record<string, unknown>;
	const settingsSnapshot = cloneJson(generalSettings);
	const templatesSnapshot = cloneJson(templates);

	try {
		await saveSettings(mergePackageIntoSettings(migrationPackage, generalSettings));

		const addedTemplates: Template[] = [];
		for (const template of migrationPackage.data.templates || []) {
			const imported = await processImportedTemplate(cloneJson(template));
			templates.unshift(imported);
			addedTemplates.push(imported);
		}
		if (addedTemplates.length > 0) {
			templates.splice(0, addedTemplates.length, ...addedTemplates);
			await saveTemplateSettings();
		}

		return {
			templatesAdded: addedTemplates.map(template => template.name),
			propertiesAdded: preview.properties.added,
			propertiesOverwritten: preview.properties.overwritten,
		};
	} catch (error) {
		await restoreStorage(storageSnapshot);
		restoreSettings(settingsSnapshot);
		restoreTemplates(templatesSnapshot);
		if (error instanceof MigrationPackageError) throw error;
		throw new MigrationPackageError('apply_failed', error instanceof Error ? error.message : String(error));
	}
}

/**
 * Guard used by tests and diagnostics: recursively list keys that look like
 * credentials. A migration package must never contain them.
 */
export function findSecretKeys(value: unknown, path: string[] = []): string[] {
	if (Array.isArray(value)) {
		return value.flatMap((item, index) => findSecretKeys(item, [...path, String(index)]));
	}
	if (!isRecord(value)) return [];

	const found: string[] = [];
	for (const [key, child] of Object.entries(value)) {
		if (SECRET_KEY_PATTERN.test(key)) {
			found.push([...path, key].join('.'));
		}
		found.push(...findSecretKeys(child, [...path, key]));
	}
	return found;
}
