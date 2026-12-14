/**
 * Live cloud-target integration check.
 *
 * Runs the real WebDAV / S3 clients against a reachable endpoint and verifies
 * the conditional-write contract that configuration sync depends on:
 *
 *   1. a create-only write succeeds,
 *   2. a stale precondition is refused instead of overwriting,
 *   3. the current revision writes, and
 *   4. the payload round-trips.
 *
 * Configure the endpoints with environment variables; anything left unset is
 * reported as "not executed" so the script is safe to run anywhere.
 *
 *   WEBDAV_URL=https://dav.example.com/remote.php/dav/files/user/clipper \
 *   WEBDAV_USER=user WEBDAV_PASS=secret npm run test:cloud
 *
 *   S3_ENDPOINT=http://127.0.0.1:9000 S3_BUCKET=clipper \
 *   S3_ACCESS_KEY=minioadmin S3_SECRET_KEY=minioadmin npm run test:cloud
 *
 * Note: the Git target talks to the GitHub / Gitee APIs (see
 * `clients/git-repo-client.ts`), so a Gitea endpoint cannot be used here.
 */

import { WebdavClient } from '../src/ext/cloud/clients/webdav-client';
import { S3Client } from '../src/ext/cloud/clients/s3-client';
import { RemoteClient, RemoteConflictError } from '../src/ext/cloud/types';

const TEST_PATH = '.obsidian-web-clipper/integration-check.json';

interface TargetResult {
	name: string;
	status: 'passed' | 'failed' | 'skipped';
	detail: string;
}

async function checkTarget(name: string, client: RemoteClient): Promise<TargetResult> {
	try {
		if (typeof client.preparePath === 'function') await client.preparePath(TEST_PATH);
		if (typeof client.uploadIfUnchanged !== 'function' || typeof client.getFileRevision !== 'function') {
			throw new Error('client does not support conditional writes');
		}

		const payload = JSON.stringify({ check: name, at: new Date().toISOString() });

		// A create-only write must succeed on an empty path.
		const existing = await client.getFileRevision(TEST_PATH);
		const firstToken = existing?.token ?? null;
		await client.uploadIfUnchanged(TEST_PATH, payload, firstToken);

		const revision = await client.getFileRevision(TEST_PATH);
		if (!revision?.token) throw new Error('server did not report a revision token after the write');

		// A stale token must be refused, never overwrite.
		let refused = false;
		try {
			await client.uploadIfUnchanged(TEST_PATH, `${payload} (stale)`, 'stale-token');
		} catch (error) {
			refused = error instanceof RemoteConflictError || /conflict|precondition|412/i.test(String(error));
		}
		if (!refused) throw new Error('a stale revision was accepted instead of failing closed');

		// The current token writes and the payload round-trips.
		await client.uploadIfUnchanged(TEST_PATH, payload, revision.token);
		const downloaded = await client.download?.(TEST_PATH);
		if (downloaded !== payload) throw new Error('downloaded payload does not match what was written');

		return { name, status: 'passed', detail: 'conditional write, refusal, and round-trip verified' };
	} catch (error) {
		return { name, status: 'failed', detail: error instanceof Error ? error.message : String(error) };
	}
}

async function main(): Promise<void> {
	const results: TargetResult[] = [];

	const webdavUrl = process.env.WEBDAV_URL;
	if (!webdavUrl) {
		results.push({ name: 'WebDAV', status: 'skipped', detail: 'WEBDAV_URL is not set' });
	} else {
		results.push(await checkTarget('WebDAV', new WebdavClient({
			url: webdavUrl,
			username: process.env.WEBDAV_USER || '',
			password: process.env.WEBDAV_PASS || '',
		})));
	}

	const s3Endpoint = process.env.S3_ENDPOINT;
	if (!s3Endpoint) {
		results.push({ name: 'S3 / MinIO', status: 'skipped', detail: 'S3_ENDPOINT is not set' });
	} else {
		results.push(await checkTarget('S3 / MinIO', new S3Client({
			endpoint: s3Endpoint,
			bucket: process.env.S3_BUCKET || 'obsidian-clipper',
			region: process.env.S3_REGION || 'us-east-1',
			accessKey: process.env.S3_ACCESS_KEY || '',
			secretKey: process.env.S3_SECRET_KEY || '',
		})));
	}

	const width = Math.max(...results.map(result => result.name.length));
	for (const result of results) {
		console.log(`${result.name.padEnd(width)}  ${result.status.padEnd(7)}  ${result.detail}`);
	}

	const failed = results.filter(result => result.status === 'failed');
	const executed = results.filter(result => result.status !== 'skipped');
	if (executed.length === 0) {
		console.log('\nNo endpoint configured: live cloud checks were not executed.');
		console.log('Set WEBDAV_URL or S3_ENDPOINT to run them against a real server.');
		return;
	}
	if (failed.length > 0) {
		console.error(`\n${failed.length} live cloud check(s) failed.`);
		process.exit(1);
	}
	console.log('\nAll configured live cloud checks passed.');
}

main().catch(error => {
	console.error('Cloud integration check failed:', error);
	process.exit(1);
});
