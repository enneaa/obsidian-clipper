// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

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

async function loadModules(adapters: FakeAdapter[]) {
	vi.doMock('../upload', () => ({ ALL_TARGETS: adapters }));
	const options = await import('./save-behavior-options');
	const storage = await import('../../../utils/storage-utils');
	return { options, storage };
}

function dropdown(): HTMLSelectElement {
	return document.getElementById('save-behavior-dropdown') as HTMLSelectElement;
}

function cloudGroup(): HTMLOptGroupElement | null {
	return document.getElementById('cloud-save-behavior-options') as HTMLOptGroupElement | null;
}

function optionValues(): string[] {
	const group = cloudGroup();
	if (!group) return [];
	return Array.from(group.querySelectorAll('option')).map(option => option.value);
}

beforeEach(() => {
	vi.resetModules();
	document.documentElement.lang = 'en';
	document.body.innerHTML = `
		<select id="save-behavior-dropdown">
			<option value="addToObsidian">Add to Obsidian</option>
			<option value="copyToClipboard">Copy to clipboard</option>
			<option value="saveFile">Save file</option>
		</select>`;
});

afterEach(() => {
	document.body.replaceChildren();
	vi.doUnmock('../upload');
	vi.restoreAllMocks();
});

it('adds one option per target, grouped and sorted like the settings list', async () => {
	const { options } = await loadModules([
		fakeAdapter('WebDAV', [{ id: 'wd-2', name: 'Beta' }, { id: 'wd-1', name: 'Alpha' }]),
		fakeAdapter('S3', [{ id: 's3-1', name: 'Gamma' }]),
	]);

	await options.refreshCloudSaveBehaviorOptions();

	const group = cloudGroup();
	expect(group).not.toBeNull();
	expect(group?.label).toBe('Cloud storage');
	expect(optionValues()).toEqual(['cloud:wd-1', 'cloud:wd-2', 'cloud:s3-1']);
});

it('appends the type when two targets share a name', async () => {
	const { options } = await loadModules([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Notes' }]),
		fakeAdapter('S3', [{ id: 's3-1', name: 'Notes' }]),
	]);

	await options.refreshCloudSaveBehaviorOptions();

	const labels = Array.from(cloudGroup()?.querySelectorAll('option') || [])
		.map(option => option.textContent);
	expect(labels).toEqual(['Notes (WebDAV)', 'Notes (S3)']);
});

it('adds nothing when no target is configured', async () => {
	const { options } = await loadModules([
		fakeAdapter('WebDAV', []),
		fakeAdapter('S3', []),
	]);

	await options.refreshCloudSaveBehaviorOptions();

	expect(cloudGroup()).toBeNull();
});

it('reflects added, renamed and deleted targets on refresh', async () => {
	const targets: FakeTarget[] = [{ id: 'wd-1', name: 'Alpha' }];
	const { options } = await loadModules([fakeAdapter('WebDAV', targets)]);

	await options.refreshCloudSaveBehaviorOptions();
	expect(optionValues()).toEqual(['cloud:wd-1']);

	targets[0].name = 'Alpha renamed';
	targets.push({ id: 'wd-2', name: 'Beta' });
	await options.refreshCloudSaveBehaviorOptions();

	expect(document.querySelectorAll('#cloud-save-behavior-options').length).toBe(1);
	expect(optionValues()).toEqual(['cloud:wd-1', 'cloud:wd-2']);
	const labels = Array.from(cloudGroup()?.querySelectorAll('option') || [])
		.map(option => option.textContent);
	expect(labels).toEqual(['Alpha renamed', 'Beta']);

	targets.splice(0, 1);
	await options.refreshCloudSaveBehaviorOptions();

	expect(optionValues()).toEqual(['cloud:wd-2']);
});

it('selects the stored cloud target', async () => {
	const { options, storage } = await loadModules([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Alpha' }, { id: 'wd-2', name: 'Beta' }]),
	]);
	await storage.saveSettings({ saveBehavior: 'cloud:wd-2' });

	await options.refreshCloudSaveBehaviorOptions();

	expect(dropdown().value).toBe('cloud:wd-2');
});

it('falls back to addToObsidian when the stored target was deleted', async () => {
	const { options, storage } = await loadModules([
		fakeAdapter('WebDAV', [{ id: 'wd-1', name: 'Alpha' }]),
	]);
	await storage.saveSettings({ saveBehavior: 'cloud:deleted' });

	await options.refreshCloudSaveBehaviorOptions();

	expect(storage.generalSettings.saveBehavior).toBe('addToObsidian');
	expect(dropdown().value).toBe('addToObsidian');
});
