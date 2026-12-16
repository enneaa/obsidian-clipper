/**
 * Styles injected into the popup for the cloud save menu.
 *
 * The menu can now hold one entry per configured cloud target, so it needs a
 * height cap and scrolling instead of growing over the whole popup. Long
 * target names are truncated with an ellipsis instead of widening the menu
 * past the popup edge on narrow screens.
 */

export const CLOUD_POPUP_STYLES = `
#more-dropdown {
	max-height: min(60vh, 320px);
	max-width: calc(100vw - 2rem);
	overflow-y: auto;
	overscroll-behavior: contain;
}

#more-dropdown .cloud-secondary-action .menu-item-title {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
`;
