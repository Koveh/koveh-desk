# Adding a page

A page is one file in `scripts/static-ui/` that registers itself. Desk puts it in the side bar,
search and navigation; you don't edit `app.js`. Board (`board.js`) and Write (`write.js`) are
built this way, so read either one for a full example.

## 1. Write the file

`scripts/static-ui/notes.js`:

```js
"use strict";
(function () {
  class Notes {
    constructor(api) {
      this.api = api;                         // window.desk: the bridge to the main process
      this.el = document.createElement("div"); // your page's root element, kept for the session
      this.el.className = "notes";
      this.el.textContent = "Hello";
    }
    show() {}   // each time the page comes on screen: load files, focus, measure
    leave() {}  // each time you go to another page: write anything pending
  }

  window.DeskPages.register({
    id: "notes",                 // lower-case letters, digits, -
    section: "Create",           // existing group, or a new name for a new group
    title: "Notes",
    subtitle: "One line on what it does. Search matches this too.",
    icon: { color: "linear-gradient(180deg,#5ee0c8,#20a58c)", path: "M4 4h16v16H4z" }, // 24×24 SVG path
    full: false,                 // true: the page fills the pane, no header card
    create: (api) => new Notes(api),
  });
})();
```

## 2. Load it

- `scripts/static-ui/index.html`: add `<script src="./notes.js"></script>` after `pages.js` and before `app.js`.
- `scripts/export-static.js`: add `"notes.js"` to the copied files.

## 3. Style it

Use the theme variables so every VS Code theme (and the Mac/Windows window style) works:
`--bg-content`, `--text`, `--text-2`, `--text-3`, `--hair`, `--bg-hover`, `--bg-field`,
`--field-border`, `--accent`, `--on-accent`, `--link`. Never hard-code colors for text or
backgrounds: some themes are dark, some light, some high-contrast.

Ready-made classes: `btn`, `btn-sm`, `btn-primary`, `btn-ghost`, `field`, `segmented` + `seg`
+ `seg-on`, `card`, `muted`.

## 4. Talk to the Mac (optional)

The page can't touch files or run programs itself; the main process does it.

1. `src/main.js`: `ipcMain.handle("notes:list", () => ...)`.
2. `src/preload.js`: `notesList: () => ipcRenderer.invoke("notes:list")`.
3. In the page: `await this.api.notesList()`.

Rules for main-process handlers: take names, not paths, from the page (see
`src/lib/workspace.js` `fileOf`); never build shell commands from page input (use `execFile`
with an argument list); return `{ ok: false, error }` instead of throwing.

To keep plain files, reuse the workspace: add a kind to `KINDS` in `src/lib/workspace.js` and
call `wsList` / `wsRead` / `wsWrite` with it.

## 5. Check

```bash
npm run check   # syntax, Markdown safety, every page registers correctly
npm run build   # out/
npm start       # run Desk
```

If `create()` throws, Desk shows "Notes did not load: …" in place of the page and everything
else keeps working.
