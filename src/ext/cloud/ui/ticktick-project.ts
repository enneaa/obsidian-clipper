import { TickTickProject } from '../types';

export interface ProjectOption {
	value: string;
	label: string;
	selected: boolean;
}

export interface ProjectOptionsResult {
	options: ProjectOption[];
	/** The saved project is not in the fetched list, so the user should refresh. */
	currentMissing: boolean;
}

interface ProjectLabels {
	select: string;
	missing: string;
	closed: string;
}

/**
 * Build the project dropdown from the remote list.
 *
 * A saved project that no longer shows up (renamed list, other region, token
 * for a different account) is kept as its own option instead of being silently
 * dropped, and the caller is told to suggest a refresh.
 */
export function buildProjectOptions(
	projects: TickTickProject[],
	currentId: string,
	labels: ProjectLabels
): ProjectOptionsResult {
	const current = currentId.trim();
	const options: ProjectOption[] = [
		{ value: '', label: labels.select, selected: current === '' }
	];

	for (const project of projects) {
		options.push({
			value: project.id,
			label: project.closed ? `${project.name} (${labels.closed})` : project.name,
			selected: project.id === current
		});
	}

	const currentMissing = current !== '' && !projects.some(project => project.id === current);
	if (currentMissing) {
		options.splice(1, 0, {
			value: current,
			label: `${current} (${labels.missing})`,
			selected: true
		});
	}

	return { options, currentMissing };
}
