"use strict";

// Translate: the screen translator's pane. Off by default; turning it on registers ⌃⌘7 (an area)
// and ⌃⌘8 (the whole screen). The work happens in src/lib/screentr.js.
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
  const glyphs = (accel) => String(accel || "").split("+").map((p) => ({ Control: "⌃", Alt: "⌥", Shift: "⇧", Command: "⌘" })[p] || p).join("");
  const keycap = (accel) => h("span", { class: "keys" }, [...glyphs(accel)].map((k) => h("span", { class: "keycap" }, [k])));

  class Translate {
    constructor(api) {
      this.api = api;
      this.st = null;
      this.note = "";
      this.el = h("div", { class: "stack tr-page" });
    }

    async show() {
      if (!this.st) this.draw();
      await this.refresh();
    }

    leave() {}

    async refresh() {
      const perms = this.api.permsStatus ? await this.api.permsStatus() : [];
      this.screen = perms.find((p) => p.id === "screen") || null;
      this.st = await this.api.stStatus();
      this.draw();
    }

    async set(patch) {
      Object.assign(this.st || {}, { enabled: patch.stEnabled ?? this.st.enabled, engine: patch.stEngine ?? this.st.engine, target: patch.stTarget ?? this.st.target, apple: "checking" });
      this.draw();
      const res = await this.api.stSet(patch);
      this.keyErrors = (res && res.keyErrors) || [];
      await this.refresh();
    }

    async run(mode) {
      this.note = mode === "area" ? "Drag over the part of the screen to translate. Space picks a window, Esc cancels." : "Reading the screen…";
      this.draw();
      const res = await this.api.stRun(mode);
      this.note = res && !res.ok ? res.error : "";
      await this.refresh();
    }

    row(title, hint, control) {
      return h("div", { class: "group-row" }, [
        h("div", { class: "row-main" }, [h("p", {}, [title]), hint ? h("p", { class: "hint" }, [hint]) : null]),
        control,
      ]);
    }

    draw() {
      const s = this.st;
      if (!s) { this.el.replaceChildren(h("p", { class: "muted" }, ["Loading…"])); return; }
      const toggle = h("button", {
        type: "button",
        class: `switch${s.enabled ? " switch-on" : ""}`,
        role: "switch",
        "aria-checked": s.enabled ? "true" : "false",
        "aria-label": "Screen translator",
        onClick: () => this.set({ stEnabled: !s.enabled }),
      }, [h("span", { class: "switch-thumb" })]);
      const blocks = [
        h("div", {}, [h("div", { class: "group" }, [
          this.row("Screen translator", s.enabled ? "On. The shortcuts below work in any app." : "Off. Nothing loads until you turn it on.", toggle),
        ])]),
      ];
      if (s.enabled) {
        const engines = [["auto", "Auto"], ["apple", "Apple, on this Mac"], ["ai", s.ai ? `AI · ${s.ai}` : "AI"]];
        const appleText = {
          installed: "Downloaded. Translation stays on this Mac.",
          supported: "This language is not downloaded for Apple Translation yet.",
          unsupported: "Apple Translation does not offer this language.",
          checking: "Checking…",
          unknown: "Preparing the translator (the first time takes about a minute)…",
          unavailable: "Apple Translation is not available here. Use AI.",
        }[s.apple] || "Checking…";
        const p = this.screen;
        if (p && !p.granted) {
          const restart = p.state === "restart";
          blocks.push(h("div", {}, [h("div", { class: "group" }, [
            this.row(p.title, restart ? `${p.steps} Then restart Desk.` : "Needed to read the text on your screen.",
              h("button", { class: "btn btn-sm btn-primary", type: "button", onClick: async () => {
                if (restart) return this.api.deskRelaunch();
                await this.api.permsAsk("screen");
                await this.refresh();
              } }, [restart ? "Restart Desk" : "Allow"])),
          ])]));
        }
        blocks.push(
          h("div", { class: "row tr-actions" }, [
            h("button", { class: "btn btn-primary", type: "button", disabled: s.busy || null, onClick: () => this.run("area") }, ["Translate an area"]),
            h("button", { class: "btn", type: "button", disabled: s.busy || null, onClick: () => this.run("screen") }, ["Translate the screen"]),
          ]),
          this.note ? h("p", { class: "hint" }, [this.note]) : null,
          h("div", {}, [
            h("p", { class: "group-label" }, ["Shortcuts"]),
            h("div", { class: "group" }, [
              this.row("An area or a window", null, keycap(s.keys.area)),
              this.row("The whole screen under the mouse", null, keycap(s.keys.screen)),
            ]),
            (this.keyErrors || []).length ? h("p", { class: "group-foot danger" }, [`Taken by another app: ${this.keyErrors.map(glyphs).join(", ")}`]) : h("p", { class: "group-foot" }, ["In the result: hold ⌥ to see the original, ⌘C copies the translation, Esc closes."]),
          ]),
          h("div", {}, [
            h("p", { class: "group-label" }, ["Translation"]),
            h("div", { class: "group" }, [
              this.row("Translate into", null, h("select", { class: "select", onChange: (e) => this.set({ stTarget: e.target.value }) },
                s.langs.map(([id, name]) => h("option", { value: id, selected: id === s.target || null }, [name])))),
              this.row("Engine", s.engine === "ai" ? "Screen text goes to your AI provider." : s.engine === "auto" ? "Apple when the language is downloaded, otherwise AI." : "Nothing leaves this Mac.",
                h("div", { class: "segmented" }, engines.map(([id, label]) =>
                  h("button", { type: "button", class: `seg${s.engine === id ? " seg-on" : ""}`, onClick: () => this.set({ stEngine: id }) }, [label])))),
              this.row("Apple Translation", appleText, s.apple === "supported"
                ? h("button", { class: "btn btn-sm", type: "button", onClick: () => this.api.stOpenLangs() }, ["Download languages"])
                : null),
              !s.ai ? this.row("AI", "Sign in to Claude Code or add an AI key in Settings to translate without downloads.", null) : null,
            ]),
            h("p", { class: "group-foot" }, ["Text is read with Apple Vision on this Mac."]),
          ]),
        );
        if (s.last) {
          const lines = s.last.lines || [];
          blocks.push(h("div", {}, [
            h("p", { class: "group-label" }, ["Last translation"]),
            s.last.error
              ? h("p", { class: "danger" }, [s.last.error])
              : h("div", { class: "group" }, [
                  ...lines.slice(0, 60).map((l) => h("div", { class: "group-row tr-line" }, [
                    h("span", { class: "muted" }, [l.text]),
                    h("span", {}, [l.tr]),
                  ])),
                  h("div", { class: "group-row" }, [
                    h("span", { class: "hint", style: "flex:1" }, [`${lines.length} lines · ${s.last.engine === "apple" ? "Apple" : "AI"}`]),
                    h("button", { class: "btn btn-sm", type: "button", onClick: (e) => { this.api.stCopy(lines.map((l) => l.tr).join("\n")); e.currentTarget.textContent = "Copied"; } }, ["Copy translation"]),
                  ]),
                ]),
          ]));
        }
      }
      this.el.replaceChildren(...blocks.filter(Boolean));
    }
  }

  window.DeskPages.register({
    id: "translate",
    section: "Input",
    title: "Translate",
    subtitle: "Translate any part of the screen, or all of it. Apple Vision reads the text; Apple Translation or your AI translates.",
    icon: {
      color: "linear-gradient(180deg,#6ad1ff,#3478f6)",
      path: "M4 5h8v2H9.6a13 13 0 0 1-1.9 4.4l2 2-1.4 1.4-1.9-1.9A12 12 0 0 1 4 15l-.8-1.8a10 10 0 0 0 2.8-1.6A11 11 0 0 1 4.6 9h2a9 9 0 0 0 .9 1.3A11 11 0 0 0 8.9 7H4V5zm3-2h2v2H7V3zm9 6h2l4 11h-2.1l-1-2.8h-3.8L14.1 20H12l4-11zm-.2 6.3h2.4L17 12l-1.2 3.3z",
    },
    full: false,
    create: (api) => new Translate(api),
  });
})();
