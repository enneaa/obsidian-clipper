import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import browser from './browser-polyfill';
import { incrementStat } from './storage-utils';

describe('incrementStat', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('initializes a missing cloud counter instead of producing NaN', async () => {
		vi.spyOn(browser.storage.sync, 'get').mockResolvedValue({} as any);
		const setSpy = vi.spyOn(browser.storage.sync, 'set').mockResolvedValue(undefined as any);

		await incrementStat('cloud');

		const saved = setSpy.mock.calls.slice(-1)[0][0] as any;
		expect(saved.stats.cloud).toBe(1);
		expect(Number.isNaN(saved.stats.cloud)).toBe(false);
	});

	it('preserves existing counters when the cloud counter is added', async () => {
		vi.spyOn(browser.storage.sync, 'get').mockResolvedValue({
			stats: { addToObsidian: 4, saveFile: 2, copyToClipboard: 1, share: 0, readerMode: 0 }
		} as any);
		const setSpy = vi.spyOn(browser.storage.sync, 'set').mockResolvedValue(undefined as any);

		await incrementStat('cloud');

		const saved = setSpy.mock.calls.slice(-1)[0][0] as any;
		expect(saved.stats).toMatchObject({
			addToObsidian: 4,
			saveFile: 2,
			copyToClipboard: 1,
			cloud: 1
		});
	});
});
