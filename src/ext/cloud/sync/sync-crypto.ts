/**
 * Client-side encryption envelope for configuration sync.
 *
 * The passphrase is never stored or transmitted. Only a random salt, IV, and
 * AES-GCM ciphertext are written to the remote target.
 */

export const SYNC_ENVELOPE_FORMAT = 'obsidian-web-clipper-sync';
export const VAULT_ENVELOPE_FORMAT = 'obsidian-web-clipper-vault';
export const SYNC_ENVELOPE_VERSION = 1;
export const SYNC_PBKDF2_ITERATIONS = 250_000;
const PBKDF2_HASH = 'SHA-256';
const SALT_BYTES = 16;
const IV_BYTES = 12;
const MIN_ITERATIONS = 10_000;
const MAX_ITERATIONS = 1_000_000;

export type SyncCryptoErrorCode =
	| 'invalid_envelope'
	| 'invalid_passphrase'
	| 'crypto_unavailable'
	| 'decryption_failed';

export class SyncCryptoError extends Error {
	constructor(public code: SyncCryptoErrorCode, message?: string) {
		super(message || code);
		this.name = 'SyncCryptoError';
	}
}

export interface SyncEnvelope {
	format: typeof SYNC_ENVELOPE_FORMAT;
	version: typeof SYNC_ENVELOPE_VERSION;
	algorithm: 'AES-GCM';
	kdf: 'PBKDF2';
	hash: typeof PBKDF2_HASH;
	iterations: number;
	salt: string;
	iv: string;
	ciphertext: string;
}

/**
 * Vault envelopes use the same primitives but a distinct format and a fresh
 * salt, so the derived key is independent from the outer sync envelope key.
 */
export interface VaultEnvelope extends Omit<SyncEnvelope, 'format'> {
	format: typeof VAULT_ENVELOPE_FORMAT;
}

type EnvelopeFormat = typeof SYNC_ENVELOPE_FORMAT | typeof VAULT_ENVELOPE_FORMAT;

function getCrypto(): Crypto {
	const value = (globalThis as { crypto?: Crypto }).crypto;
	if (!value || !value.subtle) {
		throw new SyncCryptoError('crypto_unavailable');
	}
	return value;
}

function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
	const binary = atob(value);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
	const subtle = getCrypto().subtle;
	const keyMaterial = await subtle.importKey(
		'raw',
		new TextEncoder().encode(passphrase),
		'PBKDF2',
		false,
		['deriveKey']
	);
	return subtle.deriveKey(
		{ name: 'PBKDF2', salt, iterations, hash: PBKDF2_HASH },
		keyMaterial,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt']
	);
}

export async function encryptSyncPayload(
	plaintext: string,
	passphrase: string,
	iterations: number = SYNC_PBKDF2_ITERATIONS
): Promise<SyncEnvelope> {
	const envelope = await encryptPayload(plaintext, passphrase, SYNC_ENVELOPE_FORMAT, iterations);
	return envelope as SyncEnvelope;
}

export async function encryptVaultPayload(
	plaintext: string,
	passphrase: string,
	iterations: number = SYNC_PBKDF2_ITERATIONS
): Promise<VaultEnvelope> {
	const envelope = await encryptPayload(plaintext, passphrase, VAULT_ENVELOPE_FORMAT, iterations);
	return envelope as VaultEnvelope;
}

async function encryptPayload(
	plaintext: string,
	passphrase: string,
	format: EnvelopeFormat,
	iterations: number
): Promise<SyncEnvelope | VaultEnvelope> {
	if (!passphrase) throw new SyncCryptoError('invalid_passphrase');
	const crypto = getCrypto();

	const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
	const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
	const key = await deriveKey(passphrase, salt, iterations);
	const ciphertext = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv },
		key,
		new TextEncoder().encode(plaintext)
	);

	return {
		format,
		version: SYNC_ENVELOPE_VERSION,
		algorithm: 'AES-GCM',
		kdf: 'PBKDF2',
		hash: PBKDF2_HASH,
		iterations,
		salt: bytesToBase64(salt),
		iv: bytesToBase64(iv),
		ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
	};
}

export function parseSyncEnvelope(raw: unknown): SyncEnvelope {
	return parseEnvelope(raw, SYNC_ENVELOPE_FORMAT) as SyncEnvelope;
}

function parseEnvelope(raw: unknown, expectedFormat: EnvelopeFormat): SyncEnvelope | VaultEnvelope {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		throw new SyncCryptoError('invalid_envelope');
	}
	const record = raw as Record<string, unknown>;

	if (record.format !== expectedFormat || record.version !== SYNC_ENVELOPE_VERSION) {
		throw new SyncCryptoError('invalid_envelope');
	}
	if (record.algorithm !== 'AES-GCM' || record.kdf !== 'PBKDF2' || record.hash !== PBKDF2_HASH) {
		throw new SyncCryptoError('invalid_envelope');
	}

	const iterations = record.iterations;
	if (typeof iterations !== 'number' || !Number.isInteger(iterations)
		|| iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
		throw new SyncCryptoError('invalid_envelope');
	}

	for (const key of ['salt', 'iv', 'ciphertext'] as const) {
		if (typeof record[key] !== 'string' || record[key] === '') {
			throw new SyncCryptoError('invalid_envelope');
		}
	}

	return {
		format: expectedFormat,
		version: SYNC_ENVELOPE_VERSION,
		algorithm: 'AES-GCM',
		kdf: 'PBKDF2',
		hash: PBKDF2_HASH,
		iterations,
		salt: record.salt as string,
		iv: record.iv as string,
		ciphertext: record.ciphertext as string,
	};
}

export async function decryptSyncPayload(envelope: unknown, passphrase: string): Promise<string> {
	const parsed = parseSyncEnvelope(envelope);
	return decryptEnvelope(parsed, passphrase);
}

export async function decryptVaultPayload(envelope: unknown, passphrase: string): Promise<string> {
	const parsed = parseEnvelope(envelope, VAULT_ENVELOPE_FORMAT);
	return decryptEnvelope(parsed, passphrase);
}

async function decryptEnvelope(parsed: SyncEnvelope | VaultEnvelope, passphrase: string): Promise<string> {
	if (!passphrase) throw new SyncCryptoError('invalid_passphrase');

	let plaintext: ArrayBuffer;
	try {
		const key = await deriveKey(passphrase, base64ToBytes(parsed.salt), parsed.iterations);
		plaintext = await getCrypto().subtle.decrypt(
			{ name: 'AES-GCM', iv: base64ToBytes(parsed.iv) },
			key,
			base64ToBytes(parsed.ciphertext)
		);
	} catch (error) {
		if (error instanceof SyncCryptoError) throw error;
		// Wrong passphrase and tampered ciphertext are indistinguishable by
		// design; both must abort without touching local configuration.
		throw new SyncCryptoError('decryption_failed');
	}

	return new TextDecoder().decode(plaintext);
}

export function isSyncEnvelope(value: unknown): boolean {
	try {
		parseSyncEnvelope(value);
		return true;
	} catch {
		return false;
	}
}

export function isVaultEnvelope(value: unknown): boolean {
	try {
		parseEnvelope(value, VAULT_ENVELOPE_FORMAT);
		return true;
	} catch {
		return false;
	}
}
