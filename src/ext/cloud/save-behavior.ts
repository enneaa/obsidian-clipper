/**
 * Helpers for the `cloud:<targetId>` save behavior.
 *
 * The settings dropdown stores the selected cloud target directly in the
 * `saveBehavior` setting. This module owns the value format plus the fallback
 * used when the referenced target has been deleted.
 */

import { Settings } from '../../types/types';
import { generalSettings, saveSettings } from '../../utils/storage-utils';
import { findCloudTargetById } from './upload';
import { t } from './cloud-i18n';

export const CLOUD_SAVE_BEHAVIOR_PREFIX = 'cloud:';

export function isCloudSaveBehavior(value: string | undefined): value is `cloud:${string}` {
	return typeof value === 'string' && value.startsWith(CLOUD_SAVE_BEHAVIOR_PREFIX);
}

/** The target id encoded in a `cloud:<id>` value, or null for other values. */
export function getCloudTargetId(value: string | undefined): string | null {
	if (!isCloudSaveBehavior(value)) return null;
	const targetId = value.slice(CLOUD_SAVE_BEHAVIOR_PREFIX.length);
	return targetId || null;
}

export function formatCloudSaveTargetLabel(name: string): string {
	return t('cloudSaveToTarget').replace('{name}', name);
}

/**
 * Fall back to the default behavior when the stored `cloud:<id>` no longer
 * matches a configured target. The stored value is rewritten so the settings
 * page and future loads stay consistent.
 */
export async function ensureCloudSaveBehaviorTarget(): Promise<Settings['saveBehavior']> {
	const value = generalSettings.saveBehavior;
	const targetId = getCloudTargetId(value);
	if (!targetId) return value;

	let exists = false;
	try {
		exists = (await findCloudTargetById(targetId)) !== null;
	} catch (error) {
		console.warn('Cloud: failed to resolve the saved cloud target', error);
	}

	if (exists) return value;

	await saveSettings({ saveBehavior: 'addToObsidian' });
	return 'addToObsidian';
}
