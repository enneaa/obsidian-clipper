import { afterEach, describe, expect, test, vi } from 'vitest';
import { S3Client } from './s3-client';

function response(status: number): Response {
	return {
		ok: status >= 200 && status < 300,
		status,
		statusText: '',
		text: async () => '',
	} as Response;
}

function client() {
	return new S3Client({
		endpoint: 'https://s3.example.com',
		bucket: 'notes',
		region: 'us-east-1',
		accessKey: 'key',
		secretKey: 'secret',
	});
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('S3Client signing', () => {
	test('percent-encodes the object key in the signed URL', async () => {
		const fetchMock = vi.fn().mockResolvedValue(response(200));
		vi.stubGlobal('fetch', fetchMock);

		await client().upload('clips/My Note.md', 'body', 'create');

		const [url, init] = fetchMock.mock.calls[0];
		// SigV4 signs the URI as sent, so spaces must be encoded before signing.
		expect(url).toBe('https://s3.example.com/notes/clips/My%20Note.md');
		expect(init.headers.Authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=key\//);
		expect(init.credentials).toBe('omit');
	});
});
