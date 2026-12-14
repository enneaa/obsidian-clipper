/**
 * Remote template directory transport.
 *
 * A directory URL is optional. When it is empty only the bundled directory is
 * used and no network request is made. Remote directories must be HTTPS and
 * live on an allowlisted host; responses are cached in `storage.local` with
 * their ETag so refreshes are cheap and offline use falls back to the last
 * verified copy.
 */

import browser from '../utils/browser-polyfill';
import type { Template } from '../types/types';
import {
	DirectorySignatureStatus,
	TemplateDirectoryEntry,
	parseTemplateDirectoryDocument,
	verifyTemplateDirectory,
} from './template-directory-schema';

export const DIRECTORY_SETTINGS_KEY = 'template_directory_settings';
export const DIRECTORY_CACHE_KEY = 'template_directory_cache';
export const DIRECTORY_INSTALLS_KEY = 'template_directory_installs';

export const DIRECTORY_FETCH_TIMEOUT_MS = 10000;

/** Hosts (and their subdomains) that may serve a remote directory. */
export const DIRECTORY_HOST_ALLOWLIST = [
	'obsidian.md',
	'github.com',
	'github.io',
	'raw.githubusercontent.com',
	'cdn.jsdelivr.net',
	'gitlab.com',
	'gitlab.io',
];

export interface TemplateDirectorySettings {
	url: string;
	publicKey: string;
}

export const DEFAULT_DIRECTORY_SETTINGS: TemplateDirectorySettings = {
	url: '',
	publicKey: '',
};

export type DirectoryOrigin = 'bundled' | 'remote' | 'cache';

export type DirectoryStatus =
	| 'bundled'
	| 'remote'
	| 'cache'
	| 'offline'
	| 'http_error'
	| 'invalid_url'
	| 'invalid_response'
	| 'killed';

export interface DirectoryLoadResult {
	entries: TemplateDirectoryEntry[];
	origin: DirectoryOrigin;
	status: DirectoryStatus;
	signature: DirectorySignatureStatus;
	skipped: number;
	etag?: string;
	fetchedAt?: number;
}

export interface DirectoryLoadOptions {
	/** Entries of the directory bundled with the extension. */
	bundled: TemplateDirectoryEntry[];
	settings?: TemplateDirectorySettings;
	appVersion?: string;
	fetchImpl?: typeof fetch;
	timeoutMs?: number;
	now?: () => number;
}

export interface DirectoryCacheRecord {
	url: string;
	etag?: string;
	fetchedAt: number;
	document: unknown;
}

export interface DirectoryInstallRecord {
	version?: string;
	checksum?: string;
	installedAt: number;
	templateId: string;
	name: string;
}

export type DirectoryInstallState = 'not-installed' | 'installed' | 'update-available';

export type DirectoryInstalls = Record<string, DirectoryInstallRecord>;

async function readLocal<T>(key: string): Promise<T | undefined> {
	try {
		const result = await browser.storage.local.get(key);
		return result?.[key] as T | undefined;
	} catch (error) {
		console.warn(`Failed to read ${key} from storage:`, error);
		return undefined;
	}
}

async function writeLocal(key: string, value: unknown): Promise<void> {
	try {
		await browser.storage.local.set({ [key]: value });
	} catch (error) {
		console.warn(`Failed to write ${key} to storage:`, error);
	}
}

export function normalizeDirectorySettings(value: unknown): TemplateDirectorySettings {
	if (!value || typeof value !== 'object') return { ...DEFAULT_DIRECTORY_SETTINGS };
	const record = value as Record<string, unknown>;
	return {
		url: typeof record.url === 'string' ? record.url.trim() : '',
		publicKey: typeof record.publicKey === 'string' ? record.publicKey.trim() : '',
	};
}

export async function loadDirectorySettings(): Promise<TemplateDirectorySettings> {
	return normalizeDirectorySettings(await readLocal(DIRECTORY_SETTINGS_KEY));
}

export async function saveDirectorySettings(settings: TemplateDirectorySettings): Promise<void> {
	await writeLocal(DIRECTORY_SETTINGS_KEY, normalizeDirectorySettings(settings));
}

export async function loadDirectoryCache(): Promise<DirectoryCacheRecord | undefined> {
	const record = await readLocal<DirectoryCacheRecord>(DIRECTORY_CACHE_KEY);
	if (!record || typeof record.url !== 'string' || typeof record.fetchedAt !== 'number') return undefined;
	return record;
}

export async function saveDirectoryCache(record: DirectoryCacheRecord): Promise<void> {
	await writeLocal(DIRECTORY_CACHE_KEY, record);
}

export async function loadDirectoryInstalls(): Promise<DirectoryInstalls> {
	const record = await readLocal<DirectoryInstalls>(DIRECTORY_INSTALLS_KEY);
	if (!record || typeof record !== 'object' || Array.isArray(record)) return {};
	return record;
}

export async function recordDirectoryInstall(
	entry: TemplateDirectoryEntry,
	template: Pick<Template, 'id' | 'name'>
): Promise<void> {
	const installs = await loadDirectoryInstalls();
	installs[entry.id] = {
		version: entry.version,
		checksum: entry.checksum,
		installedAt: Date.now(),
		templateId: template.id,
		name: template.name,
	};
	await writeLocal(DIRECTORY_INSTALLS_KEY, installs);
}

/** Whether a directory entry is new, installed, or newer than the installed copy. */
export function getDirectoryInstallState(
	entry: TemplateDirectoryEntry,
	installs: DirectoryInstalls
): DirectoryInstallState {
	const record = installs[entry.id];
	if (!record) return 'not-installed';

	if (entry.version && record.version && entry.version !== record.version) return 'update-available';
	if (entry.version && !record.version) return 'update-available';
	if (!entry.version && entry.checksum && record.checksum && entry.checksum !== record.checksum) {
		return 'update-available';
	}
	return 'installed';
}

export function isAllowedDirectoryUrl(value: string): boolean {
	try {
		const url = new URL(value);
		if (url.protocol !== 'https:') return false;
		const host = url.hostname.toLowerCase();
		return DIRECTORY_HOST_ALLOWLIST.some(allowed => host === allowed || host.endsWith(`.${allowed}`));
	} catch {
		return false;
	}
}

function getAppVersion(): string {
	try {
		return browser.runtime.getManifest?.().version ?? '';
	} catch {
		return '';
	}
}

type FetchOutcome =
	| { kind: 'ok'; document: unknown; etag?: string }
	| { kind: 'not_modified' }
	| { kind: 'http_error'; status: number }
	| { kind: 'invalid_response' }
	| { kind: 'offline'; reason: string };

async function requestDirectory(
	url: string,
	etag: string | undefined,
	fetchImpl: typeof fetch,
	timeoutMs: number
): Promise<FetchOutcome> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	let response: Response;
	try {
		const headers: Record<string, string> = { Accept: 'application/json' };
		if (etag) headers['If-None-Match'] = etag;
		response = await fetchImpl(url, { headers, signal: controller.signal, cache: 'no-store' });
	} catch (error) {
		return { kind: 'offline', reason: error instanceof Error ? error.message : String(error) };
	} finally {
		clearTimeout(timer);
	}

	if (response.status === 304) return { kind: 'not_modified' };
	if (!response.ok) return { kind: 'http_error', status: response.status };

	try {
		return { kind: 'ok', document: await response.json(), etag: response.headers?.get('etag') ?? undefined };
	} catch {
		return { kind: 'invalid_response' };
	}
}

interface VerificationAttempt {
	result?: DirectoryLoadResult;
	killed?: boolean;
}

/**
 * Load the directory that should be shown in the UI.
 *
 * Order: network (ETag-aware) → cached copy → bundled directory. Entries that
 * fail checksum or signature verification are dropped, and a directory-wide
 * `minAppVersion` above the running app version falls back to the bundled
 * directory (kill switch).
 */
export async function loadDirectory(options: DirectoryLoadOptions): Promise<DirectoryLoadResult> {
	const now = options.now ?? (() => Date.now());
	const bundledResult = (status: DirectoryStatus): DirectoryLoadResult => ({
		entries: options.bundled,
		origin: 'bundled',
		status,
		signature: 'legacy',
		skipped: 0,
	});

	const settings = options.settings ?? await loadDirectorySettings();
	const url = settings.url.trim();
	if (!url) return bundledResult('bundled');
	if (!isAllowedDirectoryUrl(url)) return bundledResult('invalid_url');

	const appVersion = options.appVersion ?? getAppVersion();
	const cached = await loadDirectoryCache();
	const cachedRecord = cached && cached.url === url ? cached : undefined;
	const fetchImpl = options.fetchImpl ?? fetch;
	const timeoutMs = options.timeoutMs ?? DIRECTORY_FETCH_TIMEOUT_MS;

	const attempt = async (
		document: unknown,
		origin: DirectoryOrigin,
		status: DirectoryStatus,
		etag?: string,
		fetchedAt?: number
	): Promise<VerificationAttempt> => {
		try {
			const parsed = parseTemplateDirectoryDocument(document);
			const verified = await verifyTemplateDirectory(parsed, { publicKey: settings.publicKey, appVersion });
			if (verified.killed) return { killed: true };
			return {
				result: {
					entries: verified.entries,
					origin,
					status,
					signature: verified.signature,
					skipped: verified.skipped,
					etag,
					fetchedAt,
				},
			};
		} catch (error) {
			console.warn('Template directory could not be verified:', error);
			return {};
		}
	};

	const outcome = await requestDirectory(url, cachedRecord?.etag, fetchImpl, timeoutMs);

	if (outcome.kind === 'not_modified' && cachedRecord) {
		const cachedAttempt = await attempt(
			cachedRecord.document,
			'cache',
			'cache',
			cachedRecord.etag,
			cachedRecord.fetchedAt
		);
		if (cachedAttempt.killed) return bundledResult('killed');
		if (cachedAttempt.result) return cachedAttempt.result;
	}

	if (outcome.kind === 'ok') {
		const fetchedAt = now();
		await saveDirectoryCache({ url, etag: outcome.etag, fetchedAt, document: outcome.document });
		const fresh = await attempt(outcome.document, 'remote', 'remote', outcome.etag, fetchedAt);
		if (fresh.killed) return bundledResult('killed');
		if (fresh.result) return fresh.result;
	}

	if (cachedRecord) {
		const fallbackStatus: DirectoryStatus = outcome.kind === 'offline'
			? 'offline'
			: outcome.kind === 'http_error' ? 'http_error' : 'cache';
		const cachedAttempt = await attempt(
			cachedRecord.document,
			'cache',
			fallbackStatus,
			cachedRecord.etag,
			cachedRecord.fetchedAt
		);
		if (cachedAttempt.killed) return bundledResult('killed');
		if (cachedAttempt.result) return cachedAttempt.result;
	}

	const failureStatus: DirectoryStatus = outcome.kind === 'offline'
		? 'offline'
		: outcome.kind === 'http_error' ? 'http_error' : 'invalid_response';
	return bundledResult(failureStatus);
}
