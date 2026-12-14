/**
 * Git Repository Adapter
 */

import { makeRemoteTarget } from './base';
import { GitRepoConfig } from '../types';
import { GitRepoClient } from '../clients/git-repo-client';

export const gitRepoTarget = makeRemoteTarget<GitRepoConfig>({
	type: 'gitRepo',
	storageKey: 'git_repos',
	activeIdKey: 'active_git_repo_id',
	secretPrefix: 'git_repo',
	typeLabel: 'Git Repository',
	i18nPrefix: 'cloudGitRepo',

	// The contents API takes the previous blob SHA in the commit body, so a
	// stale write is rejected by the server instead of overwriting.
	capabilities: {
		download: true,
		conditionalWrite: true,
		preparePath: false,
		maxFile: 25 * 1024 * 1024,
		revision: 'git-sha',
	},

	validate(config) {
		if (!config.provider) return 'cloudGitRepoErrorProvider';
		if (!config.owner) return 'cloudGitRepoErrorOwner';
		if (!config.repo) return 'cloudGitRepoErrorRepo';
		if (!config.branch) return 'cloudGitRepoErrorBranch';
		return null;
	},

	createClient(config, token) {
		return new GitRepoClient({
			provider: config.provider,
			token,
			owner: config.owner,
			repo: config.repo,
			branch: config.branch
		});
	}
});