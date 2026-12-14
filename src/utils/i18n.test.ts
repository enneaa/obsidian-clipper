// @vitest-environment jsdom
import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { storageState } = vi.hoisted(() => ({ storageState: { language: 'ar' } }));

vi.mock('./storage-utils', () => ({
	getLocalStorage: async (key: string) => (key === 'language' ? storageState.language : undefined),
	setLocalStorage: async () => {},
}));

import { isRTLLanguage, setupLanguageAndDirection } from './i18n';

const LOCALES_DIR = path.join(process.cwd(), 'src/_locales');
const TIER_B_LOCALES = ['de', 'es', 'fr', 'it', 'ja', 'ko', 'pt_BR', 'ru'];

function readLocale(locale: string): Record<string, { message: string }> {
	return JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, locale, 'messages.json'), 'utf-8'));
}

afterEach(() => {
	const root = document.documentElement;
	root.removeAttribute('dir');
	root.removeAttribute('lang');
	root.classList.remove('mod-rtl');
});

describe('right-to-left detection', () => {
	it('detects RTL languages', () => {
		for (const code of ['ar', 'he', 'fa', 'ar-EG', 'he-IL']) {
			expect(isRTLLanguage(code), code).toBe(true);
		}
	});

	it('treats left-to-right languages as LTR', () => {
		for (const code of ['en', 'de', 'ja', 'zh_CN', 'pt_BR']) {
			expect(isRTLLanguage(code), code).toBe(false);
		}
	});
});

describe('language and direction setup', () => {
	it('applies dir="rtl" and the RTL class for RTL languages', async () => {
		storageState.language = 'ar';
		await setupLanguageAndDirection();

		const root = document.documentElement;
		expect(root.getAttribute('lang')).toBe('ar');
		expect(root.getAttribute('dir')).toBe('rtl');
		expect(root.classList.contains('mod-rtl')).toBe(true);
	});

	it('clears direction for left-to-right languages', async () => {
		storageState.language = 'ar';
		await setupLanguageAndDirection();

		storageState.language = 'de';
		await setupLanguageAndDirection();

		const root = document.documentElement;
		expect(root.getAttribute('lang')).toBe('de');
		expect(root.hasAttribute('dir')).toBe(false);
		expect(root.classList.contains('mod-rtl')).toBe(false);
	});
});

describe('locale completeness', () => {
	const english = readLocale('en');
	const englishKeys = Object.keys(english);

	it('keeps Simplified Chinese complete', () => {
		expect(Object.keys(readLocale('zh_CN')).sort()).toEqual([...englishKeys].sort());
	});

	it.each(TIER_B_LOCALES)('keeps Tier B locale %s complete', locale => {
		const messages = readLocale(locale);
		expect(englishKeys.filter(key => !(key in messages))).toEqual([]);
		expect(Object.keys(messages).filter(key => !(key in english))).toEqual([]);
	});

	it('never ships a locale key that English cannot resolve', () => {
		const locales = fs.readdirSync(LOCALES_DIR, { withFileTypes: true })
			.filter(entry => entry.isDirectory())
			.map(entry => entry.name);

		for (const locale of locales) {
			const messages = readLocale(locale);
			// Extra keys would never be looked up; a missing key falls back to English,
			// so no locale can render a bare key name.
			expect(Object.keys(messages).filter(key => !(key in english)), locale).toEqual([]);
			expect(Object.values(messages).filter(entry => !String(entry.message ?? '').trim()), locale).toEqual([]);
		}
	});
});
