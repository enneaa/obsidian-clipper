/**
 * Self-contained i18n for the cloud storage module.
 *
 * These translations are extracted from
 * `src/_locales/{en,zh_CN}/messages.json` so that the cloud module no longer
 * depends on modifications to the shared locale files. Other locales fall
 * back to English.
 *
 * The locale is resolved at call time from `document.documentElement.lang`,
 * which the main app sets via `setupLanguageAndDirection()`.
 */

const translations: Record<string, Record<string, string>> = {
	en: {
		cloud: 'Cloud',
		cloudSettings: 'Cloud Storage',
		cloudActiveTarget: 'Active cloud target',
		cloudActiveTargetDescription: 'Select the cloud storage target to use for saving notes.',
		cloudAddTarget: '+ Add cloud target',
		cloudEditorTitle: 'Cloud Target Editor',
		cloudType: 'Type',
		cloudTypeDescription: 'Select the cloud storage type.',
		cloudTargets: 'Cloud Targets',
		saveToCloud: 'Save to cloud',
		cloudSaveSuccess: 'Saved to cloud',
		cloudSaveFailed: 'Failed to save to cloud',
		cloudTest: 'Test connection',
		cloudTestSuccess: 'Connection successful',
		cloudTestFailed: 'Connection failed',
		cloudDeleteConfirm: 'Are you sure you want to delete this cloud target?',
		cloudTesting: 'Testing...',
		cloudTokenRequired: 'Token/Password required for testing',
		cloudNoActiveTarget: 'No active cloud target configured',
		cloudErrorAuth: 'Cloud authentication failed. Check the token or password for this target.',
		cloudErrorPath: 'The cloud folder could not be created. Check the path for this target.',
		cloudErrorNetwork: 'Could not reach the cloud service. Check your connection and try again.',
		cloudTargetNotFound: 'This cloud target no longer exists. Reload the popup to refresh the list.',
		cloudLabelName: 'Name',
		cloudNameDescription: 'Display name for this cloud target.',
		cloudLabelPassword: 'Password',
		cloudLabelToken: 'Token / Password',
		cloudLabelUrl: 'URL',
		cloudLabelUsername: 'Username',
		cloudLabelEndpoint: 'Endpoint',
		cloudLabelBucket: 'Bucket',
		cloudLabelRegion: 'Region',
		cloudLabelPathStyle: 'Path-style URL',
		cloudLabelProvider: 'Provider',
		cloudLabelOwner: 'Owner',
		cloudLabelRepo: 'Repository',
		cloudLabelBranch: 'Branch',
		cloudLabelNoteId: 'Note ID',
		cloudLabelPath: 'Default path',
		cloudLabelAccessKey: 'Access Key',
		cloudLabelSecretKey: 'Secret Key',
		cloudLabelNotebook: 'Notebook',
		cloudProviderDescription: 'Git hosting provider.',
		cloudOwnerDescription: 'Username or organization name.',
		cloudRepoDescription: 'Repository name.',
		cloudBranchDescription: 'Branch to save notes to.',
		cloudPathDescription: 'Default directory for saved notes.',
		cloudTokenDescription: 'Personal access token with repo access.',
		cloudUrlDescription: 'WebDAV server URL.',
		cloudUsernameDescription: 'WebDAV username.',
		cloudPasswordDescription: 'WebDAV password.',
		cloudEndpointDescription: 'S3-compatible endpoint URL.',
		cloudBucketDescription: 'S3 bucket name.',
		cloudRegionDescription: 'S3 region.',
		cloudPathStyleDescription: 'Use path-style URLs instead of virtual-hosted style.',
		cloudAccessKeyDescription: 'S3 access key ID.',
		cloudSecretKeyDescription: 'S3 secret access key.',
		cloudNoteIdDescription: 'Target note ID (optional).',
		cloudNotebookDescription: 'SiYuan notebook name or ID.',
		cloudSiyuanEndpointDescription: 'SiYuan API endpoint, e.g. http://127.0.0.1:6806',
		cloudSiyuanTokenDescription: 'SiYuan API token from Settings → About.',
		cloudEditTarget: 'Edit cloud target',
		cloudNameRequired: 'Name is required',
		cloudOwnerRepoRequired: 'Owner and repository are required',
		cloudUrlRequired: 'URL is required',
		cloudEndpointBucketRequired: 'Endpoint and bucket are required',
		cloudEndpointRequired: 'Endpoint is required',
		cloudNotebookRequired: 'Notebook is required',
		cloudGitRepoErrorProvider: 'Provider is required',
		cloudGitRepoErrorOwner: 'Owner is required',
		cloudGitRepoErrorRepo: 'Repository is required',
		cloudGitRepoErrorBranch: 'Branch is required',
		cloudWebdavErrorUrl: 'URL is required',
		cloudWebdavErrorUsername: 'Username is required',
		cloudS3ErrorEndpoint: 'Endpoint is required',
		cloudS3ErrorBucket: 'Bucket is required',
		cloudS3ErrorRegion: 'Region is required',
		cloudFastNoteErrorEndpoint: 'Endpoint is required',
		cloudFastNoteErrorUsername: 'Username is required',
		cloudSiyuanErrorEndpoint: 'Endpoint is required',
		cloudSiyuanErrorToken: 'Token is required',
		cloudSiyuanErrorNotebook: 'Notebook is required',
		cloudTickTickLabelRegion: 'Region',
		cloudTickTickRegionDescription: 'TickTick.com for the international version, Dida365.com for the China version.',
		cloudTickTickLabelToken: 'API Token',
		cloudTickTickTokenDescription: 'Personal API token. TickTick: Settings → Account → API Token. Dida365: Settings → Account & Security → API password.',
		cloudTickTickLabelProject: 'Default project',
		cloudTickTickProjectDescription: 'Project that new tasks are created in.',
		cloudTickTickRefreshProjects: 'Refresh projects',
		cloudTickTickProjectTokenHint: 'Add a token to load your projects.',
		cloudTickTickProjectMissing: 'not in list',
		cloudTickTickProjectMissingHint: 'The saved project is not in this list. Refresh to load the latest projects.',
		cloudTickTickManualEntry: 'Enter project ID manually',
		cloudTickTickLabelProjectId: 'Project ID',
		cloudTickTickLoadingProjects: 'Loading…',
		cloudTickTickLabelTags: 'Default tags',
		cloudTickTickTagsDescription: 'Comma-separated tags added to each task. Optional.',
		cloudTickTickLabelPriority: 'Default priority',
		cloudTickTickPriorityDescription: 'Priority for new tasks.',
		cloudTickTickPriorityNone: 'None',
		cloudTickTickPriorityLow: 'Low',
		cloudTickTickPriorityMedium: 'Medium',
		cloudTickTickPriorityHigh: 'High',
		cloudTickTickSelectProject: 'Select a project…',
		cloudTickTickClosed: 'closed',
		cloudTickTickNoProjects: 'No projects were returned by TickTick.',
		cloudTickTickLoadProjectsFailed: 'Failed to load projects.',
		cloudTickTickErrorRegion: 'Region is required',
		cloudTickTickErrorProject: 'Project ID is required',
		cloudTickTickErrorProjectNotFound: 'Project not found. Check the project ID and region.',
		cloudTickTickErrorProjectClosed: 'The selected project is closed.',
		cloudTickTickErrorAuth: 'TickTick Token is invalid or expired.',
		cloudTickTickErrorBadRequest: 'TickTick rejected the request. Check the target configuration.',
		cloudTickTickErrorNotFound: 'TickTick project or endpoint not found. Check the project ID and region.',
		cloudTickTickErrorRateLimit: 'TickTick rate limit reached. Try again later.',
		cloudTickTickErrorServer: 'TickTick server error. Try again later.',
		cloudTickTickUnsupportedUpload: 'TickTick does not support file uploads.',
		// Conflict handling.
		// Audit log.
		// Devices.
		// Shared keys used inside the cloud modal buttons.
		save: 'Save',
		cancel: 'Cancel'
	},
	zh_CN: {
		cloud: '云存储',
		cloudSettings: '云存储设置',
		cloudActiveTarget: '当前云存储目标',
		cloudActiveTargetDescription: '选择用于保存笔记的云存储目标。',
		cloudAddTarget: '+ 添加云存储目标',
		cloudEditorTitle: '云存储目标编辑器',
		cloudType: '类型',
		cloudTypeDescription: '选择云存储类型。',
		cloudTargets: '云存储目标',
		saveToCloud: '保存到云',
		cloudSaveSuccess: '已保存到云',
		cloudSaveFailed: '保存到云失败',
		cloudTest: '测试连接',
		cloudTestSuccess: '连接成功',
		cloudTestFailed: '连接失败',
		cloudDeleteConfirm: '确定要删除此云存储目标吗？',
		cloudTesting: '测试中...',
		cloudTokenRequired: '测试连接需要令牌/密码',
		cloudNoActiveTarget: '未配置活跃的云存储目标',
		cloudErrorAuth: '云存储认证失败，请检查该目标的令牌或密码。',
		cloudErrorPath: '无法创建云存储文件夹，请检查该目标的路径。',
		cloudErrorNetwork: '无法连接云存储服务，请检查网络后重试。',
		cloudTargetNotFound: '该云存储目标已不存在，请重新打开弹窗刷新列表。',
		cloudLabelName: '名称',
		cloudNameDescription: '此云存储目标的显示名称。',
		cloudLabelPassword: '密码',
		cloudLabelToken: '令牌 / 密码',
		cloudLabelUrl: 'URL',
		cloudLabelUsername: '用户名',
		cloudLabelEndpoint: '端点',
		cloudLabelBucket: '存储桶',
		cloudLabelRegion: '区域',
		cloudLabelPathStyle: '路径样式 URL',
		cloudLabelProvider: '提供商',
		cloudLabelOwner: '所有者',
		cloudLabelRepo: '仓库',
		cloudLabelBranch: '分支',
		cloudLabelNoteId: '笔记 ID',
		cloudLabelPath: '默认路径',
		cloudLabelAccessKey: '访问密钥',
		cloudLabelSecretKey: '秘密密钥',
		cloudLabelNotebook: '笔记本',
		cloudProviderDescription: 'Git 托管提供商。',
		cloudOwnerDescription: '用户名或组织名称。',
		cloudRepoDescription: '仓库名称。',
		cloudBranchDescription: '保存笔记的分支。',
		cloudPathDescription: '保存笔记的默认目录。',
		cloudTokenDescription: '具有仓库访问权限的个人访问令牌。',
		cloudUrlDescription: 'WebDAV 服务器 URL。',
		cloudUsernameDescription: 'WebDAV 用户名。',
		cloudPasswordDescription: 'WebDAV 密码。',
		cloudEndpointDescription: 'S3 兼容端点 URL。',
		cloudBucketDescription: 'S3 存储桶名称。',
		cloudRegionDescription: 'S3 区域。',
		cloudPathStyleDescription: '使用路径样式 URL 而不是虚拟主机样式。',
		cloudAccessKeyDescription: 'S3 访问密钥 ID。',
		cloudSecretKeyDescription: 'S3 秘密访问密钥。',
		cloudNoteIdDescription: '目标笔记 ID（可选）。',
		cloudNotebookDescription: '思源笔记本名称或 ID。',
		cloudSiyuanEndpointDescription: '思源 API 端点，例如 http://127.0.0.1:6806',
		cloudSiyuanTokenDescription: '思源 API 令牌，在「设置 → 关于」中查看。',
		cloudEditTarget: '编辑云存储目标',
		cloudNameRequired: '名称是必需的',
		cloudOwnerRepoRequired: '所有者和仓库是必需的',
		cloudUrlRequired: 'URL 是必需的',
		cloudEndpointBucketRequired: '端点和存储桶是必需的',
		cloudEndpointRequired: '端点是必需的',
		cloudNotebookRequired: '笔记本是必需的',
		cloudGitRepoErrorProvider: '提供商是必需的',
		cloudGitRepoErrorOwner: '所有者是必需的',
		cloudGitRepoErrorRepo: '仓库是必需的',
		cloudGitRepoErrorBranch: '分支是必需的',
		cloudWebdavErrorUrl: 'URL 是必需的',
		cloudWebdavErrorUsername: '用户名是必需的',
		cloudS3ErrorEndpoint: '端点是必需的',
		cloudS3ErrorBucket: '存储桶是必需的',
		cloudS3ErrorRegion: '区域是必需的',
		cloudFastNoteErrorEndpoint: '端点是必需的',
		cloudFastNoteErrorUsername: '用户名是必需的',
		cloudSiyuanErrorEndpoint: '端点是必需的',
		cloudSiyuanErrorToken: '令牌是必需的',
		cloudSiyuanErrorNotebook: '笔记本是必需的',
		cloudTickTickLabelRegion: '区域',
		cloudTickTickRegionDescription: '国际版使用 ticktick.com，国内版使用 dida365.com。',
		cloudTickTickLabelToken: 'API 令牌',
		cloudTickTickTokenDescription: '个人 API 令牌。滴答清单：设置 → 账户与安全 → API 口令；TickTick：Settings → Account → API Token。',
		cloudTickTickLabelProject: '默认清单',
		cloudTickTickProjectDescription: '新任务将创建到该清单。',
		cloudTickTickRefreshProjects: '刷新清单',
		cloudTickTickProjectTokenHint: '填写令牌后可加载清单。',
		cloudTickTickProjectMissing: '不在列表中',
		cloudTickTickProjectMissingHint: '已保存的清单不在当前列表中，刷新可加载最新清单。',
		cloudTickTickManualEntry: '手动输入清单 ID',
		cloudTickTickLabelProjectId: '清单 ID',
		cloudTickTickLoadingProjects: '加载中…',
		cloudTickTickLabelTags: '默认标签',
		cloudTickTickTagsDescription: '添加到每个任务的标签，用逗号分隔。可选。',
		cloudTickTickLabelPriority: '默认优先级',
		cloudTickTickPriorityDescription: '新任务的优先级。',
		cloudTickTickPriorityNone: '无',
		cloudTickTickPriorityLow: '低',
		cloudTickTickPriorityMedium: '中',
		cloudTickTickPriorityHigh: '高',
		cloudTickTickSelectProject: '选择清单…',
		cloudTickTickClosed: '已关闭',
		cloudTickTickNoProjects: '滴答清单未返回任何清单。',
		cloudTickTickLoadProjectsFailed: '加载清单失败。',
		cloudTickTickErrorRegion: '区域是必需的',
		cloudTickTickErrorProject: '清单 ID 是必需的',
		cloudTickTickErrorProjectNotFound: '未找到清单，请检查清单 ID 和区域。',
		cloudTickTickErrorProjectClosed: '所选清单已关闭。',
		cloudTickTickErrorAuth: '滴答清单令牌无效或已过期。',
		cloudTickTickErrorBadRequest: '滴答清单拒绝了请求，请检查目标配置。',
		cloudTickTickErrorNotFound: '未找到滴答清单或接口，请检查清单 ID 和区域。',
		cloudTickTickErrorRateLimit: '滴答清单请求过于频繁，请稍后再试。',
		cloudTickTickErrorServer: '滴答清单服务器错误，请稍后再试。',
		cloudTickTickUnsupportedUpload: '滴答清单不支持文件上传。',
		// Conflict handling.
		// Audit log.
		// Devices.
		// Shared keys used inside the cloud modal buttons.
		save: '保存',
		cancel: '取消'
	}
};

export const cloudTranslations: Record<string, Record<string, string>> = translations;

function resolveLocale(): string {
	try {
		const raw = (typeof document !== 'undefined' && document.documentElement.lang) || 'en';
		const normalized = raw.replace('-', '_');
		if (translations[normalized]) return normalized;
		const base = normalized.split('_')[0];
		if (translations[base]) return base;
	} catch {
		// ignore – fall through to default
	}
	return 'en';
}

export function t(key: string): string {
	const locale = resolveLocale();
	const localeMap = translations[locale] || translations.en;
	return localeMap[key] || translations.en[key] || key;
}

/** Apply data-i18n / data-i18n-title attributes within a subtree. */
export function applyCloudTranslations(root: HTMLElement | Document = document): void {
	let applying = false;
	let scheduled = false;

	const applyToElement = (element: Element): void => {
		const key = element.getAttribute('data-i18n');
		if (!key) return;
		const translation = t(key);
		if (translation === key) return;
		if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
			if (element.placeholder !== translation) {
				element.placeholder = translation;
			}
		} else {
			if (element.textContent !== translation) {
				applying = true;
				element.textContent = translation;
				applying = false;
			}
		}
	};

	const applyTitleToElement = (element: Element): void => {
		const key = element.getAttribute('data-i18n-title');
		if (!key) return;
		const translation = t(key);
		if (translation === key) return;
		if (element.getAttribute('title') !== translation) {
			element.setAttribute('title', translation);
		}
	};

	const applyAll = (scope: ParentNode): void => {
		scope.querySelectorAll('[data-i18n]').forEach(applyToElement);
		scope.querySelectorAll('[data-i18n-title]').forEach(applyTitleToElement);
	};

	applyAll(root);

	const target = root instanceof Document ? root.documentElement : root;

	const scheduleReapply = (): void => {
		if (scheduled) return;
		scheduled = true;
		setTimeout(() => {
			scheduled = false;
			if (!applying) {
				applyAll(root);
			}
		}, 0);
	};

	const observer = new MutationObserver((mutations) => {
		if (applying) return;
		for (const mutation of mutations) {
			if (mutation.type === 'childList') {
				scheduleReapply();
			} else if (mutation.type === 'attributes') {
				const el = mutation.target as Element;
				if (el.hasAttribute('data-i18n')) applyToElement(el);
				if (el.hasAttribute('data-i18n-title')) applyTitleToElement(el);
			} else if (mutation.type === 'characterData') {
				const el = mutation.target.parentElement;
				if (el && el.hasAttribute('data-i18n')) applyToElement(el);
				if (el && el.hasAttribute('data-i18n-title')) applyTitleToElement(el);
			}
		}
	});
	observer.observe(target, {
		subtree: true,
		childList: true,
		attributes: true,
		characterData: true,
		attributeFilter: ['data-i18n', 'data-i18n-title', 'placeholder', 'title']
	});
}
