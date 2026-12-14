# Daminou Keys

Per-site keyboard remapper. Turn one shortcut into another, only on the sites
you choose — e.g. make **Ctrl+Enter** act as **Enter** on `claude.ai` and
`mail.google.com`.

Part of the **Daminou** extension suite.

## How it works

A content script runs on every page and listens for keystrokes in the capture
phase. On a site that matches one of your rules, when you press the rule's
**from** combo it:

1. cancels the original keystroke, then
2. dispatches the **to** combo as a synthetic keyboard event to the focused
   element.

A combo is any set of modifiers (Ctrl / Alt / Shift / Meta) plus one key
(a letter, digit, Enter, Esc, an arrow, etc.).

### Setting up a rule

1. Click the toolbar icon.
2. Type the site (e.g. `claude.ai`). Matching is by hostname and covers
   subdomains.
3. Click the left box and **press the shortcut to replace** (e.g. Ctrl+Enter).
4. Click the right box and **press the shortcut to send instead** (e.g. Enter).
   Leaving it empty means **None** — the shortcut is simply cancelled. Press
   Backspace/Delete in a box to clear it.
5. **Add rule.** Toggle the checkbox to enable/ignore; ✕ removes it. The site
   name is editable inline (click it, edit, Enter).

Each site + "from" shortcut can have only one rule. Adding one that clashes
with an existing rule prompts to **replace** it rather than creating a
duplicate.

### Tips

- Recording a combo in a box **auto-advances** to the next field (from → to →
  Add rule). **Tab / Shift+Tab** move between the fields and the button too.
- The site name is **kept** after adding, so you can add several rules for the
  same site in a row.
- New rules appear at the **top**. Click the **"Rules"** header to sort by site
  name; rules are also sorted by name each time the popup opens.

Rules are stored in `chrome.storage.sync`.

## Caveat: synthetic events

Dispatched keystrokes are *untrusted* (`event.isTrusted === false`). Most web
apps that listen with `addEventListener` react to them normally, but a site
that explicitly checks `isTrusted` will ignore them. This remapper is therefore
best-effort — it works on the great majority of sites (including the common
"Enter to send" chat/compose boxes) but can't be guaranteed everywhere.

## Permissions

| Permission   | Why |
| ------------ | --- |
| `storage`    | Store your rules (synced across devices). |
| `<all_urls>` (content script) | The remapper must run on any site you add a rule for. |

## Load it locally (Chrome / Edge)

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. **Load unpacked** → select this folder (`extensions/daminou-keys`).

## Project layout

```
daminou-keys/
├─ manifest.json
├─ icons/
└─ src/
   ├─ content.js            capture + remap on matching sites
   └─ popup.html/.css/.js   record combos, manage rules
```

## Status

MVP (v0.1.0). Placeholder icons — replace before a store submission.
