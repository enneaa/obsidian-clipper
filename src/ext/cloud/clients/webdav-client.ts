/**
 * WebDAV Client
 * Basic WebDAV operations using PROPFIND and PUT
 */

import { RemoteClient, UploadMode, WebdavConfig } from '../types';
import { cloudFetch } from './fetch';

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

	/**
	 * Map an HTTP failure to a translation key where we can say something more
	 * useful than the raw status.
	 */
	private static toError(status: number, statusText: string): Error {
		if (status === 401 || status === 403) return new Error('cloudErrorAuth');
		if (status === 404 || status === 409) return new Error('cloudErrorPath');
		return new Error(`WebDAV error: ${status} ${statusText}`);
	}

	/**
	 * Create the collections leading up to `path` so a fresh target works
	 * without preparing folders by hand. Servers that reject MKCOL (405) are
	 * left alone and the retry reports the real result.
	 */
	private async ensureCollections(path: string): Promise<void> {
		const segments = path.split('/').filter(Boolean);
		segments.pop();

		let current = '';
		for (const segment of segments) {
			current = current ? `${current}/${segment}` : segment;
			const response = await cloudFetch(`${this.baseUrl}/${current}`, {
				method: 'MKCOL',
				headers: { 'Authorization': this.getAuthHeader() }
			});

			if (response.status === 401 || response.status === 403) {
				throw WebdavClient.toError(response.status, response.statusText);
			}
			// 201 created, 405 already exists / MKCOL unsupported.
		}
	}

	/**
	 * PUT with one retry: a 404/409 usually means the parent collection does
	 * not exist yet, so create it and try again.
	 */
	private async put(path: string, content: string): Promise<void> {
		const send = () => cloudFetch(`${this.baseUrl}/${path}`, {
			method: 'PUT',
			headers: {
				'Authorization': this.getAuthHeader(),
				'Content-Type': 'text/markdown'
			},
			body: content
		});

		let response = await send();

		if (response.status === 404 || response.status === 409) {
			await this.ensureCollections(path);
			response = await send();
		}

		if (!response.ok) {
			throw WebdavClient.toError(response.status, response.statusText);
		}
	}

	async upload(path: string, content: string, mode: UploadMode): Promise<void> {
		const fullPath = path.replace(/^\//, '');

		if (mode === 'create') {
			await this.put(fullPath, content);
			return;
		}

		// For append/prepend/overwrite, we need to get existing content
		try {
			const existingUrl = `${this.baseUrl}/${fullPath}`;
			const response = await cloudFetch(existingUrl, {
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

				await this.put(fullPath, finalContent);
			} else if (response.status === 404) {
				// File doesn't exist, create new
				await this.put(fullPath, content);
			} else {
				throw new Error(`WebDAV GET error: ${response.status}`);
			}
		} catch (error) {
			// If we can't get existing content, just create new file
			await this.put(fullPath, content);
		}
	}

	async ping(): Promise<void> {
		// Test by doing PROPFIND on root
		const response = await cloudFetch(this.baseUrl, {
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