/**
 * Lightweight plugin system for the cloud storage module.
 *
 * The module registers itself here instead of being imported directly by
 * popup.ts / settings.ts, so the core files only need a few integration points
 * and stay close to upstream.
 */

export interface PopupPluginContext {
	/** Current tab id (available after initialization). */
	tabId?: number;
	/** Current page URL. */
	currentUrl?: string;
	/** Variables object for the current template. */
	variables?: { [key: string]: any };
}

/** A main clip-button action supplied by a plugin. */
export interface PopupMainAction {
	/** Label shown on the main button. */
	label: string;
	/** Invoked when the main button is clicked. */
	run: () => void | Promise<void>;
}

export interface PopupPlugin {
	/** Unique plugin id. */
	id: string;
	/** Called once when the popup is initializing (after DOM ready). */
	init?: (ctx: PopupPluginContext) => void | Promise<void>;
	/**
	 * Resolve the main clip-button action for a custom save behavior value
	 * (e.g. `cloud:<targetId>`). Return null when the value is not handled,
	 * so the core falls back to the default behavior.
	 */
	getMainAction?: (saveBehavior: string) => PopupMainAction | null | Promise<PopupMainAction | null>;
}

export interface SettingsPluginContext {
	/** Root element of the settings page. */
	root: HTMLElement;
}

export interface SettingsPlugin {
	/** Unique plugin id. */
	id: string;
	/** Called once on settings page init. Use to mount UI, inject styles, etc. */
	init?: (ctx: SettingsPluginContext) => void | Promise<void>;
	/** Section ids this plugin provides, for sidebar routing. */
	getSections?: () => string[];
	/** Called when a section is shown. */
	onShowSection?: (section: string) => void;
}

const popupPlugins: PopupPlugin[] = [];
const settingsPlugins: SettingsPlugin[] = [];

export function registerPopupPlugin(plugin: PopupPlugin): void {
	popupPlugins.push(plugin);
}

export function registerSettingsPlugin(plugin: SettingsPlugin): void {
	settingsPlugins.push(plugin);
}

export function getPopupPlugins(): PopupPlugin[] {
	return popupPlugins;
}

export function getSettingsPlugins(): SettingsPlugin[] {
	return settingsPlugins;
}

/** Inject a <style> tag into <head> with an id, idempotent. */
export function injectStyles(id: string, css: string): void {
	if (document.getElementById(id)) return;
	const style = document.createElement('style');
	style.id = id;
	style.textContent = css;
	document.head.appendChild(style);
}
