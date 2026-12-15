"use strict";

// The TV button in the menu bar: its own icon next to Desk's, one click to mirror the screen.
const { Menu, Tray, nativeImage } = require("electron");
const path = require("path");

const FIT_LABELS = [
  { id: "fill", label: "Fill the TV (crop top and bottom)" },
  { id: "fit", label: "Whole screen (black bars)" },
  { id: "stretch", label: "Whole screen, stretched" },
];

class TvBar {
  constructor(tv, actions) {
    this.tv = tv;
    this.actions = actions; // { openPage(), askHelp() }
    this.tray = null;
    this.onChange = () => this.refresh();
  }

  image(active) {
    const file = path.join(__dirname, "..", "..", "assets", active ? "tvOnTemplate.png" : "tvTemplate.png");
    const image = nativeImage.createFromPath(file);
    image.setTemplateImage(true);
    return image;
  }

  refresh() {
    if (!this.tray) return;
    const s = this.tv.status();
    this.tray.setImage(this.image(s.running));
    const tvName = s.prefs.name || s.prefs.ip || "TV";
    this.tray.setToolTip(s.running ? `Mirroring to ${tvName}` : "Mirror to TV");
  }

  menu() {
    const s = this.tv.status();
    const prefs = s.prefs;
    const tvName = prefs.name || prefs.ip;
    const items = [];
    const line = s.running
      ? s.message || "Mirroring…"
      : s.state === "error"
        ? s.message
        : tvName
          ? `TV: ${tvName}`
          : s.scanning
            ? "Looking for TVs…"
            : "No TV picked yet";
    items.push({ label: line, enabled: false });
    items.push({ type: "separator" });
    if (s.running) {
      items.push({ label: "Stop mirroring", click: () => this.tv.stop() });
    } else {
      items.push({
        label: "Mirror with sound",
        sublabel: "about 3 s behind",
        enabled: Boolean(prefs.ip),
        click: () => this.tv.start({ mode: "sound" }),
      });
      items.push({
        label: "Mirror fast, no sound",
        sublabel: "under a second, Samsung browser",
        enabled: Boolean(prefs.ip) && s.fastAvailable,
        click: () => this.tv.start({ mode: "fast" }),
      });
    }
    items.push({ type: "separator" });
    const tvs = s.devices.map((d) => ({
      label: `${d.name} — ${d.ip}`,
      type: "radio",
      checked: d.ip === prefs.ip,
      enabled: !s.running,
      click: () => this.tv.setPrefs({ ip: d.ip }),
    }));
    if (!tvs.length) tvs.push({ label: s.scanning ? "Looking…" : "None found on this Wi-Fi", enabled: false });
    tvs.push({ type: "separator" }, { label: "Search again", click: () => this.tv.scan() });
    items.push({ label: "TV", submenu: tvs });
    items.push({
      label: "Picture",
      submenu: FIT_LABELS.map((f) => ({
        label: f.label,
        type: "radio",
        checked: prefs.fit === f.id,
        click: async () => {
          this.tv.setPrefs({ fit: f.id });
          if (this.tv.status().running) {
            const mode = this.tv.status().mode;
            await this.tv.stop();
            this.tv.start({ mode });
          }
        },
      })),
    });
    items.push({ type: "separator" });
    if (s.blocked) items.push({ label: "Allow Desk on the local network…", click: () => this.actions.networkSettings() });
    items.push({ label: "Open TV in Desk…", click: () => this.actions.openPage() });
    items.push({ label: "Not working? Ask the assistant…", click: () => this.actions.askHelp() });
    return Menu.buildFromTemplate(items);
  }

  open() {
    if (!this.tray) return;
    // Fresh list each time the menu opens, at most every 15 s: a TV switched on later shows up.
    if (!this.tv.scanning && Date.now() - (this.lastScan || 0) > 15000) {
      this.lastScan = Date.now();
      this.tv.scan();
    }
    this.tray.popUpContextMenu(this.menu());
  }

  start() {
    if (this.tray || process.platform !== "darwin") return;
    this.tray = new Tray(this.image(false));
    this.tray.on("click", () => this.open());
    this.tray.on("right-click", () => this.open());
    this.tv.on("change", this.onChange);
    this.refresh();
  }

  stop() {
    this.tv.off("change", this.onChange);
    if (this.tray) this.tray.destroy();
    this.tray = null;
  }
}

module.exports = { TvBar };
