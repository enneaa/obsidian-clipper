import { describe, expect, test } from 'vitest';
import { maskChatDefinitions } from './chat-definitions';
import {
	extractChatContext,
	extractChatSnippets,
	extractChatSystem,
	stripChatSnippets,
	validateChatVariables,
} from './chat-snippets';
import { compileTemplate } from '../../utils/template-compiler';

const template = [
	'{{chat.system: "You are a helpful assistant."}}',
	'{{chat.context: "Title: {{title}}\n\n{{content}}"}}',
	'{{chat.snip: "Summarize {{title}}"}}',
	'# {{title}}',
].join('\n');

describe('chat template definitions', () => {
	test('masks definitions without changing line numbers', () => {
		const masked = maskChatDefinitions(template);

		expect(masked).toHaveLength(template.length);
		expect(masked.split('\n')).toHaveLength(template.split('\n').length);
		expect(masked).not.toContain('chat.system');
		expect(masked).not.toContain('chat.context');
		expect(masked).not.toContain('chat.snip');
		expect(masked).toContain('# {{title}}');
	});

	test('keeps nested template variables inside quotes when masking', () => {
		const source = '{{chat.context: "Before {{content}} after"}}\n{{title}}';
		const masked = maskChatDefinitions(source);

		expect(masked).not.toContain('chat.context');
		expect(masked).toContain('{{title}}');
		expect(masked.split('\n')).toHaveLength(2);
	});

	test('renders only the note content around chat definitions', async () => {
		const output = await compileTemplate(
			0,
			template,
			{ '{{title}}': 'Example', '{{content}}': 'Body' },
			'https://example.com',
		);

		expect(output).not.toContain('chat.');
		expect(output).not.toContain('You are a helpful assistant');
		expect(output).toContain('# Example');
	});

	test('extracts and renders chat system, context, and snippets', async () => {
		const variables = { '{{title}}': 'Example', '{{content}}': 'Body' };

		expect(extractChatSystem(template)).toBe('You are a helpful assistant.');
		expect(extractChatContext(template)).toBe('Title: {{title}}\n\n{{content}}');

		const context = await compileTemplate(
			0,
			extractChatContext(template)!,
			variables,
			'https://example.com',
		);
		expect(context).toBe('Title: Example\n\nBody');

		const snippets = extractChatSnippets(template);
		expect(snippets).toHaveLength(1);
		const compiledSnippet = await compileTemplate(
			0,
			snippets[0].raw,
			variables,
			'https://example.com',
		);
		expect(compiledSnippet).toBe('Summarize Example');
	});

	test('extracts chat definitions from template properties', () => {
		const properties = [{
			name: 'prompt',
			value: '{{chat.system: "From property"}}',
			type: 'text',
		}];

		expect(extractChatSystem('', properties as never)).toBe('From property');
	});

	test('strips definitions from rendered note content', () => {
		const stripped = stripChatSnippets(template);

		expect(stripped).not.toContain('chat.');
		expect(stripped).toContain('# {{title}}');
	});
});

describe('chat definition validation', () => {
	test('accepts valid definitions', () => {
		expect(validateChatVariables(template)).toEqual([]);
	});

	test('reports definitions without quoted content', () => {
		const errors = validateChatVariables('{{chat.system: You are helpful}}');

		expect(errors).toHaveLength(1);
		expect(errors[0]).toMatchObject({ type: 'missing_quotes', pattern: 'chat.system' });
	});

	test('reports unclosed definitions', () => {
		const errors = validateChatVariables('{{chat.context: "unclosed}}');

		expect(errors).toHaveLength(1);
		expect(errors[0]).toMatchObject({ type: 'unclosed_quotes', pattern: 'chat.context' });
	});
});
