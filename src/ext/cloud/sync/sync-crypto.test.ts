// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
	SYNC_ENVELOPE_FORMAT,
	SyncCryptoError,
	decryptSyncPayload,
	encryptSyncPayload,
	isSyncEnvelope,
	parseSyncEnvelope,
} from './sync-crypto';

const ITERATIONS = 10_000;

const payload = JSON.stringify({
	templates: [{ id: 't1', name: 'Secret template', noteContentFormat: '{{content}}' }],
	interpreter: { providers: [{ id: 'p1', name: 'OpenAI', baseUrl: 'https://api.example.com' }] },
});

describe('sync envelope encryption', () => {
	it('round-trips a payload with the same passphrase', async () => {
		const envelope = await encryptSyncPayload(payload, 'correct horse battery staple', ITERATIONS);

		expect(envelope.format).toBe(SYNC_ENVELOPE_FORMAT);
		expect(envelope.algorithm).toBe('AES-GCM');
		expect(envelope.kdf).toBe('PBKDF2');
		expect(isSyncEnvelope(envelope)).toBe(true);

		await expect(decryptSyncPayload(envelope, 'correct horse battery staple')).resolves.toBe(payload);
	});

	it('rejects a wrong passphrase without returning plaintext', async () => {
		const envelope = await encryptSyncPayload(payload, 'correct horse battery staple', ITERATIONS);

		await expect(decryptSyncPayload(envelope, 'wrong passphrase')).rejects.toMatchObject({
			code: 'decryption_failed',
		});
	});

	it('never writes plaintext configuration into the envelope', async () => {
		const envelope = await encryptSyncPayload(payload, 'passphrase-123', ITERATIONS);
		const serialized = JSON.stringify(envelope);

		expect(serialized).not.toContain('Secret template');
		expect(serialized).not.toContain('api.example.com');
		expect(serialized).not.toContain('{{content}}');
		expect(Object.keys(envelope).sort()).toEqual([
			'algorithm', 'ciphertext', 'format', 'hash', 'iterations', 'iv', 'kdf', 'salt', 'version',
		]);
	});

	it('uses a fresh salt and IV for every encryption', async () => {
		const first = await encryptSyncPayload(payload, 'passphrase-123', ITERATIONS);
		const second = await encryptSyncPayload(payload, 'passphrase-123', ITERATIONS);

		expect(first.salt).not.toBe(second.salt);
		expect(first.iv).not.toBe(second.iv);
		expect(first.ciphertext).not.toBe(second.ciphertext);
	});

	it('rejects tampered ciphertext and malformed envelopes', async () => {
		const envelope = await encryptSyncPayload(payload, 'passphrase-123', ITERATIONS);
		const tampered = {
			...envelope,
			ciphertext: `${envelope.ciphertext.slice(0, -4)}AAAA`,
		};

		await expect(decryptSyncPayload(tampered, 'passphrase-123')).rejects.toBeInstanceOf(SyncCryptoError);
		expect(() => parseSyncEnvelope({ format: SYNC_ENVELOPE_FORMAT })).toThrow(SyncCryptoError);
		expect(() => parseSyncEnvelope({ ...envelope, iterations: 1 })).toThrow(SyncCryptoError);
		await expect(decryptSyncPayload(envelope, '')).rejects.toMatchObject({ code: 'invalid_passphrase' });
	});
});
