import { generalSettings } from '../../utils/storage-utils';
import { ModelConfig, Provider } from '../../types/types';
import { debugLog } from '../../utils/debug';

export interface ChatMessage {
	role: 'system' | 'user' | 'assistant';
	content: string;
}

export interface ChatCompleteOptions {
	model: ModelConfig;
	messages: ChatMessage[];
	system?: string;
	maxTokens?: number;
	format?: 'json';
	signal?: AbortSignal;
}

const RATE_LIMIT_RESET_MS = 60000;
let lastRequestTime = 0;

interface ProviderRequest {
	requestUrl: string;
	requestBody: any;
	headers: HeadersInit;
	kind: 'hugging' | 'azure' | 'deepseek' | 'gemini' | 'anthropic' | 'perplexity' | 'ollama' | 'default';
}

function findProvider(model: ModelConfig): Provider {
	const provider = generalSettings.providers.find(p => p.id === model.providerId);
	if (!provider) throw new Error(`Provider not found for model ${model.name}`);
	return provider;
}

function checkRateLimit(): void {
	const now = Date.now();
	if (now - lastRequestTime < RATE_LIMIT_RESET_MS) {
		const waitSec = Math.ceil((RATE_LIMIT_RESET_MS - (now - lastRequestTime)) / 1000);
		throw new Error(`Rate limit cooldown. Please wait ${waitSec} seconds before trying again.`);
	}
}

function buildRequest(
	provider: Provider,
	model: ModelConfig,
	messages: ChatMessage[],
	systemMsg: string,
	extra: { maxTokens?: number; format?: 'json' }
): ProviderRequest {
	const maxTokens = extra.maxTokens ?? 8000;
	const format = extra.format;
	const systemMessage: ChatMessage = { role: 'system', content: systemMsg };

	const name = provider.name.toLowerCase();
	let kind: ProviderRequest['kind'] = 'default';
	if (name.includes('hugging')) kind = 'hugging';
	else if (provider.baseUrl.includes('openai.azure.com')) kind = 'azure';
	else if (name.includes('deepseek')) kind = 'deepseek';
	else if (provider.baseUrl.includes('generativelanguage.googleapis.com')) kind = 'gemini';
	else if (name.includes('anthropic')) kind = 'anthropic';
	else if (name.includes('perplexity')) kind = 'perplexity';
	else if (name.includes('ollama')) kind = 'ollama';

	let requestUrl = provider.baseUrl;
	let requestBody: any;
	let headers: HeadersInit = {
		'Content-Type': 'application/json',
		'Accept': 'application/json',
	};

	switch (kind) {
		case 'hugging':
			requestUrl = provider.baseUrl.replace('{model-id}', model.providerModelId);
			requestBody = {
				model: model.providerModelId,
				messages: [systemMessage, ...messages],
				max_tokens: maxTokens,
				stream: false
			};
			headers = { ...headers, 'Authorization': `Bearer ${provider.apiKey}` };
			break;
		case 'azure':
			// Azure routes by deployment in the URL, not by a model field in the body
			requestUrl = provider.baseUrl.replace('{deployment-id}', model.providerModelId);
			requestBody = {
				messages: [systemMessage, ...messages],
				max_completion_tokens: maxTokens,
				stream: false
			};
			headers = { ...headers, 'api-key': provider.apiKey };
			break;
		case 'deepseek':
			requestBody = {
				model: model.providerModelId,
				messages: [systemMessage, ...messages],
				max_tokens: maxTokens,
				thinking: { type: 'disabled' },
				stream: false
			};
			headers = { ...headers, 'Authorization': `Bearer ${provider.apiKey}` };
			break;
		case 'gemini':
			// Use the native Gemini API — Google's OpenAI-compatible endpoint
			// rejects the newer AQ-prefixed API keys
			requestUrl = provider.baseUrl.includes('{model-id}')
				? provider.baseUrl.replace('{model-id}', model.providerModelId)
				: `https://generativelanguage.googleapis.com/v1beta/models/${model.providerModelId}:generateContent`;
			requestBody = {
				systemInstruction: { parts: [{ text: systemMsg }] },
				contents: messages
					.filter(message => message.role !== 'system')
					.map(message => ({
						role: message.role === 'assistant' ? 'model' : 'user',
						parts: [{ text: message.content }]
					})),
				generationConfig: {
					maxOutputTokens: maxTokens,
					...(format === 'json' ? { responseMimeType: 'application/json' } : {})
				}
			};
			headers = { ...headers, 'X-goog-api-key': provider.apiKey };
			break;
		case 'anthropic': {
			const anthropicMessages = messages.filter(m => m.role !== 'system');
			requestBody = {
				model: model.providerModelId,
				max_tokens: maxTokens,
				messages: anthropicMessages.length > 0 ? anthropicMessages : [{ role: 'user', content: 'Hello' }],
				system: systemMsg
			};
			headers = {
				...headers,
				'x-api-key': provider.apiKey,
				'anthropic-version': '2023-06-01',
				'anthropic-dangerous-direct-browser-access': 'true'
			};
			break;
		}
		case 'perplexity':
			requestBody = {
				model: model.providerModelId,
				max_tokens: maxTokens,
				messages: [systemMessage, ...messages]
			};
			headers = {
				...headers,
				'HTTP-Referer': 'https://obsidian.md/',
				'X-Title': 'Obsidian Web Clipper',
				'Authorization': `Bearer ${provider.apiKey}`
			};
			break;
		case 'ollama': {
			const ollamaBody: any = {
				model: model.providerModelId,
				messages: [systemMessage, ...messages],
				num_ctx: 120000,
				stream: false
			};
			if (format) ollamaBody.format = format;
			requestBody = ollamaBody;
			break;
		}
		default:
			requestBody = {
				model: model.providerModelId,
				messages: [systemMessage, ...messages],
				stream: false
			};
			headers = {
				...headers,
				'HTTP-Referer': 'https://obsidian.md/',
				'X-Title': 'Obsidian Web Clipper',
				'Authorization': `Bearer ${provider.apiKey}`
			};
			break;
	}

	return { requestUrl, requestBody, headers, kind };
}

function extractReply(data: any, kind: ProviderRequest['kind']): string {
	if (kind === 'anthropic') {
		// Newer models may return a thinking block first
		return data.content?.find((block: any) => block.type === 'text')?.text || '';
	}
	if (kind === 'gemini') {
		const parts = data.candidates?.[0]?.content?.parts;
		return Array.isArray(parts) ? parts.map((part: any) => part.text || '').join('') : '';
	}
	if (kind === 'ollama') return data.message?.content || '';
	return data.choices?.[0]?.message?.content || '';
}

export async function chatComplete(options: ChatCompleteOptions): Promise<string> {
	const { model, messages, system = '', maxTokens, format, signal } = options;
	const provider = findProvider(model);

	if (provider.apiKeyRequired && !provider.apiKey) {
		throw new Error(`API key is not set for provider ${provider.name}`);
	}

	checkRateLimit();
	const requestStart = Date.now();

	const { requestUrl, requestBody, headers, kind } = buildRequest(
		provider, model, messages, system, { maxTokens, format }
	);

	debugLog('LLM', `Sending chat request to ${provider.name}:`, requestBody);

	const response = await fetch(requestUrl, {
		method: 'POST',
		headers,
		body: JSON.stringify(requestBody),
		signal
	});

	if (!response.ok) {
		const errorText = await response.text();
		console.error(`${provider.name} error response:`, errorText);
		if (kind === 'ollama' && response.status === 403) {
			throw new Error(
				'Ollama cannot process requests originating from a browser extension without setting OLLAMA_ORIGINS. ' +
				'See instructions at https://help.obsidian.md/web-clipper/interpreter'
			);
		}
		throw new Error(`${provider.name} error: ${response.statusText} ${errorText}`);
	}

	const data = await response.json();
	debugLog('LLM', `Parsed ${provider.name} response:`, data);

	// Surface truncated responses instead of silently saving incomplete output
	const finishReason = data.stop_reason // Anthropic
		?? data.done_reason // Ollama
		?? data.candidates?.[0]?.finishReason // Gemini
		?? data.choices?.[0]?.finish_reason; // OpenAI-compatible providers
	if (finishReason === 'max_tokens' || finishReason === 'length' || finishReason === 'MAX_TOKENS') {
		throw new Error(`${provider.name} response was cut off because it reached the output token limit. Try shorter prompts or a smaller prompt context.`);
	}

	const reply = extractReply(data, kind);
	if (!reply) throw new Error(`Empty response from ${provider.name}`);

	lastRequestTime = requestStart;
	return reply;
}

export function getLastRequestTime(): number {
	return lastRequestTime;
}

export function resetRateLimit(): void {
	lastRequestTime = 0;
}
