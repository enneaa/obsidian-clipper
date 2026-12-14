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
		cloudTickTickTokenDescription: 'Personal API token from TickTick Settings → Integrations → API.',
		cloudTickTickLabelProject: 'Default project',
		cloudTickTickProjectDescription: 'Project ID for new tasks. Load projects after entering a token, or enter an ID manually.',
		cloudTickTickLoadProjects: 'Load projects',
		cloudTickTickLoadingProjects: 'Loading…',
		cloudTickTickLabelProjects: 'Projects',
		cloudTickTickProjectsDescription: 'Choose a project to fill in the project ID.',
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
		cloudTickTickErrorTokenRequired: 'Enter an API token first.',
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
		// Configuration sync.
		sync: 'Sync',
		syncEnable: 'Enable sync',
		syncEnableDescription: 'Sync templates, properties, reader, interpreter, and general settings across devices through a file-based cloud target.',
		syncTarget: 'Sync target',
		syncTargetDescription: 'Choose a configured Git, WebDAV, or S3 target. Other cloud targets are not supported.',
		syncNoTargets: 'No Git, WebDAV, or S3 targets configured',
		syncSelectTarget: 'Select a target…',
		syncPassphrase: 'Passphrase',
		syncSetPassphrase: 'Set passphrase',
		syncPassphraseSet: 'Passphrase set for this session. It is not stored.',
		syncPassphraseNotSet: 'No passphrase set for this session.',
		syncPassphraseWarning: 'The passphrase is never stored or sent to the cloud. If you lose it, the synced file cannot be recovered.',
		syncOnlyFileTargets: 'Only Git, WebDAV, and S3 targets can transport sync. The target used for sync is never added to the secret vault.',
		syncLastSync: 'Last sync',
		syncNeverSynced: 'Never synced.',
		syncStatusSuccess: 'Synced',
		syncStatusFailed: 'Sync failed',
		syncNow: 'Sync now',
		syncNowDescription: 'Read the encrypted remote file, preview the merge, then apply it.',
		syncNowButton: 'Sync now',
		syncSyncing: 'Syncing…',
		syncPassphraseTitle: 'Sync passphrase',
		syncCurrentPassphrase: 'Current passphrase',
		syncCurrentPassphraseDescription: 'Leave empty when setting up sync for the first time. Required to change an existing passphrase.',
		syncNewPassphrase: 'New passphrase',
		syncNewPassphraseDescription: 'At least 8 characters. It is never stored on disk or sent to the target.',
		syncConfirmPassphrase: 'Confirm passphrase',
		syncPassphraseTooShort: 'Use at least 8 characters.',
		syncPassphraseMismatch: 'The passphrases do not match.',
		syncPreviewTitle: 'Review sync changes',
		syncPreviewConfirm: 'Apply and sync',
		syncPreviewRevision: 'Revision',
		syncPreviewRemoteExists: 'remote file found',
		syncPreviewFirstSync: 'first sync, the remote file will be created',
		syncPreviewNoChanges: 'No changes to apply.',
		syncPreviewAdded: 'Add',
		syncPreviewRemoved: 'Remove',
		syncPreviewUpdated: 'Update',
		syncPreviewConflicts: 'Conflicts',
		syncPreviewUnchanged: 'No change',
		syncPreviewLocalWins: 'This device wins',
		syncPreviewRemoteWins: 'Remote wins',
		syncPreviewMerged: 'Merged',
		syncSectionGeneral: 'General',
		syncSectionReader: 'Reader',
		syncSectionInterpreter: 'Interpreter',
		syncSectionTemplates: 'Templates',
		syncSectionProperties: 'Properties',
		syncTombstones: 'Deletions',
		syncTombstoneTemplates: 'Deleted templates',
		syncTombstoneProperties: 'Deleted properties',
		syncTombstoneVault: 'Removed secrets',
		syncVaultHeading: 'Secret vault',
		syncVaultEnable: 'Enable secret vault',
		syncVaultEnableDescription: 'Optionally encrypt selected provider API keys and cloud target credentials into the sync file. Every item is off by default.',
		syncVaultWarning: 'The vault uses a separate key derived from the sync passphrase. If you lose the passphrase, the vault cannot be recovered. Only enable secrets you are comfortable storing in the sync target.',
		syncVaultEmpty: 'No provider or cloud target credentials are available.',
		syncVaultProviderLabel: 'Interpreter / Chat provider',
		syncVaultTargetLabel: 'Cloud target',
		syncVaultKeySet: 'key set',
		syncVaultKeyMissing: 'no key',
		syncVaultConfirm: 'Enable the secret vault? Selected API keys and credentials will be encrypted and uploaded to the sync target. Anyone with the passphrase can decrypt them, and a lost passphrase cannot be recovered.',
		syncVaultOptedIn: 'Secret will be included in the next sync.',
		syncVaultRevokedHint: 'Secret removed from the vault on the next sync. This cannot be undone without the passphrase.',
		syncVaultNoItems: 'No secrets will be uploaded.',
		syncPreviewVaultItems: 'Vault secrets',
		syncPreviewVaultRemoved: 'Removed secrets',
		syncErrorDisabled: 'Enable sync first.',
		syncErrorNotConfigured: 'Choose a sync target first.',
		syncErrorUnsupportedTarget: 'This cloud target does not support sync.',
		syncErrorPassphraseRequired: 'Set a passphrase first.',
		syncErrorWrongPassphrase: 'Wrong passphrase. The remote file was not decrypted and nothing was changed.',
		syncErrorNetwork: 'Network error. Your local configuration was not changed.',
		syncErrorInvalidRemote: 'The remote sync file is invalid or was not created by this version.',
		syncErrorFutureVersion: 'The remote sync file was created by a newer version of Web Clipper.',
		syncErrorInvalidState: 'No sync preview is ready. Run Sync now again.',
		syncErrorEncryption: 'Could not encrypt the sync file.',
		syncErrorApplyFailed: 'Could not apply the merged configuration. Your previous configuration was restored.',
		syncErrorGeneric: 'Sync failed. Your local configuration was not changed.',
		syncErrorUnsupportedCapability: 'This target cannot report a revision or refuse a stale write, so sync will not write to it.',
		syncErrorRemoteChanged: 'The remote file changed after it was read. Nothing was written; the merge was refreshed.',
		syncErrorFileTooLarge: 'The merged sync file is larger than this target accepts.',
		syncRemoteChangedRetry: 'The remote file changed. Reloading and merging again…',
		// Automatic sync and session unlock.
		syncAutoHeading: 'Automatic sync',
		syncSessionLabel: 'Session',
		syncUnlock: 'Unlock',
		syncLock: 'Lock',
		syncSessionLocked: 'Locked. Automatic sync is stopped and no decryption happens until you unlock.',
		syncSessionUnlocked: 'Unlocked. The passphrase is only held in memory.',
		syncAutoEnable: 'Enable automatic sync',
		syncAutoEnableDescription: 'Sync automatically while the session is unlocked. Locking the session stops all automatic network access and decryption. The secret vault is never included.',
		syncAutoStartup: 'Sync after startup',
		syncAutoStartupDescription: 'Run one sync as soon as an unlocked session is opened.',
		syncAutoDebounce: 'Sync after changes',
		syncAutoDebounceDescription: 'Sync a few seconds after configuration changes settle.',
		syncAutoInterval: 'Sync interval',
		syncAutoIntervalDescription: 'Minutes between automatic syncs. Empty or 0 turns the timer off.',
		syncAutoNeedsUnlock: 'Unlock the session before enabling automatic sync.',
		syncAutoDone: 'Automatic sync finished.',
		syncAutoConflict: 'Automatic sync found conflicts and did not write.',
		syncAutoLocked: 'Session locked; automatic sync did nothing.',
		syncAutoSkipped: 'Automatic sync skipped.',
		// Conflict handling.
		syncConflictHeading: 'Conflicts',
		syncConflictDescription: 'Both sides changed these items. Choose what to keep for each one.',
		syncConflictKeepLocal: 'Keep this device',
		syncConflictKeepRemote: 'Keep remote',
		syncConflictMerge: 'Merge both',
		// Audit log.
		syncAuditHeading: 'Audit log',
		syncAuditDescription: 'Local record of recent sync attempts. It stores timestamps, revisions, changed sections, conflict counts, and error codes only — never passphrases or credentials.',
		syncAuditRefresh: 'Refresh',
		syncAuditClear: 'Clear',
		syncAuditEmpty: 'No sync activity has been recorded yet.',
		syncAuditStatusSuccess: 'Success',
		syncAuditStatusFailed: 'Failed',
		syncAuditStatusConflict: 'Conflicts',
		syncAuditStatusSkipped: 'Skipped',
		syncAuditStatusLocked: 'Locked',
		syncAuditTriggerManual: 'Manual',
		syncAuditTriggerStartup: 'Startup',
		syncAuditTriggerChange: 'Change',
		syncAuditTriggerInterval: 'Timer',
		syncAuditSections: 'Sections',
		syncAuditConflicts: 'Conflicts',
		syncAuditError: 'Error',
		// Devices.
		syncDevicesHeading: 'Devices',
		syncDevicesDescription: 'Devices that have synced this configuration. This list is informational; a device cannot be revoked here.',
		syncDevicesEmpty: 'No devices have synced yet.',
		syncDeviceThisDevice: 'this device',
		syncDeviceLastSync: 'Last sync',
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
		cloudTickTickTokenDescription: '在滴答清单「设置 → 集成 → API」中获取个人 API 令牌。',
		cloudTickTickLabelProject: '默认清单',
		cloudTickTickProjectDescription: '新任务所属的清单 ID。输入令牌后可加载清单，也可以手动填写 ID。',
		cloudTickTickLoadProjects: '加载清单',
		cloudTickTickLoadingProjects: '加载中…',
		cloudTickTickLabelProjects: '清单',
		cloudTickTickProjectsDescription: '选择一个清单以填入清单 ID。',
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
		cloudTickTickErrorTokenRequired: '请先输入 API 令牌。',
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
		// Configuration sync.
		sync: '同步',
		syncEnable: '启用同步',
		syncEnableDescription: '通过文件型云存储目标在多台设备间同步模板、属性、阅读、解释器与通用设置。',
		syncTarget: '同步目标',
		syncTargetDescription: '选择一个已配置的 Git、WebDAV 或 S3 目标。其他云存储目标不受支持。',
		syncNoTargets: '尚未配置 Git、WebDAV 或 S3 目标',
		syncSelectTarget: '选择目标…',
		syncPassphrase: '口令',
		syncSetPassphrase: '设置口令',
		syncPassphraseSet: '口令已在本次会话中设置，不会存储。',
		syncPassphraseNotSet: '本次会话尚未设置口令。',
		syncPassphraseWarning: '口令不会被存储，也不会发送到云端。如果丢失口令，同步文件将无法恢复。',
		syncOnlyFileTargets: '仅 Git、WebDAV 与 S3 目标可用于传输同步。用于同步的目标本身永远不会加入密钥保险库。',
		syncLastSync: '上次同步',
		syncNeverSynced: '从未同步。',
		syncStatusSuccess: '同步成功',
		syncStatusFailed: '同步失败',
		syncNow: '立即同步',
		syncNowDescription: '读取加密的远端文件，预览合并结果后再应用。',
		syncNowButton: '立即同步',
		syncSyncing: '同步中…',
		syncPassphraseTitle: '同步口令',
		syncCurrentPassphrase: '当前口令',
		syncCurrentPassphraseDescription: '首次设置同步时留空；更换口令时需要填写。',
		syncNewPassphrase: '新口令',
		syncNewPassphraseDescription: '至少 8 个字符。不会写入磁盘，也不会发送到目标。',
		syncConfirmPassphrase: '确认口令',
		syncPassphraseTooShort: '请至少使用 8 个字符。',
		syncPassphraseMismatch: '两次输入的口令不一致。',
		syncPreviewTitle: '预览同步变更',
		syncPreviewConfirm: '应用并同步',
		syncPreviewRevision: '版本',
		syncPreviewRemoteExists: '已找到远端文件',
		syncPreviewFirstSync: '首次同步，将创建远端文件',
		syncPreviewNoChanges: '没有需要应用的变更。',
		syncPreviewAdded: '新增',
		syncPreviewRemoved: '删除',
		syncPreviewUpdated: '更新',
		syncPreviewConflicts: '冲突',
		syncPreviewUnchanged: '无变化',
		syncPreviewLocalWins: '本机优先',
		syncPreviewRemoteWins: '远端优先',
		syncPreviewMerged: '已合并',
		syncSectionGeneral: '通用',
		syncSectionReader: '阅读',
		syncSectionInterpreter: '解释器',
		syncSectionTemplates: '模板',
		syncSectionProperties: '属性',
		syncTombstones: '删除记录',
		syncTombstoneTemplates: '已删除模板',
		syncTombstoneProperties: '已删除属性',
		syncTombstoneVault: '已移除密钥',
		syncVaultHeading: '密钥保险库',
		syncVaultEnable: '启用密钥保险库',
		syncVaultEnableDescription: '可选地将指定的 Provider API Key 与云目标凭据加密写入同步文件。所有条目默认关闭。',
		syncVaultWarning: '保险库使用由同步口令派生的独立密钥加密。口令丢失后保险库无法恢复。请只启用你愿意存放在同步目标中的密钥。',
		syncVaultEmpty: '没有可用的 Provider 或云目标凭据。',
		syncVaultProviderLabel: '解释器 / Chat Provider',
		syncVaultTargetLabel: '云目标',
		syncVaultKeySet: '已设置密钥',
		syncVaultKeyMissing: '无密钥',
		syncVaultConfirm: '启用密钥保险库？选中的 API Key 与凭据将被加密并上传到同步目标。任何知道口令的人都能解密，且口令丢失后无法恢复。',
		syncVaultOptedIn: '该密钥将包含在下一次同步中。',
		syncVaultRevokedHint: '该密钥将在下一次同步时从保险库移除。没有口令将无法恢复。',
		syncVaultNoItems: '不会上传任何密钥。',
		syncPreviewVaultItems: '保险库密钥',
		syncPreviewVaultRemoved: '已移除密钥',
		syncErrorDisabled: '请先启用同步。',
		syncErrorNotConfigured: '请先选择同步目标。',
		syncErrorUnsupportedTarget: '此云存储目标不支持同步。',
		syncErrorPassphraseRequired: '请先设置口令。',
		syncErrorWrongPassphrase: '口令错误。未解密远端文件，也未做任何修改。',
		syncErrorNetwork: '网络错误。本地配置未发生变化。',
		syncErrorInvalidRemote: '远端同步文件无效，或不是由当前版本创建的。',
		syncErrorFutureVersion: '远端同步文件由更高版本的 Web Clipper 创建。',
		syncErrorInvalidState: '没有可用的同步预览，请重新点击「立即同步」。',
		syncErrorEncryption: '无法加密同步文件。',
		syncErrorApplyFailed: '无法应用合并后的配置，已恢复之前的配置。',
		syncErrorGeneric: '同步失败。本地配置未发生变化。',
		syncErrorUnsupportedCapability: '该目标无法提供版本标识，也无法拒绝过期写入，因此同步不会写入它。',
		syncErrorRemoteChanged: '远端文件在读取后发生了变化。未写入任何内容，已重新拉取并合并。',
		syncErrorFileTooLarge: '合并后的同步文件超出了该目标允许的大小。',
		syncRemoteChangedRetry: '远端文件已变化，正在重新拉取并合并…',
		// Automatic sync and session unlock.
		syncAutoHeading: '自动同步',
		syncSessionLabel: '会话',
		syncUnlock: '解锁',
		syncLock: '锁定',
		syncSessionLocked: '已锁定。自动同步会停止，解锁前不会进行任何解密。',
		syncSessionUnlocked: '已解锁。口令只保存在内存中。',
		syncAutoEnable: '启用自动同步',
		syncAutoEnableDescription: '会话解锁期间自动同步。锁定会话后会停止所有自动网络访问与解密，密钥保险库永远不会包含在内。',
		syncAutoStartup: '启动后同步',
		syncAutoStartupDescription: '在已解锁的会话打开时执行一次同步。',
		syncAutoDebounce: '变更后同步',
		syncAutoDebounceDescription: '配置变更停止数秒后自动同步。',
		syncAutoInterval: '同步间隔',
		syncAutoIntervalDescription: '两次自动同步之间的分钟数。留空或填 0 可关闭定时同步。',
		syncAutoNeedsUnlock: '请先解锁会话再启用自动同步。',
		syncAutoDone: '自动同步已完成。',
		syncAutoConflict: '自动同步发现冲突，未写入任何内容。',
		syncAutoLocked: '会话已锁定，自动同步未执行。',
		syncAutoSkipped: '已跳过自动同步。',
		// Conflict handling.
		syncConflictHeading: '冲突',
		syncConflictDescription: '以下条目在两端都发生了修改，请逐项选择保留方式。',
		syncConflictKeepLocal: '保留本机',
		syncConflictKeepRemote: '保留远端',
		syncConflictMerge: '合并两端',
		// Audit log.
		syncAuditHeading: '审计日志',
		syncAuditDescription: '本地记录的近期同步尝试。仅包含时间、版本、变更分区、冲突数量与错误代码，绝不包含口令或凭据。',
		syncAuditRefresh: '刷新',
		syncAuditClear: '清空',
		syncAuditEmpty: '尚未记录任何同步活动。',
		syncAuditStatusSuccess: '成功',
		syncAuditStatusFailed: '失败',
		syncAuditStatusConflict: '冲突',
		syncAuditStatusSkipped: '已跳过',
		syncAuditStatusLocked: '已锁定',
		syncAuditTriggerManual: '手动',
		syncAuditTriggerStartup: '启动',
		syncAuditTriggerChange: '变更',
		syncAuditTriggerInterval: '定时',
		syncAuditSections: '分区',
		syncAuditConflicts: '冲突',
		syncAuditError: '错误',
		// Devices.
		syncDevicesHeading: '设备',
		syncDevicesDescription: '已同步此配置的设备。此列表仅用于展示，不能在此撤销设备。',
		syncDevicesEmpty: '尚无设备完成同步。',
		syncDeviceThisDevice: '本机',
		syncDeviceLastSync: '上次同步',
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
