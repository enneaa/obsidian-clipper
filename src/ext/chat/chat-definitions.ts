/**
 * Chat-specific template definitions ({{chat.system: "..."}} and friends) are
 * metadata for the chat plugin: they configure the conversation but must not
 * be rendered into the clipped note. The shared template engine does not know
 * this custom syntax, so callers mask the definitions before parsing and
 * compiling. Masking replaces every non-newline character with a space so
 * template line numbers stay stable in the editor.
 */

const chatDefinitionStart = /\{\{\s*chat\.(?:snip|system|context):/g;

function findDefinitionEnd(text: string, contentStart: number): number {
	let index = contentStart;
	while (index < text.length && (text[index] === ' ' || text[index] === '\t')) index++;

	if (text[index] === '"') {
		// Skip the quoted payload so nested {{variables}} are not mistaken for
		// the end of the chat definition.
		index++;
		let escaped = false;
		while (index < text.length) {
			const char = text[index];
			if (escaped) {
				escaped = false;
			} else if (char === '\\') {
				escaped = true;
			} else if (char === '"') {
				index++;
				break;
			}
			index++;
		}
	}

	const close = text.indexOf('}}', index);
	return close === -1 ? text.length : close + 2;
}

export function maskChatDefinitions(text: string): string {
	if (!text) return text;

	let result = '';
	let cursor = 0;
	chatDefinitionStart.lastIndex = 0;
	let match: RegExpExecArray | null;

	while ((match = chatDefinitionStart.exec(text)) !== null) {
		const start = match.index;
		const end = findDefinitionEnd(text, start + match[0].length);
		result += text.slice(cursor, start);
		result += text.slice(start, end).replace(/[^\n]/g, ' ');
		cursor = end;
		chatDefinitionStart.lastIndex = end;
	}

	return result + text.slice(cursor);
}
