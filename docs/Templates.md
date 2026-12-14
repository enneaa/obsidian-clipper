---
permalink: web-clipper/templates
description: Learn to create templates that capture and organize web page metadata automatically with Web Clipper.
---
[[Introduction to Obsidian Web Clipper|Web Clipper]] allows you to create templates that automatically capture and organize metadata from web pages. Example templates are available in the [clipper-templates repo](https://github.com/kepano/clipper-templates). 

## Create or edit a template

To **create** a template go to Web Clipper settings and click the **New template** button in the sidebar. You can also **duplicate** a template in the **More** actions menu in the top right corner.

To **edit** a template choose a template from the sidebar. Your changes will be saved automatically.

Templates make use of [[Variables]], [[Filters]], and [[Logic]], which allow you to tailor how content will be saved.

## Import and export Web Clipper templates

To import a template:

1. Open the extension and click the **[[Settings]]** cog icon.
2. Go to any template in the list.
3. Click **Import** in the top right or drag and drop your `.json` template file(s) anywhere in the template area.

To export a template click **Export** in the top right. This will download the template `.json` file. You can also copy the template data to your clipboard via the **More** menu.

## Browse the template directory

Web Clipper includes a small curated template directory that you can browse without leaving settings.

1. Open the extension and click the **[[Settings]]** cog icon.
2. In the sidebar, under **Templates**, click **Template directory**.
3. Search or select a template to preview its name, description, source, and [[#Automatically trigger a template|triggers]].
4. Click **Install** to add it to your templates.

Installed templates use the same import pipeline as JSON files: a new template is created with a unique name, so templates you already have are never overwritten. Installed templates are not updated automatically; the directory only shows when an update is available, and installing it adds another new copy.

The built-in directory includes Article, Read later, YouTube video, IMDb title, Recipe, and Book. It is bundled with the extension, so no network access or extra permissions are required.

### Remote template directory

You can point the directory at a remote JSON file instead of the bundled directory.

1. Open **[[Settings]]** → **General** → **Template directory**.
2. Enter the **Directory URL**. It must use HTTPS on an allowed host: `obsidian.md`, `github.com`, `github.io`, `raw.githubusercontent.com`, `cdn.jsdelivr.net`, `gitlab.com`, or `gitlab.io` (subdomains included). Leave the URL empty to use the bundled directory.
3. Optionally paste an **ECDSA P-256 public key** in base64 or PEM to require signed entries.

The directory file uses `schemaVersion` 1 or 2. Schema 2 adds `version`, `checksum`, `signature`, and `minAppVersion` to each template, and optionally `id`, `version`, and `minAppVersion` at the top level. The canonical entry payload covered by `checksum` and `signature` is the key-sorted JSON of:

```json
{ "id": "…", "version": "…", "minAppVersion": "…", "name": { "en": "…" }, "description": { "en": "…" }, "source": { "name": "…", "url": "…" }, "template": { } }
```

`checksum` is the lowercase hex SHA-256 of that payload, and `signature` is the base64 ECDSA P-256 signature over the same UTF-8 bytes.

What the directory does with a remote file:

- **Checksums** are mandatory for schema 2 entries, and entries whose checksum does not match are skipped.
- **Signatures** are checked when a public key is configured; entries without a valid signature are skipped. Without a public key, remote entries are marked **Unsigned** in the directory.
- **Kill switch** — entries that require a newer Web Clipper than the installed version are hidden. A top-level `minAppVersion` disables the whole directory and falls back to the bundled one.
- **Cache and offline** — the response is cached with its ETag. When the request fails or you are offline, the last saved copy is used; without a cache the bundled directory is used.
- Use the **refresh** button in the directory to fetch it again. Disallowed URLs are rejected without making a request.

## Template settings

### Behavior

Define how content from Web Clipper will be added to Obsidian:

- **Create a new note**
- **Add to an existing note**, at the top or bottom
- **Add to daily note**, at the top or bottom (requires the [[daily notes]] plugin to be active)
- **Overwrite note**

**Overwrite note** replaces the content of the note identified by the template's **Note name** and **Note location** with the newly clipped content. **Note name** identifies the target note for both **Add to an existing note** and **Overwrite note**. **Note name** and **Note location** are hidden for daily note behaviors because the daily note path is provided by the daily notes plugin.

### Automatically trigger a template

Template triggers allow you to automatically select a template based on the current page URL or [schema.org](https://schema.org/) data. You can define multiple rules for each template, separated by a new line.

The first match in your template list determines which template is used. You can drag templates up and down in Web Clipper settings to change the order in which templates are matched.

#### Simple URL matching

Simple matching triggers a template if the current page URL *starts with* the given pattern. For example:

- `https://obsidian.md` will match any URL that starts with this text.

#### Regular expression matching

You can trigger templates based on more complex URL patterns using regular expressions. Enclose your regex pattern in forward slashes (`/`). Remember to escape special characters in regex patterns (like `.` and `/`) with a backslash (`\`). For example:

- `/^https:\/\/www\.imdb\.com\/title\/tt\d+\/reference\/?$/` will match any IMDB reference page.

#### Schema.org matching

You can trigger templates based on [schema.org](https://schema.org/) data present on the page. Use the `schema:` prefix followed by the schema key you want to match. You can optionally specify an expected value. For example:

- `schema:@Recipe` will match pages where the schema type is "Recipe".
- `schema:@Recipe.name` will match pages where `@Recipe.name` is present.
- `schema:@Recipe.name=Cookie` will match pages where `@Recipe.name` is "Cookie".

Schema.org values can also be used to [[Variables#Schema.org variables|pre-populate data in templates]].

### Interpreter context

When [[Interpret web pages|Interpreter]] is enabled, you can use [[Variables#Prompt variables|prompt variables]] to extract page content with natural language. For each template you can define the [[Interpret web pages#Context|context]] that Interpreter has access too.
