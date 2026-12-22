**English** | [简体中文](README.zh-CN.md)

Obsidian Web Clipper helps you highlight and capture the web in your favorite browser. Anything you save is stored as durable Markdown files that you can read offline, and preserve for the long term.

- **[Download Web Clipper](https://obsidian.md/clipper)**
- **[Documentation](https://help.obsidian.md/web-clipper)**
- **[Troubleshooting](https://help.obsidian.md/web-clipper/troubleshoot)**

## Get started

Install the extension by downloading it from the official directory for your browser:

- **[Chrome Web Store](https://chromewebstore.google.com/detail/obsidian-web-clipper/cnjifjpddelmedmihgijeibhnjfabmlf)** for Chrome, Brave, Arc, Orion, and other Chromium-based browsers.
- **[Firefox Add-Ons](https://addons.mozilla.org/en-US/firefox/addon/web-clipper-obsidian/)** for Firefox and Firefox Mobile.
- **[Safari Extensions](https://apps.apple.com/us/app/obsidian-web-clipper/id6720708363)** for macOS, iOS, and iPadOS.
- **[Edge Add-Ons](https://microsoftedge.microsoft.com/addons/detail/obsidian-web-clipper/eigdjhmgnaaeaonimdklocfekkaanfme)** for Microsoft Edge.

## Use the extension

Documentation is available on the [Obsidian Help site](https://help.obsidian.md/web-clipper), which covers how to use [highlighting](https://help.obsidian.md/web-clipper/highlight), [templates](https://help.obsidian.md/web-clipper/templates), [variables](https://help.obsidian.md/web-clipper/variables), [filters](https://help.obsidian.md/web-clipper/filters), and more.

## What this fork changes

This fork follows upstream [Obsidian Web Clipper](https://github.com/obsidianmd/obsidian-clipper) and keeps the
upstream version number (currently `1.8.6`, synced at commit `048e5ba`). It is **not affiliated with or endorsed
by Obsidian**; all trademarks, icons, and marketing assets remain theirs. The only feature module in this fork is
Cloud — the Chat extension is not included.

### Cloud save targets

Settings → **Cloud** holds any number of targets:

- **WebDAV** — URL, username, password, optional default path
- **S3-compatible storage** — endpoint, bucket, region, path-style option, access key / secret key
- **Git repository** — GitHub or Gitee through their APIs (`owner`/`repo`/`branch`, token)
- **SiYuan** — endpoint, token, notebook, optional default path
- **Fast Note** — endpoint, username, password, optional note ID
- **TickTick / Dida365** — API token, region (global or China), project, tags, priority

Git, WebDAV, S3, Fast Note, and SiYuan upload Markdown files; TickTick creates a task per clip instead. Each
target has a "Test connection" action in its editor. Target settings sync with the browser profile, while
tokens, passwords, and keys stay in local extension storage.

### Save interaction

- The popup's save menu lists one entry per configured target, in settings order, and is rebuilt every time the
  menu opens. It stays empty when no target is configured.
- **Save behavior** in General settings lists each target as its own option (`cloud:<targetId>`), so the main
  clip button saves straight to that target and reads `Save to <name>`.
- The old blanket "Save to cloud" entry and the per-type "active target" selection are gone: a save always names
  its target. A stored `saveToCloud` value is migrated to "Add to Obsidian" when settings load, and a stored
  target that no longer exists falls back to "Add to Obsidian" as well.

### Fixes in this fork

- WebDAV creates missing collections (`MKCOL`) and retries the upload, so a first save into the default
  `Clippings` path works without preparing folders by hand.
- Cloud requests use `credentials: 'omit'`; a 401 now resolves into an error message instead of leaving the
  popup hanging.
- S3 requests sign the percent-encoded canonical path, so titles containing spaces pass the SigV4 signature
  check.
- Auth, path, network, and TickTick failures are reported as readable messages instead of raw status text or
  `Failed to fetch`.
- TickTick project selection is a dropdown with a refresh button; manual ID entry appears when loading fails or
  on demand, and a saved project missing from the list is kept and flagged.
- Saving to the same target again while a save is in flight is ignored, so a double click cannot upload a note
  twice.
- Leaving the token or password field blank keeps the stored secret instead of clearing it.

### Install this fork

These are unsigned development builds.

**Chromium browsers** (Chrome, Brave, Edge, Arc)

1. Run `npm run build`.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the `dist` directory.

**Firefox**

1. Run `npm run build`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select `dist_firefox/manifest.json`. Temporary add-ons disappear when
   Firefox restarts; permanent installs need Nightly or Developer Edition with
   `xpinstall.signatures.required` set to `false`.

**Safari** (Xcode required)

1. Run `npm run build:safari`.
2. Open `xcode/Obsidian Web Clipper/Obsidian Web Clipper.xcodeproj` in Xcode.
3. Run the macOS or iOS app target — Xcode wraps and signs the extension. The `dist_safari` output on its own is
   not a loadable Safari extension.

`npm run build` also writes `builds/obsidian-web-clipper-<version>-<browser>.zip` for the three platforms.

### Keeping up with upstream

```sh
git remote add upstream https://github.com/obsidianmd/obsidian-clipper.git
git fetch upstream
git merge upstream/main
```

## Contribute

### Documentation

User documentation is maintained in the [`en/Obsidian Web Clipper` directory of obsidian-help](https://github.com/obsidianmd/obsidian-help/tree/master/en/Obsidian%20Web%20Clipper).

### Translations

You can help translate Web Clipper into your language. Submit your translation via pull request using the format found in the [/_locales](/src/_locales) folder.

### Features and bug fixes

See the [help wanted](https://github.com/obsidianmd/obsidian-clipper/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22) tag for issues where contributions are welcome.

## Roadmap

In no particular order:

- [ ] Annotate highlights
- [ ] Template directory
- [ ] Sync settings across browsers
- [x] A separate icon for Web Clipper (1.6.3)
- [x] Template validation (1.1.0)
- [x] Template logic (if/for)  (1.1.0)
- [x] Save images locally ([Obsidian 1.8.0](https://obsidian.md/changelog/2024-12-18-desktop-v1.8.0/))
- [x] Translate UI into more languages — help is welcomed

## Developers

To build the extension:

```
npm run build
```

This will create three directories:
- `dist/` for the Chromium version
- `dist_firefox/` for the Firefox version
- `dist_safari/` for the Safari version

### Install the extension locally

For Chromium browsers, such as Chrome, Brave, Edge, and Arc:

1. Open your browser and navigate to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select the `dist` directory

For Firefox:

1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on**
3. Navigate to the `dist_firefox` directory and select the `manifest.json` file

If you want to run the extension permanently you can do so with the Nightly or Developer versions of Firefox.

1. Type `about:config` in the URL bar
2. In the Search box type `xpinstall.signatures.required`
3. Double-click the preference, or right-click and select "Toggle", to set it to `false`.
4. Go to `about:addons` > gear icon > **Install Add-on From File…**

For iOS Simulator testing on macOS:

1. Run `npm run build` to build the extension
2. Open `xcode/Obsidian Web Clipper/Obsidian Web Clipper.xcodeproj` in Xcode
3. Select the **Obsidian Web Clipper (iOS)** scheme from the scheme selector
4. Choose an iOS Simulator device and click **Run** to build and launch the app
5. Once the app is running on the simulator, open **Safari**
6. Navigate to a webpage and tap the **Extensions** button in Safari to access the Web Clipper extension

### Run tests

```
npm test
```

Or run in watch mode during development:

```
npm run test:watch
```

## Third-party libraries

- [webextension-polyfill](https://github.com/mozilla/webextension-polyfill) for browser compatibility
- [defuddle](https://github.com/kepano/defuddle) for content extraction and Markdown conversion
- [dayjs](https://github.com/iamkun/dayjs) for date parsing and formatting
- [lz-string](https://github.com/pieroxy/lz-string) to compress templates to reduce storage space
- [lucide](https://github.com/lucide-icons/lucide) for icons
- [dompurify](https://github.com/cure53/DOMPurify) for sanitizing HTML

## License

Obsidian Web Clipper source code is open source under the MIT License. All trademarks, icons, marketing copy, and other marketing assets are excluded from that license.
