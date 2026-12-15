"use strict";

// TV: the Mac screen on a smart TV over Wi-Fi. The work happens in the main process
// (src/lib/tv.js); the same controls sit behind the TV icon in the menu bar.
(function () {
  const MODES = [
    { id: "sound", title: "With sound", note: "About 3 s behind. Any DLNA TV. Good for films and YouTube." },
    { id: "fast", title: "Fast, no sound", note: "Under a second. Samsung Smart TVs (2011–2015): the TV's browser shows the screen." },
  ];
  const FITS = [
    { id: "fill", title: "Fill", note: "Fills the TV, crops a strip top and bottom. Sharpest." },
    { id: "fit", title: "Whole screen", note: "Everything visible, black bars at the sides." },
    { id: "stretch", title: "Stretch", note: "Everything visible, a little squashed." },
  ];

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

  // What the assistant needs to help: the setup, the state and the helper's last lines.
  function helpText(s) {
    const p = (s && s.prefs) || {};
    const tools = (s && s.tools) || {};
    const lines = [
      "My TV mirroring in Koveh Desk is not working well. Help me sort it out.",
      "",
      `TV: ${p.name || "?"} (${p.ip || "no IP"}), mode: ${p.mode}, picture: ${p.fit}`,
      `State: ${s ? s.state : "?"}${s && s.message ? ` — ${s.message}` : ""}`,
      `TVs found: ${s && s.devices.length ? s.devices.map((d) => `${d.name} ${d.ip}`).join(", ") : "none"}`,
      `python3: ${tools.python ? "yes" : "no"}, ffmpeg: ${tools.ffmpeg ? "yes" : "no"}, SwitchAudioSource: ${tools.switchAudio ? "yes" : "no"}`,
    ];
    if (s && s.log && s.log.length) lines.push("", "Last lines:", ...s.log.slice(-15));
    lines.push("", "What I see: ");
    return lines.join("\n");
  }

  function askAssistant(status) {
    const app = window.desk_app;
    if (!app) return;
    app.chatDraft = helpText(status);
    app.tab = "chat";
    app.render();
  }

  class Tv {
    constructor(api) {
      this.api = api;
      this.s = null;
      this.el = h("div", { class: "tv stack" });
      if (api.onTv) api.onTv((s) => { this.s = s; if (this.el.isConnected) this.draw(); });
      this.draw();
    }

    async show() {
      this.s = await this.api.tvStatus();
      this.draw();
      // What macOS thinks of Desk: its signature (Local Network hangs on it) and Screen Recording.
      const [sig, perms] = await Promise.all([
        this.api.deskSignature ? this.api.deskSignature().catch(() => null) : null,
        this.api.permsStatus ? this.api.permsStatus().catch(() => []) : [],
      ]);
      this.sig = sig;
      const screen = (perms || []).find((x) => x.id === "screen");
      this.screenOff = Boolean(screen && !screen.granted);
      this.draw();
      if (this.s && !this.s.devices.length && !this.s.scanning) this.api.tvScan();
    }

    leave() {}

    seg(items, current, onPick, disabled) {
      return h("div", { class: "segmented" }, items.map((it) =>
        h("button", {
          type: "button",
          class: `seg${it.id === current ? " seg-on" : ""}`,
          disabled: (disabled && disabled(it)) || undefined,
          title: it.note,
          onClick: () => onPick(it.id),
        }, [it.title])
      ));
    }

    async restartIfRunning(patch) {
      const running = this.s && this.s.running;
      const mode = this.s && this.s.mode;
      this.s = await this.api.tvSet(patch);
      if (running) {
        await this.api.tvStop();
        this.s = await this.api.tvStart({ mode: patch.mode || mode });
      }
      this.draw();
    }

    draw() {
      const s = this.s;
      this.el.replaceChildren();
      if (!s) {
        this.el.appendChild(h("p", { class: "muted" }, ["Loading…"]));
        return;
      }
      const p = s.prefs;
      const tvName = p.name || p.ip;
      const title = s.running
        ? s.state === "playing" ? `On ${tvName}` : `Connecting to ${tvName}…`
        : s.state === "error" ? "Did not work" : tvName ? `Ready for ${tvName}` : "Pick a TV";
      const startBtn = s.running
        ? h("button", { class: "btn btn-primary", type: "button", onClick: async () => { this.s = await this.api.tvStop(); this.draw(); } }, ["Stop"])
        : h("button", {
            class: "btn btn-primary",
            type: "button",
            disabled: !p.ip || (p.mode === "fast" && !s.fastAvailable) || undefined,
            onClick: async () => { this.s = await this.api.tvStart({}); this.draw(); },
          }, ["Start mirroring"]);

      this.el.appendChild(h("section", { class: "card" }, [h("div", { class: "card-body row" }, [
        h("div", { class: "row-main" }, [
          h("p", { class: "status-label" }, [s.running ? (s.mode === "fast" ? "Fast mode" : "With sound") : "TV mirroring"]),
          h("p", { class: "status-title" }, [title]),
          h("p", { class: `hint${s.state === "error" ? " tv-error" : ""}` }, [s.message || "The TV icon in the menu bar does the same in one click."]),
        ]),
        startBtn,
      ])]));

      // TV picker
      const select = h("select", {
        class: "field tv-select",
        disabled: s.running || undefined,
        onChange: async (e) => { this.s = await this.api.tvSet({ ip: e.target.value }); this.draw(); },
      }, s.devices.length
        ? s.devices.map((d) => { const o = h("option", { value: d.ip }, [`${d.name} — ${d.ip}`]); if (d.ip === p.ip) o.selected = true; return o; })
        : [h("option", { value: "" }, [s.scanning ? "Looking for TVs…" : p.ip ? `${tvName} (not seen right now)` : "No TV found on this Wi-Fi"])]);
      const rescan = h("button", { class: "btn", type: "button", disabled: s.scanning || undefined, onClick: () => this.api.tvScan() }, [s.scanning ? "Searching…" : "Search again"]);

      const mode = MODES.find((m) => m.id === p.mode) || MODES[0];
      const fit = FITS.find((f) => f.id === p.fit) || FITS[0];
      this.el.appendChild(h("section", { class: "card" }, [h("div", { class: "card-body stack-tight" }, [
        h("div", { class: "row" }, [h("span", {}, ["TV"]), h("div", { class: "row-actions" }, [select, rescan])]),
        !s.devices.length && !s.scanning && s.lan
          ? h("p", { class: "hint" }, [
              !s.lan.ip
                ? "This Mac is not on Wi-Fi or Ethernet right now."
                : s.lan.hotspot
                  ? `This Mac is on an iPhone hotspot (${s.lan.ip}): the TV is not on it. Join the Wi-Fi the TV uses, then Search again.`
                  : s.lan.sameSubnet === false
                    ? `This Mac (${s.lan.ip}) is on a different network than the saved TV (${p.ip}). Join the TV's Wi-Fi, then Search again.`
                    : `This Mac is ${s.lan.ip}. Turn the TV on (not standby) and make sure it is on the same Wi-Fi, then Search again.`,
            ])
          : null,
        h("div", { class: "row" }, [
          h("span", {}, ["Mode"]),
          this.seg(MODES, p.mode, (id) => this.restartIfRunning({ mode: id }), (m) => m.id === "fast" && !s.fastAvailable),
        ]),
        h("p", { class: "hint" }, [mode.note, mode.id === "fast" && !s.fastAvailable ? " This TV is not a Samsung." : ""]),
        h("div", { class: "row" }, [h("span", {}, ["Picture"]), this.seg(FITS, p.fit, (id) => this.restartIfRunning({ fit: id }))]),
        h("p", { class: "hint" }, [fit.note]),
      ])]));

      const sig = this.sig;
      if (s.blocked && sig && !sig.ok) {
        // Tested: with the "Electron" signature the switch in Settings is on and packets still bounce.
        this.el.appendChild(h("section", { class: "card" }, [h("div", { class: "card-body row" }, [
          h("div", { class: "row-main" }, [
            h("p", { class: "status-label" }, ["macOS does not know this copy of Desk"]),
            h("p", {}, [`Desk is signed as “${sig.identifier || "?"}”, not as Koveh Desk, so the Local Network switch in System Settings never reaches it. Repair signs it on this Mac and restarts Desk.`]),
            h("p", { class: "hint" }, ["After that, macOS asks once more for what Desk had: turn Koveh Desk on again in Device Control and Data Access and in Screen & System Audio Recording. Updates keep them from then on."]),
            this.sigError ? h("p", { class: "tv-error" }, [this.sigError]) : null,
          ]),
          h("button", {
            class: "btn btn-primary",
            type: "button",
            disabled: this.repairing || undefined,
            onClick: async () => {
              this.repairing = true;
              this.draw();
              const r = await this.api.deskFixSignature();
              this.repairing = false;
              if (r && r.ok) return this.api.deskRelaunch();
              this.sigError = (r && r.error) || "Could not sign.";
              this.draw();
            },
          }, [this.repairing ? "Signing…" : "Repair and restart"]),
        ])]));
      } else if (s.blocked) {
        this.el.appendChild(h("section", { class: "card" }, [h("div", { class: "card-body row" }, [
          h("div", { class: "row-main" }, [
            h("p", { class: "status-label" }, ["Local network is off for Desk"]),
            h("p", {}, ["macOS does not let Desk see the TV. The button opens Privacy & Security (macOS has no direct link to the list):"]),
            h("ol", { class: "tv-steps hint" }, [
              h("li", {}, ["Scroll down to Local Network and open it."]),
              h("li", {}, ["Turn on Koveh Desk. Not in the list? Press + and pick Koveh Desk from Applications."]),
              h("li", {}, ["Come back and press Search again."]),
            ]),
          ]),
          h("button", { class: "btn btn-primary", type: "button", onClick: () => this.api.tvNetworkSettings() }, ["Open Privacy & Security"]),
        ])]));
      }

      if (this.screenOff) {
        this.el.appendChild(h("section", { class: "card" }, [h("div", { class: "card-body row" }, [
          h("div", { class: "row-main" }, [
            h("p", { class: "status-label" }, ["Screen recording is off for Desk"]),
            h("p", {}, ["Without it the TV gets a black or frozen picture. Turn on Koveh Desk in Screen & System Audio Recording, then restart Desk: macOS applies it only on a new start."]),
          ]),
          h("div", { class: "row-actions" }, [
            h("button", { class: "btn btn-primary", type: "button", onClick: () => this.api.sysPane("screen") }, ["Open Screen Recording"]),
            h("button", { class: "btn", type: "button", onClick: () => this.api.deskRelaunch() }, ["Restart Desk"]),
          ]),
        ])]));
      }

      // Requirements
      const t = s.tools || {};
      const missing = [];
      if (!t.python) missing.push("python3");
      if (!t.ffmpeg) missing.push("ffmpeg (brew install ffmpeg)");
      if (p.mode === "sound" && !t.switchAudio) missing.push("SwitchAudioSource for sound (brew install switchaudio-osx)");
      if (missing.length) {
        this.el.appendChild(h("section", { class: "card" }, [h("div", { class: "card-body" }, [
          h("p", { class: "status-label" }, ["Missing"]),
          h("p", { class: "tv-error" }, [missing.join(", ")]),
        ])]));
      }

      // Help: the computer sorts it out with you.
      this.el.appendChild(h("section", { class: "card" }, [h("div", { class: "card-body row" }, [
        h("div", { class: "row-main" }, [
          h("p", { class: "status-label" }, ["Not working, or the picture is off?"]),
          h("p", {}, ["The computer will sort it out with you: the assistant gets the TV, the mode and the last lines of the log."]),
          h("p", { class: "hint" }, ["No delay at all: a USB-C → HDMI cable. No sound: the Mac's output must be the loopback device (Speaker Audio Recorder); Desk switches it while mirroring and back after."]),
        ]),
        h("button", { class: "btn", type: "button", onClick: () => askAssistant(s) }, ["Ask the assistant"]),
      ])]));

      if (s.log && s.log.length) {
        this.el.appendChild(h("details", { class: "tv-log" }, [
          h("summary", { class: "muted" }, ["Log"]),
          h("pre", {}, [s.log.join("\n")]),
        ]));
      }
    }
  }

  // Menu bar → "Open TV in Desk…" / "Ask the assistant…" arrive here, whichever page is open.
  if (window.desk && window.desk.onGo) {
    window.desk.onGo((id) => {
      const app = window.desk_app;
      if (!app || !window.DeskPages.get(id)) return;
      app.tab = id;
      app.render();
    });
  }
  if (window.desk && window.desk.onTvHelp) window.desk.onTvHelp((status) => askAssistant(status));

  window.DeskPages.register({
    id: "tv",
    section: "Share",
    title: "TV",
    subtitle: "Mirror the Mac screen to a smart TV on the same Wi-Fi, with sound.",
    icon: {
      color: "linear-gradient(180deg,#7d8cff,#4a5bf0)",
      path: "M4 5h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm0 2v9h16V7H4zm4 13h8v1.5H8V20z",
    },
    full: false,
    create: (api) => new Tv(api),
  });
})();
