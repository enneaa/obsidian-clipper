// @vitest-environment jsdom
import { describe, test, expect } from 'vitest';
import { createMarkdownContent } from 'defuddle/full';
import { appendHighlightFootnotes, processHighlights, stripHighlightNoteTokens } from './content-extractor';
import { TextHighlightData } from './highlighter';

// Default settings already use highlighterEnabled + 'highlight-inline', the
// behavior these tests exercise.

function textHighlight(content: string, notes?: string[]): TextHighlightData {
	// xpath is empty so processing goes straight to the content-based path,
	// matching the common case where the recorded xpath (live/reader DOM)
	// doesn't resolve against the extracted article content.
	return {
		type: 'text',
		id: '1',
		xpath: '',
		content,
		startOffset: 0,
		endOffset: 0,
		...(notes ? { notes } : {}),
	};
}

describe('processHighlights — highlight-inline', () => {
	const article = '<p>A seismic shift is rocking the healthcare industry. Much like Uber once did.</p>';

	test('wraps a whole-paragraph highlight', () => {
		const result = processHighlights(article, [
			textHighlight('<p>A seismic shift is rocking the healthcare industry. Much like Uber once did.</p>'),
		]);
		expect(result).toContain('<mark>A seismic shift is rocking the healthcare industry. Much like Uber once did.</mark>');
	});

	// Regression for #446 / #852: a sentence highlighted within a paragraph was
	// dropped because it never equaled the full paragraph text.
	test('wraps a sentence highlighted within a paragraph', () => {
		const result = processHighlights(article, [
			textHighlight('<p>A seismic shift is rocking the healthcare industry.</p>'),
		]);
		expect(result).toContain('<mark>A seismic shift is rocking the healthcare industry.</mark>');
		expect(result).toContain('Much like Uber once did.');
	});

	// A partial highlight crossing an inline element must still wrap (the range
	// spans nodes, so it uses extractContents rather than surroundContents).
	test('wraps a partial highlight that spans an inline element', () => {
		const withLink = '<p>A <a href="#">seismic</a> shift is rocking the healthcare industry. Much like Uber.</p>';
		const result = processHighlights(withLink, [
			textHighlight('<p>A seismic shift is rocking the healthcare industry.</p>'),
		]);
		const mark = new DOMParser().parseFromString(result, 'text/html').querySelector('mark');
		expect(mark).not.toBeNull();
		expect(mark!.textContent?.replace(/\s+/g, ' ').trim()).toBe('A seismic shift is rocking the healthcare industry.');
		// The link must survive inside the mark, proving the range crossed it.
		expect(mark!.querySelector('a')).not.toBeNull();
	});
});

describe('highlight notes — footnote output', () => {
	const article = '<p>A seismic shift is rocking the healthcare industry.</p>';

	test('leaves highlights without notes unchanged', () => {
		const noteTokens: { token: string; note: string }[] = [];
		const result = processHighlights(article, [
			textHighlight('<p>A seismic shift is rocking the healthcare industry.</p>'),
		], noteTokens);

		expect(noteTokens).toHaveLength(0);
		expect(result).not.toContain('\uE000');
		expect(appendHighlightFootnotes('# Body', noteTokens)).toBe('# Body');
	});

	test('adds a footnote reference after the highlighted text', () => {
		const noteTokens: { token: string; note: string }[] = [];
		const result = processHighlights(article, [
			textHighlight('<p>A seismic shift is rocking the healthcare industry.</p>', ['My note']),
		], noteTokens);

		expect(noteTokens).toEqual([{ token: expect.any(String), note: 'My note' }]);
		expect(result).toContain(`</mark>${noteTokens[0].token}`);
		expect(stripHighlightNoteTokens(result)).not.toContain(noteTokens[0].token);

		const markdown = appendHighlightFootnotes(`A seismic shift.${noteTokens[0].token}`, noteTokens);
		expect(markdown).toBe('A seismic shift.[^1]\n\n[^1]: My note');
	});

	test('keeps note placeholders through the HTML to markdown conversion', () => {
		const noteTokens: { token: string; note: string }[] = [];
		const html = processHighlights(article, [
			textHighlight('<p>A seismic shift is rocking the healthcare industry.</p>', ['My note']),
		], noteTokens);

		const markdown = appendHighlightFootnotes(
			createMarkdownContent(html, 'https://example.com'),
			noteTokens
		);

		expect(markdown).toContain('[^1]');
		expect(markdown).toContain('[^1]: My note');
		expect(markdown).not.toContain('\uE000');
	});

	test('numbers footnotes by their appearance order', () => {		const noteTokens = [
			{ token: 'TOKEN_SECOND', note: 'second note' },
			{ token: 'TOKEN_FIRST', note: 'first note' },
		];

		const markdown = appendHighlightFootnotes('First TOKEN_FIRST then TOKEN_SECOND.', noteTokens);

		expect(markdown).toBe('First [^1] then [^2].\n\n[^1]: first note\n\n[^2]: second note');
	});

	test('avoids footnote numbers already used by the page content', () => {
		const noteTokens = [{ token: 'TOKEN_NOTE', note: 'my note' }];

		const markdown = appendHighlightFootnotes('Existing [^1] and [^3]. Highlight TOKEN_NOTE', noteTokens);

		expect(markdown).toBe('Existing [^1] and [^3]. Highlight [^4]\n\n[^4]: my note');
	});

	test('formats multi-line notes as indented footnote continuations', () => {
		const noteTokens = [{ token: 'TOKEN_NOTE', note: 'First line\nSecond line' }];

		const markdown = appendHighlightFootnotes('Body TOKEN_NOTE', noteTokens);

		expect(markdown).toBe('Body [^1]\n\n[^1]: First line\n    Second line');
	});

	test('ignores empty and whitespace-only notes', () => {
		const noteTokens: { token: string; note: string }[] = [];
		const result = processHighlights(article, [
			textHighlight('<p>A seismic shift is rocking the healthcare industry.</p>', ['   ', '']),
		], noteTokens);

		expect(noteTokens).toHaveLength(0);
		expect(result).not.toContain('\uE000');
		expect(appendHighlightFootnotes('Body', noteTokens)).toBe('Body');
	});

	test('emits one footnote for a grouped highlight', () => {
		const first = { ...textHighlight('<p>A seismic shift is rocking the healthcare industry.</p>', ['Group note']), groupId: 'group-1' };
		const second = { ...textHighlight('<p>Much like Uber once did.</p>', ['Group note']), id: '2', groupId: 'group-1' };
		const articleWithBoth = '<p>A seismic shift is rocking the healthcare industry.</p><p>Much like Uber once did.</p>';
		const noteTokens: { token: string; note: string }[] = [];

		processHighlights(articleWithBoth, [first, second], noteTokens);

		expect(noteTokens).toHaveLength(1);
	});
});
