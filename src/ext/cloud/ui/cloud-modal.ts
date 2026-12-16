/**
 * Cloud Editor Modal
 * Modal for editing cloud target configurations
 */

import { showModal, hideModal } from '../../../utils/modal-utils';
import { initializeIcons } from '../../../icons/icons';
import { CloudTarget, CloudTargetType, TickTickRegion } from '../types';
import { ALL_TARGETS, testCloudConnection } from '../upload';
import { generateId, setSecretIfProvided, getSecret } from '../adapters/base';
import { TickTickClient } from '../clients/ticktick-client';
import { renderCloudTargetList } from './cloud-settings';
import { buildProjectOptions } from './ticktick-project';
import { t } from '../cloud-i18n';

let editingTarget: CloudTarget | null = null;
let isEditing = false;

/**
 * Open cloud editor modal
 */
export function openCloudEditorModal(targetType?: CloudTargetType, existingConfig?: CloudTarget): void {
	const modal = document.getElementById('cloud-modal');
	if (!modal) return;

	editingTarget = existingConfig || null;
	isEditing = existingConfig !== undefined;

	const titleElement = modal.querySelector('.modal-title');
	if (titleElement) {
		titleElement.setAttribute('data-i18n', isEditing ? 'cloudEditTarget' : 'cloudAddTarget');
	}

	const typeSelect = document.getElementById('cloud-type') as HTMLSelectElement;
	const nameInput = document.getElementById('cloud-name') as HTMLInputElement;
	const typeFieldsContainer = document.getElementById('cloud-type-fields');

	if (!typeSelect || !nameInput || !typeFieldsContainer) return;

	typeSelect.textContent = '';
	ALL_TARGETS.forEach(adapter => {
		const option = document.createElement('option');
		option.value = adapter.type;
		option.textContent = adapter.typeLabel;
		typeSelect.appendChild(option);
	});

	const initialType = existingConfig?.type || targetType || ALL_TARGETS[0].type;
	typeSelect.value = initialType;

	if (existingConfig) {
		nameInput.value = existingConfig.name || '';
	} else {
		nameInput.value = '';
	}

	renderTypeFields(initialType, existingConfig);

	typeSelect.onchange = () => {
		renderTypeFields(typeSelect.value as CloudTargetType);
	};

	const saveBtn = modal.querySelector('.cloud-save-btn');
	const testBtn = modal.querySelector('.cloud-test-btn');
	const cancelBtn = modal.querySelector('.cloud-cancel-btn');

	const newSaveBtn = saveBtn?.cloneNode(true);
	const newTestBtn = testBtn?.cloneNode(true);
	const newCancelBtn = cancelBtn?.cloneNode(true);

	if (saveBtn && newSaveBtn) {
		saveBtn.parentNode?.replaceChild(newSaveBtn, saveBtn);
	}
	if (testBtn && newTestBtn) {
		testBtn.parentNode?.replaceChild(newTestBtn, testBtn);
	}
	if (cancelBtn && newCancelBtn) {
		cancelBtn.parentNode?.replaceChild(newCancelBtn, cancelBtn);
	}

	newSaveBtn?.addEventListener('click', async () => {
		await handleSave();
	});

	newTestBtn?.addEventListener('click', async () => {
		await handleTest();
	});

	newCancelBtn?.addEventListener('click', () => {
		hideModal(modal);
	});

	initializeIcons(modal);
	showModal(modal);
}

function renderTypeFields(type: CloudTargetType, existingConfig?: CloudTarget): void {
	const container = document.getElementById('cloud-type-fields');
	if (!container) return;

	const isEditing = existingConfig !== undefined;
	const config: any = existingConfig || {};

	switch (type) {
		case 'gitRepo':
			container.innerHTML = `
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-provider" data-i18n="cloudLabelProvider">Provider</label>
						<div class="setting-item-description" data-i18n="cloudProviderDescription">Git hosting provider.</div>
					</div>
					<div class="setting-item-control">
						<select id="cloud-provider" class="dropdown">
							<option value="github" ${config.provider === 'github' ? 'selected' : ''}>GitHub</option>
							<option value="gitee" ${config.provider === 'gitee' ? 'selected' : ''}>Gitee</option>
						</select>
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-owner" data-i18n="cloudLabelOwner">Owner</label>
						<div class="setting-item-description" data-i18n="cloudOwnerDescription">Username or organization name.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-owner" value="${config.owner || ''}" placeholder="username" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-repo" data-i18n="cloudLabelRepo">Repository</label>
						<div class="setting-item-description" data-i18n="cloudRepoDescription">Repository name.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-repo" value="${config.repo || ''}" placeholder="my-notes" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-branch" data-i18n="cloudLabelBranch">Branch</label>
						<div class="setting-item-description" data-i18n="cloudBranchDescription">Branch to save notes to.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-branch" value="${config.branch || 'main'}" placeholder="main" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-path" data-i18n="cloudLabelPath">Default path</label>
						<div class="setting-item-description" data-i18n="cloudPathDescription">Default directory for saved notes.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-path" value="${config.defaultPath || ''}" placeholder="notes" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-token" data-i18n="cloudLabelToken">Token</label>
						<div class="setting-item-description" data-i18n="cloudTokenDescription">Personal access token with repo access.</div>
					</div>
					<div class="setting-item-control">
						<input type="password" id="cloud-token" placeholder="${isEditing ? '(unchanged)' : 'Personal access token'}" />
					</div>
				</div>
			`;
			break;

		case 'webdav':
			container.innerHTML = `
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-url" data-i18n="cloudLabelUrl">URL</label>
						<div class="setting-item-description" data-i18n="cloudUrlDescription">WebDAV server URL.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-url" value="${config.url || ''}" placeholder="https://webdav.example.com" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-username" data-i18n="cloudLabelUsername">Username</label>
						<div class="setting-item-description" data-i18n="cloudUsernameDescription">WebDAV username.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-username" value="${config.username || ''}" placeholder="username" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-path" data-i18n="cloudLabelPath">Default path</label>
						<div class="setting-item-description" data-i18n="cloudPathDescription">Default directory for saved notes.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-path" value="${config.defaultPath || ''}" placeholder="notes" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-token" data-i18n="cloudLabelPassword">Password</label>
						<div class="setting-item-description" data-i18n="cloudPasswordDescription">WebDAV password.</div>
					</div>
					<div class="setting-item-control">
						<input type="password" id="cloud-token" placeholder="${isEditing ? '(unchanged)' : 'Password'}" />
					</div>
				</div>
			`;
			break;

		case 's3':
			container.innerHTML = `
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-endpoint" data-i18n="cloudLabelEndpoint">Endpoint</label>
						<div class="setting-item-description" data-i18n="cloudEndpointDescription">S3-compatible endpoint URL.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-endpoint" value="${config.endpoint || ''}" placeholder="https://s3.amazonaws.com" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-bucket" data-i18n="cloudLabelBucket">Bucket</label>
						<div class="setting-item-description" data-i18n="cloudBucketDescription">S3 bucket name.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-bucket" value="${config.bucket || ''}" placeholder="my-bucket" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-region" data-i18n="cloudLabelRegion">Region</label>
						<div class="setting-item-description" data-i18n="cloudRegionDescription">S3 region.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-region" value="${config.region || 'us-east-1'}" placeholder="us-east-1" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-path-style" data-i18n="cloudLabelPathStyle">Path-style URL</label>
						<div class="setting-item-description" data-i18n="cloudPathStyleDescription">Use path-style URLs instead of virtual-hosted style.</div>
					</div>
					<div class="setting-item-control">
						<div class="checkbox-container">
							<input type="checkbox" id="cloud-path-style" ${config.pathStyle !== false ? 'checked' : ''} />
						</div>
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-path" data-i18n="cloudLabelPath">Default path</label>
						<div class="setting-item-description" data-i18n="cloudPathDescription">Default directory for saved notes.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-path" value="${config.defaultPath || ''}" placeholder="notes" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-access-key" data-i18n="cloudLabelAccessKey">Access Key</label>
						<div class="setting-item-description" data-i18n="cloudAccessKeyDescription">S3 access key ID.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-access-key" placeholder="${isEditing ? '(unchanged)' : 'Access key ID'}" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-secret-key" data-i18n="cloudLabelSecretKey">Secret Key</label>
						<div class="setting-item-description" data-i18n="cloudSecretKeyDescription">S3 secret access key.</div>
					</div>
					<div class="setting-item-control">
						<input type="password" id="cloud-secret-key" placeholder="${isEditing ? '(unchanged)' : 'Secret access key'}" />
					</div>
				</div>
			`;
			break;

		case 'fastNote':
			container.innerHTML = `
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-endpoint" data-i18n="cloudLabelEndpoint">Endpoint</label>
						<div class="setting-item-description" data-i18n="cloudEndpointDescription">Fast Note Sync server URL.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-endpoint" value="${config.endpoint || ''}" placeholder="https://fastnote.example.com" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-username" data-i18n="cloudLabelUsername">Username</label>
						<div class="setting-item-description" data-i18n="cloudUsernameDescription">Fast Note username.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-username" value="${config.username || ''}" placeholder="username" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-note-id" data-i18n="cloudLabelNoteId">Note ID</label>
						<div class="setting-item-description" data-i18n="cloudNoteIdDescription">Target note ID (optional).</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-note-id" value="${config.noteId || ''}" placeholder="note-id" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-token" data-i18n="cloudLabelPassword">Password</label>
						<div class="setting-item-description" data-i18n="cloudPasswordDescription">Fast Note password.</div>
					</div>
					<div class="setting-item-control">
						<input type="password" id="cloud-token" placeholder="${isEditing ? '(unchanged)' : 'Password'}" />
					</div>
				</div>
			`;
			break;

		case 'siyuan':
			container.innerHTML = `
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-endpoint" data-i18n="cloudLabelEndpoint">Endpoint</label>
						<div class="setting-item-description" data-i18n="cloudSiyuanEndpointDescription">SiYuan API endpoint.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-endpoint" value="${config.endpoint || ''}" placeholder="http://127.0.0.1:6806" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-token" data-i18n="cloudLabelToken">Token</label>
						<div class="setting-item-description" data-i18n="cloudSiyuanTokenDescription">SiYuan API token from Settings → About.</div>
					</div>
					<div class="setting-item-control">
						<input type="password" id="cloud-token" placeholder="${isEditing ? '(unchanged)' : 'API token'}" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-notebook" data-i18n="cloudLabelNotebook">Notebook</label>
						<div class="setting-item-description" data-i18n="cloudNotebookDescription">SiYuan notebook name or ID.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-notebook" value="${config.notebook || ''}" placeholder="My Notebook" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-path" data-i18n="cloudLabelPath">Default path</label>
						<div class="setting-item-description" data-i18n="cloudPathDescription">Default directory for saved notes.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-path" value="${config.defaultPath || ''}" placeholder="/WebClipper" />
					</div>
				</div>
			`;
			break;

		case 'ticktick':
			container.innerHTML = `
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-ticktick-region" data-i18n="cloudTickTickLabelRegion">Region</label>
						<div class="setting-item-description" data-i18n="cloudTickTickRegionDescription">TickTick.com for the international version, Dida365.com for the China version.</div>
					</div>
					<div class="setting-item-control">
						<select id="cloud-ticktick-region" class="dropdown">
							<option value="global" ${config.region !== 'china' ? 'selected' : ''}>TickTick (ticktick.com)</option>
							<option value="china" ${config.region === 'china' ? 'selected' : ''}>滴答清单 (dida365.com)</option>
						</select>
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-token" data-i18n="cloudTickTickLabelToken">API Token</label>
						<div class="setting-item-description" data-i18n="cloudTickTickTokenDescription">Personal API token from TickTick Settings → Integrations → API.</div>
					</div>
					<div class="setting-item-control">
						<input type="password" id="cloud-token" placeholder="${isEditing ? '(unchanged)' : 'API token'}" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-ticktick-project-select" data-i18n="cloudTickTickLabelProject">Default project</label>
						<div class="setting-item-description" id="cloud-ticktick-project-status">${t('cloudTickTickProjectDescription')}</div>
					</div>
					<div class="setting-item-control" id="cloud-ticktick-project-control">
						<select id="cloud-ticktick-project-select" class="dropdown"></select>
						<button type="button" id="cloud-ticktick-refresh" class="clickable-icon" aria-label="${t('cloudTickTickRefreshProjects')}" title="${t('cloudTickTickRefreshProjects')}">
							<i data-lucide="refresh-cw"></i>
						</button>
					</div>
				</div>
				<div class="add-btn" id="cloud-ticktick-manual-toggle-row" hidden>
					<a id="cloud-ticktick-manual-toggle" href="#">${t('cloudTickTickManualEntry')}</a>
				</div>
				<div class="setting-item" id="cloud-ticktick-manual-row" hidden>
					<div class="setting-item-info">
						<label for="cloud-ticktick-project-manual" data-i18n="cloudTickTickLabelProjectId">Project ID</label>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-ticktick-project-manual" placeholder="Project ID" />
					</div>
				</div>
				<input type="hidden" id="cloud-ticktick-project-id" value="${config.projectId || ''}" />
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-ticktick-tags" data-i18n="cloudTickTickLabelTags">Default tags</label>
						<div class="setting-item-description" data-i18n="cloudTickTickTagsDescription">Comma-separated tags added to each task. Optional.</div>
					</div>
					<div class="setting-item-control">
						<input type="text" id="cloud-ticktick-tags" value="${(config.tags || []).join(', ')}" placeholder="tag1, tag2" />
					</div>
				</div>
				<div class="setting-item">
					<div class="setting-item-info">
						<label for="cloud-ticktick-priority" data-i18n="cloudTickTickLabelPriority">Default priority</label>
						<div class="setting-item-description" data-i18n="cloudTickTickPriorityDescription">Priority for new tasks.</div>
					</div>
					<div class="setting-item-control">
						<select id="cloud-ticktick-priority" class="dropdown">
							<option value="0" ${(config.priority || 0) === 0 ? 'selected' : ''}>${t('cloudTickTickPriorityNone')}</option>
							<option value="1" ${config.priority === 1 ? 'selected' : ''}>${t('cloudTickTickPriorityLow')}</option>
							<option value="3" ${config.priority === 3 ? 'selected' : ''}>${t('cloudTickTickPriorityMedium')}</option>
							<option value="5" ${config.priority === 5 ? 'selected' : ''}>${t('cloudTickTickPriorityHigh')}</option>
						</select>
					</div>
				</div>
			`;
			break;
	}

	initializeIcons(container);

	if (type === 'ticktick') {
		void initializeTickTickProjectLoader();
	}
}

/**
 * Project picker: the dropdown plus a refresh button is the default path.
 * Manual ID entry only appears when loading fails, or on demand, and a saved
 * project that is missing from the list is kept so editing never loses it.
 */
async function initializeTickTickProjectLoader(): Promise<void> {
	const tokenInput = document.getElementById('cloud-token') as HTMLInputElement;
	const regionSelect = document.getElementById('cloud-ticktick-region') as HTMLSelectElement;
	const projectSelect = document.getElementById('cloud-ticktick-project-select') as HTMLSelectElement;
	const refreshButton = document.getElementById('cloud-ticktick-refresh') as HTMLButtonElement;
	const status = document.getElementById('cloud-ticktick-project-status') as HTMLElement;
	const hiddenInput = document.getElementById('cloud-ticktick-project-id') as HTMLInputElement;
	const manualRow = document.getElementById('cloud-ticktick-manual-row') as HTMLElement;
	const manualToggleRow = document.getElementById('cloud-ticktick-manual-toggle-row') as HTMLElement;
	const manualToggle = document.getElementById('cloud-ticktick-manual-toggle') as HTMLAnchorElement;
	const manualInput = document.getElementById('cloud-ticktick-project-manual') as HTMLInputElement;

	if (!tokenInput || !regionSelect || !projectSelect || !refreshButton || !status || !hiddenInput
		|| !manualRow || !manualToggleRow || !manualToggle || !manualInput) {
		return;
	}

	const description = t('cloudTickTickProjectDescription');

	const setStatus = (text: string) => {
		status.textContent = text;
	};

	if (projectSelect.options.length === 0) {
		const placeholder = document.createElement('option');
		placeholder.value = '';
		placeholder.textContent = t('cloudTickTickSelectProject');
		projectSelect.appendChild(placeholder);
	}

	const loadProjects = async (): Promise<void> => {
		let token = tokenInput.value.trim();
		if (!token && editingTarget) {
			token = (await getSecret('ticktick', editingTarget.id)) || '';
		}
		if (!token) {
			setStatus(t('cloudTickTickProjectTokenHint'));
			return;
		}
		if (refreshButton.getAttribute('aria-busy') === 'true') return;

		refreshButton.setAttribute('aria-busy', 'true');
		refreshButton.disabled = true;
		setStatus(t('cloudTickTickLoadingProjects'));

		try {
			const client = new TickTickClient({
				region: regionSelect.value as TickTickRegion,
				token,
				projectId: hiddenInput.value.trim()
			});
			const projects = await client.listProjects();
			const { options, currentMissing } = buildProjectOptions(projects, hiddenInput.value, {
				select: t('cloudTickTickSelectProject'),
				missing: t('cloudTickTickProjectMissing'),
				closed: t('cloudTickTickClosed')
			});

			projectSelect.textContent = '';
			for (const option of options) {
				const element = document.createElement('option');
				element.value = option.value;
				element.textContent = option.label;
				element.selected = option.selected;
				projectSelect.appendChild(element);
			}

			// Loading worked, so the escape hatch is no longer needed.
			manualToggleRow.hidden = true;
			manualRow.hidden = true;

			if (projects.length === 0) {
				setStatus(t('cloudTickTickNoProjects'));
			} else if (currentMissing) {
				setStatus(t('cloudTickTickProjectMissingHint'));
			} else {
				setStatus(description);
			}
		} catch (error) {
			const detail = error instanceof Error ? error.message : '';
			setStatus(`${t('cloudTickTickLoadProjectsFailed')}${detail ? ` ${t(detail)}` : ''}`);
			// Keep the dropdown and the saved value; offer the manual ID instead.
			manualToggleRow.hidden = false;
			manualInput.value = hiddenInput.value;
		} finally {
			refreshButton.removeAttribute('aria-busy');
			refreshButton.disabled = false;
		}
	};

	refreshButton.addEventListener('click', () => {
		void loadProjects();
	});

	projectSelect.addEventListener('change', () => {
		hiddenInput.value = projectSelect.value;
		manualInput.value = projectSelect.value;
	});

	manualInput.addEventListener('input', () => {
		hiddenInput.value = manualInput.value.trim();
	});

	manualToggle.addEventListener('click', (event) => {
		event.preventDefault();
		manualRow.hidden = !manualRow.hidden;
		if (!manualRow.hidden) {
			manualInput.value = hiddenInput.value;
			manualInput.focus();
		}
	});

	if (editingTarget) {
		await loadProjects();
	} else {
		setStatus(t('cloudTickTickProjectTokenHint'));
	}
}

function collectFormData(): { config: CloudTarget | null; secret: string; error: string | null } {
	const typeSelect = document.getElementById('cloud-type') as HTMLSelectElement;
	const nameInput = document.getElementById('cloud-name') as HTMLInputElement;
	const type = typeSelect?.value as CloudTargetType;
	const name = nameInput?.value?.trim();

	if (!name) {
		return { config: null, secret: '', error: t('cloudNameRequired') };
	}

	const id = editingTarget?.id || generateId();
	const defaultPathInput = document.getElementById('cloud-path') as HTMLInputElement;
	const defaultPath = defaultPathInput?.value?.trim() || undefined;

	let config: CloudTarget | null = null;
	let secret = '';

	switch (type) {
		case 'gitRepo':
			const providerSelect = document.getElementById('cloud-provider') as HTMLSelectElement;
			const ownerInput = document.getElementById('cloud-owner') as HTMLInputElement;
			const repoInput = document.getElementById('cloud-repo') as HTMLInputElement;
			const branchInput = document.getElementById('cloud-branch') as HTMLInputElement;
			const tokenInput = document.getElementById('cloud-token') as HTMLInputElement;

			const provider = providerSelect?.value as 'github' | 'gitee';
			const owner = ownerInput?.value?.trim();
			const repo = repoInput?.value?.trim();
			const branch = branchInput?.value?.trim() || 'main';

			if (!owner || !repo) {
				return { config: null, secret: '', error: t('cloudOwnerRepoRequired') };
			}

			config = {
				type: 'gitRepo',
				id,
				name,
				provider,
				owner,
				repo,
				branch,
				defaultPath
			};
			secret = tokenInput?.value || '';
			break;

		case 'webdav':
			const urlInput = document.getElementById('cloud-url') as HTMLInputElement;
			const usernameInput = document.getElementById('cloud-username') as HTMLInputElement;
			const webdavTokenInput = document.getElementById('cloud-token') as HTMLInputElement;

			const url = urlInput?.value?.trim();
			const username = usernameInput?.value?.trim();

			if (!url) {
				return { config: null, secret: '', error: t('cloudUrlRequired') };
			}

			config = {
				type: 'webdav',
				id,
				name,
				url,
				username,
				defaultPath
			};
			secret = webdavTokenInput?.value || '';
			break;

		case 's3':
			const endpointInput = document.getElementById('cloud-endpoint') as HTMLInputElement;
			const bucketInput = document.getElementById('cloud-bucket') as HTMLInputElement;
			const regionInput = document.getElementById('cloud-region') as HTMLInputElement;
			const pathStyleInput = document.getElementById('cloud-path-style') as HTMLInputElement;
			const accessKeyInput = document.getElementById('cloud-access-key') as HTMLInputElement;
			const secretKeyInput = document.getElementById('cloud-secret-key') as HTMLInputElement;

			const endpoint = endpointInput?.value?.trim();
			const bucket = bucketInput?.value?.trim();
			const region = regionInput?.value?.trim() || 'us-east-1';
			const pathStyle = pathStyleInput?.checked ?? true;

			if (!endpoint || !bucket) {
				return { config: null, secret: '', error: t('cloudEndpointBucketRequired') };
			}

			config = {
				type: 's3',
				id,
				name,
				endpoint,
				bucket,
				region,
				pathStyle,
				defaultPath
			};

			const accessKey = accessKeyInput?.value || '';
			const secretKey = secretKeyInput?.value || '';
			secret = accessKey && secretKey ? JSON.stringify({ accessKey, secretKey }) : '';
			break;

		case 'fastNote':
			const fnEndpointInput = document.getElementById('cloud-endpoint') as HTMLInputElement;
			const fnUsernameInput = document.getElementById('cloud-username') as HTMLInputElement;
			const noteIdInput = document.getElementById('cloud-note-id') as HTMLInputElement;
			const fnTokenInput = document.getElementById('cloud-token') as HTMLInputElement;

			const fnEndpoint = fnEndpointInput?.value?.trim();
			const fnUsername = fnUsernameInput?.value?.trim();
			const noteId = noteIdInput?.value?.trim() || undefined;

			if (!fnEndpoint) {
				return { config: null, secret: '', error: t('cloudUrlRequired') };
			}

			config = {
				type: 'fastNote',
				id,
				name,
				endpoint: fnEndpoint,
				username: fnUsername,
				noteId,
				defaultPath
			};
			secret = fnTokenInput?.value || '';
			break;

		case 'siyuan':
			const syEndpointInput = document.getElementById('cloud-endpoint') as HTMLInputElement;
			const syNotebookInput = document.getElementById('cloud-notebook') as HTMLInputElement;
			const syTokenInput = document.getElementById('cloud-token') as HTMLInputElement;

			const syEndpoint = syEndpointInput?.value?.trim();
			const syNotebook = syNotebookInput?.value?.trim();

			if (!syEndpoint) {
				return { config: null, secret: '', error: t('cloudEndpointRequired') };
			}
			if (!syNotebook) {
				return { config: null, secret: '', error: t('cloudNotebookRequired') };
			}

			config = {
				type: 'siyuan',
				id,
				name,
				endpoint: syEndpoint,
				notebook: syNotebook,
				defaultPath
			};
			secret = syTokenInput?.value || '';
			break;

		case 'ticktick':
			const ttRegionSelect = document.getElementById('cloud-ticktick-region') as HTMLSelectElement;
			const ttTokenInput = document.getElementById('cloud-token') as HTMLInputElement;
			const ttProjectInput = document.getElementById('cloud-ticktick-project-id') as HTMLInputElement;
			const ttTagsInput = document.getElementById('cloud-ticktick-tags') as HTMLInputElement;
			const ttPrioritySelect = document.getElementById('cloud-ticktick-priority') as HTMLSelectElement;

			const ttRegion = (ttRegionSelect?.value === 'china' ? 'china' : 'global') as TickTickRegion;
			const ttProjectId = ttProjectInput?.value?.trim();
			const ttTags = (ttTagsInput?.value || '')
				.split(',')
				.map(tag => tag.trim())
				.filter(Boolean);
			const ttPriorityValue = parseInt(ttPrioritySelect?.value || '0', 10);
			const ttPriority = ([0, 1, 3, 5].includes(ttPriorityValue) ? ttPriorityValue : 0) as 0 | 1 | 3 | 5;

			if (!ttProjectId) {
				return { config: null, secret: '', error: t('cloudTickTickErrorProject') };
			}

			config = {
				type: 'ticktick',
				id,
				name,
				region: ttRegion,
				projectId: ttProjectId,
				tags: ttTags,
				priority: ttPriority
			};
			secret = ttTokenInput?.value || '';
			break;
	}

	return { config, secret, error: null };
}

async function handleSave(): Promise<void> {
	const { config, secret, error } = collectFormData();
	if (error || !config) {
		alert(error);
		return;
	}

	const adapter = ALL_TARGETS.find(a => a.type === config.type);
	if (!adapter) return;

	try {
		await adapter.save(config);

		await setSecretIfProvided(adapter.secretPrefix, config.id, secret);
	} catch (e) {
		console.error('Failed to save cloud target:', e);
		alert(t('cloudSaveFailed'));
		return;
	}

	try {
		await renderCloudTargetList();
	} catch (e) {
		console.error('Failed to render cloud target list:', e);
	}

	const modal = document.getElementById('cloud-modal');
	if (modal) hideModal(modal);
}

async function handleTest(): Promise<void> {
	const { config, secret, error } = collectFormData();
	if (error || !config) {
		alert(error);
		return;
	}

	const adapter = ALL_TARGETS.find(a => a.type === config.type);
	if (!adapter) return;

	const testBtn = document.querySelector('.cloud-test-btn') as HTMLButtonElement;
	const originalText = testBtn?.textContent;
	if (testBtn) {
		testBtn.textContent = t('cloudTesting');
		testBtn.disabled = true;
	}

	await setSecretIfProvided(adapter.secretPrefix, config.id, secret);

	const success = await testCloudConnection(config);

	if (testBtn) {
		testBtn.textContent = originalText;
		testBtn.disabled = false;
	}

	if (success) {
		alert(t('cloudTestSuccess'));
	} else {
		alert(t('cloudTestFailed'));
	}
}
