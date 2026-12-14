// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest';
import { applyFilters, clipperFilters } from './filters';

describe('Clipper filter adapter', () => {
	test('runs standard filter chains through Knap', () => {
		expect(applyFilters(' Shared Language ', 'trim|lower|replace:" ":"-"'))
			.toBe('shared-language');
	});

	test('adds Clipper environment filters to the registry', () => {
		expect(clipperFilters).toHaveProperty('markdown');
		expect(clipperFilters).toHaveProperty('html_to_json');
	});

	test('passes the current URL to fragment links', () => {
		const output = JSON.parse(applyFilters(
			'"Selected text"',
			'fragment_link',
			'https://example.com/article',
		));

		expect(output).toEqual([
			'Selected text [link](https://example.com/article#:~:text=Selected%20text)',
		]);
	});

	test('reports unknown filters in Clipper-only filter paths', () => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		try {
			expect(applyFilters('value', 'does_not_exist')).toBe('value');
			expect(errorSpy).toHaveBeenCalledWith('Invalid filter: does_not_exist');
		} finally {
			errorSpy.mockRestore();
		}
	});

	test('formats numbers with decimals and custom separators', () => {
		expect(applyFilters('1234567.89', 'number_format:2')).toBe('1,234,567.89');
		expect(applyFilters('1234.567', 'number_format:(2, ",", ".")')).toBe('1.234,57');
		expect(applyFilters('1234.5', 'number_format')).toBe('1,235');
		expect(JSON.parse(applyFilters('[1234.5, 12]', 'number_format:2'))).toEqual(['1,234.50', '12.00']);
	});

	test('reverses strings, arrays, and objects', () => {
		expect(applyFilters('abc', 'reverse')).toBe('cba');
		expect(applyFilters('["a","b","c"]', 'reverse')).toBe('["c","b","a"]');
		expect(applyFilters('{"first":1,"second":2}', 'reverse')).toBe('{"second":2,"first":1}');
	});

	test('unescapes quotes and newlines', () => {
		expect(applyFilters('line1\\nline2 \\"hello\\"', 'unescape')).toBe('line1\nline2 "hello"');
	});

	test('converts HTML fragments to a JSON tree', () => {
		expect(JSON.parse(applyFilters('<p class="x">Hello</p>', 'html_to_json'))).toEqual({
			type: 'element',
			tag: 'p',
			attributes: { class: 'x' },
			children: [{ type: 'text', content: 'Hello' }],
		});
		expect(JSON.parse(applyFilters('<p>One</p><p>Two</p>', 'html_to_json'))).toEqual([
			{ type: 'element', tag: 'p', children: [{ type: 'text', content: 'One' }] },
			{ type: 'element', tag: 'p', children: [{ type: 'text', content: 'Two' }] },
		]);
	});
});
