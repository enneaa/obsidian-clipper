import { ExtractedContent } from '../types/types';
import { createMarkdownContent } from 'defuddle/full';
import { sanitizeFileName } from './string-utils';
import { buildVariables, addSchemaOrgDataToVariables } from './shared';
import browser from './browser-polyfill';
import { debugLog } from './debug';
import dayjs from 'dayjs';
import { AnyHighlightData, TextHighlightData, HighlightData, collapseGroupsForExport } from './highlighter';
import { generalSettings } from './storage-utils';
import {
	getElementByXPath,
	wrapElementWithMark,
	wrapTextWithMark
} from './dom-utils';

// Define ElementHighlightData type inline since it's not exported from highlighter.ts
interface ElementHighlightData extends HighlightData {
	type: 'element';
}

function canHighlightElement(element: Element): boolean {
	// List of elements that can't be nested inside mark
	const unsupportedElements = ['img', 'video', 'audio', 'iframe', 'canvas', 'svg', 'math', 'table'];
	
	// Check if the element contains any unsupported elements
	const hasUnsupportedElements = unsupportedElements.some(tag => 
		element.getElementsByTagName(tag).length > 0
	);
	
	// Check if the element itself is an unsupported type
	const isUnsupportedType = unsupportedElements.includes(element.tagName.toLowerCase());
	
	return !hasUnsupportedElements && !isUnsupportedType;
}

function stripHtml(html: string): string {
	const parser = new DOMParser();
	const doc = parser.parseFromString(html, 'text/html');
	return doc.body.textContent || '';
}

function normalizeText(html: string): string {
	return stripHtml(html).replace(/\s+/g, ' ').trim();
}

interface ContentResponse {
	content: string;
	selectedHtml: string;
	extractedContent: ExtractedContent;
	schemaOrgData: any;
	fullHtml: string;
	highlights: AnyHighlightData[];
	title: string;
	author: string;
	description: string;
	domain: string;
	favicon: string;
	image: string;
	parseTime: number;
	published: string;
	site: string;
	wordCount: number;
	language: string;
	metaTags: { name?: string | null; property?: string | null; content: string | null }[];
}

async function sendExtractRequest(tabId: number): Promise<ContentResponse> {
	const response = await browser.runtime.sendMessage({
		action: "sendMessageToTab",
		tabId: tabId,
		message: { action: "getPageContent" }
	}) as ContentResponse & { success?: boolean; error?: string };

	// Check for explicit error from background script
	if (response && 'success' in response && !response.success && response.error) {
		throw new Error(response.error);
	}

	if (response && response.content) {
		// Ensure highlights are of the correct type
		if (response.highlights && Array.isArray(response.highlights)) {
			response.highlights = response.highlights.map((highlight: string | AnyHighlightData) => {
				if (typeof highlight === 'string') {
					return {
						type: 'text',
						id: Date.now().toString(),
						xpath: '',
						content: `<div>` + highlight + `</div>`,
						startOffset: 0,
						endOffset: highlight.length
					};
				}
				return highlight as AnyHighlightData;
			});
		} else {
			response.highlights = [];
		}
		return response;
	}

	throw new Error('No content received from page');
}

export async function extractPageContent(tabId: number): Promise<ContentResponse | null> {
	try {
		return await sendExtractRequest(tabId);
	} catch (firstError) {
		// First attempt failed — this commonly happens on Safari after an
		// extension update when a zombie content script (runtime invalidated)
		// responded to ping, preventing re-injection. Force a fresh injection
		// so the new generation's listener takes over, then retry.
		debugLog('Clipper', 'First extraction attempt failed, retrying...', firstError);
		try {
			await browser.runtime.sendMessage({ action: "forceInjectContentScript", tabId });
		} catch {
			// If force-inject fails, proceed anyway — the retry may still work.
		}
		try {
			return await sendExtractRequest(tabId);
		} catch (retryError) {
			console.error('[Obsidian Clipper] Extraction failed after retry:', retryError);
			throw new Error('Web Clipper was not able to start. Please try reloading the page.');
		}
	}
}

export async function initializePageContent(
	content: string,
	selectedHtml: string,
	extractedContent: ExtractedContent,
	currentUrl: string,
	schemaOrgData: any,
	fullHtml: string,
	highlights: AnyHighlightData[],
	title: string,
	author: string,
	description: string,
	favicon: string,
	image: string,
	published: string,
	site: string,
	wordCount: number,
	language: string,
	metaTags: { name?: string | null; property?: string | null; content: string | null }[]
) {
	try {
		currentUrl = currentUrl.replace(/#:~:text=[^&]+(&|$)/, '');

		let selectedMarkdown = '';
		if (selectedHtml) {
			content = selectedHtml;
			selectedMarkdown = createMarkdownContent(selectedHtml, currentUrl);
		}

		// Process highlights after getting the base content
		const noteTokens: HighlightNoteToken[] = [];
		if (generalSettings.highlighterEnabled && generalSettings.highlightBehavior !== 'no-highlights' && highlights && highlights.length > 0) {
			content = processHighlights(content, highlights, noteTokens);
		}

		const markdownBody = appendHighlightFootnotes(createMarkdownContent(content, currentUrl), noteTokens);
		const contentHtml = stripHighlightNoteTokens(content);

		const highlightsData = collapseGroupsForExport(highlights, c => createMarkdownContent(c, currentUrl));

		const noteName = sanitizeFileName(title);

		const currentVariables = buildVariables({
			title,
			author,
			content: markdownBody,
			contentHtml: contentHtml,
			url: currentUrl,
			fullHtml,
			description,
			favicon,
			image,
			published,
			site,
			language,
			wordCount,
			selection: selectedMarkdown,
			selectionHtml: selectedHtml,
			highlights: highlights.length > 0 ? JSON.stringify(highlightsData) : '',
			schemaOrgData,
			metaTags,
			extractedContent,
		});

		debugLog('Variables', 'Available variables:', currentVariables);

		return {
			noteName,
			currentVariables
		};
	} catch (error: unknown) {
		console.error('Error in initializePageContent:', error);
		if (error instanceof Error) {
			throw new Error(`Unable to initialize page content: ${error.message}`);
		} else {
			throw new Error('Unable to initialize page content: Unknown error');
		}
	}
}

export interface HighlightNoteToken {
	token: string;
	note: string;
}

const HIGHLIGHT_NOTE_TOKEN_PREFIX = '\uE000hl-note-';
const HIGHLIGHT_NOTE_TOKEN_SUFFIX = '\uE001';
const HIGHLIGHT_NOTE_TOKEN_REGEX = /\uE000hl-note-\d+\uE001/g;

function getHighlightNoteText(
	highlight: TextHighlightData | ElementHighlightData,
	allHighlights: AnyHighlightData[]
): string {
	const sources = highlight.groupId
		? allHighlights.filter(h => h.groupId === highlight.groupId)
		: [highlight];
	const seen = new Set<string>();
	const notes: string[] = [];
	for (const source of sources) {
		for (const note of source.notes ?? []) {
			const trimmed = note.trim();
			if (!trimmed || seen.has(trimmed)) continue;
			seen.add(trimmed);
			notes.push(trimmed);
		}
	}
	return notes.join('\n');
}

function addHighlightNoteToken(insertAfter: Element, note: string, noteTokens: HighlightNoteToken[]): void {
	const token = `${HIGHLIGHT_NOTE_TOKEN_PREFIX}${noteTokens.length}${HIGHLIGHT_NOTE_TOKEN_SUFFIX}`;
	insertAfter.after(document.createTextNode(token));
	noteTokens.push({ token, note });
}

function formatFootnoteDefinition(number: number, note: string): string {
	const lines = note.trim().split(/\r?\n/).map(line => line.trimEnd());
	const [first, ...rest] = lines;
	if (rest.length === 0) return `[^${number}]: ${first}`;
	return `[^${number}]: ${first}\n${rest.map(line => `    ${line}`).join('\n')}`;
}

/**
 * Replace the private-use placeholders inserted by processHighlights with
 * sequential footnote references and append the definitions. Numbering follows
 * the order the placeholders appear in the markdown, so it is stable even when
 * highlights were processed in reverse DOM order, and it skips any footnote
 * numbers already used by the page content.
 */
export function appendHighlightFootnotes(markdown: string, noteTokens: HighlightNoteToken[]): string {
	if (!noteTokens.length) return markdown;

	const ordered = noteTokens
		.map(item => ({ ...item, index: markdown.indexOf(item.token) }))
		.filter(item => item.index !== -1)
		.sort((a, b) => a.index - b.index);
	if (!ordered.length) return markdown;

	const usedNumbers = new Set<number>();
	const existingFootnote = /\[\^(\d+)\]/g;
	let match: RegExpExecArray | null;
	while ((match = existingFootnote.exec(markdown)) !== null) {
		usedNumbers.add(parseInt(match[1], 10));
	}
	let nextNumber = usedNumbers.size > 0 ? Math.max(...usedNumbers) + 1 : 1;

	let result = markdown;
	const definitions: string[] = [];
	for (const item of ordered) {
		const number = nextNumber++;
		result = result.replace(item.token, `[^${number}]`);
		definitions.push(formatFootnoteDefinition(number, item.note));
	}

	const body = result.trimEnd();
	return body ? `${body}\n\n${definitions.join('\n\n')}` : definitions.join('\n\n');
}

/** Remove unresolved note placeholders before exposing HTML to templates. */
export function stripHighlightNoteTokens(html: string): string {
	return html.replace(HIGHLIGHT_NOTE_TOKEN_REGEX, '');
}

export function processHighlights(
	content: string,
	highlights: AnyHighlightData[],
	noteTokens: HighlightNoteToken[] = []
): string {
	// First check if highlighter is enabled and we have highlights
	if (!generalSettings.highlighterEnabled || !highlights?.length) {
		return content;
	}

	// Then check the behavior setting
	if (generalSettings.highlightBehavior === 'no-highlights') {
		return content;
	}

	if (generalSettings.highlightBehavior === 'replace-content') {
		const emittedNotes = new Set<string>();
		return highlights.map(highlight => {
			const noteKey = highlight.groupId ?? highlight.id;
			const note = emittedNotes.has(noteKey) ? '' : getHighlightNoteText(highlight, highlights);
			if (note) emittedNotes.add(noteKey);
			if (!note) return highlight.content;
			const token = `${HIGHLIGHT_NOTE_TOKEN_PREFIX}${noteTokens.length}${HIGHLIGHT_NOTE_TOKEN_SUFFIX}`;
			noteTokens.push({ token, note });
			return `${highlight.content}${token}`;
		}).join('');
	}

	if (generalSettings.highlightBehavior === 'highlight-inline') {
		debugLog('Highlights', 'Using content length:', content.length);

		const parser = new DOMParser();
		const doc = parser.parseFromString(content, 'text/html');
		const tempDiv = doc.body;

		const textHighlights = filterAndSortHighlights(highlights);
		debugLog('Highlights', 'Processing highlights:', textHighlights.length);

		const emittedNotes = new Set<string>();
		for (const highlight of textHighlights) {
			const noteKey = highlight.groupId ?? highlight.id;
			const note = emittedNotes.has(noteKey) ? '' : getHighlightNoteText(highlight, highlights);
			const mark = processHighlight(highlight, tempDiv as HTMLDivElement);
			if (mark && note) {
				emittedNotes.add(noteKey);
				// Text highlights keep the reference inline; element highlights
				// put it after the whole block so table/figure markup can't drop it.
				const insertAfter = highlight.type === 'element' ? (mark.parentElement ?? mark) : mark;
				addHighlightNoteToken(insertAfter, note, noteTokens);
			}
		}

		// Serialize back to HTML
		const serializer = new XMLSerializer();
		let result = '';
		Array.from(tempDiv.childNodes).forEach(node => {
			if (node.nodeType === Node.ELEMENT_NODE) {
				result += serializer.serializeToString(node);
			} else if (node.nodeType === Node.TEXT_NODE) {
				result += node.textContent;
			}
		});
		
		return result;
	}

	// Default fallback
	return content;
}

function filterAndSortHighlights(highlights: AnyHighlightData[]): (TextHighlightData | ElementHighlightData)[] {
	return highlights
		.filter((h): h is (TextHighlightData | ElementHighlightData) => {
			if (h.type === 'text') {
				return !!(h.xpath?.trim() || h.content?.trim());
			}
			if (h.type === 'element' && h.xpath?.trim()) {
				const element = getElementByXPath(h.xpath);
				return element ? canHighlightElement(element) : false;
			}
			return false;
		})
		.sort((a, b) => {
			if (a.xpath && b.xpath) {
				const elementA = getElementByXPath(a.xpath);
				const elementB = getElementByXPath(b.xpath);
				if (elementA === elementB && a.type === 'text' && b.type === 'text') {
					return b.startOffset - a.startOffset;
				}
			}
			return 0;
		});
}

function processHighlight(highlight: TextHighlightData | ElementHighlightData, tempDiv: HTMLDivElement): HTMLElement | null {
	try {
		if (highlight.xpath) {
			return processXPathHighlight(highlight, tempDiv);
		}
		return processContentBasedHighlight(highlight, tempDiv);
	} catch (error) {
		debugLog('Highlights', 'Error processing highlight:', error);
		return null;
	}
}

function processXPathHighlight(highlight: TextHighlightData | ElementHighlightData, tempDiv: HTMLDivElement): HTMLElement | null {
	const element = document.evaluate(
		highlight.xpath,
		tempDiv,
		null,
		XPathResult.FIRST_ORDERED_NODE_TYPE,
		null
	).singleNodeValue as Element;

	if (element) {
		if (highlight.type === 'element') {
			return wrapElementWithMark(element);
		}
		return wrapTextWithMark(element, highlight as TextHighlightData);
	}

	// Xpath didn't resolve (common when the highlight was created in a
	// different mode — reader vs live — with a different DOM structure).
	// Fall back to finding the highlight's text in the article content.
	debugLog('Highlights', 'Xpath not found, falling back to text search:', highlight.xpath);
	return processContentBasedHighlight(highlight, tempDiv);
}

function processContentBasedHighlight(highlight: TextHighlightData | ElementHighlightData, tempDiv: HTMLDivElement): HTMLElement | null {
	const parser = new DOMParser();
	const doc = parser.parseFromString(highlight.content, 'text/html');
	const contentDiv = doc.body;

	// Serialize the inner content
	const serializer = new XMLSerializer();
	let innerContent = '';

	if (contentDiv.children.length === 1 && contentDiv.firstElementChild?.tagName === 'DIV') {
		Array.from(contentDiv.firstElementChild.childNodes).forEach(node => {
			if (node.nodeType === Node.ELEMENT_NODE) {
				innerContent += serializer.serializeToString(node);
			} else if (node.nodeType === Node.TEXT_NODE) {
				innerContent += node.textContent;
			}
		});
	} else {
		Array.from(contentDiv.childNodes).forEach(node => {
			if (node.nodeType === Node.ELEMENT_NODE) {
				innerContent += serializer.serializeToString(node);
			} else if (node.nodeType === Node.TEXT_NODE) {
				innerContent += node.textContent;
			}
		});
	}

	const paragraphs = Array.from(contentDiv.querySelectorAll('p'));
	if (paragraphs.length) {
		return processContentParagraphs(paragraphs, tempDiv);
	}

	// For non-paragraph blocks (td, li, blockquote, etc.), match by
	// element type to avoid false positives when the same text appears
	// in a different element (e.g., "iPhone 16e" in a <p> AND a <td>).
	const sourceRoot = contentDiv.firstElementChild;
	const sourceTag = sourceRoot?.tagName?.toLowerCase();
	if (sourceTag && sourceTag !== 'p') {
		const searchText = normalizeText(highlight.content);
		const candidates = Array.from(tempDiv.querySelectorAll(sourceTag));
		for (const candidate of candidates) {
			const candidateText = (candidate.textContent || '').replace(/\s+/g, ' ').trim();
			if (candidateText === searchText) {
				return wrapElementWithMark(candidate);
			}
			if (candidateText.includes(searchText)) {
				return processInlineContent(searchText, candidate as HTMLElement);
			}
		}
	}

	return processInlineContent(innerContent, tempDiv);
}

function processContentParagraphs(sourceParagraphs: Element[], tempDiv: HTMLDivElement): HTMLElement | null {
	// Strip each target paragraph's text once, reused across every source
	// paragraph and both the exact and substring passes below.
	const targets = Array.from(tempDiv.querySelectorAll('p'))
		.map(p => ({ el: p, text: stripHtml(p.outerHTML).trim() }));

	let firstMark: HTMLElement | null = null;
	sourceParagraphs.forEach(sourceParagraph => {
		const sourceText = stripHtml(sourceParagraph.outerHTML).trim();
		if (!sourceText) return;
		debugLog('Highlights', 'Looking for paragraph:', sourceText);

		// Try an exact whole-paragraph match first.
		const exact = targets.find(t => t.text === sourceText);
		if (exact) {
			debugLog('Highlights', 'Found matching paragraph:', exact.el.outerHTML);
			firstMark = firstMark ?? wrapElementWithMark(exact.el);
			return;
		}

		// A sentence highlighted within a paragraph is stored as that fragment
		// wrapped in a shallow <p>, so it never equals the full paragraph. Mark
		// the substring inside the containing paragraph (fixes #446 / #852).
		const container = targets.find(t => t.text.includes(sourceText));
		if (container) {
			debugLog('Highlights', 'Found containing paragraph for partial highlight:', container.el.outerHTML);
			firstMark = firstMark ?? processInlineContent(sourceParagraph.outerHTML, container.el, true);
		}
	});
	return firstMark;
}

// Locate the text node + offset for a character position within `root`'s
// concatenated text. Used to build a range that may span multiple text nodes.
function findTextNodeAtOffset(root: Node, offset: number): { node: Node; index: number } | null {
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	let consumed = 0;
	let node: Node | null;
	while ((node = walker.nextNode())) {
		const length = node.textContent?.length || 0;
		if (consumed + length >= offset) return { node, index: offset - consumed };
		consumed += length;
	}
	return null;
}

// Wrap `searchText` in a <mark>. When `spanInline` is set the match is resolved
// against the element's full text and may cross inline elements (a link/bold
// mid-sentence), so it uses extractContents() — surroundContents() throws when
// a range crosses element boundaries. Callers pass a scoped element in that
// case; the whole-body fallback stays single-node so a range can't span blocks.
function processInlineContent(content: string, root: HTMLElement, spanInline = false): HTMLElement | null {
	const searchText = stripHtml(content).trim();
	if (!searchText) return null;
	debugLog('Highlights', 'Searching for text:', searchText);

	if (spanInline) {
		const index = (root.textContent || '').indexOf(searchText);
		if (index === -1) return null;
		const start = findTextNodeAtOffset(root, index);
		const end = findTextNodeAtOffset(root, index + searchText.length);
		if (!start || !end) return null;

		const range = document.createRange();
		range.setStart(start.node, start.index);
		range.setEnd(end.node, end.index);
		if (range.collapsed) return null;

		const mark = document.createElement('mark');
		mark.appendChild(range.extractContents());
		range.insertNode(mark);
		debugLog('Highlights', 'Created mark element:', mark.outerHTML);
		return mark;
	}

	// Single text node match: safe for a whole-body search since the range
	// can't span unrelated blocks.
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	let node: Node | null;
	while ((node = walker.nextNode())) {
		const index = (node.textContent || '').indexOf(searchText);
		if (index === -1) continue;

		const range = document.createRange();
		range.setStart(node, index);
		range.setEnd(node, index + searchText.length);

		const mark = document.createElement('mark');
		range.surroundContents(mark);
		debugLog('Highlights', 'Created mark element:', mark.outerHTML);
		return mark;
	}
	return null;
}
