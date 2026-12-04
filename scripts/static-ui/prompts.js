"use strict";

// Prompts: a library of good prompts. Each one is a Markdown file in
// ~/Documents/Koveh Desk/Prompts; edit it here (saved as you type), copy it, or give it a global
// shortcut that pastes it into whatever app is in front. {{clipboard}} becomes what you copied.
(function () {
  function h(tag, attrs, kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2).toLowerCase(), v);
      else n.setAttribute(k, v === true ? "" : String(v));
    }
    (kids || []).forEach((k) => k != null && k !== "" && n.appendChild(typeof k === "string" ? document.createTextNode(k) : k));
    return n;
  }
  const GLYPH = { Control: "⌃", Alt: "⌥", Shift: "⇧", Command: "⌘" };
  const glyphs = (accel) => String(accel || "").split("+").map((p) => GLYPH[p] || p).join("");

  // A keydown as an Electron accelerator, or null while only modifiers are down.
  function accelerator(e) {
    const code = e.code || "";
    let key = null;
    if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
    else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
    else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) key = code;
    else if (/^Numpad[0-9]$/.test(code)) key = `num${code.slice(6)}`;
    else key = { Space: "Space", Enter: "Return", Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right" }[code] || null;
    if (!key) return null;
    const mods = [e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Command"].filter(Boolean);
    // A global shortcut needs ⌘, ⌃ or ⌥ (⇧ alone would eat normal typing), except F-keys.
    if (!mods.some((m) => m !== "Shift") && !/^F\d/.test(key)) return null;
    return [...mods, key].join("+");
  }

  class PromptLibrary {
    constructor(api) {
      this.api = api;
      this.name = null;
      this.items = [];
      this.keys = {};
      this.errors = [];
      this.filter = "";
      this.recording = false;
      this.saveState = "Saved";
      this.build();
    }

    build() {
      this.search = h("input", { class: "field pr-search", type: "search", placeholder: "Search prompts", onInput: (e) => { this.filter = e.target.value; this.renderList(); } });
      this.listEl = h("div", { class: "pr-list" });
      this.nameInput = h("input", {
        class: "wr-name pr-name",
        "aria-label": "Prompt name",
        onKeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); this.text.focus(); } if (e.key === "Escape") { e.target.value = this.name; this.text.focus(); } },
        onBlur: (e) => this.renameTo(e.target.value),
      });
      this.text = h("textarea", { class: "pr-text", spellcheck: "true", placeholder: "Write the prompt. {{clipboard}} is replaced with what you copied.", onInput: () => this.typed() });
      this.saved = h("span", { class: "wr-saved" }, ["Saved"]);
      this.keyBtn = h("button", { class: "btn btn-sm", type: "button", onClick: () => this.record() }, ["Set shortcut"]);
      this.keyClear = h("button", { class: "btn btn-sm btn-ghost", type: "button", title: "Remove the shortcut", onClick: () => this.setKey(null) }, ["✕"]);
      this.keyNote = h("span", { class: "hint" });
      this.trashBtn = h("button", { class: "btn btn-sm btn-ghost", type: "button", onClick: () => this.trash() }, ["Delete"]);
      this.copyBtn = h("button", { class: "btn btn-sm btn-primary", type: "button", title: "Copy, with {{clipboard}} filled in", onClick: () => this.copy(false) }, ["Copy"]);
      this.el = h("div", { class: "writer prompts" }, [
        h("aside", { class: "wr-side" }, [
          h("div", { class: "wr-side-top" }, [
            h("span", { class: "group-label", style: "margin:0" }, ["Prompts"]),
            h("button", { class: "btn btn-sm", type: "button", onClick: () => this.newPrompt() }, ["New"]),
          ]),
          h("div", { class: "pr-search-wrap" }, [this.search]),
          this.listEl,
        ]),
        h("div", { class: "wr-main" }, [
          h("div", { class: "wr-bar" }, [
            this.nameInput,
            h("span", { class: "spacer" }),
            this.copyBtn,
            h("button", { class: "btn btn-sm", type: "button", title: "Paste into the app behind Desk", onClick: () => this.copy(true) }, ["Paste into app"]),
          ]),
          h("div", { class: "pr-body" }, [this.text]),
          h("div", { class: "wr-foot pr-foot" }, [
            h("span", {}, ["Shortcut"]),
            this.keyBtn,
            this.keyClear,
            this.keyNote,
            h("span", { class: "spacer" }),
            this.saved,
            this.trashBtn,
            h("button", { class: "btn btn-sm btn-ghost", type: "button", title: "Show the file in Finder", onClick: () => this.name && this.api.wsReveal("prompts", this.name) }, ["Show file"]),
          ]),
        ]),
      ]);
      // Recording a shortcut: the next key combination with ⌘, ⌃ or ⌥ becomes it; Esc cancels.
      window.addEventListener("keydown", (e) => {
        if (!this.recording) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") { this.recording = false; this.drawKey(); return; }
        const accel = accelerator(e);
        if (accel) { this.recording = false; this.setKey(accel); }
      }, true);
      window.addEventListener("beforeunload", () => this.flush());
    }

    async show() {
      const st = await this.api.promptsStatus(); // also fills an empty library with the starters
      this.keys = st.keys || {};
      this.errors = st.errors || [];
      await this.loadList();
      if (!this.name || !this.items.some((i) => i.name === this.name)) {
        this.name = null;
        if (this.items.length) await this.open(this.items[0].name);
      }
      this.drawKey();
    }

    leave() {
      this.flush();
      this.recording = false;
    }

    async loadList() {
      const list = await this.api.wsList("prompts");
      this.items = Array.isArray(list) ? list.sort((a, b) => a.name.localeCompare(b.name)) : [];
      this.renderList();
    }

    renderList() {
      const q = this.filter.trim().toLowerCase();
      const shown = this.items.filter((i) => !q || i.name.toLowerCase().includes(q));
      this.listEl.replaceChildren(...(shown.length ? shown.map((i) =>
        h("button", { type: "button", class: `wr-doc${i.name === this.name ? " wr-on" : ""}`, onClick: () => this.open(i.name) }, [
          h("span", { class: "wr-doc-name" }, [i.name]),
          this.keys[i.name] ? h("span", { class: "wr-doc-time pr-key" }, [glyphs(this.keys[i.name])]) : null,
        ])
      ) : [h("p", { class: "hint", style: "padding:8px 14px" }, [q ? "Nothing matches." : "No prompts yet."])]));
    }

    async open(name) {
      if (name === this.name) return;
      await this.flush();
      const text = await this.api.wsRead("prompts", name);
      this.name = name;
      this.text.value = typeof text === "string" ? text : "";
      this.nameInput.value = name;
      this.saveState = "Saved";
      this.setSaved("Saved");
      this.recording = false;
      this.renderList();
      this.drawKey();
    }

    drawKey() {
      const key = this.name && this.keys[this.name];
      this.keyBtn.textContent = this.recording ? "Press the keys…" : key ? glyphs(key) : "Set shortcut";
      this.keyBtn.classList.toggle("btn-primary", this.recording);
      this.keyClear.hidden = !key || this.recording;
      this.keyNote.textContent = this.recording
        ? "With ⌘, ⌃ or ⌥. Esc cancels."
        : this.errors.includes(this.name) ? "Taken by another app: pick another." : key ? "Pastes this prompt in any app." : "";
      this.keyNote.classList.toggle("danger", this.errors.includes(this.name));
      [this.keyBtn, this.copyBtn, this.trashBtn, this.text, this.nameInput].forEach((n) => { n.disabled = !this.name; });
    }

    record() {
      if (!this.name) return;
      this.recording = !this.recording;
      this.drawKey();
    }

    async setKey(accel) {
      if (!this.name) return;
      const st = await this.api.promptsSetKey(this.name, accel);
      this.keys = st.keys || {};
      this.errors = st.errors || [];
      this.renderList();
      this.drawKey();
    }

    async copy(paste) {
      if (!this.name) return;
      await this.flush();
      await this.api.promptsUse(this.name, paste);
      if (!paste) {
        this.copyBtn.textContent = "Copied";
        setTimeout(() => { this.copyBtn.textContent = "Copy"; }, 1500);
      }
    }

    typed() {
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
      if (!this.name || this.saveState === "Saved") return;
      const name = this.name;
      const res = await this.api.wsWrite("prompts", name, this.text.value);
      if (name !== this.name) return;
      this.saveState = res && res.ok ? "Saved" : `Not saved: ${(res && res.error) || "error"}`;
      this.setSaved(this.saveState);
    }

    async newPrompt() {
      await this.flush();
      const name = await this.api.wsCreate("prompts", "New prompt");
      await this.loadList();
      await this.open(name);
      this.nameInput.focus();
      this.nameInput.select();
    }

    async renameTo(value) {
      const next = String(value || "").trim();
      if (!this.name || !next || next === this.name) { this.nameInput.value = this.name || ""; return; }
      await this.flush();
      const from = this.name;
      const res = await this.api.wsRename("prompts", from, next);
      if (res && res.ok) {
        this.name = res.name;
        const st = await this.api.promptsRename(from, res.name);
        this.keys = st.keys || {};
      } else {
        this.nameInput.value = from;
      }
      await this.loadList();
      this.drawKey();
    }

    async trash() {
      if (!this.name) return;
      if (this.trashArmed !== this.name) {
        this.trashArmed = this.name;
        this.trashBtn.textContent = "Move to Trash?";
        this.trashBtn.classList.add("bd-armed");
        clearTimeout(this.trashTimer);
        this.trashTimer = setTimeout(() => { this.trashArmed = null; this.trashBtn.textContent = "Delete"; this.trashBtn.classList.remove("bd-armed"); }, 4000);
        return;
      }
      this.trashArmed = null;
      this.trashBtn.textContent = "Delete";
      this.trashBtn.classList.remove("bd-armed");
      clearTimeout(this.timer);
      const gone = this.name;
      if (this.keys[gone]) await this.api.promptsSetKey(gone, null);
      await this.api.wsRemove("prompts", gone);
      this.name = null;
      this.saveState = "Saved";
      await this.show();
    }
  }

  window.DeskPages.register({
    id: "prompts",
    section: "Create",
    title: "Prompts",
    subtitle: "A library of good prompts. Copy one, or give it a shortcut that pastes it anywhere.",
    icon: {
      color: "linear-gradient(180deg,#ffb86b,#f2711c)",
      path: "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6.5L8 20.5V17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 4.5L10.5 11 8 13.5l1.1 1.1 3.6-3.6-3.6-3.6L8 8.5zm5 5v1.5h4v-1.5h-4z",
    },
    full: true,
    create: (api) => new PromptLibrary(api),
  });
})();
