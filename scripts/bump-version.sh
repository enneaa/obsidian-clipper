#!/usr/bin/env bash

# Set or verify the extension version in every file that stores it.
# Requires Node.js (already a dependency of this repository) and works on
# macOS, Linux and Windows (Git Bash), unlike `sed -i`.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

usage() {
	cat <<'EOF'
Usage:
  ./scripts/bump-version.sh <version>   Update every version file to <version>
  ./scripts/bump-version.sh --check     Verify that all version files agree

Updates:
  package.json
  src/manifest.chrome.json
  src/manifest.firefox.json
  src/manifest.safari.json
  xcode/Obsidian Web Clipper/Obsidian Web Clipper.xcodeproj/project.pbxproj
    MARKETING_VERSION and CURRENT_PROJECT_VERSION
EOF
}

if [ -z "${1:-}" ]; then
	usage
	exit 1
fi

if [ "$1" = "-h" ] || [ "$1" = "--help" ]; then
	usage
	exit 0
fi

node - "$ROOT_DIR" "$1" <<'NODE'
const fs = require('fs');
const path = require('path');

const root = process.argv[2];
const arg = process.argv[3];

const JSON_FILES = [
	'package.json',
	'src/manifest.chrome.json',
	'src/manifest.firefox.json',
	'src/manifest.safari.json',
];
const PBXPROJ = 'xcode/Obsidian Web Clipper/Obsidian Web Clipper.xcodeproj/project.pbxproj';

const abs = file => path.join(root, file);
const read = file => fs.readFileSync(abs(file), 'utf8');
const write = (file, content) => fs.writeFileSync(abs(file), content);

function fail(message) {
	console.error(`Error: ${message}`);
	process.exit(1);
}

function jsonVersion(file) {
	const match = read(file).match(/"version"\s*:\s*"([^"]+)"/);
	if (!match) fail(`no "version" field in ${file}`);
	return match[1];
}

function setJsonVersion(file, version) {
	const pattern = /("version"\s*:\s*")[^"]+(")/;
	if (!pattern.test(read(file))) fail(`no "version" field in ${file}`);
	write(file, read(file).replace(pattern, `$1${version}$2`));
}

function pbxValues(pattern) {
	return [...read(PBXPROJ).matchAll(pattern)].map(match => match[1]);
}

function uniqueTitle(values) {
	const [first] = values;
	return values.every(value => value === first) ? { value: first, consistent: true } : { value: values.join(', '), consistent: false };
}

function report() {
	const jsonVersions = JSON_FILES.map(file => ({ file, version: jsonVersion(file) }));
	const marketing = uniqueTitle(pbxValues(/MARKETING_VERSION = ([^;]+);/g));
	const project = uniqueTitle(pbxValues(/CURRENT_PROJECT_VERSION = ([^;]+);/g));

	const rows = [
		...jsonVersions.map(({ file, version }) => [file, version]),
		['MARKETING_VERSION', marketing.value],
		['CURRENT_PROJECT_VERSION', project.value],
	];
	const width = Math.max(...rows.map(([name]) => name.length));
	for (const [name, value] of rows) {
		console.log(`${name.padEnd(width)}  ${value}`);
	}
	console.log('');

	const errors = [];
	const packageVersion = jsonVersions[0].version;
	if (!/^\d+\.\d+\.\d+$/.test(packageVersion)) {
		errors.push(`package.json version "${packageVersion}" is not semver (X.Y.Z)`);
	}
	for (const { file, version } of jsonVersions.slice(1)) {
		if (version !== packageVersion) {
			errors.push(`${file} is ${version} but package.json is ${packageVersion}`);
		}
	}
	if (!marketing.consistent) {
		errors.push(`project.pbxproj has inconsistent MARKETING_VERSION values: ${marketing.value}`);
	} else if (marketing.value !== packageVersion) {
		errors.push(`project.pbxproj MARKETING_VERSION is ${marketing.value} but package.json is ${packageVersion}`);
	}
	if (!project.consistent) {
		errors.push(`project.pbxproj has inconsistent CURRENT_PROJECT_VERSION values: ${project.value}`);
	} else if (!/^\d+$/.test(project.value)) {
		errors.push(`project.pbxproj CURRENT_PROJECT_VERSION "${project.value}" is not an integer`);
	}

	return { errors, packageVersion };
}

if (arg === '--check') {
	const { errors } = report();
	if (errors.length > 0) {
		console.error('Version check failed:');
		for (const error of errors) console.error(`- ${error}`);
		process.exit(1);
	}
	console.log('All versions are consistent.');
	process.exit(0);
}

const NEW_VERSION = arg;
if (!/^\d+\.\d+\.\d+$/.test(NEW_VERSION)) {
	fail('version must be in semver format (X.Y.Z)');
}

// Report the state before changing anything, but continue if it is already inconsistent.
const before = report();
if (before.errors.length > 0) {
	console.warn('Warning: versions were inconsistent before bumping:');
	for (const error of before.errors) console.warn(`- ${error}`);
	console.warn('');
}

const oldVersion = before.packageVersion;
for (const file of JSON_FILES) {
	setJsonVersion(file, NEW_VERSION);
	console.log(`Updated ${file}: ${oldVersion} -> ${NEW_VERSION}`);
}

const pbx = read(PBXPROJ);
const marketingValues = pbxValues(/MARKETING_VERSION = ([^;]+);/g);
if (marketingValues.length === 0) fail(`no MARKETING_VERSION in ${PBXPROJ}`);
const updated = pbx.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${NEW_VERSION};`);
write(PBXPROJ, updated);
console.log(`Updated ${PBXPROJ} MARKETING_VERSION: ${marketingValues[0]} -> ${NEW_VERSION} (${marketingValues.length} occurrences)`);

const projectValues = pbxValues(/CURRENT_PROJECT_VERSION = ([^;]+);/g);
if (projectValues.length === 0) fail(`no CURRENT_PROJECT_VERSION in ${PBXPROJ}`);
const currentBuild = uniqueTitle(projectValues);
if (!currentBuild.consistent || !/^\d+$/.test(currentBuild.value)) {
	fail(`CURRENT_PROJECT_VERSION values are not a single integer: ${currentBuild.value}`);
}
const newBuild = String(Number(currentBuild.value) + 1);
write(PBXPROJ, read(PBXPROJ).replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${newBuild};`));
console.log(`Updated ${PBXPROJ} CURRENT_PROJECT_VERSION: ${currentBuild.value} -> ${newBuild} (${projectValues.length} occurrences)`);

console.log('');
const after = report();
if (after.errors.length > 0) {
	console.error('Version check failed after bumping:');
	for (const error of after.errors) console.error(`- ${error}`);
	process.exit(1);
}
console.log('All versions are consistent.');
NODE
