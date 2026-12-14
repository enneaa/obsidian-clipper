import path from 'path';
import fs from 'fs';
import { cloudTranslations } from '../src/ext/cloud/cloud-i18n';
import { chatTranslations } from '../src/ext/chat/chat-i18n';

interface Message {
	message: string;
	placeholders?: {
		[key: string]: {
			content: string;
		};
	};
}

interface Messages {
	[key: string]: Message;
}

const ROOT_DIR = path.join(__dirname, '..');
const LOCALES_DIR = path.join(ROOT_DIR, 'src/_locales');
const SRC_DIR = path.join(ROOT_DIR, 'src');

// locales that must be complete. Other locales fall back to English at runtime.
const REQUIRED_COMPLETE_LOCALES = ['en', 'zh_CN'];

// Tier B locales are maintained translations: they must cover every English key.
// Tier C locales are community translations: missing keys fall back to English.
const TIER_B_LOCALES = ['de', 'es', 'fr', 'it', 'ja', 'ko', 'pt_BR', 'ru'];

function readMessages(locale: string): Messages {
	const file = path.join(LOCALES_DIR, locale, 'messages.json');
	return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

async function findUsedMessages(srcDir: string): Promise<Set<string>> {
	const usedKeys = new Set<string>();
	const messagePattern = /getMessage\(['"]([^'"]+)['"]/g;
	const i18nPattern = /data-i18n(?:-title)?="([^"]+)"/g;
	const i18nTitlePattern = /data-i18n(?:-title)?="([^"]+)"/g;
	const manifestPattern = /__MSG_([A-Za-z0-9_]+)__/g;
	const showErrorPattern = /showError\(['"]([^'"]+)['"]/g;
	const translatePattern = /(?<![\w$.])t\(\s*['"]([A-Za-z][\w]*?)['"]\s*\)/g;

	const searchFiles = async (dir: string) => {
		const files = await fs.promises.readdir(dir);

		for (const file of files) {
			const fullPath = path.join(dir, file);
			const stat = await fs.promises.stat(fullPath);

			if (stat.isDirectory()) {
				await searchFiles(fullPath);
			} else if (/\.(ts|js|tsx|jsx|html|json)$/.test(file)) {
				const content = await fs.promises.readFile(fullPath, 'utf-8');

				let match;
				while ((match = messagePattern.exec(content)) !== null) {
					usedKeys.add(match[1]);
				}
				while ((match = i18nPattern.exec(content)) !== null) {
					usedKeys.add(match[1]);
				}
				if (file.includes('manifest.')) {
					while ((match = manifestPattern.exec(content)) !== null) {
						usedKeys.add(match[1]);
					}
				}
				if (file.includes('modal') || file.includes('settings.html')) {
					while ((match = i18nTitlePattern.exec(content)) !== null) {
						usedKeys.add(match[1]);
					}
				}
				while ((match = showErrorPattern.exec(content)) !== null) {
					// showError also accepts literal text; only identifiers are message keys.
					if (/^[A-Za-z][A-Za-z0-9_]*$/.test(match[1])) usedKeys.add(match[1]);
				}
				// Extension modules ship their own translation tables.
				if (fullPath.includes(path.join('ext', 'cloud')) || fullPath.includes(path.join('ext', 'chat'))) {
					while ((match = translatePattern.exec(content)) !== null) {
						usedKeys.add(match[1]);
					}
				}
			}
		}
	};

	await searchFiles(srcDir);

	// Manifests live in src/ and are matched above; also scan the repository root for safety.
	const rootFiles = await fs.promises.readdir(ROOT_DIR);
	for (const file of rootFiles) {
		if (file.startsWith('manifest.') && file.endsWith('.json')) {
			const content = await fs.promises.readFile(path.join(ROOT_DIR, file), 'utf-8');
			for (const match of content.matchAll(manifestPattern)) {
				usedKeys.add(match[1]);
			}
		}
	}

	return usedKeys;
}

function diffKeys(source: Record<string, unknown>, target: Record<string, unknown>): { missing: string[]; extra: string[] } {
	const sourceKeys = Object.keys(source);
	const targetKeys = Object.keys(target);
	return {
		missing: sourceKeys.filter(key => !(key in target)),
		extra: targetKeys.filter(key => !(key in source)),
	};
}

async function checkUnusedStrings(): Promise<void> {
	const errors: string[] = [];
	const warnings: string[] = [];

	const usedKeys = await findUsedMessages(SRC_DIR);
	const sourceMessages = readMessages('en');

	// 1. Keys used in source but missing from the English locale (would render as a bare key).
	const externalKeys = new Set([
		...Object.keys(cloudTranslations.en),
		...Object.keys(chatTranslations.en),
	]);
	const bareKeys = [...usedKeys]
		.filter(key => !(key in sourceMessages) && !externalKeys.has(key))
		.sort();
	if (bareKeys.length > 0) {
		errors.push(`Keys referenced in source but missing from en/messages.json:\n${bareKeys.map(key => `  - ${key}`).join('\n')}`);
	}

	// 2. Unused English strings (informational).
	const unusedKeys = Object.keys(sourceMessages).filter(key => !usedKeys.has(key));
	if (unusedKeys.length > 0) {
		warnings.push(`Unused strings (${unusedKeys.length}):\n${unusedKeys.map(key => `  - ${key}: "${sourceMessages[key].message}"`).join('\n')}`);
	}

	// 3. Empty message values.
	const emptyKeys = Object.keys(sourceMessages).filter(key => !String(sourceMessages[key].message ?? '').trim());
	if (emptyKeys.length > 0) {
		errors.push(`Empty messages in en: ${emptyKeys.join(', ')}`);
	}

	// 4. Required locales must match English exactly.
	for (const locale of REQUIRED_COMPLETE_LOCALES) {
		if (locale === 'en') continue;
		const messages = readMessages(locale);
		const { missing, extra } = diffKeys(sourceMessages, messages);
		if (missing.length > 0) {
			errors.push(`Missing keys in ${locale}/messages.json:\n${missing.map(key => `  - ${key}`).join('\n')}`);
		}
		if (extra.length > 0) {
			warnings.push(`Keys in ${locale}/messages.json that are not in en:\n${extra.map(key => `  - ${key}`).join('\n')}`);
		}
		const empty = Object.keys(messages).filter(key => !String(messages[key].message ?? '').trim());
		if (empty.length > 0) {
			errors.push(`Empty messages in ${locale}: ${empty.join(', ')}`);
		}
	}

	// 5. Tier B locales must be complete; other locales may fall back to English.
	// Every key used in source exists in en (checked above), so a locale that is
	// missing a key renders the English text, never the bare key name.
	const otherLocales = fs.readdirSync(LOCALES_DIR, { withFileTypes: true })
		.filter(entry => entry.isDirectory() && !REQUIRED_COMPLETE_LOCALES.includes(entry.name))
		.map(entry => entry.name)
		.sort();
	for (const locale of otherLocales) {
		const messages = readMessages(locale);
		const { missing, extra } = diffKeys(sourceMessages, messages);
		const empty = Object.keys(messages).filter(key => !String(messages[key].message ?? '').trim());
		if (empty.length > 0) {
			errors.push(`Empty messages in ${locale}: ${empty.join(', ')}`);
		}
		if (TIER_B_LOCALES.includes(locale)) {
			if (missing.length > 0) {
				errors.push(`Missing keys in Tier B locale ${locale}/messages.json:\n${missing.map(key => `  - ${key}`).join('\n')}`);
			}
			if (extra.length > 0) {
				warnings.push(`Keys in ${locale}/messages.json that are not in en:\n${extra.map(key => `  - ${key}`).join('\n')}`);
			}
		} else {
			warnings.push(`${locale}: ${missing.length} key(s) fall back to English`);
		}
	}

	// 6. Cloud and chat modules keep their own tables; both locales must be complete.
	for (const [name, table] of [['cloud', cloudTranslations], ['chat', chatTranslations]] as const) {
		const en = table.en;
		const zh = table.zh_CN;
		const { missing, extra } = diffKeys(en, zh);
		if (missing.length > 0) {
			errors.push(`Missing ${name} translations in zh_CN: ${missing.join(', ')}`);
		}
		if (extra.length > 0) {
			warnings.push(`Extra ${name} translations in zh_CN: ${extra.join(', ')}`);
		}
	}

	console.log('\nLocalization report');
	console.log('-------------------');
	const totalStrings = Object.keys(sourceMessages).length;
	console.log(`English strings: ${totalStrings}`);
	console.log(`Keys used in source: ${usedKeys.size}`);
	console.log(`Unused strings: ${unusedKeys.length}`);
	console.log(`Coverage: ${(((totalStrings - unusedKeys.length) / totalStrings) * 100).toFixed(1)}%`);
	console.log(`Tier B locales (must be complete): ${TIER_B_LOCALES.join(', ')}`);
	console.log('Tier C locales fall back to English; every used key exists in en, so no bare key is rendered.');

	if (warnings.length > 0) {
		console.log('\nWarnings:');
		for (const warning of warnings) console.log(`- ${warning}`);
	}

	if (errors.length > 0) {
		console.error('\nErrors:');
		for (const error of errors) console.error(`- ${error}`);
		console.error(`\nLocalization check failed with ${errors.length} error(s).`);
		process.exit(1);
	}

	console.log('\nNo localization errors found.');
}

checkUnusedStrings().catch(error => {
	console.error('Error checking strings:', error);
	process.exit(1);
});
