# Contributing

Koveh Desk is free and open source. New pages, converters, themes and fixes are welcome.

## Quick start

```bash
git clone <repo> && cd koveh-desk
npm install
npm run check   # must pass
npm start
```

## What to send

- **A new page**: one file, see [docs/ADDING-A-PAGE.md](docs/ADDING-A-PAGE.md). The easiest way in.
- **A fix**: what was wrong and how you saw it (a screenshot helps for UI).
- **A theme**: themes come from VS Code theme files in `vendor/vscode-themes`, built by
  `scripts/vscode-themes.js`. Add the theme JSON (with its license), not hand-written CSS.

## Rules a pull request is checked against

1. `npm run check` passes.
2. Works in a light and a dark theme, and in the Mac and the Windows window style.
3. Nothing leaves the Mac unless the user turned that on (Drop, Google Drive, an AI key).
   No analytics, no tracking.
4. Secrets (keys, tokens) live in the macOS Keychain or `safeStorage`, never in plain files or logs.
5. The page never gets file paths or shell access directly; it goes through an IPC handler in
   `src/main.js` that validates its input.
6. User files are written atomically (temp file, then rename) and deleted to the Trash, never outright.
7. Text in the UI is short and plain: say what happens, not how clever it is.

## Review

Every pull request gets `npm run check` and a read by a maintainer. Anything that touches the
clipboard, Keychain, uploads or running programs gets a closer look.
