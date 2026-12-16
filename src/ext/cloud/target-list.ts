/**
 * Shared listing of configured cloud targets.
 *
 * Both the popup save menu and the settings "Save behavior" dropdown need the
 * same target list. Entries keep adapter order (the order targets were added
 * within each adapter), and targets sharing a name get their type appended so
 * the entries stay distinguishable.
 */

import { ALL_TARGETS } from './upload';

export interface CloudTargetListEntry {
	id: string;
	name: string;
	typeLabel: string;
	label: string;
}

export async function listCloudTargets(): Promise<CloudTargetListEntry[]> {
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
		name: entry.name,
		typeLabel: entry.typeLabel,
		label: (nameCounts.get(entry.name) || 0) > 1
			? `${entry.name} (${entry.typeLabel})`
			: entry.name
	}));
}

/** Sort entries the same way the cloud settings target list does. */
export function sortCloudTargetsByName(entries: CloudTargetListEntry[]): CloudTargetListEntry[] {
	return [...entries].sort((a, b) =>
		a.name.toLowerCase().localeCompare(b.name.toLowerCase())
	);
}
