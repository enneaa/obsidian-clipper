import { describe, expect, test } from 'vitest';
import { ticktickTarget } from './ticktick';
import { TickTickClient } from '../clients/ticktick-client';

describe('ticktickTarget', () => {
	test('uses the expected storage keys', () => {
		expect(ticktickTarget.storageKey).toBe('ticktick_targets');
		expect(ticktickTarget.activeIdKey).toBe('active_ticktick_id');
		expect(ticktickTarget.secretPrefix).toBe('ticktick');
	});

	test('requires a project ID and region', () => {
		expect(ticktickTarget.validate({
			type: 'ticktick',
			id: 'tt-1',
			name: 'TickTick',
			region: 'global',
			projectId: '',
		})).toBe('cloudTickTickErrorProject');

		expect(ticktickTarget.validate({
			type: 'ticktick',
			id: 'tt-1',
			name: 'TickTick',
			region: '' as 'global',
			projectId: 'project-1',
		})).toBe('cloudTickTickErrorRegion');

		expect(ticktickTarget.validate({
			type: 'ticktick',
			id: 'tt-1',
			name: 'TickTick',
			region: 'china',
			projectId: 'project-1',
		})).toBeNull();
	});

	test('always creates a new task regardless of template behavior', () => {
		expect(ticktickTarget.mapBehaviorToMode('create')).toBe('create');
		expect(ticktickTarget.mapBehaviorToMode('append-specific')).toBe('create');
		expect(ticktickTarget.mapBehaviorToMode('prepend-daily')).toBe('create');
		expect(ticktickTarget.mapBehaviorToMode('overwrite')).toBe('create');
	});

	test('creates a task client with the configured defaults', () => {
		const client = ticktickTarget.createClient({
			type: 'ticktick',
			id: 'tt-1',
			name: 'TickTick',
			region: 'global',
			projectId: 'project-1',
			tags: ['one'],
			priority: 5,
		}, 'token');

		expect(client).toBeInstanceOf(TickTickClient);
		expect(client.createTask).toBeTypeOf('function');
		expect(client.listProjects).toBeTypeOf('function');
	});
});
