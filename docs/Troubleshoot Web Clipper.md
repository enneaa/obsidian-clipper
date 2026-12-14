---
permalink: web-clipper/troubleshoot
---
If you encounter issues with [[Introduction to Obsidian Web Clipper|Web Clipper]] you can get help via the [official Discord channel](https://discord.com/channels/686053708261228577/1285652864089198672). You can also report bugs on the [GitHub repo](https://github.com/obsidianmd/obsidian-clipper).

## General

### Some content is missing

By default, Web Clipper tries to intelligently capture content from the page. However it may not be successful in doing so across all websites.

Web Clipper uses [Defuddle](https://github.com/kepano/defuddle) to capture only the main content of the page. This excludes header, footer, and other elements, but sometimes it can be overly conservative and remove content that you want to keep. You can [report bugs](https://github.com/kepano/defuddle) to Defuddle.

To bypass Defuddle in Web Clipper use the following methods:

- Select text, or use `Cmd/Ctrl+A` to select all text.
- [[Highlight web pages|Highlight content]] to choose exactly what you want to capture.
- Use a [[Obsidian Web Clipper/Templates|custom template]] for the site.

### No content appears in Obsidian

If you don't see any content in Obsidian when you click **Add to Obsidian**:

- Check for errors in the Obsidian [[Help and support#Capture console logs|developer console]].
- Check that your vault name in Web Clipper settings exactly matches your *vault name* in Obsidian *not the vault path*.
- Check that the folder name is correctly formatted.

### A migration package won't import

**Export migration package** and **Import migration package** are in **Settings** → **General** → **Advanced**. Import always shows a preview before anything is written, and a failed import leaves your current configuration untouched.

- **The file is rejected** — make sure you selected the JSON file created by **Export migration package**, not an individual template or an **Export all settings** file.
- **Newer version message** — the package was created by a newer version of Web Clipper. Update the extension on this device, then try again. Older packages are migrated automatically.
- **Invalid templates are listed** — one or more templates in the package are missing required fields or use an unsupported property type. The import button stays disabled until those templates are removed from the package.
- **API keys are missing** — API keys and other secrets are never exported. After importing, re-enter keys for the providers listed in the preview. Keys already stored on this device are kept for providers with the same ID.
- **Cloud or Chat settings were not imported** — Cloud and Chat configuration is intentionally excluded from migration packages. Configure those integrations again on the new device.
- **Templates already exist** — imported templates are added as new copies with names like `Template (1)`. Existing templates are never overwritten.

### Sync does nothing or fails

The Sync section is in **Settings** → **Sync**. Sync only runs when it is enabled and a Git, WebDAV, or S3 target is selected; otherwise no network request is made.

- **Set a passphrase first** — the passphrase is not stored, so it must be entered again after reloading the settings page. Use **Set passphrase** before **Sync now**.
- **Wrong passphrase** — the remote file cannot be decrypted and nothing is changed. If you recently changed the passphrase, enter the previous passphrase under **Current passphrase**; the next sync re-encrypts the file with the new one.
- **Lost passphrase** — there is no recovery. Delete `.obsidian-web-clipper/sync.json` from the target and run a first sync with a new passphrase, or restore the file from a backup.
- **Remote file created by a newer version** — update Web Clipper on this device before syncing. A newer schema is rejected instead of being partially imported.
- **WebDAV upload fails** — make sure the target account can create the `.obsidian-web-clipper` folder. The folder is created automatically when the server allows it.
- **Network failure** — the remote file is written before local configuration, so a failed upload leaves the local configuration untouched. Retry with **Sync now**.
- **Unexpected merge result** — **Sync now** always shows a preview first. Cancel to leave both sides unchanged, or review which side wins each section before applying.
- **Cloud or Chat settings are missing** — those credentials and settings are intentionally excluded from sync. Configure them on each device, or opt in to the specific secret in the **Secret vault**.

### Secret vault problems

- **No secrets are synced** — the vault is off by default and every item starts off. Open **Settings** → **Sync** → **Secret vault**, enable the vault, then enable the specific provider or cloud target.
- **A provider key is missing after sync** — secrets are only applied on devices where that item is also opted in. Enable the same item there, or enter the key manually.
- **The sync target is not listed** — this is intentional. The Git, WebDAV, or S3 target used to transport sync is excluded so its credentials are never written into the file it stores.
- **Turning an item off does not delete local credentials** — by design. The toggle removes the encrypted copy from the vault on the next sync; the local key remains usable.
- **The vault cannot be decrypted** — a wrong passphrase, a tampered vault, or a vault written by another passphrase aborts the sync before anything is changed. Enter the passphrase used by the device that wrote the vault. A lost passphrase cannot be recovered.
- **A revoked secret comes back** — another device still has the same item opted in and re-added it. Turn it off there as well.

## Linux

#### Obsidian does not open

- Make sure the [[Obsidian URI]] protocol [[Obsidian URI#Register Obsidian URI|is registered]].
- If you are using Firefox you may need to [register it the browser settings](https://kb.mozillazine.org/Register_protocol).

#### Obsidian opens but only the file name is saved

It is likely that Obsidian cannot access your clipboard. Clipboard access is necessary to pass data from your browser to Obsidian. Your configuration can affect how apps are sandboxed, and clipboard permissions.

If you use Wayland, make sure that Obsidian has the permissions to read the clipboard when the app is not focused. For example, in your Hyprland configuration:

```ini
# hyprland.conf
misc {
    focus_on_activate = true
}
```

- If you use Flatpak consider trying an [officially supported Obsidian version](https://obsidian.md/download).
- As a fallback, try switching to **Legacy mode** in **Web Clipper Settings** → **General**. This will bypass the clipboard and save content directly via URI. Note that this will limit the number of characters that can be clipped depending on your browser and Linux distribution.

## iOS and iPadOS

To enable the Web Clipper extension for Safari:

1. Go to Safari, tap the leftmost button in the browser URL bar, it looks like a rectangle with lines beneath it.
2. Tap **Manage Extensions**.
3. Enable **Obsidian Web Clipper** in the Extensions list.
4. Exit the menu.
5. To use the extension **tap the puzzle piece icon** in the URL bar.

To allow Web Clipper to run on all websites:

1. Go to iOS **Settings** →  **Apps** →  **Safari** →  **Extensions**.
2. Under **Permissions** allow it to run on all websites.

To allow Obsidian to always receive Web Clipper content:

1. Go to iOS **Settings** →  **Apps** →  **Obsidian**.
2. Set **Paste from other apps** to **Allow**.
