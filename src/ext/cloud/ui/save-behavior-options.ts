/**
 * Injects one option per configured cloud target into the settings
 * "Save behavior" dropdown, grouped under a "Cloud storage" optgroup.
 *
 * The target list is rebuilt whenever targets are added, renamed or deleted
 * (see `renderCloudTargetList()`), and a stored `cloud:<id>` value that no
 * longer matches a target falls back to the default behavior.
 */

import { generalSettings, saveSettings } from '../../../utils/storage-utils';
import { t } from '../cloud-i18n';
import { CloudTargetListEntry, listCloudTargets, sortCloudTargetsByName } from '../target-list';
import { getCloudTargetId, isCloudSaveBehavior } from '../save-behavior';

const CLOUD_OPTGROUP_ID = 'cloud-save-behavior-options';
export const SAVE_BEHAVIOR_DROPDOWN_ID = 'save-behavior-dropdown';

export async function refreshCloudSaveBehaviorOptions(): Promise<void> {
	const dropdown = document.getElementById(SAVE_BEHAVIOR_DROPDOWN_ID) as HTMLSelectElement | null;
	if (!dropdown) return;

	let targets: CloudTargetListEntry[] = [];
	try {
		targets = sortCloudTargetsByName(await listCloudTargets());
	} catch (error) {
		console.warn('Cloud: failed to list targets for the save behavior dropdown', error);
	}

	// Drop the previous cloud group before rebuilding it.
	document.getElementById(CLOUD_OPTGROUP_ID)?.remove();

	if (targets.length > 0) {
		const group = document.createElement('optgroup');
		group.id = CLOUD_OPTGROUP_ID;
		group.label = t('cloudStorageGroup');

		for (const target of targets) {
			const option = document.createElement('option');
			option.value = `cloud:${target.id}`;
			option.textContent = target.label;
			group.appendChild(option);
		}

		dropdown.appendChild(group);
	}

	const current = generalSettings.saveBehavior;
	if (isCloudSaveBehavior(current)) {
		const targetId = getCloudTargetId(current);
		const exists = targets.some(target => target.id === targetId);
		if (!exists) {
			await saveSettings({ saveBehavior: 'addToObsidian' });
			dropdown.value = 'addToObsidian';
			return;
		}
	}

	dropdown.value = current;
}
