/**
 * TickTick / Dida365 task client.
 *
 * Uses the personal API token (Bearer auth) and creates one task per clip.
 * There is no file upload endpoint, so this client exposes createTask()
 * instead of implementing the file-oriented upload() interface.
 */

import {
	CreateTaskInput,
	RemoteClient,
	TickTickProject,
	TickTickRegion,
	UploadMode,
} from '../types';
import { cloudFetch } from './fetch';

export const TICKTICK_API_BASE: Record<TickTickRegion, string> = {
	global: 'https://api.ticktick.com/open/v1',
	china: 'https://api.dida365.com/open/v1',
};

interface TickTickClientOptions {
	region: TickTickRegion;
	token: string;
	projectId: string;
	tags?: string[];
	priority?: 0 | 1 | 3 | 5;
}

function mapHttpError(status: number): string {
	if (status === 401 || status === 403) return 'cloudTickTickErrorAuth';
	if (status === 400) return 'cloudTickTickErrorBadRequest';
	if (status === 404) return 'cloudTickTickErrorNotFound';
	if (status === 429) return 'cloudTickTickErrorRateLimit';
	if (status >= 500) return 'cloudTickTickErrorServer';
	return `TickTick API error: ${status}`;
}

export class TickTickClient implements RemoteClient {
	private region: TickTickRegion;
	private token: string;
	private projectId: string;
	private tags: string[];
	private priority: 0 | 1 | 3 | 5;

	constructor(options: TickTickClientOptions) {
		this.region = options.region;
		this.token = options.token;
		this.projectId = options.projectId;
		this.tags = options.tags ?? [];
		this.priority = options.priority ?? 0;
	}

	private get baseUrl(): string {
		return TICKTICK_API_BASE[this.region] ?? TICKTICK_API_BASE.global;
	}

	private async request<T>(path: string, init?: RequestInit): Promise<T> {
		const response = await cloudFetch(`${this.baseUrl}${path}`, {
			...init,
			headers: {
				'Authorization': `Bearer ${this.token}`,
				'Content-Type': 'application/json',
				...(init?.headers ?? {}),
			},
		});

		if (!response.ok) {
			throw new Error(mapHttpError(response.status));
		}

		if (response.status === 204) {
			return undefined as T;
		}

		const text = await response.text();
		return (text.trim() ? JSON.parse(text) : undefined) as T;
	}

	async listProjects(): Promise<TickTickProject[]> {
		// The Open API documents GET /project without query parameters.
		const projects = await this.request<TickTickProject[]>('/project');
		return Array.isArray(projects) ? projects : [];
	}

	private async validateProject(): Promise<void> {
		const projects = await this.listProjects();
		const project = projects.find(item => item.id === this.projectId);
		if (!project) {
			throw new Error('cloudTickTickErrorProjectNotFound');
		}
		if (project.closed) {
			throw new Error('cloudTickTickErrorProjectClosed');
		}
	}

	async createTask(task: CreateTaskInput): Promise<void> {
		await this.validateProject();

		await this.request('/task', {
			method: 'POST',
			body: JSON.stringify({
				title: task.title,
				content: task.content,
				projectId: this.projectId,
				...(this.tags.length > 0 ? { tags: this.tags } : {}),
				priority: this.priority,
			}),
		});
	}

	async ping(): Promise<void> {
		await this.listProjects();
	}

	async upload(_path: string, _content: string, _mode: UploadMode): Promise<void> {
		throw new Error('cloudTickTickUnsupportedUpload');
	}
}
