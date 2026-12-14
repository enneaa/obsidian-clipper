/**
 * Protocol-level tests for conditional writes. These assert the actual
 * preconditions sent to each backend and that a refused precondition surfaces
 * as RemoteConflictError instead of an overwrite.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoteConflictError } from '../types';
import { GitRepoClient } from './git-repo-client';
import { S3Client } from './s3-client';
import { WebdavClient } from './webdav-client';

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' },
	});
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('WebDAV conditional writes', () => {
	const client = new WebdavClient({ url: 'https://dav.example.com', username: 'u', password: 'p' });

	it('reads the ETag with HEAD and returns null when missing', async () => {
		const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
			new Response('', { status: 200, headers: { ETag: '"etag-1"', 'Content-Length': '42' } })
		);
		await expect(client.getFileRevision('a.json')).resolves.toEqual({ token: '"etag-1"', size: 42 });
		expect(fetchMock.mock.calls[0][1]?.method).toBe('HEAD');

		vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 404 }));
		await expect(client.getFileRevision('a.json')).resolves.toBeNull();
	});

	it('sends If-Match with the recorded ETag', async () => {
		const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 200 }));
		await client.uploadIfUnchanged('a.json', 'body', '"etag-1"');

		const init = fetchMock.mock.calls[0][1]!;
		expect(init.method).toBe('PUT');
		expect((init.headers as Record<string, string>)['If-Match']).toBe('"etag-1"');
	});

	it('requires the file to be absent on a first write', async () => {
		const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 201 }));
		await client.uploadIfUnchanged('a.json', 'body', null);

		const headers = fetchMock.mock.calls[0][1]!.headers as Record<string, string>;
		expect(headers['If-None-Match']).toBe('*');
		expect(headers['If-Match']).toBeUndefined();
	});

	it('fails closed when the server refuses the precondition', async () => {
		vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 412 }));
		await expect(client.uploadIfUnchanged('a.json', 'body', '"etag-1"'))
			.rejects.toBeInstanceOf(RemoteConflictError);
	});

	it('refuses to write when no ETag was ever reported', async () => {
		await expect(client.uploadIfUnchanged('a.json', 'body', ''))
			.rejects.toBeInstanceOf(RemoteConflictError);
	});
});

describe('S3 conditional writes', () => {
	const client = new S3Client({
		endpoint: 'https://s3.example.com',
		bucket: 'bucket',
		region: 'us-east-1',
		accessKey: 'key',
		secretKey: 'secret',
		pathStyle: true,
	});

	it('sends If-Match on a conditional PUT', async () => {
		const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 200 }));
		await client.uploadIfUnchanged('a.json', 'body', '"etag-1"');

		const headers = fetchMock.mock.calls[0][1]!.headers as Record<string, string>;
		expect(headers['If-Match']).toBe('"etag-1"');
	});

	it('maps a 412 response to a conflict', async () => {
		vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
			new Response('<Error><Code>PreconditionFailed</Code></Error>', { status: 412 })
		);
		await expect(client.uploadIfUnchanged('a.json', 'body', '"etag-1"'))
			.rejects.toBeInstanceOf(RemoteConflictError);
	});
});

describe('Git conditional writes', () => {
	const client = new GitRepoClient({
		provider: 'github',
		token: 'token',
		owner: 'owner',
		repo: 'repo',
		branch: 'main',
	});

	it('returns the blob SHA for an existing file', async () => {
		vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse({ sha: 'sha-1', size: 12 }));
		await expect(client.getFileRevision('.obsidian/sync.json')).resolves.toEqual({ token: 'sha-1', size: 12 });
	});

	it('returns null when the file does not exist', async () => {
		vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 404 }));
		await expect(client.getFileRevision('.obsidian/sync.json')).resolves.toBeNull();
	});

	it('refuses to commit when the remote SHA moved', async () => {
		const fetchMock = vi.spyOn(globalThis, 'fetch')
			.mockResolvedValueOnce(jsonResponse({ sha: 'sha-2', size: 12 }));

		await expect(client.uploadIfUnchanged('.obsidian/sync.json', 'body', 'sha-1'))
			.rejects.toBeInstanceOf(RemoteConflictError);
		// Only the revision read happened; no commit was attempted.
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(fetchMock.mock.calls[0][1]?.method).toBe('GET');
	});

	it('commits with the previous SHA when the revision still matches', async () => {
		const fetchMock = vi.spyOn(globalThis, 'fetch')
			.mockResolvedValueOnce(jsonResponse({ sha: 'sha-1', size: 12 }))
			.mockResolvedValueOnce(jsonResponse({ content: { sha: 'sha-2' } }));

		await client.uploadIfUnchanged('.obsidian/sync.json', 'body', 'sha-1');

		const commit = fetchMock.mock.calls[1][1]!;
		expect(commit.method).toBe('PUT');
		expect(JSON.parse(String(commit.body)).sha).toBe('sha-1');
	});

	it('maps a 409 commit rejection to a conflict', async () => {
		vi.spyOn(globalThis, 'fetch')
			.mockResolvedValueOnce(jsonResponse({ sha: 'sha-1', size: 12 }))
			.mockResolvedValueOnce(jsonResponse({ message: 'sha does not match' }, 409));

		await expect(client.uploadIfUnchanged('.obsidian/sync.json', 'body', null))
			.rejects.toBeInstanceOf(RemoteConflictError);
	});
});
