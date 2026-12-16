import { describe, expect, test } from 'vitest';
import { buildProjectOptions } from './ticktick-project';

const labels = { select: 'Select a project…', missing: 'not in list', closed: 'closed' };

const projects = [
	{ id: 'p1', name: 'Inbox', closed: false },
	{ id: 'p2', name: 'Archive', closed: true },
];

describe('buildProjectOptions', () => {
	test('lists projects with a placeholder and marks the saved one', () => {
		const { options, currentMissing } = buildProjectOptions(projects, 'p1', labels);

		expect(options).toEqual([
			{ value: '', label: 'Select a project…', selected: false },
			{ value: 'p1', label: 'Inbox', selected: true },
			{ value: 'p2', label: 'Archive (closed)', selected: false }
		]);
		expect(currentMissing).toBe(false);
	});

	test('selects the placeholder when nothing is saved', () => {
		const { options, currentMissing } = buildProjectOptions(projects, '', labels);

		expect(options[0].selected).toBe(true);
		expect(currentMissing).toBe(false);
	});

	test('keeps a saved project that is missing from the list', () => {
		const { options, currentMissing } = buildProjectOptions(projects, 'p9', labels);

		expect(currentMissing).toBe(true);
		expect(options[1]).toEqual({ value: 'p9', label: 'p9 (not in list)', selected: true });
		expect(options.filter(option => option.selected)).toHaveLength(1);
	});

	test('keeps the saved project when the list is empty', () => {
		const { options, currentMissing } = buildProjectOptions([], 'p9', labels);

		expect(currentMissing).toBe(true);
		expect(options.map(option => option.value)).toEqual(['', 'p9']);
	});
});
