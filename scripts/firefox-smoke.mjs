/**
 * Firefox smoke check.
 *
 * Firefox cannot be launched in every environment, so this verifies the
 * unpacked `dist_firefox` build statically: the MV3 manifest uses the
 * Firefox-specific shapes (background scripts instead of a service worker,
 * webRequestBlocking instead of declarativeNetRequest), and every file the
 * manifest references exists in the build.
 *
 * `npm run lint:firefox` runs Mozilla's `web-ext lint` on top of this.
 */

import fs from 'fs';
import path from 'path';

const ROOT = path.join(process.cwd());
const BUILD_DIR = path.join(ROOT, 'dist_firefox');
const CHROME_BUILD_DIR = path.join(ROOT, 'dist');

const errors = [];
const warnings = [];

function fail(message) {
	errors.push(message);
}

function readManifest(dir) {
	const file = path.join(dir, 'manifest.json');
	if (!fs.existsSync(file)) {
		fail(`missing ${path.relative(ROOT, file)}; run "npm run build:firefox" first`);
		return null;
	}
	try {
		return JSON.parse(fs.readFileSync(file, 'utf-8'));
	} catch (error) {
		fail(`cannot parse ${path.relative(ROOT, file)}: ${error.message}`);
		return null;
	}
}

function requireFile(dir, relativePath, label) {
	if (!fs.existsSync(path.join(dir, relativePath))) {
		fail(`${label} points at a missing file: ${relativePath}`);
	}
}

const manifest = readManifest(BUILD_DIR);
const chromeManifest = readManifest(CHROME_BUILD_DIR);

if (manifest) {
	if (manifest.manifest_version !== 3) fail(`manifest_version is ${manifest.manifest_version}, expected 3`);
	if (!manifest.browser_specific_settings?.gecko?.id) fail('browser_specific_settings.gecko.id is required for Firefox');

	// Firefox does not support a service worker background page in MV3.
	if (manifest.background?.service_worker) fail('background.service_worker must not be set for Firefox');
	if (!Array.isArray(manifest.background?.scripts) || manifest.background.scripts.length === 0) {
		fail('background.scripts is required for Firefox');
	} else {
		for (const script of manifest.background.scripts) requireFile(BUILD_DIR, script, 'background.scripts');
	}

	if (!Array.isArray(manifest.permissions) || !manifest.permissions.includes('storage')) {
		fail('the storage permission is required');
	}
	if (Array.isArray(manifest.permissions) && manifest.permissions.includes('declarativeNetRequest')) {
		fail('declarativeNetRequest is Chromium-only; Firefox uses webRequestBlocking');
	}
	if (!Array.isArray(manifest.permissions) || !manifest.permissions.includes('webRequestBlocking')) {
		fail('webRequestBlocking is required for the Firefox build');
	}

	if (manifest.action?.default_popup) requireFile(BUILD_DIR, manifest.action.default_popup, 'action.default_popup');
	if (manifest.options_ui?.page) requireFile(BUILD_DIR, manifest.options_ui.page, 'options_ui.page');
	for (const entry of manifest.content_scripts || []) {
		for (const script of entry.js || []) requireFile(BUILD_DIR, script, 'content_scripts');
		for (const style of entry.css || []) requireFile(BUILD_DIR, style, 'content_scripts');
	}
	for (const resource of manifest.web_accessible_resources || []) {
		for (const file of resource.resources || []) {
			if (file.includes('*')) continue;
			requireFile(BUILD_DIR, file, 'web_accessible_resources');
		}
	}
	for (const [size, file] of Object.entries(manifest.icons || {})) {
		requireFile(BUILD_DIR, file, `icons.${size}`);
	}

	if (chromeManifest && manifest.version !== chromeManifest.version) {
		fail(`Firefox version ${manifest.version} != Chromium version ${chromeManifest.version}`);
	}
}

console.log('Firefox smoke check');
console.log('-------------------');
if (manifest) {
	console.log(`Version: ${manifest.version}`);
	console.log(`Gecko id: ${manifest.browser_specific_settings?.gecko?.id || '(missing)'}`);
	console.log(`Background: ${(manifest.background?.scripts || []).join(', ') || '(missing)'}`);
	console.log(`Permissions: ${(manifest.permissions || []).join(', ')}`);
}

if (warnings.length > 0) {
	console.log('');
	for (const warning of warnings) console.log(`- warning: ${warning}`);
}

if (errors.length > 0) {
	console.error('');
	for (const error of errors) console.error(`- error: ${error}`);
	console.error(`\nFirefox smoke check failed with ${errors.length} error(s).`);
	process.exit(1);
}

console.log('\nFirefox build structure is valid.');
