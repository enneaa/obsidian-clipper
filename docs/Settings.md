---
permalink: web-clipper/settings
aliases:
  - Settings
---
[[Introduction to Obsidian Web Clipper|Web Clipper]] settings control how pages are captured, how highlights and templates behave, and how the extension connects to Obsidian and to language models.

Open settings by clicking the settings cog in the extension panel, or by opening the extension's options page from your browser.

## General

General settings control the extension itself and how clipped notes are saved.

### Activity

The activity chart summarizes how often you have clipped and read pages.

- Choose **Saved** or **Read** to switch the metric.
- Choose **Last 30 days** or **All time** for the period.
- Choose **Days** or **Weeks** for the aggregation.

### Language

Choose the display language for the extension interface, or use the system default.

Arabic, Hebrew, and Persian switch the whole interface to a right-to-left layout: settings, the popup, the template directory, sync dialogs, and the template editor mirror their controls while template source, URLs, and keys stay left-to-right. English and Simplified Chinese are complete; Japanese, German, French, Spanish, Portuguese (Brazil), Russian, Korean, and Italian are maintained and kept complete with every release. Any other language falls back to English per string, so a missing translation never shows a raw translation key.

### Vaults

By default, clipped notes are saved to the currently open vault in Obsidian. Add vault names here to make them available in the vault picker. Vault names must exactly match the name of the Obsidian vault, not its path. Press <kbd>Enter</kbd> to add a vault.

### Hotkeys

Hotkeys let you open Web Clipper, start a quick clip, or toggle the highlighter from the keyboard. The available key mappings and the way to change them depend on your browser.

### Behavior

- **Save behavior** — choose the default action for the main button: **Add to Obsidian**, **Copy to clipboard**, **Save file**, or **Save to cloud**. The other actions are available in the dropdown menu next to the main button.
- **Default open behavior** — choose how Web Clipper opens by default:
  - **Popup** — opens the extension popup.
  - **Embedded** — opens the clipper inside the current page.
  - **Reader** — opens the current page in [[Reader|Reader]].
- **Save clipped note without opening it** — saves the note without opening it in a new tab. Obsidian is still brought to the foreground.
- **Legacy mode** — uses the URI clipping method compatible with Obsidian 1.6.7 or earlier. The amount of content you can clip is limited by your browser and operating system, and some pages may fail without an error.

### Advanced

- **Reset default template** — remove changes you have made to the default template.
- **Export all settings** — download all settings, templates, and properties.
- **Import all settings** — import settings, templates, and properties from a file. This replaces your current configuration.
- **Export migration package** — download a versioned package with templates, properties, reader, interpreter, and general settings. Cloud/Chat configuration, history, statistics, and secrets such as API keys are not included.
- **Import migration package** — preview what will be added or overwritten, then confirm. Templates are added as new copies with de-duplicated names; settings are overwritten. Packages from older schema versions are migrated, while packages from a newer version are rejected. Schema v2 packages include sync metadata, and older versions of Web Clipper refuse them instead of importing them silently. If the import fails, your existing configuration is left unchanged.

### Template directory

- **Directory URL** — optional JSON directory used by [[Templates#Browse the template directory|Template directory]]. Leave it empty to use the directory bundled with the extension. The URL must use HTTPS on an allowed host. The directory is cached, so it keeps working offline, and refreshes use an ETag to avoid re-downloading an unchanged file.
- **Public key** — optional ECDSA P-256 public key in base64 or PEM. When set, every entry must carry a valid signature or it is skipped. When empty, remote entries are marked **Unsigned** in the directory.
- **Verification** — entries are always checked against their checksum. Invalid entries are skipped and reported, and a directory that declares a minimum app version newer than this build is ignored in favour of the built-in directory. Refreshes never overwrite an installed template: a newer version only shows an **Update available** badge.

## Reader

The Reader section previews the reading view and opens [[Reader|Reader]] in a new tab. Reader settings include fonts, typography, themes, image behavior, transcript behavior, and custom CSS. See [[Reader]] for details.

## Highlighter

The Highlighter section controls how highlights are saved and how they appear in clipped notes.

- **Always show highlights** — display saved highlights as soon as a page loads. Turn this off to show highlights only when highlighter mode is active.
- **Clip behavior** — choose how highlighted content defines the `{{content}}` [[Variables|variable]]:
  - **Highlight inline** — keep the page content and add highlights.
  - **Replace the page content** — return only the highlights.
  - **Do nothing** — return the original content without highlights.
- **Export highlights** — save your highlights to a file.
- **Import highlights** — import highlights from a file. Existing highlights are kept.

Notes added to highlights are included as footnotes when highlights are captured. See [[Highlight web pages#Notes|Highlight web pages]] for details.

## Cloud storage

The Cloud section configures where **Save to cloud** stores clipped notes.

- **Active cloud target** — choose the target used when saving to cloud.
- **Cloud targets** — add, edit, or remove cloud storage targets.
- Use **Test connection** in the target editor to check the configuration before saving.

Supported target types include WebDAV, S3-compatible storage, Git repositories, SiYuan, Fast Note, and TickTick / Dida365.

## Sync

The Sync section keeps templates, properties, reader, interpreter, and general settings consistent across devices. It is independent from **Save to cloud**, which stores clipped notes.

- **Enable sync** — turn configuration sync on. When it is off, or when no target is selected, Web Clipper never contacts the network.
- **Sync target** — choose a configured Git, WebDAV, or S3 target. TickTick, SiYuan, and Fast Note are not supported because they are not file-based.
- **Passphrase** — set or change the passphrase used to encrypt the sync file. It is kept in memory for the current settings session only: it is never written to storage and never sent to the cloud. Losing the passphrase makes the synced file unrecoverable.
- **Sync now** — reads `.obsidian-web-clipper/sync.json` from the target, shows a preview of what will be added, updated, or deleted, and only writes after you confirm.
- **Last sync** — shows the result of the previous sync.

The remote file is encrypted with AES-GCM using a key derived from your passphrase with PBKDF2 (SHA-256, random salt and IV). The file contains only an encryption envelope; configuration values are never stored in plaintext. Cloud and Chat credentials, API keys, history, and statistics are not synced.

### Conditional writes

Sync never overwrites blindly. Before a sync, Web Clipper records the remote revision — the Git blob SHA for repositories, the ETag for WebDAV and S3 — and the write is sent with that revision as a precondition (`sha` in the Git commit, `If-Match` for WebDAV and S3, `If-None-Match: *` when the file does not exist yet). If the remote file changed in the meantime, the write is refused, nothing is modified, and Web Clipper re-downloads and merges again before asking you to confirm.

Each target declares what it supports:

| Target | Download | Conditional write | Creates folders | Revision |
| --- | --- | --- | --- | --- |
| Git repository | Yes | Yes (blob SHA) | No | Git blob SHA |
| WebDAV | Yes | Yes (`If-Match`) | Yes | ETag |
| S3 | Yes | Yes (`If-Match`) | No | ETag |
| SiYuan, Fast Note, TickTick | No | No | No | — |

A target that cannot report a revision or refuse a stale write is refused for sync instead of being written to. WebDAV servers that do not return ETags are rejected for the same reason.

### Conflicts

Conflicts are detected per section and per item. When both sides changed the same template, property type, or settings section, the preview lists every item with three choices: **Keep this device**, **Keep remote**, or **Merge both**. The default follows the newest package timestamp. Merging keeps local field values and fills in fields that only exist remotely. A conflict resolution is applied to the preview immediately; nothing is written until you confirm.

Deletions are propagated with tombstones, so a template deleted on one device is not re-added by another.

### Automatic sync

Automatic sync uses an unlocked session instead of a stored passphrase.

- **Session** — unlocking keeps the passphrase in memory only. **Lock** wipes it, stops every automatic run, and prevents any further decryption or network access until you unlock again.
- **Enable automatic sync** — turns the automatic triggers on. It requires an unlocked session.
- **Sync after startup** — runs one sync when an unlocked session is opened.
- **Sync after changes** — runs a few seconds after configuration changes settle.
- **Sync interval** — runs every N minutes. Empty or `0` turns the timer off.

Automatic runs never show a preview. If a merge produces conflicts, the run stops without writing and reports the conflict count; use **Sync now** to resolve them. Automatic runs never include the secret vault: the vault ciphertext on the target is passed through untouched and is never decrypted in the background.

Because the passphrase is memory-only, automatic sync runs only while an extension page with an unlocked session is open. Closing it or locking the session stops all automatic activity.

### Audit log

Every sync attempt is recorded locally: timestamp, trigger (manual, startup, change, timer), outcome, revision, changed sections, conflict count, and an error code. The log stays on this device, keeps the most recent 50 entries, and never stores passphrases, credentials, or free-form error messages.

### Devices

Each successful sync publishes a small device record — a display name derived from the browser and OS, the last sync time, and the revision. The list is informational only: there is no revoke action, and no account, hostname, or credential is included.

### Secret vault

The optional **Secret vault** keeps selected credentials in the sync file. It is off by default and contains no secrets until you opt in item by item.

- **Enable secret vault** — turns the vault on after a confirmation prompt. Each provider and cloud target then gets its own toggle; all toggles start off.
- **Interpreter / Chat providers** — opts in the API key of a provider. Interpreter and Chat share the same provider list, so one toggle covers both.
- **Cloud targets** — opts in the token, password, or key pair of a target. The target currently used to transport sync is never listed or included, so its credentials cannot leak through the file it writes.
- **Turning an item off** removes its ciphertext from the vault on the next sync. Local credentials are kept; only the synced copy is removed.
- **Encryption** — the vault uses AES-GCM with a key derived from the sync passphrase and a separate random salt, so it does not share a key with the outer sync envelope.

The vault cannot be recovered without the passphrase, and anyone who knows the passphrase can decrypt it. Only opt in to credentials you are comfortable storing in the sync target.

## Interpreter

The Interpreter section configures [[Interpret web pages|Interpreter]] and its language model providers.

- **Enable interpreter** — turn prompt variables on.
- **Automatically run** — run prompt variables immediately when a template contains them. This consumes API credits with your model provider. Turn it off to run Interpreter manually.
- **Providers** — add and configure model providers. Requests are sent directly to the provider you choose; Obsidian does not gather or store request data.
- **Models** — add and configure the models available in the Interpreter panel.
- **Default interpreter context** — set the context used to interpret prompt variables. [[Variables|Variables]] can be used here.

## Properties

The Properties section manages the property types available to templates.

- **Import properties** — import a `types.json` file from the `.obsidian` folder in your vault.
- **Export properties** — save Web Clipper property types to a `types.json` file that can be imported into Obsidian or another Web Clipper installation.
- **Remove unused properties** — remove property types that are not used by any template.

## Templates

The Templates section is the template editor. Choose a template in the sidebar to edit it, or create a new template with **New template**.

Each template can define:

- **Template name**
- **Template triggers** — URL patterns or schema.org rules that select the template automatically. See [[Templates#Automatically trigger a template|Templates]].
- **Behavior** — create a new note, add to an existing note, add to a daily note, or overwrite a note. See [[Templates#Behavior|Templates]].
- **Note name** and **Note location** — the file name format and folder for the note. These are hidden for daily note behaviors.
- **Vault** — the default vault for the template, or **Last used**.
- **Properties** — properties added to the top of the clipped note.
- **Note content** — the body of the note, using [[Variables|variables]].
- **Interpreter context** — a template-specific context for prompt variables that overrides the default Interpreter context.

The **More** menu contains **Duplicate**, **Copy as JSON**, **Export**, **Import**, and **Delete**.
