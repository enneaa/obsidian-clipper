// @vitest-environment jsdom
import { webcrypto } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
	canonicalEntryPayload,
	compareVersions,
	computeEntryChecksum,
	parseTemplateDirectory,
	parseTemplateDirectoryDocument,
	TemplateDirectoryDocument,
	TemplateDirectoryEntry,
	TemplateDirectoryError,
	verifyTemplateDirectory,
} from './template-directory-schema';

beforeAll(() => {
	vi.stubGlobal('crypto', webcrypto);
});

afterAll(() => {
	vi.unstubAllGlobals();
});

const base64 = (buffer: ArrayBuffer): string => Buffer.from(new Uint8Array(buffer)).toString('base64');

function rawEntry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 'recipe',
		version: '1.0.0',
		source: { name: 'Test directory', url: 'https://example.com/templates' },
		name: { en: 'Recipe', zh_CN: '食谱' },
		description: { en: 'Turn a recipe page into a note.' },
		template: {
			behavior: 'create',
			noteNameFormat: '{{title}}',
			path: 'Clippings',
			noteContentFormat: '{{content}}',
			properties: [],
			triggers: [],
		},
		...overrides,
	};
}

function rawDocument(entries: Record<string, unknown>[], root: Record<string, unknown> = {}): Record<string, unknown> {
	return { schemaVersion: 2, templates: entries, ...root };
}

/** Fill in checksums for a schema v2 document, as a directory author would. */
async function withChecksums(document: Record<string, unknown>): Promise<Record<string, unknown>> {
	const parsed = parseTemplateDirectoryDocument(document);
	const checksums = new Map<string, string>();
	for (const entry of parsed.entries) {
		checksums.set(entry.id, await computeEntryChecksum(entry));
	}
	return {
		...document,
		templates: (document.templates as Record<string, unknown>[]).map(item => ({
			...item,
			checksum: checksums.get(String(item.id)),
		})),
	};
}

async function signingKeys(): Promise<{ privateKey: webcrypto.CryptoKey; publicKey: string }> {
	const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
	const spki = await webcrypto.subtle.exportKey('spki', pair.publicKey);
	return { privateKey: pair.privateKey, publicKey: base64(spki) };
}

async function signEntry(entry: TemplateDirectoryEntry, privateKey: webcrypto.CryptoKey): Promise<string> {
	const signature = await webcrypto.subtle.sign(
		{ name: 'ECDSA', hash: 'SHA-256' },
		privateKey,
		new TextEncoder().encode(canonicalEntryPayload(entry))
	);
	return base64(signature);
}

describe('template directory schema', () => {
	it('parses schema v1 documents for backwards compatibility', () => {
		const document = parseTemplateDirectoryDocument({
			schemaVersion: 1,
			templates: [
				{ id: 'article', name: 'Article', description: 'Article template', source: { name: 'Built-in' }, template: {} },
				{ id: 'article', name: 'Duplicate', source: { name: 'Built-in' }, template: {} },
				{ id: '', name: 'No id', source: { name: 'Built-in' }, template: {} },
			],
		});

		expect(document.schemaVersion).toBe(1);
		expect(document.entries.map(entry => entry.id)).toEqual(['article']);
		expect(parseTemplateDirectory({ schemaVersion: 1, templates: [] })).toEqual([]);
	});

	it('reads schema v2 metadata and accepts provenance as a source alias', () => {
		const document = parseTemplateDirectoryDocument(rawDocument(
			[rawEntry({ source: undefined, provenance: { name: 'Community', url: 'https://example.com' } })],
			{ id: 'community', version: '2026.1', minAppVersion: '2.0.0' }
		));

		expect(document.id).toBe('community');
		expect(document.version).toBe('2026.1');
		expect(document.minAppVersion).toBe('2.0.0');
		expect(document.entries[0].source.name).toBe('Community');
	});

	it('rejects malformed roots and future schema versions', () => {
		expect(() => parseTemplateDirectoryDocument(null)).toThrow(TemplateDirectoryError);
		expect(() => parseTemplateDirectoryDocument({ templates: [] })).toThrow(TemplateDirectoryError);
		expect(() => parseTemplateDirectoryDocument({ schemaVersion: 99, templates: [] })).toThrowError(
			expect.objectContaining({ code: 'unsupported_version' })
		);
	});

	it('builds a canonical payload that ignores key order', () => {
		const left = parseTemplateDirectory(rawDocument([rawEntry()]))[0];
		const right = parseTemplateDirectory(rawDocument([{
			template: rawEntry().template,
			description: { en: 'Turn a recipe page into a note.' },
			name: { zh_CN: '食谱', en: 'Recipe' },
			source: { url: 'https://example.com/templates', name: 'Test directory' },
			version: '1.0.0',
			id: 'recipe',
		}]))[0];

		expect(canonicalEntryPayload(left)).toBe(canonicalEntryPayload(right));
	});

	it('compares dotted versions numerically', () => {
		expect(compareVersions('2.0.0', '2.0.0')).toBe(0);
		expect(compareVersions('2.0.1', '2.0.0')).toBe(1);
		expect(compareVersions('2.0.0', '10.0.0')).toBe(-1);
		expect(compareVersions('2.0.0-beta.1', '2.0.0')).toBe(0);
	});
});

describe('template directory verification', () => {
	it('requires checksums for schema v2 entries', async () => {
		const document = parseTemplateDirectoryDocument(rawDocument([
			rawEntry(),
			rawEntry({ id: 'book' }),
		]));

		const result = await verifyTemplateDirectory(document, { appVersion: '2.0.0' });
		expect(result.entries).toEqual([]);
		expect(result.skipped).toBe(2);
		expect(result.signature).toBe('unsigned');

		const withChecksum = await withChecksums(rawDocument([rawEntry()]));
		const verified = await verifyTemplateDirectory(parseTemplateDirectoryDocument(withChecksum), { appVersion: '2.0.0' });
		expect(verified.entries.map(entry => entry.id)).toEqual(['recipe']);
		expect(verified.skipped).toBe(0);
	});

	it('skips entries whose checksum does not match', async () => {
		const document = await withChecksums(rawDocument([rawEntry()]));
		(document.templates as Record<string, unknown>[])[0].name = { en: 'Tampered' };

		const result = await verifyTemplateDirectory(parseTemplateDirectoryDocument(document), { appVersion: '2.0.0' });
		expect(result.entries).toEqual([]);
		expect(result.skipped).toBe(1);
	});

	it('verifies signatures when a public key is configured', async () => {
		const { privateKey, publicKey } = await signingKeys();
		const document = await withChecksums(rawDocument([rawEntry()]));
		const parsed = parseTemplateDirectoryDocument(document);
		const signature = await signEntry(parsed.entries[0], privateKey);
		(document.templates as Record<string, unknown>[])[0].signature = signature;

		const signed = parseTemplateDirectoryDocument(document);
		const verified = await verifyTemplateDirectory(signed, { appVersion: '2.0.0', publicKey });
		expect(verified.entries.map(entry => entry.id)).toEqual(['recipe']);
		expect(verified.signature).toBe('verified');

		(document.templates as Record<string, unknown>[])[0].signature = base64(new Uint8Array(64).buffer);
		const tampered = await verifyTemplateDirectory(parseTemplateDirectoryDocument(document), { appVersion: '2.0.0', publicKey });
		expect(tampered.entries).toEqual([]);
		expect(tampered.skipped).toBe(1);
	});

	it('skips unsigned entries once a public key is configured', async () => {
		const { publicKey } = await signingKeys();
		const document = await withChecksums(rawDocument([rawEntry()]));

		const result = await verifyTemplateDirectory(parseTemplateDirectoryDocument(document), { appVersion: '2.0.0', publicKey });
		expect(result.entries).toEqual([]);
		expect(result.skipped).toBe(1);
	});

	it('marks schema v1 directories as legacy and v2 without a key as unsigned', async () => {
		const legacy = await verifyTemplateDirectory(
			parseTemplateDirectoryDocument({ schemaVersion: 1, templates: [rawEntry()] }),
			{ appVersion: '2.0.0' }
		);
		expect(legacy.signature).toBe('legacy');
		expect(legacy.entries).toHaveLength(1);

		const v2 = await verifyTemplateDirectory(
			parseTemplateDirectoryDocument(await withChecksums(rawDocument([rawEntry()]))),
			{ appVersion: '2.0.0' }
		);
		expect(v2.signature).toBe('unsigned');
	});

	it('honours the minAppVersion kill switch per entry and per directory', async () => {
		const perEntry = await verifyTemplateDirectory(
			parseTemplateDirectoryDocument(await withChecksums(rawDocument([
				rawEntry({ minAppVersion: '9.0.0' }),
				rawEntry({ id: 'book' }),
			]))),
			{ appVersion: '2.0.0' }
		);
		expect(perEntry.entries.map(entry => entry.id)).toEqual(['book']);
		expect(perEntry.skipped).toBe(1);

		const directory = await verifyTemplateDirectory(
			parseTemplateDirectoryDocument(await withChecksums(rawDocument([rawEntry()], { minAppVersion: '9.0.0' }))),
			{ appVersion: '2.0.0' }
		);
		expect(directory.killed).toBe(true);
		expect(directory.entries).toEqual([]);
	});
});
