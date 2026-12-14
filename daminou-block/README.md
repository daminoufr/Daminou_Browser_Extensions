# Daminou Block

Block distracting sites and stay focused. A Manifest V3 browser extension.

Part of the **Daminou** extension suite.

## Features

- Maintain a list of blocked domains — or blocked **path prefixes**, e.g.
  `lichess.org/game/` blocks only `/game/…`, leaving the rest of the site usable.
- Navigations to a blocked domain (or any of its subdomains) are redirected to a
  local "blocked" page.
- One-click **Block this site** for the current tab. The add box also comes
  prefilled with the current address minus its last path segment, so blocking a
  section is one click away.
- Per-site **enable/ignore** checkbox — keep a site in the list but temporarily
  stop blocking it.
- **Edit a domain inline** — click the name, change it, press Enter.
- Adding or re-enabling a site also redirects any already-open matching tabs.
- On the block page, clicking the site name opens the manager popup.
- Blocklist is synced via `chrome.storage.sync`.

Each entry is stored as `{ domain, enabled }`. Lists from earlier versions
(bare domain strings) are migrated automatically.

## How blocking works

The background service worker listens to top-frame navigations
(`chrome.webNavigation.onBeforeNavigate`). If the target matches an entry in the
blocklist, the tab is redirected to `src/blocked.html`.

A pattern is either a bare host or `host/path/prefix`:

- `example.com` blocks `example.com` and every subdomain (`news.example.com`),
  all paths.
- `example.com/game/` blocks the same hosts, but only when the URL's path starts
  with `/game/` — the rest of the site stays reachable.

The block page shows the exact URL that was blocked as a link, so once a pattern
is removed (or ignored) you can jump straight back to where you were headed.

## Permissions

| Permission     | Why |
| -------------- | --- |
| `storage`      | Persist the blocklist across devices. |
| `tabs`         | Redirect a blocked tab; read the active tab for "Block this site". |
| `webNavigation`| Detect navigations before the page loads. |

No host permissions are requested.

## Load it locally (Chrome / Edge)

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this folder
   (`extensions/daminou-block`).

## Cross-browser note

The manifest supports both Chrome and Firefox at once, so Chrome shows a
harmless `background.scripts` warning. It's expected and can be removed later
with a small per-browser build step when we package for the stores.

## Project layout

```
daminou-block/
├─ manifest.json
├─ icons/            placeholder icons (replace before publishing)
└─ src/
   ├─ background.js  navigation watcher + redirect
   ├─ popup.html/.css/.js   manage the blocklist
   └─ blocked.html/.js      the block page
```

## Status

MVP (v0.1.0). Placeholder icons — replace with final brand art before a store
submission.
