const { Menu, Tray, nativeImage } = require("electron");
const fs = require("fs");
const path = require("path");

const RATES = [
  { id: 0.45, label: "Slow" },
  { id: 0.5, label: "Normal" },
  { id: 0.58, label: "Fast" },
];

const MODEL_ORDER = ["neural", "compact", "system", "eloquence", "classic", "other"];
const MODEL_LABEL = {
  neural: "Neural",
  compact: "Compact",
  system: "System",
  eloquence: "Eloquence",
  classic: "Classic",
  other: "Other",
};

function sameRate(a, b) {
  return Math.abs(Number(a) - Number(b)) < 0.005;
}

function langLabel(code) {
  const tag = String(code || "Other");
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(tag) || tag;
  } catch (_error) {
    return tag;
  }
}

function langRank(code) {
  const value = String(code || "").toLowerCase();
  if (value.startsWith("ru")) return 0;
  if (value.startsWith("en")) return 1;
  return 2;
}

// One radio row per voice. Several languages become their own submenu.
function voiceItems(list, currentId, onPick) {
  const byLang = new Map();
  for (const voice of list) {
    const key = voice.lang || "Other";
    if (!byLang.has(key)) byLang.set(key, []);
    byLang.get(key).push(voice);
  }
  const rows = (voices) =>
    voices
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((voice) => ({
        label: voice.name,
        type: "radio",
        checked: voice.id === currentId,
        click: () => onPick(voice.id),
      }));
  const langs = [...byLang.keys()].sort((a, b) => langRank(a) - langRank(b) || a.localeCompare(b));
  if (langs.length <= 1) return rows(byLang.get(langs[0]) || []);
  return langs.map((lang) => ({ label: langLabel(lang), submenu: rows(byLang.get(lang)) }));
}

function readingSettingsMenu(state, actions) {
  const voices = state.voices || [];
  const items = [
    {
      label: "Default speed",
      submenu: RATES.map((item) => ({
        label: item.label,
        type: "radio",
        checked: sameRate(item.id, state.rate),
        click: () => actions.setRate(item.id),
      })),
    },
  ];
  const models = MODEL_ORDER.filter((id) => voices.some((voice) => voice.model === id)).map((id) => ({
    label: MODEL_LABEL[id] || id,
    submenu: voiceItems(
      voices.filter((voice) => voice.model === id),
      state.voice,
      actions.setVoice
    ),
  }));
  items.push({
    label: "Default voice",
    submenu: models.length ? models : [{ label: "No voices installed", enabled: false }],
  });
  items.push({ type: "separator" });
  items.push({ label: "Load voices…", click: () => actions.loadVoices && actions.loadVoices() });
  return items;
}

class MenuBar {
  constructor(actions) {
    this.actions = actions;
    this.tray = null;
  }

  icon() {
    const file = path.join(__dirname, "..", "..", "assets", "tray.png");
    if (!fs.existsSync(file)) return nativeImage.createEmpty();
    const image = nativeImage.createFromPath(file).resize({ width: 22, height: 22 });
    image.setTemplateImage(false);
    return image;
  }

  menu(voices) {
    const awakeOn = Boolean(this.actions.awakeOn());
    const gazeOn = Boolean(this.actions.gazeOn());
    const speech = this.actions.speechState ? this.actions.speechState() : {};
    const capture = this.actions.captureState ? this.actions.captureState() : {};
    const reading = Boolean(speech.running);
    const title = this.actions.title ? this.actions.title() : "Koveh Desk";
    return Menu.buildFromTemplate([
      { label: `Open ${title}`, click: () => this.actions.open() },
      { type: "separator" },
      {
        label: "Keep awake",
        type: "checkbox",
        checked: awakeOn,
        click: () => this.actions.toggleAwake(),
      },
      {
        label: "Gaze",
        type: "checkbox",
        checked: gazeOn,
        click: () => this.actions.toggleGaze(),
      },
      {
        label: reading ? "Stop reading" : "Read aloud",
        click: () => (reading ? this.actions.stopSpeech() : this.actions.readClipboard()),
      },
      { label: "Reading settings", submenu: readingSettingsMenu({ ...speech, voices }, this.actions) },
      {
        label: "Record screen",
        click: () => this.actions.recordScreen && this.actions.recordScreen(),
      },
      {
        label: capture.saving ? "Saving meeting…" : capture.recording ? "Stop meeting" : "Record meeting",
        enabled: !capture.saving,
        click: () => this.actions.recordMeeting && this.actions.recordMeeting(),
      },
      { type: "separator" },
      { label: `Quit ${title}`, role: "quit" },
    ]);
  }

  async openMenu() {
    if (!this.tray) return;
    let voices = [];
    try {
      voices = this.actions.voices ? await this.actions.voices() : [];
    } catch (_error) {
      voices = [];
    }
    if (this.tray) this.tray.popUpContextMenu(this.menu(voices));
  }

  start() {
    if (this.tray || process.platform !== "darwin") return;
    const image = this.icon();
    if (image.isEmpty()) return;
    this.tray = new Tray(image);
    this.tray.setToolTip(this.actions.title ? this.actions.title() : "Koveh Desk");
    this.tray.on("click", () => this.openMenu());
    this.tray.on("right-click", () => this.openMenu());
  }

  stop() {
    if (this.tray) this.tray.destroy();
    this.tray = null;
  }
}

module.exports = { MenuBar };
