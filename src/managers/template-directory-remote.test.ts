// @vitest-environment jsdom
import { webcrypto } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import browser from '../utils/browser-polyfill';
import {
	computeEntryChecksum,
	parseTemplateDirectoryDocument,
	TemplateDirectoryEntry,
} from './template-directory-schema';
import {
	DIRECTORY_HOST_ALLOWLIST,
	DIRECTORY_INSTALLS_KEY,
	DIRECTORY_SETTINGS_KEY,
	getDirectoryInstallState,
	isAllowedDirectoryUrl,
	loadDirectory,
	loadDirectoryInstalls,
	loadDirectorySettings,
	recordDirectoryInstall,
	saveDirectorySettings,
} from './template-directory-remote';

beforeAll(() => {
	vi.stubGlobal('crypto', webcrypto);
});

afterAll(() => {
	vi.unstubAllGlobals();
});

let store: Record<string, unknown>;

function installStorage(): void {
	store = {};
	(browser.storage.local as unknown as { get: unknown }).get = async (key?: string | string[]) => {
		if (typeof key === 'string') return { [key]: store[key] };
		if (Array.isArray(key)) return Object.fromEntries(key.map(item => [item, store[item]]));
		return { ...store };
	};
	(browser.storage.local as unknown as { set: unknown }).set = async (items: Record<string, unknown>) => {
		Object.assign(store, items);
	};
}

beforeEach(() => {
	installStorage();
});

const bundled: TemplateDirectoryEntry[] = [
	{
		id: 'article',
		name: { en: 'Article' },
		description: { en: 'Bundled template' },
		source: { name: 'Built-in' },
		template: {},
	},
];

function remoteEntry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 'remote-recipe',
		version: '1.0.0',
		source: { name: 'Community', url: 'https://example.com' },
		name: { en: 'Recipe' },
		description: { en: 'Recipe template' },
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

async function remoteDocument(entries: Record<string, unknown>[] = [remoteEntry()], root: Record<string, unknown> = {}) {
	const document: Record<string, unknown> = { schemaVersion: 2, templates: entries, ...root };
	const parsed = parseTemplateDirectoryDocument(document);
	const checksums = new Map<string, string>();
	for (const entry of parsed.entries) checksums.set(entry.id, await computeEntryChecksum(entry));
	return {
		...document,
		templates: entries.map(item => ({ ...item, checksum: checksums.get(String(item.id)) })),
	};
}

function fakeResponse(body: unknown, options: { status?: number; etag?: string } = {}): Response {
	const status = options.status ?? 200;
	return {
		ok: status >= 200 && status < 300,
		status,
		headers: { get: (name: string) => (name.toLowerCase() === 'etag' ? options.etag ?? null : null) },
		json: async () => body,
	} as unknown as Response;
}

const settingsFor = (url: string, publicKey = '') => ({ url, publicKey });

describe('directory URL policy', () => {
	it('only allows HTTPS on allowlisted hosts', () => {
		expect(isAllowedDirectoryUrl('https://obsidian.md/directory.json')).toBe(true);
		expect(isAllowedDirectoryUrl('https://raw.githubusercontent.com/user/repo/main/directory.json')).toBe(true);
		expect(isAllowedDirectoryUrl('https://someone.github.io/directory.json')).toBe(true);
		expect(isAllowedDirectoryUrl('http://obsidian.md/directory.json')).toBe(false);
		expect(isAllowedDirectoryUrl('https://example.com/directory.json')).toBe(false);
		expect(isAllowedDirectoryUrl('not a url')).toBe(false);
		expect(DIRECTORY_HOST_ALLOWLIST).toContain('obsidian.md');
	});
});

describe('loading the directory', () => {
	it('makes no request when no URL is configured', async () => {
		const fetchImpl = vi.fn();

		const result = await loadDirectory({
			bundled,
			settings: settingsFor(''),
			appVersion: '2.0.0',
			fetchImpl: fetchImpl as unknown as typeof fetch,
		});

		expect(fetchImpl).not.toHaveBeenCalled();
		expect(result.origin).toBe('bundled');
		expect(result.status).toBe('bundled');
		expect(result.entries).toEqual(bundled);
	});

	it('rejects disallowed URLs without a request', async () => {
		for (const url of ['http://obsidian.md/directory.json', 'https://example.com/directory.json']) {
			const fetchImpl = vi.fn();
			const result = await loadDirectory({
				bundled,
				settings: settingsFor(url),
				appVersion: '2.0.0',
				fetchImpl: fetchImpl as unknown as typeof fetch,
			});

			expect(fetchImpl).not.toHaveBeenCalled();
			expect(result.origin).toBe('bundled');
			expect(result.status).toBe('invalid_url');
		}
	});

	it('loads a remote directory and caches it with its ETag', async () => {
		const document = await remoteDocument();
		const fetchImpl = vi.fn(async () => fakeResponse(document, { etag: '"v1"' }));

		const result = await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			now: () => 1234,
			fetchImpl: fetchImpl as unknown as typeof fetch,
		});

		expect(result.origin).toBe('remote');
		expect(result.status).toBe('remote');
		expect(result.entries.map(entry => entry.id)).toEqual(['remote-recipe']);
		expect(result.etag).toBe('"v1"');
		expect(result.fetchedAt).toBe(1234);
		expect(result.signature).toBe('unsigned');

		const cache = store.template_directory_cache as { etag: string; fetchedAt: number; url: string };
		expect(cache.url).toBe('https://obsidian.md/directory.json');
		expect(cache.etag).toBe('"v1"');
	});

	it('uses the cached copy when the server replies 304', async () => {
		const document = await remoteDocument();
		const firstFetch = vi.fn(async () => fakeResponse(document, { etag: '"v1"' }));
		await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			fetchImpl: firstFetch as unknown as typeof fetch,
		});

		let receivedHeaders: Record<string, string> | undefined;
		const secondFetch = vi.fn(async (_url: string, init?: RequestInit) => {
			receivedHeaders = init?.headers as Record<string, string>;
			return fakeResponse(null, { status: 304 });
		});
		const result = await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			fetchImpl: secondFetch as unknown as typeof fetch,
		});

		expect(receivedHeaders?.['If-None-Match']).toBe('"v1"');
		expect(result.origin).toBe('cache');
		expect(result.status).toBe('cache');
		expect(result.entries.map(entry => entry.id)).toEqual(['remote-recipe']);
	});

	it('falls back to the cached copy when offline', async () => {
		const document = await remoteDocument();
		await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			fetchImpl: (async () => fakeResponse(document, { etag: '"v1"' })) as unknown as typeof fetch,
		});

		const result = await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			fetchImpl: (async () => {
				throw new Error('offline');
			}) as unknown as typeof fetch,
		});

		expect(result.origin).toBe('cache');
		expect(result.status).toBe('offline');
		expect(result.entries.map(entry => entry.id)).toEqual(['remote-recipe']);
	});

	it('falls back to the bundled directory when offline without a cache', async () => {
		const result = await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			fetchImpl: (async () => {
				throw new Error('offline');
			}) as unknown as typeof fetch,
		});

		expect(result.origin).toBe('bundled');
		expect(result.status).toBe('offline');
		expect(result.entries).toEqual(bundled);
	});

	it('falls back to the bundled directory on HTTP errors', async () => {
		const result = await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			fetchImpl: (async () => fakeResponse(null, { status: 500 })) as unknown as typeof fetch,
		});

		expect(result.origin).toBe('bundled');
		expect(result.status).toBe('http_error');
	});

	it('kills directories that require a newer app version', async () => {
		const document = await remoteDocument([remoteEntry()], { minAppVersion: '9.0.0' });

		const result = await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			fetchImpl: (async () => fakeResponse(document)) as unknown as typeof fetch,
		});

		expect(result.origin).toBe('bundled');
		expect(result.status).toBe('killed');
		expect(result.entries).toEqual(bundled);
	});

	it('skips entries that fail verification and reports the count', async () => {
		const document = await remoteDocument([remoteEntry()]);
		(document.templates as Record<string, unknown>[])[0].checksum = 'deadbeef';

		const result = await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			fetchImpl: (async () => fakeResponse(document)) as unknown as typeof fetch,
		});

		expect(result.origin).toBe('remote');
		expect(result.entries).toEqual([]);
		expect(result.skipped).toBe(1);
	});

	it('falls back to the bundled directory for an invalid response', async () => {
		const result = await loadDirectory({
			bundled,
			settings: settingsFor('https://obsidian.md/directory.json'),
			appVersion: '2.0.0',
			fetchImpl: (async () => fakeResponse({ schemaVersion: 99, templates: [] })) as unknown as typeof fetch,
		});

		expect(result.origin).toBe('bundled');
		expect(result.status).toBe('invalid_response');
	});
});

describe('directory settings', () => {
	it('normalizes and persists the directory URL and public key', async () => {
		await saveDirectorySettings({ url: '  https://obsidian.md/directory.json  ', publicKey: '  abc  ' });

		expect(store[DIRECTORY_SETTINGS_KEY]).toEqual({
			url: 'https://obsidian.md/directory.json',
			publicKey: 'abc',
		});
		expect(await loadDirectorySettings()).toEqual({
			url: 'https://obsidian.md/directory.json',
			publicKey: 'abc',
		});
	});

	it('returns empty defaults for missing settings', async () => {
		expect(await loadDirectorySettings()).toEqual({ url: '', publicKey: '' });
	});
});

describe('directory install state', () => {
	const entry: TemplateDirectoryEntry = {
		id: 'remote-recipe',
		version: '1.1.0',
		checksum: 'abc',
		name: { en: 'Recipe' },
		description: { en: 'Recipe template' },
		source: { name: 'Community' },
		template: {},
	};

	it('persists installed entries in storage.local', async () => {
		await recordDirectoryInstall(entry, { id: 'template-1', name: 'Recipe' });

		const installs = await loadDirectoryInstalls();
		expect(installs['remote-recipe']).toMatchObject({
			version: '1.1.0',
			checksum: 'abc',
			templateId: 'template-1',
			name: 'Recipe',
		});
		expect(store[DIRECTORY_INSTALLS_KEY]).toBeDefined();
	});

	it('reports installed and update-available states', () => {
		const installs = {
			'remote-recipe': { version: '1.0.0', checksum: 'old', installedAt: 1, templateId: 'template-1', name: 'Recipe' },
		};

		expect(getDirectoryInstallState(entry, {})).toBe('not-installed');
		expect(getDirectoryInstallState(entry, installs)).toBe('update-available');

		const current = {
			'remote-recipe': { version: '1.1.0', checksum: 'abc', installedAt: 1, templateId: 'template-1', name: 'Recipe' },
		};
		expect(getDirectoryInstallState(entry, current)).toBe('installed');
	});

	it('treats entries installed without a version as update-available', () => {
		const legacyEntry: TemplateDirectoryEntry = { ...entry, version: '1.0.0', checksum: undefined };
		const installs = {
			'legacy-entry': { installedAt: 1, templateId: 'template-1', name: 'Legacy' },
		};

		expect(getDirectoryInstallState(legacyEntry, installs)).toBe('not-installed');
		expect(getDirectoryInstallState({ ...legacyEntry, id: 'legacy-entry' }, installs)).toBe('update-available');
	});
});
