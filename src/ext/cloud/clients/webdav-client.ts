/**
 * WebDAV Client
 * Basic WebDAV operations using PROPFIND and PUT
 */

import { RemoteClient, RemoteConflictError, RemoteFileRevision, UploadMode, WebdavConfig } from '../types';

interface WebdavClientOptions {
	url: string;
	username: string;
	password: string;
}

export class WebdavClient implements RemoteClient {
	private baseUrl: string;
	private username: string;
	private password: string;

	constructor(options: WebdavClientOptions) {
		this.baseUrl = options.url.replace(/\/$/, '');
		this.username = options.username;
		this.password = options.password;
	}

	private getAuthHeader(): string {
		const credentials = btoa(`${this.username}:${this.password}`);
		return `Basic ${credentials}`;
	}

	private async request(method: string, path: string, body?: string, headers?: Record<string, string>): Promise<void> {
		const url = `${this.baseUrl}/${path.replace(/^\//, '')}`;
		const allHeaders = {
			'Authorization': this.getAuthHeader(),
			...headers
		};

		const response = await fetch(url, {
			method,
			headers: allHeaders,
			body
		});

		if (!response.ok) {
			throw new Error(`WebDAV error: ${response.status} ${response.statusText}`);
		}
	}

	async upload(path: string, content: string, mode: UploadMode): Promise<void> {
		const fullPath = path.replace(/^\//, '');

		if (mode === 'create') {
			await this.request('PUT', fullPath, content, { 'Content-Type': 'text/markdown' });
			return;
		}

		// For append/prepend/overwrite, we need to get existing content
		try {
			const existingUrl = `${this.baseUrl}/${fullPath}`;
			const response = await fetch(existingUrl, {
				method: 'GET',
				headers: { 'Authorization': this.getAuthHeader() }
			});

			if (response.ok) {
				const existingContent = await response.text();

				let finalContent = content;
				if (mode === 'append') {
					finalContent = existingContent + '\n' + content;
				} else if (mode === 'prepend') {
					finalContent = content + '\n' + existingContent;
				}

				await this.request('PUT', fullPath, finalContent, { 'Content-Type': 'text/markdown' });
			} else if (response.status === 404) {
				// File doesn't exist, create new
				await this.request('PUT', fullPath, content, { 'Content-Type': 'text/markdown' });
			} else {
				throw new Error(`WebDAV GET error: ${response.status}`);
			}
		} catch (error) {
			// If we can't get existing content, just create new file
			await this.request('PUT', fullPath, content, { 'Content-Type': 'text/markdown' });
		}
	}

	async download(path: string): Promise<string | null> {
		const fullPath = path.replace(/^\//, '');
		const response = await fetch(`${this.baseUrl}/${fullPath}`, {
			method: 'GET',
			headers: { 'Authorization': this.getAuthHeader() }
		});

		if (response.status === 404) return null;
		if (!response.ok) {
			throw new Error(`WebDAV download error: ${response.status} ${response.statusText}`);
		}
		return response.text();
	}

	/**
	 * Create missing parent collections. MKCOL on an existing collection
	 * returns 405 on most servers; 301 is returned by a few proxies.
	 */
	async preparePath(path: string): Promise<void> {
		const segments = path.replace(/^\//, '').split('/').slice(0, -1);
		let current = '';
		for (const segment of segments) {
			current = current ? `${current}/${segment}` : segment;
			const response = await fetch(`${this.baseUrl}/${current}`, {
				method: 'MKCOL',
				headers: { 'Authorization': this.getAuthHeader() }
			});
			if (!response.ok && response.status !== 405 && response.status !== 301) {
				throw new Error(`WebDAV MKCOL error: ${response.status}`);
			}
		}
	}

	/** ETag of the current file, or null when it does not exist. */
	async getFileRevision(path: string): Promise<RemoteFileRevision | null> {
		const fullPath = path.replace(/^\//, '');
		const response = await fetch(`${this.baseUrl}/${fullPath}`, {
			method: 'HEAD',
			headers: { 'Authorization': this.getAuthHeader() }
		});

		if (response.status === 404) return null;
		if (!response.ok) {
			throw new Error(`WebDAV HEAD error: ${response.status} ${response.statusText}`);
		}

		const etag = response.headers.get('ETag') || '';
		const length = Number(response.headers.get('Content-Length'));
		return {
			token: etag,
			size: Number.isFinite(length) && length >= 0 ? length : -1,
		};
	}

	/**
	 * Write with an `If-Match` (or `If-None-Match: *` for a new file)
	 * precondition. A server that answers 412 refuses the stale write instead
	 * of overwriting, which is what configuration sync requires.
	 */
	async uploadIfUnchanged(path: string, content: string, expectedToken: string | null): Promise<void> {
		const fullPath = path.replace(/^\//, '');
		if (expectedToken !== null && !expectedToken) {
			// The server never reported an ETag, so no safe precondition exists.
			throw new RemoteConflictError('missing_etag');
		}

		const response = await fetch(`${this.baseUrl}/${fullPath}`, {
			method: 'PUT',
			headers: {
				'Authorization': this.getAuthHeader(),
				'Content-Type': 'application/json',
				...(expectedToken === null ? { 'If-None-Match': '*' } : { 'If-Match': expectedToken })
			},
			body: content
		});

		if (response.status === 412 || response.status === 409) {
			throw new RemoteConflictError(`remote_revision_mismatch:${response.status}`);
		}
		if (!response.ok) {
			throw new Error(`WebDAV PUT error: ${response.status} ${response.statusText}`);
		}
	}

	async ping(): Promise<void> {
		// Test by doing PROPFIND on root
		const response = await fetch(this.baseUrl, {
			method: 'PROPFIND',
			headers: {
				'Authorization': this.getAuthHeader(),
				'Content-Type': 'application/xml',
				'Depth': '0'
			},
			body: '<?xml version="1.0" encoding="utf-8"?><propfind xmlns="DAV:"><prop></prop></propfind>'
		});

		if (!response.ok && response.status !== 207) {
			throw new Error(`WebDAV connection error: ${response.status}`);
		}
	}
}