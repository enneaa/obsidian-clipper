/**
 * Upload dispatcher for cloud storage
 * Routes upload requests to the appropriate adapter
 */

import { CloudTarget, UploadRequest, UploadResult, RemoteTarget } from './types';
import { gitRepoTarget } from './adapters/git-repo';
import { webdavTarget } from './adapters/webdav';
import { s3Target } from './adapters/s3';
import { fastNoteTarget } from './adapters/fast-note';
import { siyuanTarget } from './adapters/siyuan';
import { ticktickTarget } from './adapters/ticktick';
import { getSecret } from './adapters/base';
import { sanitizeFileName } from '../../utils/string-utils';

// All available targets
export const ALL_TARGETS: RemoteTarget[] = [
	gitRepoTarget,
	webdavTarget,
	s3Target,
	fastNoteTarget,
	siyuanTarget,
	ticktickTarget
];

/**
 * Get the active cloud target
 */
export async function getActiveCloudTarget(): Promise<{ target: CloudTarget; adapter: RemoteTarget } | null> {
	for (const adapter of ALL_TARGETS) {
		const activeId = await adapter.getActiveId();
		if (activeId) {
			const list = await adapter.list();
			const target = list.find(t => t.id === activeId);
			if (target) {
				return { target, adapter };
			}
		}
	}
	return null;
}

/**
 * Find a configured target by id, regardless of which one is active.
 */
export async function findCloudTargetById(targetId: string): Promise<{ target: CloudTarget; adapter: RemoteTarget } | null> {
	for (const adapter of ALL_TARGETS) {
		const list = await adapter.list();
		const target = list.find(t => t.id === targetId);
		if (target) {
			return { target, adapter };
		}
	}
	return null;
}

/**
 * Execute upload to cloud storage
 */
export async function executeRemoteUpload(request: UploadRequest): Promise<UploadResult> {
	try {
		const resolved = request.targetId
			? await findCloudTargetById(request.targetId)
			: await getActiveCloudTarget();

		if (!resolved) {
			return {
				success: false,
				error: request.targetId ? 'cloudTargetNotFound' : 'cloudNoActiveTarget'
			};
		}

		const { target, adapter } = resolved;

		// Get secret
		const secret = await getSecret(adapter.secretPrefix, target.id);

		// Create client
		const client = adapter.createClient(target, secret);

		// Task-based targets create a new task instead of uploading a file.
		if (client.createTask) {
			await client.createTask({
				title: request.title,
				content: request.content,
			});
			return {
				success: true
			};
		}

		// Build path - concatenate cloud target default path with template path
		const cloudPath = ('defaultPath' in target ? target.defaultPath : '') || '';
		const templatePath = request.template.path || '';
		const basePath = cloudPath && templatePath ? `${cloudPath}/${templatePath}` : cloudPath || templatePath;
		const fileName = sanitizeFileName(request.title) + '.md';
		const path = basePath ? `${basePath}/${fileName}` : fileName;

		// Get upload mode
		const mode = adapter.mapBehaviorToMode(request.template.behavior);

		// Execute upload
		await client.upload(path, request.content, mode);

		return {
			success: true,
			path
		};
	} catch (error) {
		console.error('Cloud upload error:', error);
		const message = error instanceof Error ? error.message : '';
		// A failed fetch (offline, DNS, blocked host) has no HTTP status, so give
		// the user a connection message instead of the browser's own wording.
		const networkFailure = error instanceof TypeError || /failed to fetch|networkerror|load failed|network request failed/i.test(message);
		return {
			success: false,
			error: networkFailure ? 'cloudErrorNetwork' : (message || 'cloudSaveFailed')
		};
	}
}

/**
 * Test connection for a specific target
 */
export async function testCloudConnection(config: CloudTarget): Promise<boolean> {
	const adapter = ALL_TARGETS.find(a => a.type === config.type);
	if (!adapter) {
		return false;
	}

	return await adapter.testConnection(config);
}