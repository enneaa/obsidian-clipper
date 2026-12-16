import { afterEach, describe, expect, test, vi } from 'vitest';
import browser from '../../utils/browser-polyfill';
import { executeRemoteUpload } from './upload';

type Store = Record<string, unknown>;

function storageArea(store: Store) {
	return {
		get: vi.fn(async (keys: string | string[]) => {
			const list = Array.isArray(keys) ? keys : [keys];
			return Object.fromEntries(list.map(key => [key, store[key]]));
		}),
		set: vi.fn(async (items: Store) => {
			Object.assign(store, items);
		}),
		remove: vi.fn(async (keys: string | string[]) => {
			const list = Array.isArray(keys) ? keys : [keys];
			for (const key of list) delete store[key];
		}),
	};
}

function stubBrowser(sync: Store, local: Store) {
	Object.assign(browser.storage.sync, storageArea(sync));
	Object.assign(browser.storage.local, storageArea(local));
}

function response(status: number, body?: unknown): Response {
	return {
		ok: status >= 200 && status < 300,
		status,
		statusText: '',
		text: async () => body === undefined ? '' : JSON.stringify(body),
	} as Response;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('executeRemoteUpload dispatch', () => {
	test('keeps file targets on the upload path', async () => {
		stubBrowser({
			active_webdav_id: 'wd-1',
			webdavs: [{
				type: 'webdav',
				id: 'wd-1',
				name: 'WebDAV',
				url: 'https://dav.example.com',
				username: 'user',
				defaultPath: 'notes',
			}],
		}, {
			"webdav_wd-1": 'password',
		});

		const fetchMock = vi.fn().mockResolvedValue(response(200));
		vi.stubGlobal('fetch', fetchMock);

		const content = '---\ntitle: Example\n---\n\nBody';
		const result = await executeRemoteUpload({
			title: 'Example',
			content,
			template: { behavior: 'create', path: '' },
		});

		expect(result.success).toBe(true);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toContain('https://dav.example.com/notes/');
		expect(url).toContain('.md');
		expect(init.method).toBe('PUT');
		expect(init.body).toBe(content);
	});

	test('uses the explicit target id instead of the active target', async () => {
		stubBrowser({
			active_webdav_id: 'wd-active',
			webdavs: [{
				type: 'webdav',
				id: 'wd-active',
				name: 'Active',
				url: 'https://active.example.com',
				username: 'user',
			}, {
				type: 'webdav',
				id: 'wd-other',
				name: 'Other',
				url: 'https://other.example.com',
				username: 'user',
			}],
		}, {
			"webdav_wd-active": 'active-password',
			"webdav_wd-other": 'other-password',
		});

		const fetchMock = vi.fn().mockResolvedValue(response(200));
		vi.stubGlobal('fetch', fetchMock);

		const result = await executeRemoteUpload({
			title: 'Example',
			content: 'Body',
			template: { behavior: 'create', path: '' },
			targetId: 'wd-other',
		});

		expect(result.success).toBe(true);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toContain('https://other.example.com/');
		expect(init.headers.Authorization).toBe(`Basic ${btoa('user:other-password')}`);
	});

	test('reports a missing target when the explicit id no longer exists', async () => {
		stubBrowser({
			active_webdav_id: 'wd-1',
			webdavs: [{
				type: 'webdav',
				id: 'wd-1',
				name: 'WebDAV',
				url: 'https://dav.example.com',
				username: 'user',
			}],
		}, {
			"webdav_wd-1": 'password',
		});

		const fetchMock = vi.fn().mockResolvedValue(response(200));
		vi.stubGlobal('fetch', fetchMock);

		const result = await executeRemoteUpload({
			title: 'Example',
			content: 'Body',
			template: { behavior: 'create', path: '' },
			targetId: 'deleted-target',
		});

		expect(result.success).toBe(false);
		expect(result.error).toBe('cloudTargetNotFound');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	test('routes task targets to createTask without uploading a file', async () => {
		stubBrowser({
			active_ticktick_id: 'tt-1',
			ticktick_targets: [{
				type: 'ticktick',
				id: 'tt-1',
				name: 'TickTick',
				region: 'global',
				projectId: 'project-1',
				tags: ['clipper'],
				priority: 5,
			}],
		}, {
			"ticktick_tt-1": 'token',
		});

		const fetchMock = vi.fn()
			.mockResolvedValueOnce(response(200, [{ id: 'project-1', name: 'Inbox' }]))
			.mockResolvedValueOnce(response(200, { id: 'task-1' }));
		vi.stubGlobal('fetch', fetchMock);

		const content = '---\ntitle: Example\n---\n\nBody';
		const result = await executeRemoteUpload({
			title: 'Example',
			content,
			// Task targets ignore append/prepend/overwrite and always create.
			template: { behavior: 'overwrite', path: 'ignored' },
		});

		expect(result.success).toBe(true);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(fetchMock.mock.calls[0][0]).toContain('/project');
		expect(fetchMock.mock.calls[1][0]).toBe('https://api.ticktick.com/open/v1/task');
		expect(fetchMock.mock.calls[1][1].method).toBe('POST');
		expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
			title: 'Example',
			content,
			projectId: 'project-1',
			tags: ['clipper'],
			priority: 5,
		});
	});

	test('surfaces TickTick errors without an upload fallback', async () => {
		stubBrowser({
			active_ticktick_id: 'tt-1',
			ticktick_targets: [{
				type: 'ticktick',
				id: 'tt-1',
				name: 'TickTick',
				region: 'global',
				projectId: 'project-1',
			}],
		}, {
			"ticktick_tt-1": 'bad-token',
		});

		const fetchMock = vi.fn().mockResolvedValue(response(401));
		vi.stubGlobal('fetch', fetchMock);

		const result = await executeRemoteUpload({
			title: 'Example',
			content: 'Body',
			template: { behavior: 'create', path: '' },
		});

		expect(result.success).toBe(false);
		expect(result.error).toBe('cloudTickTickErrorAuth');
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	test('maps a failed request to a connection error', async () => {
		stubBrowser({
			active_webdav_id: 'wd-1',
			webdavs: [{
				type: 'webdav',
				id: 'wd-1',
				name: 'WebDAV',
				url: 'https://dav.example.com',
				username: 'user',
			}],
		}, {
			"webdav_wd-1": 'password',
		});

		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

		const result = await executeRemoteUpload({
			title: 'Example',
			content: 'Body',
			template: { behavior: 'create', path: '' },
		});

		expect(result.success).toBe(false);
		expect(result.error).toBe('cloudErrorNetwork');
	});

	test('maps a rejected WebDAV login to an auth error', async () => {
		stubBrowser({
			active_webdav_id: 'wd-1',
			webdavs: [{
				type: 'webdav',
				id: 'wd-1',
				name: 'WebDAV',
				url: 'https://dav.example.com',
				username: 'user',
			}],
		}, {
			"webdav_wd-1": 'wrong',
		});

		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(401)));

		const result = await executeRemoteUpload({
			title: 'Example',
			content: 'Body',
			template: { behavior: 'create', path: '' },
		});

		expect(result.success).toBe(false);
		expect(result.error).toBe('cloudErrorAuth');
	});
});
