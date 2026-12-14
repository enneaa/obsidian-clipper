import { afterEach, describe, expect, test, vi } from 'vitest';
import { TickTickClient } from './ticktick-client';

function response(status: number, body?: unknown): Response {
	return {
		ok: status >= 200 && status < 300,
		status,
		text: async () => body === undefined ? '' : JSON.stringify(body),
	} as Response;
}

function createClient(overrides: Partial<ConstructorParameters<typeof TickTickClient>[0]> = {}) {
	return new TickTickClient({
		region: 'global',
		token: 'test-token',
		projectId: 'project-1',
		tags: ['clipper'],
		priority: 3,
		...overrides,
	});
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('TickTickClient', () => {
	test('loads projects from the international API', async () => {
		const fetchMock = vi.fn().mockResolvedValue(response(200, [
			{ id: 'project-1', name: 'Inbox', closed: false },
		]));
		vi.stubGlobal('fetch', fetchMock);

		const projects = await createClient().listProjects();

		expect(projects).toEqual([{ id: 'project-1', name: 'Inbox', closed: false }]);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://api.ticktick.com/open/v1/project?offset=0&limit=200');
		expect(init.headers.Authorization).toBe('Bearer test-token');
	});

	test('uses the dida365 API for the China region', async () => {
		const fetchMock = vi.fn().mockResolvedValue(response(200, []));
		vi.stubGlobal('fetch', fetchMock);

		await createClient({ region: 'china' }).listProjects();

		expect(fetchMock.mock.calls[0][0]).toBe('https://api.dida365.com/open/v1/project?offset=0&limit=200');
	});

	test('creates a task with the configured project, tags and priority', async () => {
		const fetchMock = vi.fn()
			.mockResolvedValueOnce(response(200, [{ id: 'project-1', name: 'Inbox' }]))
			.mockResolvedValueOnce(response(200, { id: 'task-1' }));
		vi.stubGlobal('fetch', fetchMock);

		const content = '---\ntitle: Example\n---\n\nBody';
		await createClient().createTask({ title: 'Example', content });

		expect(fetchMock).toHaveBeenCalledTimes(2);
		const [url, init] = fetchMock.mock.calls[1];
		expect(url).toBe('https://api.ticktick.com/open/v1/task');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body)).toEqual({
			title: 'Example',
			content,
			projectId: 'project-1',
			tags: ['clipper'],
			priority: 3,
		});
	});

	test('does not send empty tags', async () => {
		const fetchMock = vi.fn()
			.mockResolvedValueOnce(response(200, [{ id: 'project-1', name: 'Inbox' }]))
			.mockResolvedValueOnce(response(200, {}));
		vi.stubGlobal('fetch', fetchMock);

		await createClient({ tags: [], priority: 0 }).createTask({ title: 'Example', content: 'Body' });

		const body = JSON.parse(fetchMock.mock.calls[1][1].body);
		expect(body).not.toHaveProperty('tags');
		expect(body.priority).toBe(0);
	});

	test('reports invalid tokens', async () => {
		const fetchMock = vi.fn().mockResolvedValue(response(401));
		vi.stubGlobal('fetch', fetchMock);

		await expect(createClient().listProjects()).rejects.toThrow('cloudTickTickErrorAuth');
	});

	test('reports rate limits', async () => {
		const fetchMock = vi.fn().mockResolvedValue(response(429));
		vi.stubGlobal('fetch', fetchMock);

		await expect(createClient().listProjects()).rejects.toThrow('cloudTickTickErrorRateLimit');
	});

	test('reports server errors without retrying POST /task', async () => {
		const fetchMock = vi.fn()
			.mockResolvedValueOnce(response(200, [{ id: 'project-1', name: 'Inbox' }]))
			.mockResolvedValueOnce(response(503));
		vi.stubGlobal('fetch', fetchMock);

		await expect(createClient().createTask({ title: 'Example', content: 'Body' }))
			.rejects.toThrow('cloudTickTickErrorServer');
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	test('refuses to create a task in a missing or closed project', async () => {
		const missingMock = vi.fn().mockResolvedValue(response(200, [{ id: 'other', name: 'Other' }]));
		vi.stubGlobal('fetch', missingMock);

		await expect(createClient().createTask({ title: 'Example', content: 'Body' }))
			.rejects.toThrow('cloudTickTickErrorProjectNotFound');
		expect(missingMock).toHaveBeenCalledTimes(1);

		const closedMock = vi.fn().mockResolvedValue(response(200, [{ id: 'project-1', name: 'Inbox', closed: true }]));
		vi.stubGlobal('fetch', closedMock);

		await expect(createClient().createTask({ title: 'Example', content: 'Body' }))
			.rejects.toThrow('cloudTickTickErrorProjectClosed');
	});

	test('ping uses GET /project', async () => {
		const fetchMock = vi.fn().mockResolvedValue(response(200, []));
		vi.stubGlobal('fetch', fetchMock);

		await createClient().ping();

		expect(fetchMock.mock.calls[0][0]).toContain('/project?offset=0&limit=200');
		expect(fetchMock.mock.calls[0][1].method).toBeUndefined();
	});
});
