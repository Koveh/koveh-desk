const { execFile, execFileSync, spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

// This Mac's two layouts, key by key: Austrian and Russian – PC.
// A character typed in the wrong one is the other side of the same key.
// Digits and the keys that print the same glyph on both are left alone.
const PAIRS = [
  ["<", "]"], [">", "["],
  ["ß", "-"], ["´", "="], ["§", "№"], ["$", ";"], ["&", ":"], ["/", "?"], ["(", "*"], [")", "("], ["=", ")"], ["?", "_"], ["`", "+"],
  ["q", "й"], ["w", "ц"], ["e", "у"], ["r", "к"], ["t", "е"], ["z", "н"], ["u", "г"], ["i", "ш"], ["o", "щ"], ["p", "з"], ["ü", "х"], ["+", "ъ"], ["#", "\\"],
  ["Q", "Й"], ["W", "Ц"], ["E", "У"], ["R", "К"], ["T", "Е"], ["Z", "Н"], ["U", "Г"], ["I", "Ш"], ["O", "Щ"], ["P", "З"], ["Ü", "Х"], ["*", "Ъ"], ["'", "/"],
  ["a", "ф"], ["s", "ы"], ["d", "в"], ["f", "а"], ["g", "п"], ["h", "р"], ["j", "о"], ["k", "л"], ["l", "д"], ["ö", "ж"], ["ä", "э"],
  ["A", "Ф"], ["S", "Ы"], ["D", "В"], ["F", "А"], ["G", "П"], ["H", "Р"], ["J", "О"], ["K", "Л"], ["L", "Д"], ["Ö", "Ж"], ["Ä", "Э"],
  ["y", "я"], ["x", "ч"], ["c", "с"], ["v", "м"], ["b", "и"], ["n", "т"], ["m", "ь"], [",", "б"], [".", "ю"], ["-", "."],
  ["Y", "Я"], ["X", "Ч"], ["C", "С"], ["V", "М"], ["B", "И"], ["N", "Т"], ["M", "Ь"], [";", "Б"], [":", "Ю"], ["_", ","],
];

function maps() {
  const toEn = {};
  const toRu = {};
  for (const [en, ru] of PAIRS) {
    if (toRu[en] === undefined) toRu[en] = ru;
    if (toEn[ru] === undefined) toEn[ru] = en;
  }
  return { toEn, toRu };
}

const { toEn, toRu } = maps();

function cyrillic(text) {
  const letters = [...text].filter((ch) => /\p{L}/u.test(ch));
  const cyr = letters.filter((ch) => /\p{Script=Cyrillic}/u.test(ch)).length;
  return cyr * 2 >= letters.length && cyr > 0;
}

function flip(text) {
  const table = cyrillic(text) ? toEn : toRu;
  return [...String(text || "")].map((ch) => (table[ch] !== undefined ? table[ch] : ch)).join("");
}

function electron() {
  return require("electron");
}

class Layout {
  constructor({ userData, srcRoot }) {
    this.userData = userData;
    this.src = path.join(srcRoot, "layout", "switch.c");
    this.proc = null;
    this.tap = "off";
    this.source = "";
  }

  binary() {
    const pre = require("./native").prebuilt("layout-switch");
    if (pre) return pre;
    const bin = path.join(this.userData, "bin", "layout-switch");
    const stale = !fs.existsSync(bin) || !fs.existsSync(this.src) || fs.statSync(bin).mtimeMs < fs.statSync(this.src).mtimeMs;
    if (stale) {
      fs.mkdirSync(path.dirname(bin), { recursive: true });
      execFileSync("/usr/bin/clang", ["-O2", "-framework", "Carbon", "-framework", "CoreGraphics", this.src, "-o", bin], { timeout: 60000 });
    }
    return bin;
  }

  start() {
    this.stop();
    let bin;
    try {
      bin = this.binary();
    } catch (error) {
      this.tap = "missing";
      this.source = String(error.message || error).split("\n").pop();
      return;
    }
    const proc = spawn(bin, ["watch"], { stdio: ["ignore", "pipe", "ignore"] });
    this.proc = proc;
    let buf = "";
    proc.stdout.on("data", (chunk) => {
      buf += chunk.toString();
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const line of lines) this.onLine(line.trim());
    });
    proc.on("exit", () => {
      if (this.proc === proc) {
        this.proc = null;
        if (this.tap === "off") this.tap = "stopped";
      }
    });
    this.refreshName();
  }

  stop() {
    if (this.proc) this.proc.kill();
    this.proc = null;
  }

  onLine(line) {
    if (line === "tap ok") this.tap = "ok";
    else if (line === "tap denied") this.tap = "denied";
    else if (line) this.source = line;
  }

  status() {
    return { tap: this.tap, source: this.source, fixKey: "Control+Alt+L", switchKey: "Control+Space" };
  }

  flip(text) {
    return flip(text);
  }

  refreshName() {
    let bin;
    try {
      bin = this.binary();
    } catch (_error) {
      return;
    }
    execFile(bin, ["list"], { timeout: 3000 }, (error, stdout) => {
      if (error) return;
      const row = String(stdout).split("\n").find((line) => line.startsWith("current\t"));
      if (row) this.source = row.slice("current\t".length).trim();
    });
  }

  switchNow() {
    return new Promise((resolve) => {
      let bin;
      try {
        bin = this.binary();
      } catch (error) {
        resolve({ ok: false, reason: String(error.message || error).split("\n").pop() });
        return;
      }
      execFile(bin, ["once"], { timeout: 3000 }, (error, stdout) => {
        const name = String(stdout || "").trim().split("\n").pop();
        if (name) this.source = name;
        resolve(error ? { ok: false, reason: String(error.message || error).split("\n").pop() } : { ok: true, source: this.source });
      });
    });
  }

  keys(letter) {
    return new Promise((resolve) => {
      execFile(
        "/usr/bin/osascript",
        ["-e", `tell application "System Events" to keystroke "${letter}" using command down`],
        { timeout: 2000 },
        () => resolve()
      );
    });
  }

  async pasted() {
    const clip = electron().clipboard;
    const mark = `\u0000layout${Date.now()}`;
    const prev = clip.readText();
    clip.writeText(mark);
    await this.keys("c");
    const started = Date.now();
    let text = null;
    while (Date.now() - started < 400) {
      const now = clip.readText();
      if (now !== mark) {
        text = now;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return { text, prev, mark };
  }

  async fixSelection() {
    const clip = electron().clipboard;
    const { text, prev, mark } = await this.pasted();
    if (text == null) {
      clip.writeText(prev);
      return { ok: false, reason: "nothing selected" };
    }
    const next = flip(text);
    clip.writeText(next);
    await this.keys("v");
    setTimeout(() => {
      if (clip.readText() === next) clip.writeText(prev === mark ? "" : prev);
    }, 500);
    return { ok: true, text: next };
  }
}

module.exports = { Layout, flip };
