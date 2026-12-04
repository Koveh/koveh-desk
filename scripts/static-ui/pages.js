"use strict";

// Page registry: a page that lives in its own file registers itself here, and Desk adds it to
// the side bar, search, and routing. Nothing in app.js needs to change. See docs/ADDING-A-PAGE.md.
//
//   window.DeskPages.register({
//     id: "notes",                        // unique, used in settings and the URL of the pane
//     section: "Create",                  // side bar group; a new name makes a new group
//     title: "Notes",
//     subtitle: "One line on what it does.",   // shown under the title, and searched
//     icon: { color: "linear-gradient(180deg,#5ee0c8,#20a58c)", path: "<24x24 SVG path>" },
//     full: true,                         // true: the page gets the whole pane (no header card)
//     create(api) { return { el, show(), leave() } },   // api = window.desk (IPC bridge)
//   });
//
// create() runs once, the first time the page opens; the same element is reused after that, so
// state (caret, undo, scroll) survives. show() runs each time the page comes on screen, leave()
// each time you go to another page (write pending work there).
(function () {
  const pages = new Map();

  function register(def) {
    if (!def || !/^[a-z][a-z0-9-]*$/.test(def.id || "")) throw new Error("DeskPages: id must be lower-case letters, digits or -");
    if (typeof def.create !== "function") throw new Error(`DeskPages: ${def.id} needs create(api)`);
    pages.set(def.id, { section: "More", subtitle: "", full: false, ...def, instance: null });
  }

  function get(id) {
    return pages.get(id) || null;
  }

  // The live instance, made on first use. A page that throws gets a plain error in its place,
  // so one broken page never takes the rest of Desk down.
  function view(id, api) {
    const page = pages.get(id);
    if (!page) return null;
    if (!page.instance) {
      try {
        page.instance = page.create(api);
      } catch (error) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = `${page.title} did not load: ${error.message || error}`;
        page.instance = { el: p };
      }
    }
    return page.instance;
  }

  // The key as on a US keyboard, from the physical key: shortcuts like ⌘B or the Board's V / N
  // then work the same on the Russian layout (where e.key would be "и" or "м").
  function key(e) {
    const code = e.code || "";
    if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    const named = { Equal: "=", Minus: "-", NumpadAdd: "+", NumpadSubtract: "-", Numpad0: "0" }[code];
    return named || String(e.key || "").toLowerCase();
  }

  window.DeskPages = { register, get, view, key, list: () => [...pages.values()] };
})();
