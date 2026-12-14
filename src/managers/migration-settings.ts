import { getMessage } from '../utils/i18n';
import { hideModal, showModal } from '../utils/modal-utils';
import { saveFile } from '../utils/file-utils';
import {
	MigrationPackage,
	MigrationPackageError,
	applyMigrationPackage,
	buildMigrationFileName,
	createMigrationPackage,
	parseMigrationPackage,
	previewMigrationPackage,
	serializeMigrationPackage,
} from '../utils/migration-package';
import { updatePropertyTypesList } from './property-types-manager';
import { updateTemplateList } from './template-ui';

let pendingPackage: MigrationPackage | null = null;

function createElement(tag: string, className: string, text?: string): HTMLElement {
	const element = document.createElement(tag);
	element.className = className;
	if (text !== undefined) element.textContent = text;
	return element;
}

function migrationErrorMessage(error: unknown): string {
	if (error instanceof MigrationPackageError) {
		switch (error.code) {
			case 'future_version':
				return getMessage('migrationFutureVersion');
			case 'invalid_template':
				return getMessage('migrationPreviewInvalidTemplates', [error.message]);
			case 'invalid_package':
				return getMessage('migrationInvalidPackage');
			default:
				return getMessage('migrationImportFailed');
		}
	}
	return getMessage('migrationImportFailed');
}

function readFileAsText(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result || ''));
		reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
		reader.readAsText(file);
	});
}

export async function exportMigrationPackageFile(): Promise<void> {
	try {
		const migrationPackage = await createMigrationPackage();
		await saveFile({
			content: serializeMigrationPackage(migrationPackage),
			fileName: buildMigrationFileName(migrationPackage.appVersion),
			mimeType: 'application/json',
			onError: (error) => console.error('Failed to export migration package:', error),
		});
		alert(getMessage('migrationExportSuccess'));
	} catch (error) {
		console.error('Failed to export migration package:', error);
		alert(getMessage('migrationExportFailed'));
	}
}

export function openMigrationPackagePicker(): void {
	const input = document.createElement('input');
	input.type = 'file';
	input.accept = '.json,application/json';
	input.addEventListener('change', () => {
		const file = input.files?.[0];
		if (file) {
			void importMigrationPackageFile(file);
		}
	});
	input.click();
}

export async function importMigrationPackageFile(file: File): Promise<void> {
	try {
		const content = await readFileAsText(file);
		const parsed = parseMigrationPackage(JSON.parse(content));
		pendingPackage = parsed;
		renderMigrationPreview(parsed);
		showModal(document.getElementById('migration-preview-modal'));
	} catch (error) {
		console.error('Failed to read migration package:', error);
		pendingPackage = null;
		alert(error instanceof SyntaxError
			? getMessage('migrationInvalidPackage')
			: migrationErrorMessage(error));
	}
}

function appendList(container: HTMLElement, items: string[], emptyMessage?: string): void {
	if (items.length === 0) {
		if (emptyMessage) container.appendChild(createElement('div', 'migration-preview-empty', emptyMessage));
		return;
	}
	const list = document.createElement('ul');
	list.className = 'migration-preview-list';
	for (const item of items) {
		list.appendChild(createElement('li', '', item));
	}
	container.appendChild(list);
}

function appendSection(container: HTMLElement, title: string): HTMLElement {
	const section = createElement('div', 'migration-preview-section');
	section.appendChild(createElement('h3', '', title));
	container.appendChild(section);
	return section;
}

function renderMigrationPreview(migrationPackage: MigrationPackage): void {
	const summary = document.getElementById('migration-preview-summary');
	const details = document.getElementById('migration-preview-details');
	const status = document.getElementById('migration-preview-status');
	const confirmBtn = document.getElementById('migration-preview-confirm-btn') as HTMLButtonElement | null;
	if (!summary || !details) return;

	const preview = previewMigrationPackage(migrationPackage);

	summary.textContent = getMessage('migrationPreviewSummary', [
		migrationPackage.exportedAt || '—',
		migrationPackage.appVersion || '—',
		String(migrationPackage.schemaVersion),
	]);

	details.textContent = '';

	const templateSection = appendSection(details, getMessage('migrationPreviewTemplates'));
	if (preview.templates.items.length === 0) {
		templateSection.appendChild(createElement('div', 'migration-preview-empty', getMessage('migrationPreviewNoTemplates')));
	} else {
		const list = document.createElement('ul');
		list.className = 'migration-preview-list';
		for (const item of preview.templates.items) {
			list.appendChild(createElement(
				'li',
				'',
				item.renamed
					? getMessage('migrationPreviewRenamed', [item.name, item.finalName])
					: item.finalName
			));
		}
		templateSection.appendChild(list);
	}

	if (preview.templates.invalid.length > 0) {
		templateSection.appendChild(createElement(
			'div',
			'migration-preview-warning',
			getMessage('migrationPreviewInvalidTemplates', [preview.templates.invalid.join(', ')])
		));
	}

	const propertySection = appendSection(details, getMessage('migrationPreviewProperties'));
	appendList(propertySection, preview.properties.added.map(name => getMessage('migrationPreviewPropertiesAdded', [name])));
	appendList(propertySection, preview.properties.overwritten.map(name => getMessage('migrationPreviewPropertiesOverwritten', [name])));
	if (preview.properties.added.length === 0 && preview.properties.overwritten.length === 0) {
		propertySection.appendChild(createElement('div', 'migration-preview-empty', getMessage('migrationPreviewNoProperties')));
	}

	const settingsSection = appendSection(details, getMessage('migrationPreviewSettings'));
	if (preview.settings.general) settingsSection.appendChild(createElement('div', 'migration-preview-line', getMessage('migrationPreviewGeneral')));
	if (preview.settings.reader) settingsSection.appendChild(createElement('div', 'migration-preview-line', getMessage('migrationPreviewReader')));
	if (preview.settings.interpreter) settingsSection.appendChild(createElement('div', 'migration-preview-line', getMessage('migrationPreviewInterpreter')));
	if (preview.providersRequiringKey.length > 0) {
		settingsSection.appendChild(createElement(
			'div',
			'migration-preview-warning',
			getMessage('migrationPreviewProviders', [preview.providersRequiringKey.map(provider => provider.name).join(', ')])
		));
	}

	if (status) {
		status.className = 'migration-preview-status';
		status.textContent = '';
	}
	if (confirmBtn) {
		confirmBtn.disabled = preview.templates.invalid.length > 0;
	}
	const cancelBtn = document.getElementById('migration-preview-cancel-btn') as HTMLButtonElement | null;
	if (cancelBtn) cancelBtn.disabled = false;
}

export function closeMigrationPreview(): void {
	pendingPackage = null;
	hideModal(document.getElementById('migration-preview-modal'));
}

async function confirmMigrationImport(): Promise<void> {
	const modal = document.getElementById('migration-preview-modal');
	const confirmBtn = document.getElementById('migration-preview-confirm-btn') as HTMLButtonElement | null;
	const cancelBtn = document.getElementById('migration-preview-cancel-btn') as HTMLButtonElement | null;
	const status = document.getElementById('migration-preview-status');
	if (!pendingPackage || !modal) return;

	if (confirmBtn) confirmBtn.disabled = true;
	if (cancelBtn) cancelBtn.disabled = true;
	if (status) {
		status.className = 'migration-preview-status';
		status.textContent = '';
	}

	try {
		await applyMigrationPackage(pendingPackage);
		pendingPackage = null;
		hideModal(modal);
		updateTemplateList();
		updatePropertyTypesList();
		alert(getMessage('migrationImportSuccess'));
		window.location.reload();
	} catch (error) {
		console.error('Failed to import migration package:', error);
		if (confirmBtn) confirmBtn.disabled = false;
		if (cancelBtn) cancelBtn.disabled = false;
		if (status) {
			status.className = 'migration-preview-status is-error';
			status.textContent = migrationErrorMessage(error);
		}
	}
}

/**
 * Wire the export/import rows in General settings and the preview modal.
 */
export function initializeMigrationSettings(): void {
	document.getElementById('export-migration-package-btn')?.addEventListener('click', () => {
		void exportMigrationPackageFile();
	});
	document.getElementById('import-migration-package-btn')?.addEventListener('click', () => {
		openMigrationPackagePicker();
	});
	document.getElementById('migration-preview-close-btn')?.addEventListener('click', closeMigrationPreview);
	document.getElementById('migration-preview-cancel-btn')?.addEventListener('click', closeMigrationPreview);
	document.getElementById('migration-preview-confirm-btn')?.addEventListener('click', () => {
		void confirmMigrationImport();
	});
}
