"use strict";

// Koveh Desk Write: a distraction-free Markdown editor. One document = one Markdown file,
// ~/Documents/Koveh Desk/Writing/<name>.md, written ~300 ms after you stop typing (and on
// switching documents, leaving the page, or closing the window). Zen mode (⌘⇧F) goes full
// screen and hides everything but the text; Esc leaves it. Write / Split / Preview shows the
// Markdown rendered (markdown.js); ⌘B ⌘I ⌘K format, lists carry on with Enter. "Send to Drop"
// hands the .md file to Koveh Drop (koveh.com, Telegram, Google Drive, synced folder).
(function () {
  const FONTS = {
    serif: '"New York", "Iowan Old Style", Charter, Georgia, serif',
    sans: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif',
    mono: '"SF Mono", ui-monospace, Menlo, Consolas, monospace',
  };
  const PREFS = "koveh-write-prefs";

  function h(tag, attrs, kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2).toLowerCase(), v);
      else n.setAttribute(k, v === true ? "" : String(v));
    }
    (kids || []).forEach((k) => k != null && n.appendChild(typeof k === "string" ? document.createTextNode(k) : k));
    return n;
  }

  function loadPrefs() {
    try {
      return { font: "serif", size: 19, width: 680, typewriter: true, list: true, view: "write", ...JSON.parse(localStorage.getItem(PREFS) || "{}") };
    } catch (_e) {
      return { font: "serif", size: 19, width: 680, typewriter: true, list: true, view: "write" };
    }
  }

  class Writer {
    constructor(api) {
      this.api = api;
      this.name = null;
      this.docs = [];
      this.prefs = loadPrefs();
      this.saveState = "Saved";
      this.timer = null;
      this.zen = false;
      this.build();
    }

    build() {
      this.listEl = h("div", { class: "wr-docs" });
      this.text = h("textarea", {
        class: "wr-text",
        "data-focus": "write-text",
        spellcheck: "true",
        placeholder: "Start writing.",
        onInput: () => this.typed(),
        onKeydown: (e) => this.mdKey(e),
        onKeyup: () => this.typewriter(),
        onClick: () => this.typewriter(),
      });
      this.nameInput = h("input", {
        class: "wr-name",
        "aria-label": "Document name",
        onKeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); this.text.focus(); } if (e.key === "Escape") { e.target.value = this.name; this.text.focus(); } },
        onBlur: (e) => this.renameTo(e.target.value),
      });
      // Rendered Markdown. Links open in the browser, never inside Desk.
      this.preview = h("div", {
        class: "wr-preview md",
        onClick: (e) => {
          const a = e.target.closest("a");
          if (!a) return;
          e.preventDefault();
          if (this.api.openUrl) this.api.openUrl(a.getAttribute("href"));
        },
      });
      this.status = h("span", { class: "wr-status" });
      this.saved = h("span", { class: "wr-saved" }, ["Saved"]);
      const seg = (key, options) =>
        h("div", { class: "segmented wr-seg" }, options.map(([v, label]) =>
          h("button", { type: "button", class: `seg${this.prefs[key] === v ? " seg-on" : ""}`, "data-key": key, "data-value": String(v), onClick: () => this.set(key, v) }, [label])
        ));
      this.controls = h("div", { class: "wr-bar" }, [
        h("button", { class: "btn btn-sm btn-ghost", type: "button", title: "Show or hide documents", onClick: () => this.set("list", !this.prefs.list) }, ["☰"]),
        this.nameInput,
        h("span", { class: "spacer" }),
        seg("view", [["write", "Write"], ["split", "Split"], ["preview", "Preview"]]),
        seg("font", [["serif", "Serif"], ["sans", "Sans"], ["mono", "Mono"]]),
        h("button", { class: "btn btn-sm", type: "button", title: "Smaller text", onClick: () => this.set("size", Math.max(13, this.prefs.size - 1)) }, ["A−"]),
        h("button", { class: "btn btn-sm", type: "button", title: "Larger text", onClick: () => this.set("size", Math.min(32, this.prefs.size + 1)) }, ["A+"]),
        h("button", { class: "btn btn-sm", type: "button", title: "Column width", onClick: () => this.set("width", this.prefs.width >= 860 ? 560 : this.prefs.width + 150) }, ["↔"]),
        h("button", { class: `btn btn-sm${this.prefs.typewriter ? " btn-primary" : ""}`, type: "button", "data-key": "typewriter", title: "Typewriter: keep the line you type in the middle", onClick: () => this.set("typewriter", !this.prefs.typewriter) }, ["Typewriter"]),
        h("button", { class: "btn btn-sm btn-primary", type: "button", title: "Zen (⌘⇧F)", onClick: () => this.setZen(true) }, ["Zen"]),
      ]);
      this.foot = h("div", { class: "wr-foot" }, [
        this.status,
        h("span", { class: "spacer" }),
        this.saved,
        h("button", { class: "btn btn-sm btn-ghost", type: "button", title: "Upload this .md with Koveh Drop: koveh.com, Telegram, Google Drive", onClick: () => this.toDrop() }, ["Send to Drop"]),
        h("button", { class: "btn btn-sm btn-ghost", type: "button", title: "Show the file in Finder", onClick: () => this.name && this.api.wsReveal("writing", this.name) }, ["Show file"]),
      ]);
      this.page = h("div", { class: "wr-page" }, [this.text, this.preview]);
      this.main = h("div", { class: "wr-main" }, [this.controls, this.page, this.foot]);
      this.el = h("div", { class: "writer" }, [
        h("aside", { class: "wr-side" }, [
          h("div", { class: "wr-side-top" }, [
            h("span", { class: "group-label", style: "margin:0" }, ["Writing"]),
            h("button", { class: "btn btn-sm", type: "button", onClick: () => this.newDoc() }, ["New"]),
          ]),
          this.listEl,
        ]),
        this.main,
      ]);
      this.el.addEventListener("keydown", (e) => {
        const mod = e.metaKey || e.ctrlKey;
        if (mod && e.shiftKey && window.DeskPages.key(e) === "f") { e.preventDefault(); this.setZen(!this.zen); }
        else if (e.key === "Escape" && this.zen) { e.preventDefault(); this.setZen(false); }
        else if (mod && window.DeskPages.key(e) === "s") { e.preventDefault(); this.flush(); }
        else if (mod && window.DeskPages.key(e) === "n") { e.preventDefault(); this.newDoc(); }
        else if (mod && window.DeskPages.key(e) === "p" && !e.shiftKey) { e.preventDefault(); this.set("view", this.prefs.view === "preview" ? "write" : "preview"); }
      });
      // In Zen the bars hide while you type and come back when the mouse moves.
      this.el.addEventListener("mousemove", () => {
        if (!this.zen) return;
        this.el.classList.add("wr-show");
        clearTimeout(this.hideTimer);
        this.hideTimer = setTimeout(() => this.el.classList.remove("wr-show"), 1800);
      });
      window.addEventListener("beforeunload", () => this.flush());
      this.apply();
    }

    set(key, value) {
      this.prefs[key] = value;
      try { localStorage.setItem(PREFS, JSON.stringify(this.prefs)); } catch (_e) { /* per-window convenience only */ }
      this.apply();
    }

    apply() {
      const p = this.prefs;
      this.text.style.fontFamily = FONTS[p.font] || FONTS.serif;
      this.text.style.fontSize = `${p.size}px`;
      this.preview.style.fontFamily = this.text.style.fontFamily;
      this.preview.style.fontSize = `${p.size}px`;
      for (const v of ["write", "split", "preview"]) this.el.classList.toggle(`wr-view-${v}`, p.view === v);
      this.renderPreview();
      this.page.style.setProperty("--wr-width", `${p.width}px`);
      this.el.classList.toggle("wr-nolist", !p.list);
      this.el.classList.toggle("wr-tw", Boolean(p.typewriter));
      this.controls.querySelectorAll("[data-key]").forEach((b) => {
        const k = b.getAttribute("data-key");
        if (k === "typewriter") b.classList.toggle("btn-primary", Boolean(p.typewriter));
        else b.classList.toggle("seg-on", String(p[k]) === b.getAttribute("data-value"));
      });
      this.typewriter();
    }

    async setZen(on) {
      this.zen = Boolean(on);
      document.documentElement.classList.toggle("zen", this.zen);
      this.el.classList.toggle("wr-zen", this.zen);
      if (this.api.winFullscreen) await this.api.winFullscreen(this.zen);
      this.text.focus();
      this.typewriter();
    }

    // Keep the caret's line in the middle of the page (typewriter scrolling).
    typewriter() {
      if (!this.prefs.typewriter || this.prefs.view !== "write" || !this.text.isConnected) return;
      const ta = this.text;
      const before = ta.value.slice(0, ta.selectionStart);
      const lines = before.split("\n").length;
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || this.prefs.size * 1.7;
      // Approximate wrapped lines: characters per line from the column width.
      const perLine = Math.max(20, Math.floor(ta.clientWidth / (this.prefs.size * 0.52)));
      const wrapped = before.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0);
      const y = (Math.max(lines, wrapped) - 1) * lh + parseFloat(getComputedStyle(ta).paddingTop || 0);
      this.page.scrollTop = Math.max(0, y - this.page.clientHeight / 2 + lh);
    }

    count() {
      const t = this.text.value;
      const words = (t.match(/\S+/g) || []).length;
      const min = Math.max(1, Math.round(words / 230));
      this.status.textContent = `${words.toLocaleString()} words · ${t.length.toLocaleString()} characters · ${words ? `${min} min read` : "empty"}`;
    }

    // The preview follows the text, at most once a frame.
    renderPreview() {
      if (this.prefs.view === "write" || this.previewQueued) return;
      this.previewQueued = true;
      requestAnimationFrame(() => {
        this.previewQueued = false;
        const md = window.DeskMarkdown;
        this.preview.innerHTML = md ? md.render(this.text.value) : "";
        if (!this.text.value.trim()) this.preview.innerHTML = '<p class="wr-empty">Nothing to preview yet.</p>';
      });
    }

    // Markdown keys: ⌘B bold, ⌘I italic, ⌘K link, ⌘E code; Enter carries a list on (and ends it
    // on an empty item); Tab / ⇧Tab indent list items.
    mdKey(e) {
      const ta = this.text;
      const mod = e.metaKey || e.ctrlKey;
      const wrap = (left, right, empty) => {
        const [a, b] = [ta.selectionStart, ta.selectionEnd];
        const inner = ta.value.slice(a, b) || empty;
        ta.setRangeText(left + inner + right, a, b, "end");
        ta.setSelectionRange(a + left.length, a + left.length + inner.length);
        e.preventDefault();
        this.typed();
      };
      if (mod && !e.shiftKey && !e.altKey) {
        const k = window.DeskPages.key(e);
        if (k === "b") return wrap("**", "**", "bold");
        if (k === "i") return wrap("*", "*", "italic");
        if (k === "e") return wrap("`", "`", "code");
        if (k === "k") return wrap("[", "](https://)", "link");
      }
      const start = ta.value.lastIndexOf("\n", ta.selectionStart - 1) + 1;
      const line = ta.value.slice(start, ta.selectionStart);
      const item = line.match(/^(\s*)([-*+]|(\d+)[.)])(\s+)(\[[ xX]\]\s+)?/);
      if (e.key === "Enter" && !e.shiftKey && !mod && item && ta.selectionStart === ta.selectionEnd) {
        e.preventDefault();
        if (line.length === item[0].length) {
          ta.setRangeText("", start, ta.selectionStart, "end"); // empty item: end the list
        } else {
          const bullet = item[3] ? `${Number(item[3]) + 1}${item[2].slice(-1)}` : item[2];
          ta.setRangeText(`\n${item[1]}${bullet}${item[4]}${item[5] ? "[ ] " : ""}`, ta.selectionStart, ta.selectionEnd, "end");
        }
        this.typed();
      } else if (e.key === "Tab" && item) {
        e.preventDefault();
        const pos = ta.selectionStart;
        if (e.shiftKey) {
          const cut = line.match(/^ {1,2}/);
          if (cut) { ta.setRangeText("", start, start + cut[0].length); ta.setSelectionRange(pos - cut[0].length, pos - cut[0].length); }
        } else {
          ta.setRangeText("  ", start, start);
          ta.setSelectionRange(pos + 2, pos + 2);
        }
        this.typed();
      }
    }

    async toDrop() {
      if (!this.name || !this.api.wsDrop) return;
      await this.flush();
      this.setSaved("Sending…");
      const res = await this.api.wsDrop("writing", this.name);
      this.setSaved(res && res.ok ? `Sent to Drop: ${res.where.join(", ")}` : (res && res.error) || "Drop did not take it.");
      clearTimeout(this.dropTimer);
      this.dropTimer = setTimeout(() => this.setSaved(this.saveState), 6000);
    }

    typed() {
      this.count();
      this.renderPreview();
      this.typewriter();
      this.saveState = "Saving…";
      this.setSaved(this.saveState);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush(), 300);
    }

    setSaved(text) {
      this.saved.textContent = text;
      this.saved.classList.toggle("wr-dirty", text !== "Saved");
    }

    async flush() {
      clearTimeout(this.timer);
      this.timer = null;
      if (!this.name || this.saveState === "Saved") return;
      const name = this.name;
      const res = await this.api.wsWrite("writing", name, this.text.value);
      if (name !== this.name) return;
      this.saveState = res && res.ok ? "Saved" : `Not saved: ${(res && res.error) || "error"}`;
      this.setSaved(this.saveState);
      const doc = this.docs.find((d) => d.name === name);
      if (doc) { doc.mtime = Date.now(); doc.preview = this.text.value.slice(0, 80); }
      this.renderList();
    }

    async show() {
      await this.loadList();
      if (!this.name) {
        if (!this.docs.length) await this.api.wsCreate("writing", "Untitled");
        await this.loadList();
        await this.open(this.docs[0].name);
      }
      this.text.focus();
      this.typewriter();
    }

    async loadList() {
      const list = await this.api.wsList("writing");
      this.docs = Array.isArray(list) ? list : [];
      this.renderList();
    }

    renderList() {
      const ago = (ms) => {
        const s = (Date.now() - ms) / 1000;
        if (s < 60) return "now";
        if (s < 3600) return `${Math.floor(s / 60)} min`;
        if (s < 86400) return `${Math.floor(s / 3600)} h`;
        return new Date(ms).toLocaleDateString();
      };
      this.listEl.replaceChildren(
        ...this.docs.map((d) =>
          h("button", { type: "button", class: `wr-doc${d.name === this.name ? " wr-on" : ""}`, onClick: () => this.open(d.name) }, [
            h("span", { class: "wr-doc-name" }, [d.name]),
            h("span", { class: "wr-doc-time" }, [ago(d.mtime)]),
          ])
        )
      );
    }

    async open(name) {
      if (name === this.name) return;
      await this.flush();
      const text = await this.api.wsRead("writing", name);
      this.name = name;
      this.text.value = typeof text === "string" ? text : "";
      this.nameInput.value = name;
      this.saveState = "Saved";
      this.setSaved("Saved");
      this.count();
      this.renderPreview();
      this.renderList();
      this.text.focus();
      this.text.setSelectionRange(this.text.value.length, this.text.value.length);
      this.typewriter();
    }

    async newDoc() {
      await this.flush();
      const name = await this.api.wsCreate("writing", "Untitled");
      await this.loadList();
      await this.open(name);
    }

    async renameTo(value) {
      const next = String(value || "").trim();
      if (!this.name || !next || next === this.name) { this.nameInput.value = this.name || ""; return; }
      await this.flush();
      const res = await this.api.wsRename("writing", this.name, next);
      if (res && res.ok) this.name = res.name;
      else this.nameInput.value = this.name;
      await this.loadList();
    }
  }

  window.DeskWrite = Writer;
  window.DeskPages.register({
    id: "write",
    section: "Create",
    title: "Write",
    subtitle: "Markdown, just you and the text. Saved as you type; send it with Drop.",
    icon: { color: "linear-gradient(180deg,#5ee0c8,#20a58c)", path: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4M12 20h8" },
    full: true,
    create: (api) => {
      const writer = new Writer(api);
      writer.leave = () => {
        writer.flush();
        if (writer.zen) writer.setZen(false);
      };
      return writer;
    },
  });
})();
