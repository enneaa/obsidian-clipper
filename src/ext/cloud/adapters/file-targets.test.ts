import { describe, expect, test } from 'vitest';
import { gitRepoTarget } from './git-repo';
import { webdavTarget } from './webdav';
import { s3Target } from './s3';
import { fastNoteTarget } from './fast-note';
import { siyuanTarget } from './siyuan';
import { ticktickTarget } from './ticktick';
import { CloudTarget } from '../types';

const fileTargets: Array<{
	name: string;
	target: typeof gitRepoTarget | typeof webdavTarget | typeof s3Target | typeof fastNoteTarget | typeof siyuanTarget;
	config: CloudTarget;
	secret: string;
	storageKey: string;
	activeIdKey: string;
	syncSupported: boolean;
}> = [
	{
		name: 'Git',
		target: gitRepoTarget,
		config: {
			type: 'gitRepo',
			id: 'git-1',
			name: 'Git',
			provider: 'github',
			owner: 'owner',
			repo: 'repo',
			branch: 'main',
		},
		secret: 'token',
		storageKey: 'git_repos',
		activeIdKey: 'active_git_repo_id',
		syncSupported: true,
	},
	{
		name: 'WebDAV',
		target: webdavTarget,
		config: {
			type: 'webdav',
			id: 'wd-1',
			name: 'WebDAV',
			url: 'https://dav.example.com',
			username: 'user',
		},
		secret: 'password',
		storageKey: 'webdavs',
		activeIdKey: 'active_webdav_id',
		syncSupported: true,
	},
	{
		name: 'S3',
		target: s3Target,
		config: {
			type: 's3',
			id: 's3-1',
			name: 'S3',
			endpoint: 'https://s3.example.com',
			bucket: 'bucket',
			region: 'us-east-1',
		},
		secret: 'key:secret',
		storageKey: 's3_targets',
		activeIdKey: 'active_s3_id',
		syncSupported: true,
	},
	{
		name: 'Fast Note',
		target: fastNoteTarget,
		config: {
			type: 'fastNote',
			id: 'fn-1',
			name: 'Fast Note',
			endpoint: 'https://fast.example.com',
			username: 'user',
		},
		secret: 'password',
		storageKey: 'fast_note_targets',
		activeIdKey: 'active_fast_note_id',
		syncSupported: false,
	},
	{
		name: 'SiYuan',
		target: siyuanTarget,
		config: {
			type: 'siyuan',
			id: 'sy-1',
			name: 'SiYuan',
			endpoint: 'http://127.0.0.1:6806',
			notebook: 'Notebook',
		},
		secret: 'token',
		storageKey: 'siyuans',
		activeIdKey: 'active_siyuan_id',
		syncSupported: false,
	},
];

describe('file-based cloud targets', () => {
	test.each(fileTargets)('$name keeps its storage contract and upload client', ({ target, config, secret, storageKey, activeIdKey, syncSupported }) => {
		expect(target.storageKey).toBe(storageKey);
		expect(target.activeIdKey).toBe(activeIdKey);
		expect(target.validate(config)).toBeNull();

		const client = target.createClient(config as never, secret);
		expect(client.upload).toBeTypeOf('function');
		expect(client.ping).toBeTypeOf('function');
		expect(client.createTask).toBeUndefined();

		if (syncSupported) {
			expect(client.download).toBeTypeOf('function');
			// Sync needs a revision token and a conditional write, otherwise it
			// fails closed rather than overwriting a changed remote file.
			expect(client.getFileRevision).toBeTypeOf('function');
			expect(client.uploadIfUnchanged).toBeTypeOf('function');
			expect(target.capabilities.download).toBe(true);
			expect(target.capabilities.conditionalWrite).toBe(true);
			expect(target.capabilities.revision).not.toBe('none');
			expect(target.capabilities.maxFile).toBeGreaterThanOrEqual(0);
		} else {
			expect(client.download).toBeUndefined();
			expect(client.getFileRevision).toBeUndefined();
			expect(client.uploadIfUnchanged).toBeUndefined();
			expect(target.capabilities).toMatchObject({
				download: false,
				conditionalWrite: false,
				preparePath: false,
				maxFile: 0,
				revision: 'none',
			});
		}
	});

	test('only WebDAV can create missing parent folders', () => {
		expect(webdavTarget.capabilities.preparePath).toBe(true);
		expect(gitRepoTarget.capabilities.preparePath).toBe(false);
		expect(s3Target.capabilities.preparePath).toBe(false);
	});

	test('TickTick remains the only task-based target', () => {
		const client = ticktickTarget.createClient({
			type: 'ticktick',
			id: 'tt-1',
			name: 'TickTick',
			region: 'global',
			projectId: 'project-1',
		}, 'token');

		expect(client.createTask).toBeTypeOf('function');
		expect(client.listProjects).toBeTypeOf('function');
	});
});
