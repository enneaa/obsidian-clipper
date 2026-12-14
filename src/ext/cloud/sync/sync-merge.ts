/**
 * Pure merge logic for configuration sync.
 *
 * Settings sections use last-write-wins based on each package's sync
 * metadata timestamp. Templates and property types are merged by identity
 * (template id / property name) and respect tombstones, so deletions are
 * propagated across devices.
 */

import {
	MIGRATION_SCHEMA_VERSION,
	MigrationPackage,
	MigrationPackageData,
	SyncTombstones,
} from '../../../utils/migration-package';
import { PropertyType, Template } from '../../../types/types';

export type SyncSectionName = 'general' | 'reader' | 'interpreter' | 'properties' | 'templates';
export type SyncSectionStatus = 'unchanged' | 'local' | 'remote' | 'merged';

/** How a conflicting item is resolved. `merge` combines both sides field-wise. */
export type SyncConflictResolution = 'local' | 'remote' | 'merge';

export interface SyncConflictItem {
	/** `${section}:${key}`; also the key used in the resolution map. */
	id: string;
	section: SyncSectionName;
	/** Template id, property name, or the section name for a whole-section conflict. */
	key: string;
	/** Display label; the UI falls back to the section name when key === section. */
	label: string;
	defaultResolution: SyncConflictResolution;
}

export interface SyncSectionPreview {
	section: SyncSectionName;
	status: SyncSectionStatus;
	added: string[];
	removed: string[];
	updated: string[];
	conflicts: string[];
}

export interface SyncVaultPreview {
	enabled: boolean;
	/** Secret keys that will be present in the uploaded vault. */
	items: string[];
	/** Secret keys removed because they were revoked. */
	removed: string[];
}

export interface SyncPreview {
	revision: number;
	remoteExists: boolean;
	updatedAt: string;
	sections: SyncSectionPreview[];
	/** Every item where both sides changed; each can be resolved individually. */
	conflicts: SyncConflictItem[];
	tombstones: SyncTombstones;
	vault?: SyncVaultPreview;
	hasChanges: boolean;
}

export interface MergeSyncOptions {
	deviceId: string;
	now: string;
	remoteExists: boolean;
	/**
	 * Per-item conflict choices keyed by `SyncConflictItem.id`. Missing ids use
	 * the default (newest side wins).
	 */
	resolutions?: Record<string, SyncConflictResolution>;
}

export interface MergeSyncResult {
	package: MigrationPackage;
	preview: SyncPreview;
}

/** Key-order independent serialization for deep comparisons. */
export function stableStringify(value: unknown): string {
	if (Array.isArray(value)) {
		return `[${value.map(item => stableStringify(item)).join(',')}]`;
	}
	if (value && typeof value === 'object') {
		const record = value as Record<string, unknown>;
		const entries = Object.keys(record).sort()
			.map(key => `${JSON.stringify(key)}:${stableStringify(record[key])}`);
		return `{${entries.join(',')}}`;
	}
	return JSON.stringify(value) ?? 'null';
}

function sameJson(a: unknown, b: unknown): boolean {
	return stableStringify(a) === stableStringify(b);
}

function union(left: string[] = [], right: string[] = []): string[] {
	return [...new Set([...left, ...right])];
}

export function mergeTombstones(local: SyncTombstones, remote?: SyncTombstones): SyncTombstones {
	const vault = union(local.vault, remote?.vault);
	return {
		templates: union(local.templates, remote?.templates),
		properties: union(local.properties, remote?.properties),
		...(vault.length > 0 ? { vault } : {}),
	};
}

function sectionChanged<T>(localValue: T | undefined, remoteValue: T | undefined): boolean {
	if (localValue === undefined && remoteValue === undefined) return false;
	return !sameJson(localValue, remoteValue);
}

/**
 * Combine two conflicting objects field-wise, preferring the local side and
 * keeping remote-only fields. Non-object values fall back to the local value.
 */
export function mergeConflictValues<T>(localValue: T, remoteValue: T): T {
	if (
		localValue && remoteValue
		&& typeof localValue === 'object' && typeof remoteValue === 'object'
		&& !Array.isArray(localValue) && !Array.isArray(remoteValue)
	) {
		return { ...(remoteValue as object), ...(localValue as object) } as T;
	}
	return localValue;
}

function applyResolution<T>(
	choice: SyncConflictResolution,
	localValue: T,
	remoteValue: T
): { value: T; status: SyncSectionStatus } {
	if (choice === 'remote') return { value: remoteValue, status: 'remote' };
	if (choice === 'merge') return { value: mergeConflictValues(localValue, remoteValue), status: 'merged' };
	return { value: localValue, status: 'local' };
}

function chooseSection<T>(
	section: SyncSectionName,
	localValue: T | undefined,
	remoteValue: T | undefined,
	localNewer: boolean,
	resolutions: Record<string, SyncConflictResolution>,
	conflicts: SyncConflictItem[]
): { value: T | undefined; status: SyncSectionStatus; conflict: boolean } {
	if (localValue === undefined && remoteValue === undefined) {
		return { value: undefined, status: 'unchanged', conflict: false };
	}
	if (!sectionChanged(localValue, remoteValue)) {
		return { value: localValue ?? remoteValue, status: 'unchanged', conflict: false };
	}
	if (localValue === undefined) {
		return { value: remoteValue, status: 'remote', conflict: false };
	}
	if (remoteValue === undefined) {
		return { value: localValue, status: 'local', conflict: false };
	}

	const id = `${section}:${section}`;
	const defaultResolution: SyncConflictResolution = localNewer ? 'local' : 'remote';
	const choice = resolutions[id] || defaultResolution;
	conflicts.push({ id, section, key: section, label: section, defaultResolution });
	const resolved = applyResolution(choice, localValue, remoteValue);
	return { value: resolved.value, status: resolved.status, conflict: true };
}

export function mergeSyncPackages(
	local: MigrationPackage,
	remote: MigrationPackage | undefined,
	options: MergeSyncOptions
): MergeSyncResult {
	const remoteExists = options.remoteExists && Boolean(remote);
	const localTime = Date.parse(local.sync?.updatedAt || '') || 0;
	const remoteTime = Date.parse(remote?.sync?.updatedAt || '') || 0;
	// Ties go to local so a device never loses its edits to an identical clock.
	const localNewer = !remoteExists || localTime >= remoteTime;

	const tombstones = mergeTombstones(local.sync?.tombstones || { templates: [], properties: [] },
		remoteExists ? remote?.sync?.tombstones : undefined);

	const sections: SyncSectionPreview[] = [];
	const conflicts: SyncConflictItem[] = [];
	const data: MigrationPackageData = {};
	const resolutions = options.resolutions || {};

	const general = chooseSection('general', local.data.general, remoteExists ? remote?.data.general : undefined, localNewer, resolutions, conflicts);
	if (general.value) data.general = general.value;
	sections.push({
		section: 'general',
		status: general.status,
		added: [],
		removed: [],
		updated: [],
		conflicts: general.conflict ? ['general'] : [],
	});

	const reader = chooseSection('reader', local.data.reader, remoteExists ? remote?.data.reader : undefined, localNewer, resolutions, conflicts);
	if (reader.value) data.reader = reader.value;
	sections.push({
		section: 'reader',
		status: reader.status,
		added: [],
		removed: [],
		updated: [],
		conflicts: reader.conflict ? ['reader'] : [],
	});

	const interpreter = chooseSection('interpreter', local.data.interpreter, remoteExists ? remote?.data.interpreter : undefined, localNewer, resolutions, conflicts);
	if (interpreter.value) data.interpreter = interpreter.value;
	sections.push({
		section: 'interpreter',
		status: interpreter.status,
		added: [],
		removed: [],
		updated: [],
		conflicts: interpreter.conflict ? ['interpreter'] : [],
	});

	// Templates: merge by id, then remove tombstoned ids.
	const templateTombstones = new Set(tombstones.templates);
	const localTemplates = (local.data.templates || []).filter((template): template is Partial<Template> & { id: string } => Boolean(template.id));
	const remoteTemplates = remoteExists
		? (remote?.data.templates || []).filter((template): template is Partial<Template> & { id: string } => Boolean(template.id))
		: [];
	const localTemplateMap = new Map(localTemplates.map(template => [template.id, template]));
	const remoteTemplateMap = new Map(remoteTemplates.map(template => [template.id, template]));

	const mergedTemplates: Partial<Template>[] = [];
	const templateAdded: string[] = [];
	const templateRemoved: string[] = [];
	const templateUpdated: string[] = [];
	const templateConflicts: string[] = [];

	for (const template of localTemplates) {
		if (templateTombstones.has(template.id)) {
			templateRemoved.push(template.name || template.id);
			continue;
		}
		const remoteTemplate = remoteTemplateMap.get(template.id);
		if (remoteTemplate && !sameJson(template, remoteTemplate)) {
			const label = template.name || template.id;
			const id = `templates:${template.id}`;
			const defaultResolution: SyncConflictResolution = localNewer ? 'local' : 'remote';
			const choice = resolutions[id] || defaultResolution;
			conflicts.push({ id, section: 'templates', key: template.id, label, defaultResolution });
			const resolved = applyResolution(choice, template, remoteTemplate);
			mergedTemplates.push(resolved.value);
			templateUpdated.push(label);
			templateConflicts.push(label);
		} else {
			mergedTemplates.push(template);
		}
	}

	for (const template of remoteTemplates) {
		if (templateTombstones.has(template.id) || localTemplateMap.has(template.id)) continue;
		mergedTemplates.push(template);
		templateAdded.push(template.name || template.id);
	}

	data.templates = mergedTemplates;
	sections.push({
		section: 'templates',
		status: templateAdded.length || templateRemoved.length || templateUpdated.length ? 'merged' : 'unchanged',
		added: templateAdded,
		removed: templateRemoved,
		updated: templateUpdated,
		conflicts: templateConflicts,
	});

	// Property types: names are their stable identity, tombstones use names.
	const propertyTombstones = new Set(tombstones.properties);
	const localProperties = local.data.properties || [];
	const remoteProperties = remoteExists ? remote?.data.properties || [] : [];
	const localPropertyMap = new Map(localProperties.map(property => [property.name, property]));
	const remotePropertyMap = new Map(remoteProperties.map(property => [property.name, property]));

	const mergedProperties: PropertyType[] = [];
	const propertyAdded: string[] = [];
	const propertyRemoved: string[] = [];
	const propertyUpdated: string[] = [];
	const propertyConflicts: string[] = [];

	for (const property of localProperties) {
		if (propertyTombstones.has(property.name)) {
			propertyRemoved.push(property.name);
			continue;
		}
		const remoteProperty = remotePropertyMap.get(property.name);
		if (remoteProperty && !sameJson(property, remoteProperty)) {
			const id = `properties:${property.name}`;
			const defaultResolution: SyncConflictResolution = localNewer ? 'local' : 'remote';
			const choice = resolutions[id] || defaultResolution;
			conflicts.push({
				id,
				section: 'properties',
				key: property.name,
				label: property.name,
				defaultResolution,
			});
			const resolved = applyResolution(choice, property, remoteProperty);
			mergedProperties.push(resolved.value);
			propertyUpdated.push(property.name);
			propertyConflicts.push(property.name);
		} else {
			mergedProperties.push(property);
		}
	}

	for (const property of remoteProperties) {
		if (propertyTombstones.has(property.name) || localPropertyMap.has(property.name)) continue;
		mergedProperties.push(property);
		propertyAdded.push(property.name);
	}

	data.properties = mergedProperties;
	sections.push({
		section: 'properties',
		status: propertyAdded.length || propertyRemoved.length || propertyUpdated.length ? 'merged' : 'unchanged',
		added: propertyAdded,
		removed: propertyRemoved,
		updated: propertyUpdated,
		conflicts: propertyConflicts,
	});

	const revision = Math.max(local.sync?.revision || 0, remote?.sync?.revision || 0) + 1;
	const mergedPackage: MigrationPackage = {
		schemaVersion: MIGRATION_SCHEMA_VERSION,
		exportedAt: options.now,
		appVersion: local.appVersion || remote?.appVersion || 'unknown',
		sync: {
			deviceId: options.deviceId,
			revision,
			updatedAt: options.now,
			tombstones,
		},
		data,
	};

	const hasChanges = sections.some(section =>
		section.status !== 'unchanged'
		|| section.added.length > 0
		|| section.removed.length > 0
		|| section.updated.length > 0
	);

	return {
		package: mergedPackage,
		preview: {
			revision,
			remoteExists,
			updatedAt: options.now,
			sections,
			conflicts,
			tombstones,
			hasChanges,
		},
	};
}

/**
 * Compute tombstones for items deleted locally since the last successful sync.
 */
export function computeLocalTombstones(
	baseline: MigrationPackage | undefined,
	local: MigrationPackage
): SyncTombstones {
	const previous = baseline?.sync?.tombstones || { templates: [], properties: [] };
	const baselineTemplateIds = (baseline?.data.templates || [])
		.map(template => template.id)
		.filter((id): id is string => Boolean(id));
	const localTemplateIds = new Set(
		(local.data.templates || []).map(template => template.id).filter((id): id is string => Boolean(id))
	);
	const baselinePropertyNames = (baseline?.data.properties || []).map(property => property.name);
	const localPropertyNames = new Set((local.data.properties || []).map(property => property.name));

	const previousVaultTombstones = union(previous.vault);
	return {
		templates: union(
			previous.templates,
			baselineTemplateIds.filter(id => !localTemplateIds.has(id))
		),
		properties: union(
			previous.properties,
			baselinePropertyNames.filter(name => !localPropertyNames.has(name))
		),
		...(previousVaultTombstones.length > 0 ? { vault: previousVaultTombstones } : {}),
	};
}
