const { execFile, execFileSync, spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Screen translator. Off until the user turns it on in the Translate pane; nothing heavy loads
// before that. Flow: screencapture (an area, or the screen under the mouse) -> the Swift helper
// reads the text with Apple Vision -> translation -> a window shows the picture with the
// translation laid over each line.
//   Engines: "apple"  on-device Apple Translation (each language pair downloaded once in
//                     System Settings > General > Language & Region > Translation Languages)
//            "ai"     the Chat model the user already has a key for (the text goes to that provider)
//            "auto"   apple when the pair is downloaded, else ai
const KEYS = { area: "Control+Command+7", screen: "Control+Command+8" };
const LANGS = [
  ["en", "English"], ["ru", "Russian"], ["uk", "Ukrainian"], ["de", "German"], ["fr", "French"],
  ["es", "Spanish"], ["it", "Italian"], ["pt", "Portuguese"], ["tr", "Turkish"], ["pl", "Polish"],
  ["zh-Hans", "Chinese"], ["ja", "Japanese"], ["ko", "Korean"], ["ar", "Arabic"],
];

function run(bin, args, input, timeout = 120000) {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeout);
    child.stdout.on("data", (c) => { out += c; });
    child.stderr.on("data", (c) => { err += c; });
    child.on("error", (error) => { clearTimeout(timer); resolve({ code: -1, out: "", err: error.message }); });
    child.stdin.on("error", () => {}); // the helper may exit before reading
    child.on("close", (code) => { clearTimeout(timer); resolve({ code, out, err: err.trim() }); });
    child.stdin.end(input || "");
  });
}

class ScreenTranslator {
  constructor({ userData, srcRoot, prefs, chat, onResult }) {
    this.userData = userData;
    this.src = path.join(srcRoot, "screen", "helper.swift");
    this.prefs = prefs;
    this.chat = chat;
    this.onResult = onResult; // (result) => show the window
    this.last = null;
    this.busy = false;
    this.registered = [];
  }

  // Compiled on first use, never before: someone who never turns this on never pays for it.
  binary() {
    const pre = require("./native").prebuilt("screen-helper");
    if (pre) return pre;
    const bin = path.join(this.userData, "bin", "screen-helper");
    const stale = !fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(this.src).mtimeMs;
    if (stale) {
      fs.mkdirSync(path.dirname(bin), { recursive: true });
      execFileSync("/usr/bin/swiftc", ["-O", this.src, "-o", bin], { timeout: 240000 });
    }
    return bin;
  }

  settings() {
    const p = this.prefs();
    return { enabled: Boolean(p.stEnabled), engine: p.stEngine || "auto", target: p.stTarget || "en" };
  }

  // Global shortcuts exist only while the feature is on.
  applyKeys(globalShortcut) {
    for (const k of this.registered) globalShortcut.unregister(k);
    this.registered = [];
    if (!this.settings().enabled) return [];
    const errors = [];
    for (const [mode, key] of Object.entries(KEYS)) {
      if (globalShortcut.register(key, () => this.fromKey(mode))) this.registered.push(key);
      else errors.push(key);
    }
    return errors;
  }

  // From a shortcut Desk's page is not on screen, so a failure gets a small window of its own.
  async fromKey(mode) {
    const res = await this.translate(mode);
    if (res && !res.ok) this.onResult(this.last);
  }

  // Without Screen Recording macOS hands over only the wallpaper, so "no text" would be misleading.
  canSee() {
    const { systemPreferences } = require("electron");
    return process.platform !== "darwin" || systemPreferences.getMediaAccessStatus("screen") === "granted";
  }

  failed(mode, error) {
    this.last = { at: Date.now(), mode, blocks: [], translations: [], error };
    return { ok: false, error };
  }

  async appleStatus(target, sample) {
    try {
      const res = await run(this.binary(), ["status", target], sample || (target === "en" ? "Привет, как дела?" : "Hello, how are you?"), 30000);
      return res.code === 0 ? res.out.trim() : "unknown";
    } catch (_error) {
      return "unavailable";
    }
  }

  async status() {
    const s = this.settings();
    const chatModel = this.chat.chosen();
    return {
      ...s,
      keys: KEYS,
      langs: LANGS,
      busy: this.busy,
      ai: chatModel ? chatModel.label : "",
      apple: s.enabled ? await this.appleStatus(s.target) : "off",
      last: this.last && { at: this.last.at, mode: this.last.mode, engine: this.last.engine, lines: this.last.blocks.map((b, i) => ({ text: b.text, tr: this.last.translations[i] || "" })), error: this.last.error || "" },
    };
  }

  capture(mode, file) {
    const { screen } = require("electron");
    const args = ["-x"];
    if (mode === "area") args.push("-i", "-o"); // drag an area, or Space for a window; Esc cancels
    else {
      const displays = screen.getAllDisplays();
      const here = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      args.push("-D", String(Math.max(1, displays.findIndex((d) => d.id === here.id) + 1)));
    }
    args.push(file);
    return new Promise((resolve) => execFile("/usr/sbin/screencapture", args, () => resolve(fs.existsSync(file) && fs.statSync(file).size > 0)));
  }

  async translateTexts(texts, engine, target) {
    if (engine !== "ai") {
      const res = await run(this.binary(), ["translate", target], JSON.stringify(texts));
      if (res.code === 0) return { engine: "apple", out: JSON.parse(res.out) };
      if (engine === "apple") {
        throw new Error(res.code === 4
          ? "This language pair is not downloaded for Apple Translation. Download it in System Settings › General › Language & Region › Translation Languages, or switch the engine to AI."
          : `Apple Translation: ${res.err || "failed"}`);
      }
    }
    if (!this.chat.chosen()) throw new Error("No translation engine: download the language for Apple Translation, or add an AI key in Settings.");
    return { engine: "ai", out: await this.chat.translateTexts(texts, target) };
  }

  async translate(mode) {
    if (this.busy) return null;
    if (!this.canSee()) return this.failed(mode, "Desk may not see the screen yet. Open Settings › Access in Koveh Desk, allow Screen & system audio, then restart Desk.");
    this.busy = true;
    const want = this.settings();
    if (want.engine === "apple" && (await this.appleStatus(want.target)) !== "installed") {
      this.busy = false;
      return this.failed(mode, "This language is not downloaded for Apple Translation. Download it in System Settings › General › Language & Region › Translation Languages, or switch the engine to Auto or AI.");
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "koveh-tr-"));
    const png = path.join(dir, "shot.png");
    const { BrowserWindow } = require("electron");
    // Only when Desk is the app in front (the button in its pane): step aside for the picture.
    const front = BrowserWindow.getFocusedWindow();
    const hidden = front && !front.isAlwaysOnTop() ? [front] : [];
    try {
      hidden.forEach((w) => w.hide()); // keep Desk itself out of the picture
      await new Promise((r) => setTimeout(r, 250));
      if (!(await this.capture(mode, png))) return null; // cancelled
      const ocr = await run(this.binary(), ["ocr", png], "", 120000);
      if (ocr.code !== 0) throw new Error(`Could not read the text: ${ocr.err || ocr.code}`);
      const parsed = JSON.parse(ocr.out);
      const blocks = parsed.blocks || [];
      if (!blocks.length) throw new Error("No text found in that part of the screen.");
      const s = this.settings();
      const tr = await this.translateTexts(blocks.map((b) => b.text), s.engine, s.target);
      // A smaller JPEG for the window; the PNG of a Retina screen is tens of MB.
      const jpg = path.join(dir, "shot.jpg");
      execFileSync("/usr/bin/sips", ["-s", "format", "jpeg", "-s", "formatOptions", "82", png, "--out", jpg], { stdio: "ignore" });
      this.last = {
        at: Date.now(),
        mode,
        engine: tr.engine,
        target: s.target,
        width: parsed.width,
        height: parsed.height,
        positions: parsed.positions !== false,
        blocks,
        translations: tr.out,
        image: `data:image/jpeg;base64,${fs.readFileSync(jpg).toString("base64")}`,
      };
      this.onResult(this.last);
      return { ok: true };
    } catch (error) {
      return this.failed(mode, String(error.message || error));
    } finally {
      this.busy = false;
      fs.rmSync(dir, { recursive: true, force: true });
      hidden.forEach((w) => w.showInactive());
    }
  }
}

module.exports = { ScreenTranslator, ST_KEYS: KEYS };
