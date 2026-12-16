// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';

interface FakeTarget {
	id: string;
	name: string;
}

interface FakeAdapter {
	typeLabel: string;
	list: () => Promise<FakeTarget[]>;
}

function fakeAdapter(typeLabel: string, targets: FakeTarget[]): FakeAdapter {
	return {
		typeLabel,
		list: async () => targets,
	};
}

async function loadPlugin(adapters: FakeAdapter[], upload = vi.fn().mockResolvedValue({ success: true })) {
	vi.doMock('./upload', () => ({
		ALL_TARGETS: adapters,
		executeRemoteUpload: upload,
	}));
	const plugin = await import('./register-popup');
	return { plugin, upload };
}

function openMenu(): HTMLElement {
	const dropdown = document.getElementById('more-dropdown') as HTMLElement;
	dropdown.classList.add('show');
	return dropdown;
}

function menuLabels(): string[] {
	return Array.from(document.querySelectorAll('.cloud-secondary-action .menu-item-title'))
		.map(element => element.textContent || '');
}

function menuTargetIds(): string[] {
	return Array.from(document.querySelectorAll('.cloud-secondary-action'))
		.map(element => (element as HTMLElement).dataset.cloudTargetId || '');
}

beforeEach(() => {
	vi.resetModules();
	document.body.innerHTML = `
		<div id="more-dropdown"><div class="secondary-actions"></div></div>
		<textarea id="note-content-field">Body</textarea>
		<textarea id="note-name-field">Title</textarea>
		<input id="path-name-field" value="">
		<button id="clip-btn">Clip</button>`;
});

afterEach(() => {
	document.body.replaceChildren();
	vi.doUnmock('./upload');
	vi.restoreAllMocks();
	vi.useRealTimers();
});

it('lists every configured target in settings order when the menu opens', async () => {
	const { plugin } = await loadPlugin([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Alpha' }, { id: 'wd-2', name: 'Beta' }]),
		fakeAdapter('S3', [{ id: 's3-1', name: 'Gamma' }]),
	]);

	await plugin.initCloudPopupPlugin();
	openMenu();

	await vi.waitFor(() => {
		expect(menuLabels()).toEqual(['Alpha', 'Beta', 'Gamma']);
	});
	expect(menuTargetIds()).toEqual(['wd-1', 'wd-2', 's3-1']);
	// No generic "Save to cloud" entry on top of the concrete targets.
	expect(document.querySelectorAll('#more-dropdown .menu-item').length).toBe(3);
});

it('adds the target type when two targets share a name', async () => {
	const { plugin } = await loadPlugin([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Notes' }]),
		fakeAdapter('S3', [{ id: 's3-1', name: 'Notes' }]),
	]);

	await plugin.refreshCloudMenuItems();

	expect(menuLabels()).toEqual(['Notes (WebDAV)', 'Notes (S3)']);
});

it('adds nothing when no target is configured', async () => {
	const { plugin } = await loadPlugin([
		fakeAdapter('WebDAV', []),
		fakeAdapter('S3', []),
	]);

	await plugin.refreshCloudMenuItems();

	expect(document.querySelectorAll('.cloud-secondary-action').length).toBe(0);
});

it('rebuilds the list each time the menu opens', async () => {
	const targets = [{ id: 'wd-1', name: 'Alpha' }];
	const { plugin } = await loadPlugin([fakeAdapter('WebDAV', targets)]);

	await plugin.initCloudPopupPlugin();
	const dropdown = openMenu();
	await vi.waitFor(() => {
		expect(menuLabels()).toEqual(['Alpha']);
	});

	// A target added in settings shows up on the next open without reloading.
	targets.push({ id: 'wd-2', name: 'Beta' });
	dropdown.classList.remove('show');
	dropdown.classList.add('show');

	await vi.waitFor(() => {
		expect(menuLabels()).toEqual(['Alpha', 'Beta']);
	});
});

it('saves to the clicked target', async () => {
	vi.useFakeTimers();
	const { plugin, upload } = await loadPlugin([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Alpha' }, { id: 'wd-2', name: 'Beta' }]),
	]);

	await plugin.refreshCloudMenuItems();
	const dropdown = openMenu();
	const items = document.querySelectorAll('.cloud-secondary-action');
	(items[1] as HTMLElement).click();

	await vi.advanceTimersByTimeAsync(0);

	expect(upload).toHaveBeenCalledTimes(1);
	expect(upload.mock.calls[0][0]).toMatchObject({
		targetId: 'wd-2',
		title: 'Title',
		content: expect.stringContaining('Body'),
	});
	expect(dropdown.classList.contains('show')).toBe(false);
});

it('ignores a second save to the same target while the first is in flight', async () => {
	vi.useFakeTimers();
	const pending: Array<(value: { success: boolean }) => void> = [];
	const upload = vi.fn().mockImplementation(() => new Promise(resolve => pending.push(resolve)));
	const { plugin } = await loadPlugin([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Alpha' }]),
	], upload);

	const first = plugin.handleSaveToCloud('wd-1');
	const second = plugin.handleSaveToCloud('wd-1');

	await vi.advanceTimersByTimeAsync(0);
	expect(upload).toHaveBeenCalledTimes(1);

	pending.forEach(resolve => resolve({ success: true }));
	await vi.advanceTimersByTimeAsync(0);
	await Promise.all([first, second]);

	expect(upload).toHaveBeenCalledTimes(1);
});

it('allows saving to different targets at the same time', async () => {
	vi.useFakeTimers();
	const pending: Array<(value: { success: boolean }) => void> = [];
	const upload = vi.fn().mockImplementation(() => new Promise(resolve => pending.push(resolve)));
	const { plugin } = await loadPlugin([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Alpha' }, { id: 'wd-2', name: 'Beta' }]),
	], upload);

	const first = plugin.handleSaveToCloud('wd-1');
	const second = plugin.handleSaveToCloud('wd-2');

	await vi.advanceTimersByTimeAsync(0);
	expect(upload).toHaveBeenCalledTimes(2);
	expect(upload.mock.calls.map(call => call[0].targetId)).toEqual(['wd-1', 'wd-2']);

	pending.forEach(resolve => resolve({ success: true }));
	await vi.advanceTimersByTimeAsync(0);
	await Promise.all([first, second]);
});

it('resolves the main button action for the selected cloud target', async () => {
	vi.useFakeTimers();
	const { plugin, upload } = await loadPlugin([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Alpha' }, { id: 'wd-2', name: 'Beta' }]),
	]);

	const action = await plugin.resolveCloudMainAction('cloud:wd-2');
	expect(action?.label).toBe('Save to Beta');

	const running = action?.run();
	await vi.advanceTimersByTimeAsync(0);
	await running;

	expect(upload).toHaveBeenCalledTimes(1);
	expect(upload.mock.calls[0][0]).toMatchObject({ targetId: 'wd-2' });
});

it('does not resolve a main action for other behaviors or deleted targets', async () => {
	const { plugin } = await loadPlugin([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Alpha' }]),
	]);

	expect(await plugin.resolveCloudMainAction('addToObsidian')).toBeNull();
	expect(await plugin.resolveCloudMainAction('cloud:missing')).toBeNull();
});

it('does not add duplicate entries when refreshed repeatedly', async () => {
	const { plugin } = await loadPlugin([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Alpha' }]),
	]);

	await plugin.refreshCloudMenuItems();
	await plugin.refreshCloudMenuItems();

	expect(menuLabels()).toEqual(['Alpha']);
	expect(menuTargetIds()).toEqual(['wd-1']);
});
