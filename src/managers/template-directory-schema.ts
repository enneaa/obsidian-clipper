/**
 * Schema, canonical serialization, and verification for the template
 * directory.
 *
 * Schema v2 adds per-entry `version`, `checksum`, `signature`, and
 * `minAppVersion` fields plus optional directory metadata (`id`, `version`,
 * `minAppVersion`). Schema v1 documents (the bundled directory) are still
 * accepted: they carry no checksums or signatures and are marked as legacy.
 *
 * The checksum and signature both cover the canonical JSON payload built by
 * {@link canonicalEntryPayload}, so directory authors can reproduce it with a
 * key-order independent JSON serializer.
 */

import { Template } from '../types/types';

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
	/** Directory entry version, used to detect available updates. */
	version?: string;
	/** Lowercase SHA-256 hex digest of the canonical entry payload. */
	checksum?: string;
	/** Base64 ECDSA P-256 signature over the canonical entry payload. */
	signature?: string;
	/** Minimum Web Clipper version that can safely install this entry. */
	minAppVersion?: string;
	source: TemplateDirectorySource;
	name: LocalizedText;
	description: LocalizedText;
	template: Partial<Template>;
}

export interface TemplateDirectoryDocument {
	schemaVersion: number;
	id?: string;
	version?: string;
	generatedAt?: string;
	/** Directory-wide kill switch; newer app versions only. */
	minAppVersion?: string;
	entries: TemplateDirectoryEntry[];
}

export type TemplateDirectoryErrorCode = 'invalid_directory' | 'invalid_template' | 'unsupported_version';

export class TemplateDirectoryError extends Error {
	constructor(public code: TemplateDirectoryErrorCode, message?: string) {
		super(message || code);
		this.name = 'TemplateDirectoryError';
	}
}

/** Newest schema this build understands. */
export const TEMPLATE_DIRECTORY_SCHEMA_VERSION = 2;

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

function optionalString(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/**
 * Parse and validate a template directory document.
 * Structurally invalid entries are skipped so one bad entry cannot break the
 * whole directory; an invalid root or an unknown schema version throws.
 */
export function parseTemplateDirectoryDocument(raw: unknown): TemplateDirectoryDocument {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		throw new TemplateDirectoryError('invalid_directory');
	}
	const record = raw as Record<string, unknown>;
	if (typeof record.schemaVersion !== 'number' || !Array.isArray(record.templates)) {
		throw new TemplateDirectoryError('invalid_directory');
	}
	if (!Number.isInteger(record.schemaVersion) || record.schemaVersion < 1) {
		throw new TemplateDirectoryError('invalid_directory');
	}
	if (record.schemaVersion > TEMPLATE_DIRECTORY_SCHEMA_VERSION) {
		throw new TemplateDirectoryError('unsupported_version');
	}

	const seen = new Set<string>();
	const entries: TemplateDirectoryEntry[] = [];

	for (const item of record.templates) {
		if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
		const entry = item as Record<string, unknown>;
		const id = typeof entry.id === 'string' ? entry.id.trim() : '';
		const name = toLocalizedText(entry.name);
		const description = toLocalizedText(entry.description);
		// `provenance` is accepted as an alias for `source`.
		const source = toSource(entry.source ?? entry.provenance);
		const template = entry.template;

		if (!id || !name || !source || !template || typeof template !== 'object' || Array.isArray(template)) {
			continue;
		}
		if (seen.has(id)) continue;
		seen.add(id);

		entries.push({
			id,
			version: optionalString(entry.version),
			checksum: optionalString(entry.checksum),
			signature: optionalString(entry.signature),
			minAppVersion: optionalString(entry.minAppVersion),
			name,
			description: description || { en: '' },
			source,
			template: template as Partial<Template>,
		});
	}

	return {
		schemaVersion: record.schemaVersion,
		id: optionalString(record.id),
		version: optionalString(record.version),
		generatedAt: optionalString(record.generatedAt),
		minAppVersion: optionalString(record.minAppVersion),
		entries,
	};
}

/** Parse only the entries of a directory document. */
export function parseTemplateDirectory(raw: unknown): TemplateDirectoryEntry[] {
	return parseTemplateDirectoryDocument(raw).entries;
}

/** Key-order independent JSON used for checksums and signatures. */
export function canonicalJson(value: unknown): string {
	if (Array.isArray(value)) {
		return `[${value.map(item => canonicalJson(item)).join(',')}]`;
	}
	if (value && typeof value === 'object') {
		const record = value as Record<string, unknown>;
		const parts = Object.keys(record)
			.sort()
			.filter(key => record[key] !== undefined)
			.map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
		return `{${parts.join(',')}}`;
	}
	if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) {
		return JSON.stringify(value);
	}
	return 'null';
}

/**
 * The exact payload covered by `checksum` and `signature`: identity, version,
 * localized labels, source, and the template itself.
 */
export function canonicalEntryPayload(entry: TemplateDirectoryEntry): string {
	const payload: Record<string, unknown> = {
		id: entry.id,
		name: entry.name,
		description: entry.description,
		source: entry.source,
		template: entry.template,
	};
	if (entry.version) payload.version = entry.version;
	if (entry.minAppVersion) payload.minAppVersion = entry.minAppVersion;
	return canonicalJson(payload);
}

function subtleCrypto(): SubtleCrypto {
	const subtle = globalThis.crypto?.subtle;
	if (!subtle) {
		throw new Error('Web Crypto is not available');
	}
	return subtle;
}

function toHex(buffer: ArrayBuffer): string {
	return [...new Uint8Array(buffer)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function decodeBase64(value: string): Uint8Array {
	const normalized = value
		.replace(/-----BEGIN [^-]+-----/g, '')
		.replace(/-----END [^-]+-----/g, '')
		.replace(/\s+/g, '');
	const binary = atob(normalized);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) {
		bytes[index] = binary.charCodeAt(index);
	}
	return bytes;
}

/** SHA-256 of the canonical entry payload, as lowercase hex. */
export async function computeEntryChecksum(entry: TemplateDirectoryEntry): Promise<string> {
	const payload = new TextEncoder().encode(canonicalEntryPayload(entry));
	return toHex(await subtleCrypto().digest('SHA-256', payload));
}

async function importPublicKey(publicKey: string): Promise<CryptoKey> {
	const keyBytes = decodeBase64(publicKey);
	return subtleCrypto().importKey(
		'spki',
		keyBytes,
		{ name: 'ECDSA', namedCurve: 'P-256' },
		false,
		['verify']
	);
}

/** Verify an entry signature against a base64 or PEM encoded SPKI public key. */
export async function verifyEntrySignature(entry: TemplateDirectoryEntry, publicKey: string): Promise<boolean> {
	if (!entry.signature) return false;
	try {
		const key = await importPublicKey(publicKey);
		const signature = decodeBase64(entry.signature);
		const payload = new TextEncoder().encode(canonicalEntryPayload(entry));
		return await subtleCrypto().verify({ name: 'ECDSA', hash: 'SHA-256' }, key, signature, payload);
	} catch (error) {
		console.warn('Template directory signature verification failed:', error);
		return false;
	}
}

/** Compare dotted numeric versions; pre-release suffixes are ignored. */
export function compareVersions(left: string, right: string): number {
	const parse = (value: string) => value.split('-')[0].split('.').map(part => {
		const match = part.match(/^\d+/);
		return match ? Number(match[0]) : 0;
	});
	const a = parse(left);
	const b = parse(right);
	const length = Math.max(a.length, b.length);
	for (let index = 0; index < length; index++) {
		const diff = (a[index] ?? 0) - (b[index] ?? 0);
		if (diff !== 0) return diff > 0 ? 1 : -1;
	}
	return 0;
}

export type DirectorySignatureStatus = 'verified' | 'unsigned' | 'legacy';

export interface VerifyDirectoryOptions {
	/** Base64 or PEM encoded ECDSA P-256 public key. Empty means unsigned mode. */
	publicKey?: string;
	/** Running Web Clipper version, used for `minAppVersion` kill switches. */
	appVersion?: string;
}

export interface VerifiedDirectory {
	entries: TemplateDirectoryEntry[];
	/** Entries removed because of a bad checksum, bad signature, or version gate. */
	skipped: number;
	/** The whole directory requires a newer app version. */
	killed: boolean;
	signature: DirectorySignatureStatus;
}

/**
 * Verify checksums, optional signatures, and version gates.
 *
 * - Checksums are mandatory for schema v2 entries.
 * - Signatures are only checked when a public key is configured; without one
 *   the directory is reported as `unsigned` so the UI can warn.
 * - Entries above the running app version are skipped; a directory-wide
 *   `minAppVersion` kills the whole directory.
 */
export async function verifyTemplateDirectory(
	document: TemplateDirectoryDocument,
	options: VerifyDirectoryOptions = {}
): Promise<VerifiedDirectory> {
	const appVersion = options.appVersion;
	const publicKey = options.publicKey?.trim();

	if (document.minAppVersion && appVersion && compareVersions(appVersion, document.minAppVersion) < 0) {
		return { entries: [], skipped: document.entries.length, killed: true, signature: 'legacy' };
	}

	const entries: TemplateDirectoryEntry[] = [];
	let skipped = 0;
	let signed = 0;

	for (const entry of document.entries) {
		if (entry.minAppVersion && appVersion && compareVersions(appVersion, entry.minAppVersion) < 0) {
			skipped++;
			continue;
		}

		if (document.schemaVersion >= 2) {
			if (!entry.checksum) {
				skipped++;
				continue;
			}
			let checksum: string;
			try {
				checksum = await computeEntryChecksum(entry);
			} catch {
				skipped++;
				continue;
			}
			if (checksum !== entry.checksum.toLowerCase()) {
				skipped++;
				continue;
			}
		}

		if (publicKey) {
			// With a public key configured, unsigned entries cannot be trusted.
			if (!entry.signature) {
				skipped++;
				continue;
			}
			if (!(await verifyEntrySignature(entry, publicKey))) {
				skipped++;
				continue;
			}
			signed++;
		}

		entries.push(entry);
	}

	let signature: DirectorySignatureStatus = 'legacy';
	if (document.schemaVersion >= 2) {
		if (!publicKey) {
			signature = 'unsigned';
		} else {
			signature = entries.length > 0 && signed === entries.length ? 'verified' : 'unsigned';
		}
	}

	return { entries, skipped, killed: false, signature };
}
