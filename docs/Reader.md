---
permalink: web-clipper/reader
aliases:
  - Reader
---
Reader is a distraction-free reading view in [[Introduction to Obsidian Web Clipper|Web Clipper]]. It extracts the main article content from a page so you can read it without the surrounding site interface, and you can [[Highlight web pages|highlight]] passages while reading.

## Open Reader

There are several ways to open Reader:

- Click the Reader icon in the extension panel to turn Reader on for the current page.
- Right-click the page and choose the Reader item from the context menu.
- Go to Web Clipper settings → **Reader** → **Open Reader**, then paste a URL into the reader page.
- Set **Default open behavior** to **Reader** in [[Settings#Behavior|General settings]] so the extension opens Reader when you click it.

Reader extracts the page with [Defuddle](https://github.com/kepano/defuddle). If the page has already been opened in Reader, its extracted content is reused when you clip the page.

## Reading view

Reader shows the article title, author, published date, and site. Links in the article open inside Reader, and the browser's back and forward buttons move between articles you have opened. Click an image to open it in a lightbox; use the arrow keys to move between images and <kbd>Escape</kbd> to close it.

Text and elements can be highlighted in Reader just like on the original page. Highlights are saved and can be included when you clip the page. See [[Highlight web pages]] for details.

## Reader settings

Reader settings are available in Web Clipper settings → **Reader**. The preview at the top of the section shows how the current typography and theme settings affect the reading view.

### Fonts

Add fonts that are installed on your system. Press <kbd>Enter</kbd> to add a font to the list. You can mark a font as the default for Reader, or choose it from the font menu in the reading view.

### Typography

- **Base font size** — set the reading text size.
- **Line height** — set the spacing between lines.
- **Line width** — set the maximum line width, measured in characters.
- **Color links** — display links using the theme's link color.

### Theme

- **Appearance** — choose **Automatic**, **Light**, or **Dark**.
- **Theme** — choose the color scheme used in light mode.
- **Dark mode color scheme** — use a different color scheme in dark mode, then choose the dark theme.

### Images

- **Blend images** — blend images with the page background in Reader.

### Transcripts

On pages where a transcript is available, such as supported video pages, Reader can keep the transcript in sync with playback.

- **Pin player** — keep the video player visible while scrolling through the transcript.
- **Auto-scroll** — automatically scroll the transcript to follow playback.
- **Highlight active line** — highlight the current sentence in the transcript during playback.

Transcripts can also be included in a clipped note with the `{{transcript}}` [[Variables|variable]] when the page provides one.

### Advanced

- **Custom CSS** — CSS that is applied automatically in Reader.
