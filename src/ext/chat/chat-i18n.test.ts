// @vitest-environment jsdom
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { describe, expect, test } from 'vitest';
import { chatTranslations, t } from './chat-i18n';

function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return sourceFiles(path);
		if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts') || entry.name === 'chat-i18n.ts') {
			return [];
		}
		return [path];
	});
}

function usedKeys(): string[] {
	const keys = new Set<string>();
	for (const file of sourceFiles(__dirname)) {
		const source = readFileSync(file, 'utf-8');
		for (const match of source.matchAll(/data-i18n(?:-title)?="([^"]+)"/g)) {
			keys.add(match[1]);
		}
		for (const match of source.matchAll(/(?<![\w$.])t\(\s*['"]([A-Za-z][\w]*?)['"]\s*\)/g)) {
			keys.add(match[1]);
		}
	}
	return [...keys].sort();
}

describe('chat translations', () => {
	test('en and zh_CN have the same non-empty keys', () => {
		const en = chatTranslations.en;
		const zh = chatTranslations.zh_CN;

		expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
		for (const key of Object.keys(en)) {
			expect(en[key], `en.${key}`).toBeTruthy();
			expect(zh[key], `zh_CN.${key}`).toBeTruthy();
		}
	});

	test('every key used in chat source has a translation', () => {
		const keys = usedKeys();
		expect(keys.length).toBeGreaterThan(0);

		for (const key of keys) {
			expect(chatTranslations.en, `en.${key}`).toHaveProperty(key);
			expect(chatTranslations.zh_CN, `zh_CN.${key}`).toHaveProperty(key);
		}
	});

	test('falls back to English for other locales', () => {
		document.documentElement.lang = 'de';
		expect(t('chatTitle')).toBe(chatTranslations.en.chatTitle);

		document.documentElement.lang = 'zh_CN';
		expect(t('chatTitle')).toBe(chatTranslations.zh_CN.chatTitle);
	});
});
