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

	// Popup side: adds "Save to cloud" to the secondary actions menu.
	registerPopupPlugin({
		id: 'cloud',
		init: async () => {
			const { initCloudPopupPlugin } = await import('./cloud/register-popup');
			await initCloudPopupPlugin();
		},
		getSaveToCloudAction: async () => {
			const { handleSaveToCloud, getCloudActionLabel } = await import('./cloud/register-popup');
			return {
				label: getCloudActionLabel(),
				handler: handleSaveToCloud
			};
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
