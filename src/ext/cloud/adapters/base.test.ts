import { describe, expect, test, vi } from 'vitest';
import browser from '../../../utils/browser-polyfill';
import { getSecret, setSecret, setSecretIfProvided } from './base';

const local: Record<string, unknown> = {};

Object.assign(browser.storage.local, {
	get: vi.fn(async (key: string) => ({ [key]: local[key] })),
	set: vi.fn(async (items: Record<string, unknown>) => {
		Object.assign(local, items);
	}),
	remove: vi.fn(async (key: string) => {
		delete local[key];
	}),
});

describe('cloud secrets', () => {
	test('keeps the existing secret when the new value is empty', async () => {
		await setSecret('ticktick', 'tt-1', 'existing-token');

		await setSecretIfProvided('ticktick', 'tt-1', '');

		await expect(getSecret('ticktick', 'tt-1')).resolves.toBe('existing-token');
		expect(local['ticktick_tt-1']).toBe('existing-token');
	});

	test('updates the existing secret when a new value is provided', async () => {
		await setSecret('ticktick', 'tt-1', 'existing-token');

		await setSecretIfProvided('ticktick', 'tt-1', 'new-token');

		await expect(getSecret('ticktick', 'tt-1')).resolves.toBe('new-token');
	});
});
