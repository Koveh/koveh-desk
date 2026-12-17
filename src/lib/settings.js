const fs = require("fs");
const os = require("os");
const path = require("path");

const DEFAULTS = {
  keepDisplay: true,
  keepIdle: true,
  keepDisk: true,
  keepSystem: true,
  defaultTimeoutMin: 0,
  imageQuality: 70,
  imageMaxWidth: 0,
  pdfPreset: "ebook",
  speechEngine: "none",
  ttsModel: "neural",
  ttsVoice: "",
  ttsRate: 0.5,
  gazeEngine: "mediapipe", // TF.js froze ~20 s compiling shaders on its first run on a new Mac
  gazeCursor: true,
  gazeOptions: { dwell: false, ghost: false, hands: true, learn: true, more: true, preview: true, scroll: "grab", wink: true },
  uiSounds: true,
  dropHud: true,
  dropHudDone: true,
  dropSounds: true,
  dropDoneSound: false,
  dropCopyLink: true,
  recordEngine: "parakeet",
  liveFirstSeconds: 30,
  chatModel: "claude-opus-5-5",
  chatEffort: "medium",
  triggerOn: false,
  triggerSensitivity: 1,
  triggerIgnoreTyping: true,
  triggerSounds: [],
  dockAnimated: true,
  loginItem: true,
  ownerName: "",
  onboarded: false,
  gazeShare: false,
  theme: "system",
  windowStyle: "mac",
  uiZoom: 1, // interface size, ⌘+ / ⌘− / ⌘0
  sidebarWidth: 240,
  sidebarShown: [], // side bar starts empty; Settings stays, the rest is chosen there
  stEnabled: false, // screen translator: off until turned on
  stEngine: "auto", // "auto" | "apple" | "ai"
  stTarget: "en",
  promptKeys: {},
  promptsSeeded: false, // "mac": traffic lights; "windows": VS Code's Windows title bar
  // Clipboard history: the newest clipFree items are open; older ones need Touch ID or the
  // Mac password (clipLock "mac") unless clipLock is "off". An unlock lasts clipUnlockMin.
  clipHistory: true,
  clipFree: 50,
  clipLock: "mac",
  clipUnlockMin: 5,
  clipRaycast: true,
  tools: {
    awake: true,
    files: true,
    monitor: false,
    pdfTranslate: false,
    gigaam: false,
    parakeet: false,
    gaze: true,
  },
};

class SettingsStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = { ...DEFAULTS, tools: { ...DEFAULTS.tools } };
  }

  load() {
    if (!fs.existsSync(this.filePath)) {
      this.save();
      return this.data;
    }
    const raw = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
    this.data = {
      ...DEFAULTS,
      ...raw,
      tools: { ...DEFAULTS.tools, ...(raw.tools || {}) },
    };
    if (this.data.tools.gigaam && this.data.tools.parakeet) {
      this.data.tools.parakeet = false;
    }
    return this.data;
  }

  merge(patch) {
    const nextTools = { ...this.data.tools, ...(patch.tools || {}) };
    if (nextTools.gigaam && nextTools.parakeet) {
      if (patch.tools && patch.tools.gigaam) nextTools.parakeet = false;
      else nextTools.gigaam = false;
    }
    this.data = { ...this.data, ...patch, tools: nextTools };
    if (this.data.speechEngine === "gigaam") {
      this.data.tools.parakeet = false;
    }
    if (this.data.speechEngine === "parakeet") {
      this.data.tools.gigaam = false;
    }
    this.save();
    return this.data;
  }

  save() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2));
  }
}

function deskTitle(prefs) {
  const name = String((prefs && prefs.ownerName) || "").trim();
  return name ? `${name} Desk` : "Koveh Desk";
}

function defaultSettingsPath(userDataDir) {
  return path.join(userDataDir || path.join(os.homedir(), ".koveh-desk"), "prefs.json");
}

module.exports = {
  DEFAULTS,
  SettingsStore,
  defaultSettingsPath,
  deskTitle,
};
