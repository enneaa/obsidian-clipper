/**
 * TickTick / Dida365 Adapter
 * Task-based target: each clip creates a new task.
 */

import { makeRemoteTarget } from './base';
import { TickTickConfig } from '../types';
import { TickTickClient } from '../clients/ticktick-client';

export const ticktickTarget = makeRemoteTarget<TickTickConfig>({
	type: 'ticktick',
	storageKey: 'ticktick_targets',
	activeIdKey: 'active_ticktick_id',
	secretPrefix: 'ticktick',
	typeLabel: 'TickTick / Dida365',
	i18nPrefix: 'cloudTickTick',

	validate(config) {
		if (!config.region) return 'cloudTickTickErrorRegion';
		if (!config.projectId) return 'cloudTickTickErrorProject';
		return null;
	},

	createClient(config, token) {
		return new TickTickClient({
			region: config.region,
			token,
			projectId: config.projectId,
			tags: config.tags,
			priority: config.priority,
		});
	}
});

// Task targets always create a new task; append/prepend/overwrite don't apply.
ticktickTarget.mapBehaviorToMode = () => 'create';
