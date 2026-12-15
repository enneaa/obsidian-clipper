import { afterEach, describe, expect, test, vi } from 'vitest';
import { WebdavClient } from './webdav-client';

function response(status: number): Response {
	return {
		ok: status >= 200 && status < 300,
		status,
		statusText: '',
		text: async () => '',
	} as Response;
}

function client() {
	return new WebdavClient({ url: 'https://dav.example.com/remote', username: 'user', password: 'secret' });
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('WebdavClient collections', () => {
	test('creates missing collections and retries the upload', async () => {
		const fetchMock = vi.fn()
			.mockResolvedValueOnce(response(404)) // PUT into a missing folder
			.mockResolvedValueOnce(response(201)) // MKCOL notes
			.mockResolvedValueOnce(response(201)) // MKCOL notes/Clippings
			.mockResolvedValueOnce(response(201)); // PUT retry
		vi.stubGlobal('fetch', fetchMock);

		await client().upload('notes/Clippings/Example.md', 'body', 'create');

		expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
			'https://dav.example.com/remote/notes/Clippings/Example.md',
			'https://dav.example.com/remote/notes',
			'https://dav.example.com/remote/notes/Clippings',
			'https://dav.example.com/remote/notes/Clippings/Example.md',
		]);
		const mkcolCalls = fetchMock.mock.calls.filter(call => call[1]?.method === 'MKCOL');
		expect(mkcolCalls).toHaveLength(2);
	});

	test('reports an auth error for 401', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(401)));

		await expect(client().upload('notes/Example.md', 'body', 'create')).rejects.toThrow('cloudErrorAuth');
	});

	test('reports a path error when collections cannot be created', async () => {
		const fetchMock = vi.fn()
			.mockResolvedValueOnce(response(409)) // PUT: missing collection
			.mockResolvedValueOnce(response(405)) // MKCOL notes not supported
			.mockResolvedValueOnce(response(405)) // MKCOL notes/Clippings not supported
			.mockResolvedValueOnce(response(409)); // PUT retry still conflicts
		vi.stubGlobal('fetch', fetchMock);

		await expect(client().upload('notes/Clippings/Example.md', 'body', 'create')).rejects.toThrow('cloudErrorPath');
	});
});

describe('WebdavClient credentials', () => {
	test('never sends ambient credentials', async () => {
		const fetchMock = vi.fn().mockResolvedValue(response(201));
		vi.stubGlobal('fetch', fetchMock);

		await client().upload('notes/Example.md', 'body', 'create');

		expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'omit' });
	});
});
