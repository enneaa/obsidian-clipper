/**
 * Cloud storage styles as a flat CSS string.
 *
 * These styles were originally in `src/styles/interpreter.scss` (SCSS with
 * nesting). They have been expanded into plain CSS so they can be injected
 * at runtime via a <style> tag (no sass compilation required), keeping the
 * cloud module fully decoupled from the main style.scss pipeline.
 */

export const cloudStyles = `
.cloud-target-list-container {
	overflow-x: scroll;
}

#cloud-target-list {
	margin: 0 0 0.5rem 0;
}

#cloud-target-list .cloud-target-list-item {
	display: flex;
	flex-direction: row;
	align-items: center;
	gap: 0.5rem;
	border-bottom: 1px solid var(--background-modifier-border);
	padding: 0.25rem 0;
	user-select: none;
	line-height: 1.2;
}

#cloud-target-list .cloud-target-list-item .cloud-target-list-item-info {
	display: flex;
	flex-direction: row;
	gap: 0.5rem;
	width: 60%;
}

#cloud-target-list .cloud-target-list-item .cloud-target-name {
	font-size: var(--font-ui-small);
	min-width: 50%;
	display: flex;
	flex-direction: row;
	align-items: center;
	gap: 0.5rem;
}

#cloud-target-list .cloud-target-list-item .cloud-target-name-text {
	overflow: hidden;
	text-overflow: ellipsis;
}

#cloud-target-list .cloud-target-list-item .cloud-target-type {
	display: flex;
	flex-direction: row;
	align-items: center;
	gap: 0.25rem;
	font-size: var(--font-ui-smaller);
	color: var(--text-muted);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

#cloud-target-list .cloud-target-list-item .cloud-target-list-item-actions {
	display: flex;
	flex-direction: row;
	align-items: center;
	justify-content: flex-end;
	margin-inline-start: auto;
	flex-shrink: 0;
}

#cloud-target-list .cloud-target-list-item .cloud-target-list-item-actions .clickable-icon {
	height: var(--clickable-icon-size);
	width: var(--clickable-icon-size);
}

.cloud-target-icon-container {
	background-color: var(--background-primary);
	border: 1px solid var(--background-modifier-border);
	border-radius: 50%;
	display: inline-block;
	min-width: 1.75rem;
	width: 1.75rem;
	height: 1.75rem;
	overflow: hidden;
	padding: 0.25rem;
	text-align: center;
	display: flex;
	align-items: center;
	justify-content: center;
}

.cloud-target-icon {
	display: inline-block;
	background-color: var(--text-normal);
	mask-size: contain;
	mask-repeat: no-repeat;
	mask-position: 50% 50%;
	height: 100%;
	width: 100%;
	mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' class='lucide lucide-cloud'%3E%3Cpath d='M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z'/%3E%3C/svg%3E");
}

.mod-rtl .cloud-target-icon {
	mask-position: 100% 50%;
}


// Configuration sync
.sync-note {
	margin-top: 0.75rem;
	color: var(--text-muted);
	font-size: var(--font-ui-smaller);
	line-height: 1.4;
}

.sync-note.is-muted {
	opacity: 0.8;
}

.sync-action-status {
	min-height: 1rem;
	margin-top: 0.5rem;
	font-size: var(--font-ui-smaller);
}

.sync-action-status.is-success {
	color: var(--text-accent);
}

.sync-action-status.is-error {
	color: var(--text-error);
}

.modal.sync-preview-modal {
	width: min(640px, calc(100vw - 2rem));
}

.sync-preview-summary {
	margin-bottom: 0.75rem;
	color: var(--text-muted);
	font-size: var(--font-ui-smaller);
}

.sync-preview-details {
	max-height: 55vh;
	overflow-y: auto;
}

.sync-preview-section {
	margin-bottom: 1rem;
}

.sync-preview-section h3 {
	display: flex;
	align-items: baseline;
	gap: 0.5rem;
	margin: 0 0 0.375rem;
	font-size: var(--font-ui-small);
	font-weight: 600;
}

.sync-preview-status-label {
	color: var(--text-muted);
	font-size: var(--font-ui-smaller);
	font-weight: 400;
}

.sync-preview-line {
	color: var(--text-muted);
	font-size: var(--font-ui-smaller);
	margin-bottom: 0.125rem;
}

.sync-preview-muted {
	color: var(--text-faint);
	font-size: var(--font-ui-smaller);
}

.sync-vault {
	margin-top: 1.5rem;
	padding-top: 1rem;
	border-top: 1px solid var(--background-modifier-border);
}

.sync-vault h3 {
	margin: 0 0 0.5rem;
	font-size: var(--font-ui-medium);
}

.sync-vault-list {
	display: flex;
	flex-direction: column;
	gap: 0.25rem;
	margin-top: 0.5rem;
}

.sync-vault-item {
	display: flex;
	align-items: center;
	gap: 0.5rem;
	padding: 0.5rem 0.75rem;
	border: 1px solid var(--background-modifier-border);
	border-radius: var(--radius-s);
	cursor: pointer;
}

.sync-vault-item:hover {
	background: var(--background-modifier-hover);
}

.sync-vault-item input[type="checkbox"] {
	flex: 0 0 auto;
}

.sync-vault-item-info {
	display: flex;
	flex-direction: column;
	gap: 0.125rem;
	min-width: 0;
}

.sync-vault-item-name {
	font-size: var(--font-ui-small);
	color: var(--text-normal);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.sync-vault-item-meta {
	font-size: var(--font-ui-smaller);
	color: var(--text-muted);
}

.sync-vault-empty {
	display: none;
	margin-top: 0.5rem;
	color: var(--text-faint);
	font-size: var(--font-ui-smaller);
}

.sync-note.is-warning {
	color: var(--text-warning);
}

.sync-auto,
.sync-audit,
.sync-devices {
	margin-top: 1.5rem;
	padding-top: 1rem;
	border-top: 1px solid var(--background-modifier-border);
}

.sync-auto h3,
.sync-audit h3,
.sync-devices h3 {
	margin: 0 0 0.5rem;
	font-size: var(--font-ui-medium);
}

.sync-audit-actions {
	display: flex;
	gap: 0.5rem;
	margin: 0.5rem 0;
}

.sync-audit-list,
.sync-device-list {
	display: flex;
	flex-direction: column;
	gap: 0.25rem;
	max-height: 18rem;
	overflow-y: auto;
}

.sync-audit-entry,
.sync-device-item {
	padding: 0.4rem 0.6rem;
	border: 1px solid var(--background-modifier-border);
	border-radius: var(--radius-s);
	font-size: var(--font-ui-smaller);
}

.sync-audit-entry-header {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 0.5rem;
}

.sync-audit-time {
	color: var(--text-muted);
}

.sync-audit-status {
	font-weight: 600;
}

.sync-audit-status.is-success {
	color: var(--text-accent);
}

.sync-audit-status.is-failed {
	color: var(--text-error);
}

.sync-audit-status.is-conflict {
	color: var(--text-warning);
}

.sync-audit-trigger,
.sync-audit-detail,
.sync-device-meta {
	color: var(--text-muted);
}

.sync-audit-detail {
	margin-top: 0.125rem;
}

.sync-device-item {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	justify-content: space-between;
	gap: 0.5rem;
}

.sync-device-name {
	color: var(--text-normal);
}

.sync-device-name.is-current {
	font-weight: 600;
}

.sync-preview-conflicts {
	margin-top: 1rem;
	padding-top: 0.75rem;
	border-top: 1px solid var(--background-modifier-border);
}

.sync-preview-conflicts h3 {
	margin: 0 0 0.25rem;
	font-size: var(--font-ui-small);
	font-weight: 600;
}

.sync-conflict-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.75rem;
	margin-top: 0.35rem;
}

.sync-conflict-label {
	font-size: var(--font-ui-smaller);
	color: var(--text-normal);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.sync-conflict-row select {
	flex: 0 0 auto;
}

`;