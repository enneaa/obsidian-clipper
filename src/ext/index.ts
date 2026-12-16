/**
 * Entry point for the cloud storage extension module.
 *
 * Importing this file registers the cloud plugins. The core code base only
 * calls `initExtensions()` once and does not need to know about the module.
 */

import { registerPopupPlugin, registerSettingsPlugin } from '../core/plugin-system';

let registered = false;

export function initExtensions(): void {
	if (registered) return;
	registered = true;

	// Popup side: adds one "save to this target" entry per cloud target to
	// the secondary actions menu, and resolves the main button label/action
	// when the save behavior points at a specific target.
	registerPopupPlugin({
		id: 'cloud',
		init: async () => {
			const { initCloudPopupPlugin } = await import('./cloud/register-popup');
			await initCloudPopupPlugin();
		},
		getMainAction: async (saveBehavior) => {
			const { resolveCloudMainAction } = await import('./cloud/register-popup');
			return resolveCloudMainAction(saveBehavior);
		}
	});

	// Settings side: injects the cloud section, sidebar item, editor modal,
	// styles, and translations into the settings page.
	registerSettingsPlugin({
		id: 'cloud-settings',
		init: async (ctx) => {
			const { initCloudSettingsPlugin } = await import('./cloud/register-settings');
			await initCloudSettingsPlugin(ctx);
		},
		getSections: () => ['cloud'],
		onShowSection: () => {}
	});
}
