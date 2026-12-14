---
permalink: web-clipper/highlight
aliases:
  - highlights
  - Highlighter
---
[[Introduction to Obsidian Web Clipper|Web Clipper]] lets you highlight text on web pages, and select the elements you want to save to Obsidian. Your highlights are saved, so you can revisit them when you return to a page.

Highlights can be [[Clip web pages|captured]] and saved to Obsidian when you open the extension.

## Turn on highlighter

You can turn on highlighting in several ways, depending on your browser:

- The highlighter icon in the extension panel.
- Hotkeys, to activate the extension from your keyboard.
- Context menu, by right-clicking the web page you are visiting.

Once highlighting is on, you can select text, images, and elements you want to highlight.

## Highlighter settings

You can change the highlighter behavior by going to Web Clipper settings. Here you can also export your highlights to a `.json` file.

There are three options for highlights to be inserted into your clipped note via the `{{content}}` [[Variables|variable]]:

- **Highlight inline** — adds highlights directly to the text with the [[Obsidian Flavored Markdown|syntax]] `==highlight==`.
- **Replace the page content** — returns a list of highlights, without any of the page content.
- **Do nothing** — returns the original content without highlights.

## Notes

You can add a note to any highlight in the highlights page. Open it from Web Clipper settings → **Highlighter** → **Open highlights**, or from the highlights link in the Reader header.

- Click the note button on a highlight to add a note.
- Click an existing note to edit it.
- Click outside the note field to save, or press <kbd>Esc</kbd> to cancel. Press <kbd>Ctrl/Cmd+Enter</kbd> to save immediately.
- Clearing the note removes it from the highlight.

When a highlight with a note is included in `{{content}}`, the note is written as a footnote:

- A `[^1]` reference is added after the highlighted text.
- A matching `[^1]: Note text` definition is added at the end of the content.
- Footnotes are numbered in the order the highlights appear in the content. Numbers already used by footnotes in the page content are skipped.
- A multi-line note uses indented continuation lines in its definition.
- A group of highlights that forms one selection produces a single footnote.
- Highlights without a note are unchanged.

You can add highlights directly to your template using the `{{highlights}}` variable, for example:

```
{{highlights|map: item => item.text|join:"\n\n"}}
```
