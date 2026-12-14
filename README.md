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

## Contribute

### Documentation

User documentation is maintained in the [`en/Obsidian Web Clipper` directory of obsidian-help](https://github.com/obsidianmd/obsidian-help/tree/master/en/Obsidian%20Web%20Clipper).

### Translations

You can help translate Web Clipper into your language. Submit your translation via pull request using the format found in the [/_locales](/src/_locales) folder.

### Features and bug fixes

See the [help wanted](https://github.com/obsidianmd/obsidian-clipper/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22) tag for issues where contributions are welcome.

## Roadmap

In no particular order:

- [x] Annotate highlights
- [x] Template directory — browse and install curated templates from settings (2.0.0)
- [x] Remote template directories — checksums, optional signatures, and cached offline use (3.0.0)
- [x] Sync settings across browsers — end-to-end encrypted sync through a Git, WebDAV, or S3 target (2.0.0)
- [x] Sync conflict handling, conditional writes, and session-unlocked automatic sync (3.0.0)
- [x] A separate icon for Web Clipper (1.6.3)
- [x] Template validation (1.1.0)
- [x] Template logic (if/for)  (1.1.0)
- [x] Save images locally ([Obsidian 1.8.0](https://obsidian.md/changelog/2024-12-18-desktop-v1.8.0/))
- [x] Translate UI into more languages — Japanese, German, French, Spanish, Portuguese (Brazil), Russian, Korean, and Italian are complete (3.0.0)
- [x] Right-to-left layouts for Arabic, Hebrew, and Persian (3.0.0)

## Changelog

### 3.0.0

- **Remote template directories.** Point the template directory at an HTTPS URL to browse a directory that is not bundled with the extension. Entries carry a version, checksum, and optional ECDSA P-256 signature; invalid entries are skipped, a directory that requires a newer app version is ignored, and the last copy is cached so the directory keeps working offline. Installed templates and their version are remembered, and a newer version shows an update badge without overwriting what you have.
- **Conditional sync writes.** Sync records the remote revision — Git blob SHA, WebDAV ETag, or S3 ETag — and writes with that revision as a precondition. If the file changed in the meantime the write is refused instead of overwriting, and Web Clipper re-downloads and merges before asking you to confirm. Targets that cannot refuse a stale write are not used for sync.
- **Per-item conflict resolution.** Conflicts are shown per section and per item with **Keep this device**, **Keep remote**, and **Merge both**, and the preview updates immediately.
- **Session-unlocked automatic sync.** The passphrase stays in memory only. While the session is unlocked, sync can run after startup, a few seconds after configuration changes, and on an interval. Locking stops every automatic run and all network access, and automatic runs never decrypt or upload the secret vault.
- **Audit log and devices.** Every sync attempt is recorded locally with its time, trigger, revision, changed sections, conflict count, and error code — never a secret. Synced devices are listed with a display name, last sync, and revision.
- **Complete Tier B translations.** Japanese, German, French, Spanish, Portuguese (Brazil), Russian, Korean, and Italian now cover every string, including everything added in 3.0. English and Simplified Chinese stay complete, and other languages fall back to English per string so no raw key is ever shown.
- **Right-to-left layouts.** Arabic, Hebrew, and Persian mirror the settings page, popup, template directory, sync dialogs, and template editor using logical CSS properties, with URLs, keys, and template source kept left-to-right.
- **Release quality.** Chromium end-to-end tests load the built extension with Playwright and cover the popup, settings page, template directory, and a WebDAV sync run against a mock server. A Firefox build smoke check and `web-ext lint` guard the Firefox package, and a live cloud-target script verifies conditional writes against a real WebDAV or S3 endpoint when one is configured.

### 2.0.0

- **Sync settings across browsers.** Enable sync in settings to keep templates, properties, reader, interpreter, and general settings in step across devices through a Git, WebDAV, or S3 target. The sync file is encrypted with AES-GCM using a passphrase you choose, which is never stored or sent.
- **Secret vault.** Optionally include individual provider API keys and cloud target credentials in the encrypted sync file. Off by default, opt in per item, and the credentials of the target that transports the sync file are never included.
- **Migration package.** Export all settings to a single versioned file and import it on another device, with a preview of the changes before anything is written.
- **Template directory.** Browse a curated set of templates in settings and install them with one click.
- **TickTick / Dida365.** Save clips as tasks through a new cloud target.
- Complete English and Simplified Chinese strings; other languages fall back to English.
- Continuous integration runs the type check, tests, all three browser builds, and a localization check.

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

End-to-end tests load the built Chromium extension in Playwright:

```
npm run build:chrome
npx playwright install chromium
npm run test:e2e
```

The Firefox package has a structural smoke check and Mozilla's linter:

```
npm run build:firefox
npm run test:firefox
npm run lint:firefox
```

Live cloud targets are checked only when an endpoint is configured; without one the script reports that nothing was executed:

```
WEBDAV_URL=https://dav.example.com/remote.php/dav/files/user/clipper \
WEBDAV_USER=user WEBDAV_PASS=secret npm run test:cloud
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
