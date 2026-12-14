// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
	MigrationPackage,
	MigrationPackageData,
	SyncTombstones,
} from '../../../utils/migration-package';
import { Template } from '../../../types/types';
import {
	computeLocalTombstones,
	mergeSyncPackages,
} from './sync-merge';

function emptyTombstones(): SyncTombstones {
	return { templates: [], properties: [] };
}

function makePackage(options: {
	updatedAt: string;
	revision?: number;
	deviceId?: string;
	data?: MigrationPackageData;
	tombstones?: SyncTombstones;
}): MigrationPackage {
	return {
		schemaVersion: 2,
		exportedAt: options.updatedAt,
		appVersion: '1.8.6',
		sync: {
			deviceId: options.deviceId || 'device-a',
			revision: options.revision ?? 1,
			updatedAt: options.updatedAt,
			tombstones: options.tombstones || emptyTombstones(),
		},
		data: options.data || {},
	};
}

function template(id: string, name: string, noteContentFormat = '{{content}}'): Template {
	return {
		id,
		name,
		behavior: 'create',
		noteNameFormat: '{{title}}',
		path: 'Clippings',
		noteContentFormat,
		properties: [],
	};
}

describe('sync merge', () => {
	it('uses last-write-wins per settings section', () => {
		const local = makePackage({
			updatedAt: '2026-12-14T10:00:00.000Z',
			data: { general: { vaults: ['Local'] }, reader: { fontSize: 18 } },
		});
		const remote = makePackage({
			updatedAt: '2026-12-14T09:00:00.000Z',
			deviceId: 'device-b',
			data: { general: { vaults: ['Remote'] }, reader: { fontSize: 22 } },
		});

		const result = mergeSyncPackages(local, remote, {
			deviceId: 'device-a',
			now: '2026-12-14T11:00:00.000Z',
			remoteExists: true,
		});

		expect(result.package.data.general?.vaults).toEqual(['Local']);
		expect(result.package.data.reader?.fontSize).toBe(18);
		expect(result.preview.sections.find(section => section.section === 'general')?.status).toBe('local');
		expect(result.preview.sections.find(section => section.section === 'reader')?.status).toBe('local');

		const remoteNewer = mergeSyncPackages(
			makePackage({ updatedAt: '2026-12-14T08:00:00.000Z', data: { reader: { fontSize: 18 } } }),
			remote,
			{ deviceId: 'device-a', now: '2026-12-14T11:00:00.000Z', remoteExists: true }
		);

		expect(remoteNewer.package.data.reader?.fontSize).toBe(22);
		expect(remoteNewer.preview.sections.find(section => section.section === 'reader')?.status).toBe('remote');
	});

	it('merges templates by id and removes tombstoned templates', () => {
		const local = makePackage({
			updatedAt: '2026-12-14T10:00:00.000Z',
			data: {
				templates: [
					template('a', 'Alpha'),
					template('b', 'Beta', '{{content}} local'),
				],
			},
		});
		const remote = makePackage({
			updatedAt: '2026-12-14T09:00:00.000Z',
			deviceId: 'device-b',
			data: {
				templates: [
					template('b', 'Beta', '{{content}} remote'),
					template('c', 'Gamma'),
				],
			},
			tombstones: { templates: ['a'], properties: [] },
		});

		const result = mergeSyncPackages(local, remote, {
			deviceId: 'device-a',
			now: '2026-12-14T11:00:00.000Z',
			remoteExists: true,
		});

		expect(result.package.data.templates?.map(item => item.id)).toEqual(['b', 'c']);
		const beta = result.package.data.templates?.find(item => item.id === 'b');
		expect(beta?.noteContentFormat).toBe('{{content}} local');

		const templatePreview = result.preview.sections.find(section => section.section === 'templates');
		expect(templatePreview?.added).toEqual(['Gamma']);
		expect(templatePreview?.removed).toEqual(['Alpha']);
		expect(templatePreview?.updated).toEqual(['Beta']);
		expect(result.package.sync?.tombstones.templates).toContain('a');
	});

	it('merges property types by name and honours tombstones', () => {
		const local = makePackage({
			updatedAt: '2026-12-14T08:00:00.000Z',
			data: {
				properties: [
					{ name: 'title', type: 'text' },
					{ name: 'author', type: 'text' },
				],
			},
		});
		const remote = makePackage({
			updatedAt: '2026-12-14T10:00:00.000Z',
			deviceId: 'device-b',
			data: {
				properties: [
					{ name: 'author', type: 'multitext' },
					{ name: 'category', type: 'text' },
				],
			},
			tombstones: { templates: [], properties: ['title'] },
		});

		const result = mergeSyncPackages(local, remote, {
			deviceId: 'device-a',
			now: '2026-12-14T11:00:00.000Z',
			remoteExists: true,
		});

		expect(result.package.data.properties).toEqual([
			{ name: 'author', type: 'multitext' },
			{ name: 'category', type: 'text' },
		]);
		const propertyPreview = result.preview.sections.find(section => section.section === 'properties');
		expect(propertyPreview?.removed).toEqual(['title']);
		expect(propertyPreview?.added).toEqual(['category']);
		expect(propertyPreview?.updated).toEqual(['author']);
	});

	it('increments the revision and reports no changes for identical packages', () => {
		const local = makePackage({
			updatedAt: '2026-12-14T10:00:00.000Z',
			revision: 4,
			data: { general: { vaults: ['Vault'] }, templates: [template('a', 'Alpha')] },
		});
		const remote = makePackage({
			updatedAt: '2026-12-14T09:00:00.000Z',
			revision: 3,
			data: { general: { vaults: ['Vault'] }, templates: [template('a', 'Alpha')] },
		});

		const result = mergeSyncPackages(local, remote, {
			deviceId: 'device-a',
			now: '2026-12-14T11:00:00.000Z',
			remoteExists: true,
		});

		expect(result.package.sync?.revision).toBe(5);
		expect(result.preview.revision).toBe(5);
		expect(result.preview.hasChanges).toBe(false);
	});

	it('turns deletions since the baseline into tombstones', () => {
		const baseline = makePackage({
			updatedAt: '2026-12-14T09:00:00.000Z',
			data: {
				templates: [template('a', 'Alpha'), template('b', 'Beta')],
				properties: [{ name: 'title', type: 'text' }, { name: 'author', type: 'text' }],
			},
			tombstones: { templates: ['old'], properties: ['oldProperty'] },
		});
		const local = makePackage({
			updatedAt: '2026-12-14T10:00:00.000Z',
			data: {
				templates: [template('a', 'Alpha')],
				properties: [{ name: 'title', type: 'text' }],
			},
		});

		expect(computeLocalTombstones(baseline, local)).toEqual({
			templates: ['old', 'b'],
			properties: ['oldProperty', 'author'],
		});
	});
});
