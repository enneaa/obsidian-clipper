/**
 * Injects one option per configured cloud target into the settings
 * "Save behavior" dropdown, appended after the built-in behaviors.
 *
 * The target list is rebuilt whenever targets are added, renamed or deleted
 * (see `renderCloudTargetList()`), and a stored `cloud:<id>` value that no
 * longer matches a target falls back to the default behavior.
 */

import { generalSettings, saveSettings } from '../../../utils/storage-utils';
import { CloudTargetListEntry, listCloudTargets, sortCloudTargetsByName } from '../target-list';
import { getCloudTargetId, isCloudSaveBehavior } from '../save-behavior';

const CLOUD_OPTION_CLASS = 'cloud-save-behavior-option';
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

	// Drop the previous cloud options before rebuilding them.
	dropdown.querySelectorAll(`option.${CLOUD_OPTION_CLASS}`).forEach(option => option.remove());

	for (const target of targets) {
		const option = document.createElement('option');
		option.className = CLOUD_OPTION_CLASS;
		option.value = `cloud:${target.id}`;
		option.textContent = target.label;
		dropdown.appendChild(option);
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
