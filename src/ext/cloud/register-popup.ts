/**
 * Popup-side registration for the cloud storage plugin.
 *
 * The original `src/core/popup.ts` had a `handleSaveToCloud()` function and
 * added a "Save to cloud" entry to the secondary-actions menu. After the
 * cloud modularization, popup.ts no longer knows about cloud. This plugin
 * re-adds cloud entries to the secondary-actions menu:
 *
 * - one entry per configured cloud target, in the same order as the settings
 *   list, so the user can save straight to a specific target without
 *   switching the active target first;
 * - no entry at all when no target is configured, or when the main clip
 *   button already saves to cloud (it uses the active target);
 * - the list is rebuilt every time the menu opens, so targets added or
 *   removed in settings are reflected without reopening the popup.
 *
 * This is intentionally less invasive than modifying `determineMainAction`:
 * the main clip button keeps its original behavior.
 */

import { Cloud } from 'lucide';
import { icons, initializeIcons } from '../../icons/icons';
import { generateFrontmatter } from '../../utils/obsidian-note-creator';
import { incrementStat, generalSettings } from '../../utils/storage-utils';
import { injectStyles } from '../../core/plugin-system';
import { ALL_TARGETS, executeRemoteUpload } from './upload';
import { CLOUD_POPUP_STYLES } from './cloud-popup-styles';
import { t } from './cloud-i18n';

interface CloudMenuItemTarget {
	id: string;
	label: string;
}

const CLOUD_ACTION_ID = 'saveToCloud';
const CLOUD_MENU_ITEM_CLASS = 'cloud-secondary-action';
const CLOUD_STYLES_ID = 'cloud-popup-styles';
/** In-flight key for the main clip button, which saves to the active target. */
const ACTIVE_TARGET_KEY = '__active__';

let initialized = false;
let dropdownObserver: MutationObserver | null = null;
let containerObserver: MutationObserver | null = null;
let refreshToken = 0;

/**
 * Saves currently running, keyed by target id. Clicking the same target twice
 * is ignored, but saving to two different targets at once is allowed.
 */
const saveInFlight = new Set<string>();

/**
 * The popup determines side-panel mode via the URL pathname. We replicate
 * that check so we don't close the side panel after a successful save.
 */
function isSidePanel(): boolean {
	try {
		return window.location.pathname.includes('side-panel.html');
	} catch {
		return false;
	}
}

/**
 * Register the Cloud lucide icon into the shared `icons` object without
 * modifying `icons.ts`. Idempotent.
 */
function registerCloudIcon(): void {
	if (!(icons as any).Cloud) {
		(icons as any).Cloud = Cloud;
	}
}

/**
 * Read property inputs from the DOM, mirroring `getPropertiesFromDOM()` in
 * `src/core/popup.ts`. The plugin cannot import that private function, so
 * we re-implement the small DOM read here.
 */
function getPropertiesFromDOM(): { id: string; name: string; value: string | boolean }[] {
	return Array.from(document.querySelectorAll('.metadata-property input')).map(input => {
		const inputElement = input as HTMLInputElement;
		return {
			id: inputElement.dataset.id || Date.now().toString() + Math.random().toString(36).slice(2, 11),
			name: inputElement.id,
			value: inputElement.type === 'checkbox' ? inputElement.checked : inputElement.value
		};
	});
}

/**
 * Translate an error string returned by `executeRemoteUpload`. The error can
 * be either a cloud i18n key (e.g. `cloudNoActiveTarget`) or a raw error
 * message from a thrown exception. We try the cloud translation table first
 * and fall back to the raw string.
 */
function translateCloudError(error: string | undefined): string {
	if (!error) return t('cloudSaveFailed');
	const translated = t(error);
	// t() returns the key unchanged when no translation is found, so if the
	// "translated" value differs from the input, we got a real translation.
	return translated === error ? error : translated;
}

export function getCloudActionLabel(): string {
	return t(CLOUD_ACTION_ID);
}

/**
 * List every configured cloud target in the same order as the settings list
 * (adapter order, then stored order). When two targets share a name, append
 * the type so the menu entries stay distinguishable.
 */
export async function listCloudMenuTargets(): Promise<CloudMenuItemTarget[]> {
	const entries: { id: string; name: string; typeLabel: string }[] = [];

	for (const adapter of ALL_TARGETS) {
		const targets = await adapter.list();
		for (const target of targets) {
			const name = (target.name || '').trim() || adapter.typeLabel;
			entries.push({ id: target.id, name, typeLabel: adapter.typeLabel });
		}
	}

	const nameCounts = new Map<string, number>();
	for (const entry of entries) {
		nameCounts.set(entry.name, (nameCounts.get(entry.name) || 0) + 1);
	}

	return entries.map(entry => ({
		id: entry.id,
		label: (nameCounts.get(entry.name) || 0) > 1
			? `${entry.name} (${entry.typeLabel})`
			: entry.name
	}));
}

/**
 * Build and execute the cloud upload from the current popup DOM state.
 * Without a `targetId` the active target is used, matching the
 * "Save behavior = Save to cloud" main button.
 */
export async function handleSaveToCloud(targetId?: string): Promise<void> {
	const inFlightKey = targetId || ACTIVE_TARGET_KEY;
	if (saveInFlight.has(inFlightKey)) return;

	const noteContentField = document.getElementById('note-content-field') as HTMLTextAreaElement | null;
	if (!noteContentField) return;

	saveInFlight.add(inFlightKey);
	const noteNameField = document.getElementById('note-name-field') as HTMLTextAreaElement | null;
	const pathField = document.getElementById('path-name-field') as HTMLInputElement | null;

	try {
		const properties = getPropertiesFromDOM();
		const frontmatter = await generateFrontmatter(properties as any);
		const content = frontmatter + noteContentField.value;
		const title = noteNameField?.value || 'Untitled';
		const path = pathField?.value || '';

		const result = await executeRemoteUpload({
			template: {
				// The plugin does not have access to currentTemplate, so we
				// default to 'create' and pass the DOM path. Adapters fall
				// back to 'create' for unknown behaviors anyway.
				behavior: 'create',
				path
			},
			title,
			content,
			...(targetId ? { targetId } : {})
		});

		if (result.success) {
			try {
				await incrementStat('cloud');
			} catch (statError) {
				console.warn('Cloud: failed to increment cloud stat', statError);
			}

			// Change the main button text temporarily to give feedback.
			const clipButton = document.getElementById('clip-btn');
			if (clipButton) {
				const originalText = clipButton.textContent || '';
				clipButton.textContent = t('cloudSaveSuccess');

				setTimeout(() => {
					clipButton.textContent = originalText;
				}, 1500);
			}

			if (!isSidePanel()) {
				setTimeout(() => window.close(), 500);
			}
		} else {
			alert(translateCloudError(result.error));
		}
	} catch (error) {
		console.error('Cloud save error:', error);
		alert(t('cloudSaveFailed'));
	} finally {
		saveInFlight.delete(inFlightKey);
	}
}

/**
 * Build a menu entry for one cloud target. Mirrors the structure produced by
 * `addSecondaryAction()` in `src/core/popup.ts` so it visually matches the
 * other secondary actions.
 */
function createCloudMenuItem(target: CloudMenuItemTarget): HTMLElement {
	const menuItem = document.createElement('div');
	menuItem.className = `menu-item ${CLOUD_MENU_ITEM_CLASS}`;
	menuItem.dataset.action = CLOUD_ACTION_ID;
	menuItem.dataset.cloudTargetId = target.id;

	const menuItemIcon = document.createElement('div');
	menuItemIcon.className = 'menu-item-icon';
	const iconElement = document.createElement('i');
	iconElement.setAttribute('data-lucide', 'cloud');
	menuItemIcon.appendChild(iconElement);

	const menuItemTitle = document.createElement('div');
	menuItemTitle.className = 'menu-item-title';
	menuItemTitle.textContent = target.label;
	menuItemTitle.setAttribute('title', target.label);

	menuItem.appendChild(menuItemIcon);
	menuItem.appendChild(menuItemTitle);

	menuItem.addEventListener('click', () => {
		// Close the dropdown first so the user sees the clip-btn feedback.
		const moreDropdown = document.getElementById('more-dropdown');
		if (moreDropdown) {
			moreDropdown.classList.remove('show');
		}
		void handleSaveToCloud(target.id);
	});

	return menuItem;
}

function removeCloudMenuItems(container: HTMLElement): void {
	container.querySelectorAll(`.${CLOUD_MENU_ITEM_CLASS}`).forEach(item => item.remove());
}

/**
 * Rebuild the cloud menu entries. Called every time the menu opens and when
 * the popup repopulates the secondary actions while the menu is open.
 */
export async function refreshCloudMenuItems(container?: HTMLElement | null): Promise<void> {
	const target = container || document.querySelector('#more-dropdown .secondary-actions') as HTMLElement | null;
	if (!target) return;

	const token = ++refreshToken;

	// The main clip button already saves to cloud (using the active target),
	// so the menu must not repeat cloud entries.
	if (generalSettings.saveBehavior === 'saveToCloud') {
		removeCloudMenuItems(target);
		return;
	}

	let targets: CloudMenuItemTarget[] = [];
	try {
		targets = await listCloudMenuTargets();
	} catch (error) {
		console.warn('Cloud: failed to list targets for the save menu', error);
	}

	// A newer refresh started while targets were loading.
	if (token !== refreshToken) return;

	removeCloudMenuItems(target);
	if (targets.length === 0) return;

	const fragment = document.createDocumentFragment();
	for (const cloudTarget of targets) {
		fragment.appendChild(createCloudMenuItem(cloudTarget));
	}
	target.appendChild(fragment);

	// Render the cloud <i data-lucide="cloud"> icons we just appended.
	try {
		initializeIcons(target);
	} catch (error) {
		console.warn('Cloud: failed to initialize cloud menu icons', error);
	}
}

function attachMenuObservers(dropdown: HTMLElement, container: HTMLElement): void {
	dropdownObserver?.disconnect();
	containerObserver?.disconnect();

	// Refresh once each time the menu opens so target changes made in
	// settings since the popup loaded are picked up.
	dropdownObserver = new MutationObserver(() => {
		if (dropdown.classList.contains('show')) {
			void refreshCloudMenuItems(container);
		}
	});
	dropdownObserver.observe(dropdown, { attributes: true, attributeFilter: ['class'] });

	// The popup rebuilds the secondary actions when the template or save
	// behavior changes. Refill the cloud entries if that happens while the
	// menu is open. Our own insertions already leave cloud items in place,
	// so this cannot loop.
	containerObserver = new MutationObserver(() => {
		if (!dropdown.classList.contains('show')) return;
		if (container.querySelector(`.${CLOUD_MENU_ITEM_CLASS}`)) return;
		if (generalSettings.saveBehavior === 'saveToCloud') return;
		void refreshCloudMenuItems(container);
	});
	containerObserver.observe(container, { childList: true });
}

function watchForMenu(): void {
	const dropdown = document.getElementById('more-dropdown');
	const container = dropdown?.querySelector('.secondary-actions') as HTMLElement | null;
	if (dropdown && container) {
		attachMenuObservers(dropdown, container);
		return;
	}

	// If the container isn't ready yet, watch for it to appear.
	const bodyObserver = new MutationObserver(() => {
		const foundDropdown = document.getElementById('more-dropdown');
		const foundContainer = foundDropdown?.querySelector('.secondary-actions') as HTMLElement | null;
		if (foundDropdown && foundContainer) {
			bodyObserver.disconnect();
			attachMenuObservers(foundDropdown, foundContainer);
		}
	});
	bodyObserver.observe(document.body, { childList: true, subtree: true });
}

/**
 * Plugin entry point. Called once when the popup is initializing.
 */
export async function initCloudPopupPlugin(): Promise<void> {
	if (initialized) return;
	initialized = true;

	registerCloudIcon();
	injectStyles(CLOUD_STYLES_ID, CLOUD_POPUP_STYLES);
	watchForMenu();
}
