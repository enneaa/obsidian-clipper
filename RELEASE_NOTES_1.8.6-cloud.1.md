# Obsidian Web Clipper 1.8.6 + Cloud — build `cloud.1`

Unsigned developer builds for Chrome, Firefox, and Safari on top of the official 1.8.6 release, plus an
opt-in cloud storage module. Prepared from commit `873b838`; no code changes were made for this release.

## Artifacts

| Platform | File | Size | SHA-256 |
| --- | --- | --- | --- |
| Chrome / Chromium | `obsidian-web-clipper-1.8.6-chrome.zip` | 4,475,725 bytes | `b330bef10ed7bfd31a024317e398ee74d5df525f776bb4c92b07bbdb78a977f4` |
| Firefox | `obsidian-web-clipper-1.8.6-firefox.zip` | 4,475,784 bytes | `b0aeeaacfa431054a1c2308b44a1eaa9b8223b75516809f7176bc1cf747fe86a` |
| Safari | `obsidian-web-clipper-1.8.6-safari.zip` | 4,475,684 bytes | `7143a215f49745141dc72a56aef516514369b876a0cffaaeba116c8db13828f7` |

Each archive passes `unzip -t` ("No errors detected"), contains 66 entries, and ships `manifest.json` with
`"version": "1.8.6"` and `"manifest_version": 3`.

## Base

- Synced with the official Obsidian Web Clipper 1.8.6 release (`048e5ba`). `package.json` and all three
  manifests (`src/manifest.chrome.json`, `src/manifest.firefox.json`, `src/manifest.safari.json`) report
  `1.8.6`, and all three are MV3.
- The cloud work is additive: no manifest file changed in `048e5ba..873b838`, so no permissions, host
  permissions, or content-script entries were added.

## Added

- **Cloud storage targets.** A self-contained module under `src/ext/cloud` adds six targets:
  - Git repository — GitHub or Gitee (`owner`/`repo`/`branch`, optional default path, token)
  - WebDAV — URL, username, password, optional default path
  - S3-compatible storage — endpoint, bucket, region, path-style option, access key / secret key
  - Fast Note — endpoint, username, password, optional note ID
  - SiYuan — endpoint, token, notebook, optional default path
  - TickTick / Dida365 — API token, region (global or China), project, tags, priority
  Git, WebDAV, S3, Fast Note, and SiYuan upload a Markdown file; TickTick creates a task per clip instead.
- **Cloud settings section.** A new "Cloud" sidebar entry in Settings holds the target list and an editor
  modal per target type, including a "Test connection" action and a default path field for the file-based
  targets (Git, WebDAV, S3, SiYuan). The section, modal, and sidebar item are injected through the plugin
  system, so `settings.html` / `settings.ts` do not carry cloud markup.
- **Save menu per target.** The popup's secondary-actions menu gains one entry per configured target
  (`Save to {name}`). Entries keep the settings order, are rebuilt every time the menu opens, append the
  target type when two targets share a name, and are omitted entirely when no target is configured.
- **Save behavior can name a target.** The "Save behavior" dropdown in General settings lists every
  configured target as its own option (`cloud:<targetId>`); the main clip button then saves straight to
  that target. The list refreshes when targets are added, renamed, or deleted, and a stored value whose
  target no longer exists falls back to "Add to Obsidian" and is rewritten in settings.
- **Upload modes.** Template behaviors map to create / append / prepend / overwrite, so cloud targets follow
  the same template semantics as the local save actions.
- **Plugin system.** `src/core/plugin-system.ts` gained popup-action and settings registrations, letting the
  cloud module inject its popup action, settings section, sidebar item, and modal without `popup.ts` and
  `settings.ts` knowing about it.
- **Statistics.** Cloud saves are counted in the existing clip statistics.
- **Tests.** 13 new test files cover the cloud module (adapters, clients, i18n, popup/settings
  registration, save behavior, target list, TickTick project options, upload dispatch) and storage
  utilities. The whole suite passes: 31 files, 286 tests.

## Fixed

- **WebDAV first upload.** Missing collections are created with `MKCOL` and the `PUT` is retried after a
  404/409, so a fresh target works with the default `Clippings` path instead of requiring hand-made
  folders. Servers that answer `405` to `MKCOL` are tolerated.
- **Save hanging after a 401.** Cloud requests are sent with `credentials: 'omit'`. Chrome never settles a
  401 reply when ambient credentials are attached, which left the popup waiting with no error; the response
  now resolves and the failure is reported.
- **S3 signature with spaces.** SigV4 signs the URI as sent, so the canonical path is now percent-encoded
  per segment; titles containing spaces no longer fail the signature check.
- **Readable errors.** Auth, path, network, and TickTick HTTP failures map to user-facing messages
  (`cloudErrorAuth`, `cloudErrorPath`, `cloudErrorNetwork`, `cloudTickTickErrorAuth`, …) instead of raw
  status text or "Failed to fetch".
- **TickTick project selection.** The free-text project ID next to a "Load projects" link became a dropdown
  with a refresh button; a saved project that is missing from the fetched list is kept and flagged, and
  manual ID entry appears when loading fails or on demand. Listing uses `GET /open/v1/project` without query
  parameters, and the token instructions now name the correct settings paths for TickTick and Dida365.
- **Duplicate cloud entry.** The standalone "Save to cloud" behavior was removed, so a configured target is
  offered once — in the save behavior dropdown and in the popup menu — rather than twice.
- **Test stability.** The timezone is pinned in `vitest.config.ts`, so the frozen-date template fixture
  passes on any machine.

## Install

These archives are unsigned development builds; they cannot be installed from a store.

**Chrome / Chromium (Chrome, Brave, Edge, Arc)**

1. Unzip `obsidian-web-clipper-1.8.6-chrome.zip` to a folder (its root contains `manifest.json`).
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select that folder (or the `dist` directory from a local build).

**Firefox**

1. Unzip `obsidian-web-clipper-1.8.6-firefox.zip`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select `manifest.json` in the unzipped folder (or in `dist_firefox`).
   Temporary add-ons disappear when Firefox restarts.

**Safari (macOS, and iOS via Simulator)**

1. Build the Safari bundle (`npm run build:safari`, output in `dist_safari`).
2. Open `xcode/Obsidian Web Clipper/Obsidian Web Clipper.xcodeproj` in Xcode and run the macOS or iOS app
   target; Xcode wraps and signs the extension.
3. The `-safari.zip` archive alone is not a loadable Safari extension.

## Known limitations

- **Unsigned builds.** The zips are not code-signed or store-packaged. Chrome shows the usual developer-mode
  warning, and Firefox only accepts them as a temporary add-on (or with
  `xpinstall.signatures.required = false` in Nightly/Developer Edition).
- **Safari not verified on hardware.** The Safari bundle is produced by this repository's webpack build and
  needs the Xcode project to be wrapped and signed. It was not run on a real Mac, iPhone, or iPad for this
  release.
- **Live service coverage.** All automated tests are offline and use mocked HTTP; there are no live
  integration tests in the repository. Git, WebDAV, S3, Fast Note, SiYuan, and TickTick were not exercised
  against real accounts while preparing this release, so field behavior may still differ per server.
- **Authentication model.** Cloud targets authenticate with explicit headers (Basic, Bearer, SigV4) and
  requests deliberately omit cookies, so cookie- or session-based endpoints are not supported. No new host
  permissions or OAuth flows were added.
- **Markdown only.** Targets upload the rendered Markdown text; there is no attachment or image transfer.
  TickTick creates a task and only carries title, content, project, tags, and priority.
- **Translations.** Cloud UI strings ship in English and Simplified Chinese; other locales fall back to
  English.

## Build verification

- `npm ci` then `npm run build` (webpack 5.105.4, production) completed for all three platforms; the only
  warnings are bundle-size warnings.
- `vitest run`: 31 test files, 286 tests passing.
- `unzip -t` OK for all three archives.
- Commit range covered: `048e5ba..873b838` (7 commits).
