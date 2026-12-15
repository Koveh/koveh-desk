const { execFileSync, spawn } = require("child_process");
const { app, BrowserWindow, screen, systemPreferences } = require("electron");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { gazeEngineById } = require("./gaze-catalog");

// One long-lived JXA process posts CoreGraphics mouse events read from stdin.
// Spawning osascript per event costs ~50 ms; this costs ~1 ms per line.
// Lines: "m x y" move, "l x y n" left click (n = click count, 2 = double click),
// "r x y" right click, "d x y" / "g x y" / "u x y" drag down / dragged / up, "s dy dx" scroll,
// "k code flags mod1,mod2" key press with modifiers held (for gesture shortcuts like ⌘[ or ⌃↑),
// "f" a press of the 🌐 / fn key (flagsChanged, key code 63): starts macOS dictation when
// System Settings → Keyboard → "Press 🌐 key to" is "Start Dictation".
const MOUSE_JXA = `
ObjC.import('CoreGraphics');
ObjC.import('Foundation');
function post(type, x, y, btn, count) {
  const e = $.CGEventCreateMouseEvent(null, type, $.CGPointMake(x, y), btn);
  if (count) $.CGEventSetIntegerValueField(e, 1, count);
  $.CGEventPost($.kCGHIDEventTap, e);
}
function key(code, flags, down) {
  const e = $.CGEventCreateKeyboardEvent(null, code, down);
  $.CGEventSetFlags(e, flags);
  $.CGEventPost($.kCGHIDEventTap, e);
}
function run() {
  const input = $.NSFileHandle.fileHandleWithStandardInput;
  let buf = '';
  for (;;) {
    const data = input.availableData;
    if (!data || Number(data.length) === 0) return;
    buf += $.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js;
    let i = buf.indexOf('\\n');
    while (i >= 0) {
      const parts = buf.slice(0, i).trim().split(' ');
      buf = buf.slice(i + 1);
      i = buf.indexOf('\\n');
      const x = Number(parts[1]);
      const y = Number(parts[2]);
      const n = Math.max(1, Number(parts[3]) || 1);
      if (parts[0] === 'm') post(5, x, y, 0);
      else if (parts[0] === 'l') { post(1, x, y, 0, n); post(2, x, y, 0, n); }
      else if (parts[0] === 'r') { post(3, x, y, 1); post(4, x, y, 1); }
      else if (parts[0] === 'd') post(1, x, y, 0, 1);
      else if (parts[0] === 'g') post(6, x, y, 0, 1);
      else if (parts[0] === 'u') post(2, x, y, 0, 1);
      else if (parts[0] === 'k') {
        const flags = Number(parts[2]) || 0;
        const mods = (parts[3] || '').split(',').filter(Boolean).map(Number);
        mods.forEach((m) => key(m, flags, true));
        key(x, flags, true);
        key(x, flags, false);
        mods.slice().reverse().forEach((m) => key(m, 0, false));
      }
      else if (parts[0] === 'f') {
        [[true, 0x800000], [false, 0]].forEach(([down, flags]) => {
          const e = $.CGEventCreateKeyboardEvent(null, 63, down);
          $.CGEventSetType(e, 12);
          $.CGEventSetFlags(e, flags);
          $.CGEventPost($.kCGHIDEventTap, e);
        });
      }
      else if (parts[0] === 's') $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateScrollWheelEvent2(null, 0, 2, Math.round(x), Math.round(y || 0), 0));
    }
  }
}
`;

class MouseHelper {
  constructor() {
    this.proc = null;
  }

  send(line) {
    if (process.platform !== "darwin") return false;
    if (!this.proc || this.proc.exitCode != null || this.proc.killed) {
      this.proc = spawn("/usr/bin/osascript", ["-l", "JavaScript", "-e", MOUSE_JXA], {
        stdio: ["pipe", "ignore", "ignore"],
      });
      this.proc.on("error", () => {
        this.proc = null;
      });
      this.proc.stdin.on("error", () => {});
    }
    this.proc.stdin.write(`${line}\n`);
    return true;
  }

  stop() {
    if (this.proc && this.proc.exitCode == null) {
      this.proc.stdin.end();
      this.proc.kill();
    }
    this.proc = null;
  }
}

// Real mouse / trackpad clicks are free training labels: you look where you click.
// A tiny Swift NSEvent monitor, compiled once into userData/bin.
class ClickWatcher {
  constructor(onClick) {
    this.onClick = onClick;
    this.proc = null;
  }

  binary() {
    const src = path.join(__dirname, "..", "gaze", "native", "click-watch.swift");
    const pre = require("./native").prebuilt("click-watch");
    if (pre) return pre;
    const bin = path.join(app.getPath("userData"), "bin", "click-watch");
    if (fs.existsSync(bin) && fs.statSync(bin).mtimeMs >= fs.statSync(src).mtimeMs) return bin;
    fs.mkdirSync(path.dirname(bin), { recursive: true });
    execFileSync("/usr/bin/swiftc", ["-O", src, "-o", bin], { timeout: 120000 });
    return bin;
  }

  start() {
    if (process.platform !== "darwin" || this.proc) return;
    try {
      this.proc = spawn(this.binary(), [], { stdio: ["pipe", "pipe", "ignore"] });
    } catch (_error) {
      this.proc = null; // ponytail: no swiftc → no click learning, training still works
      return;
    }
    let buf = "";
    this.proc.stdout.on("data", (chunk) => {
      buf += chunk;
      const lines = buf.split("\n");
      buf = lines.pop();
      lines.forEach((line) => {
        const parts = line.trim().split(" ");
        const [cmd, x, y] = parts;
        if (cmd === "d") this.onClick({ x: Number(x), y: Number(y) });
        // The last field is the query id: a late answer to a timed-out query must not
        // move the next click to the old spot.
        if (cmd === "a" && this.pending && Number(parts[parts.length - 1]) === this.pendingId) {
          this.pending(x === "-" ? null : { x: Number(x), y: Number(y) });
          this.pending = null;
        }
      });
    });
    this.proc.on("exit", () => {
      this.proc = null;
    });
  }

  // Nearest clickable UI element (Accessibility) within r points, or null. 80 ms budget.
  snap(x, y, r) {
    if (!this.proc || this.pending) return Promise.resolve(null);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending = null;
        resolve(null);
      }, 80);
      this.pending = (hit) => {
        clearTimeout(timer);
        resolve(hit);
      };
      this.pendingId = (this.pendingId || 0) + 1;
      this.proc.stdin.write(`q ${x} ${y} ${r} ${this.pendingId}\n`);
    });
  }

  stop() {
    if (this.proc) this.proc.kill();
    this.proc = null;
    this.pending = null;
  }
}

// Gesture shortcuts the overlay may ask for. Key codes are macOS virtual key codes.
const CMD = { code: 55, flag: 0x100000 };
const CTRL = { code: 59, flag: 0x40000 };
const ARROW = 0x800000 | 0x200000; // arrow keys carry the numeric-pad and fn flags
const KEYS = {
  back: { code: 33, mods: [CMD] }, // ⌘[
  forward: { code: 30, mods: [CMD] }, // ⌘]
  mission: { code: 126, mods: [CTRL], extra: ARROW }, // ⌃↑ Mission Control
  windows: { code: 125, mods: [CTRL], extra: ARROW }, // ⌃↓ App windows
  switcher: { code: 48, mods: [CMD] }, // ⌘Tab: back to the previous app
  spotlight: { code: 49, mods: [CMD] }, // ⌘Space
};

const IDLE = {
  accuracy: null,
  cursor: true,
  distanceCm: null,
  engine: "tfmesh",
  error: "",
  face: false,
  gesture: "",
  hand: false,
  kind: "",
  mode: "",
  ms: 0,
  paused: false,
  pointer: "",
  running: false,
  samples: 0,
  trained: false,
  x: 0,
  y: 0,
};

// Overlay behaviour the user can toggle while it runs (Gaze pane → Control).
const DEFAULT_OPTIONS = {
  dwell: false,
  ghost: false,
  hands: true,
  learn: true,
  more: true,
  actions: {},
  aim: "palm",
  lead: "right",
  pointer: "eyes",
  preview: true,
  scroll: "grab",
  sound: true,
  wink: true,
};

class GazeOverlay {
  constructor() {
    this.cursorOn = true;
    this.dragging = false;
    this.lastClick = null;
    this.options = { ...DEFAULT_OPTIONS };
    this.engine = "tfmesh";
    this.handsOffUntil = 0;
    this.last = { ...IDLE };
    this.lastMove = null;
    this.sent = []; // recent cursor positions we posted, to tell our moves from the user's
    this.seenCur = null;
    this.mouse = new MouseHelper();
    this.ownClickAt = 0;
    this.clicks = new ClickWatcher((p) => this.realClick(p));
    this.paused = false;
    this.win = null;
  }

  attach(win) {
    win.on("closed", () => {
      if (this.win === win) this.win = null;
    });
  }

  ingest(payload) {
    if (!payload) return;
    const keep = (key) => (payload[key] !== undefined ? payload[key] : this.last[key]);
    this.last = {
      ...this.last,
      accuracy: keep("accuracy"),
      distanceCm: payload.distanceCm != null ? Number(payload.distanceCm) : this.last.distanceCm,
      engine: payload.engine || this.engine,
      error: payload.error || "",
      face: Boolean(payload.face),
      fps: payload.fps != null ? Number(payload.fps) : this.last.fps,
      gesture: keep("gesture") || "",
      hand: Boolean(keep("hand")),
      kind: payload.kind || this.last.kind,
      mode: keep("mode") || "",
      ms: Number(payload.ms) || 0,
      samples: keep("samples") || 0,
      trained: Boolean(keep("trained")),
      x: Number(payload.x) || 0,
      y: Number(payload.y) || 0,
    };
  }

  cacheRoot() {
    const dest = path.join(app.getPath("userData"), "mp-cache");
    const src = path.join(__dirname, "..", "gaze", "vendor");
    if (!fs.existsSync(src)) return src;
    this.syncDir(src, dest);
    return dest;
  }

  samplesPath() {
    return path.join(app.getPath("userData"), "gaze", "samples.json");
  }

  loadSamples() {
    try {
      const rows = JSON.parse(fs.readFileSync(this.samplesPath(), "utf8"));
      return Array.isArray(rows) ? rows : [];
    } catch (_error) {
      return [];
    }
  }

  saveSamples(rows) {
    if (!Array.isArray(rows)) return;
    const file = this.samplesPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(rows.slice(-GazeOverlay.MAX_SAMPLES)));
    fs.renameSync(tmp, file);
    this.last.samples = Math.min(rows.length, GazeOverlay.MAX_SAMPLES);
  }

  resetSamples() {
    try {
      fs.rmSync(this.samplesPath(), { force: true });
    } catch (_error) {
      // nothing saved yet
    }
    this.last.samples = 0;
    this.last.accuracy = null;
    this.command({ type: "reset" });
    return this.status();
  }

  command(cmd) {
    if (!this.win || this.win.isDestroyed()) return false;
    if (cmd.type === "recenter") {
      const p = screen.getCursorScreenPoint();
      const box = this.bounds();
      cmd.x = (p.x - box.x) / box.width;
      cmd.y = (p.y - box.y) / box.height;
    }
    this.win.webContents.send("gaze:command", cmd);
    return true;
  }

  requestCalibrate() {
    return this.command({ type: "calibrate" });
  }

  setClickThrough(on) {
    if (!this.win || this.win.isDestroyed()) return;
    this.win.setFocusable(!on);
    this.win.setIgnoreMouseEvents(on, { forward: true });
    if (!on) this.win.focus();
  }

  setCursor(on) {
    this.cursorOn = Boolean(on);
    // Fresh start: whatever the trackpad did before the switch was flipped doesn't count.
    this.handsOffUntil = 0;
    this.sent = [];
    this.seenCur = null;
    this.last.cursor = this.cursorOn;
    this.command({ type: "cursor", on: this.cursorOn });
    return this.status();
  }

  setOptions(patch) {
    this.options = { ...this.options, ...(patch || {}) };
    this.command({ type: "options", options: this.options });
    return this.status();
  }

  togglePause() {
    this.paused = !this.paused;
    if (this.paused) this.drag("up");
    this.command({ type: "pause", on: this.paused });
    return this.status();
  }

  syncDir(from, to) {
    fs.mkdirSync(to, { recursive: true });
    fs.readdirSync(from).forEach((name) => {
      const a = path.join(from, name);
      const b = path.join(to, name);
      if (fs.statSync(a).isDirectory()) this.syncDir(a, b);
      else if (!fs.existsSync(b) || fs.statSync(b).size !== fs.statSync(a).size) {
        fs.copyFileSync(a, b);
      }
    });
  }

  bounds() {
    const displays = screen.getAllDisplays();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    displays.forEach((display) => {
      const b = display.bounds;
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
    });
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }

  toScreen(point) {
    const nx = Math.min(1, Math.max(0, Number(point && point.x)));
    const ny = Math.min(1, Math.max(0, Number(point && point.y)));
    const box = this.bounds();
    return {
      x: Math.round(box.x + (Number.isFinite(nx) ? nx : 0.5) * box.width),
      y: Math.round(box.y + (Number.isFinite(ny) ? ny : 0.5) * box.height),
    };
  }

  trustAccessibility() {
    if (process.platform === "darwin" && !this.asked) {
      this.asked = true;
      systemPreferences.isTrustedAccessibilityClient(true);
    }
  }

  // Snaps to the nearest button / link / field within 45 pt, so gaze error doesn't miss.
  async clickAt(point) {
    const right = point && point.button === "right";
    let { x, y } = this.toScreen(point);
    this.trustAccessibility();
    const hit = await this.clicks.snap(x, y, 45);
    if (hit) {
      x = hit.x;
      y = hit.y;
    }
    // A second left click within macOS's double-click window, on the same spot, is a double click.
    const now = Date.now();
    const prev = this.lastClick;
    const count = !right && prev && now - prev.at < 500 && Math.hypot(prev.x - x, prev.y - y) < 12 ? prev.count + 1 : 1;
    this.lastClick = right ? null : { at: now, count, x, y };
    this.ownClickAt = now;
    this.mouse.send(right ? `r ${x} ${y}` : `l ${x} ${y} ${count}`);
    this.lastMove = { at: now, x, y };
    this.sent.push({ at: now, x, y });
    const box = this.bounds();
    return {
      button: right ? "right" : "left",
      count,
      nx: (x - box.x) / box.width,
      ny: (y - box.y) / box.height,
      ok: true,
      snapped: Boolean(hit),
      x,
      y,
    };
  }

  // Pinch-and-hold drag: "down" presses the left button at the point, "move" drags, "up" releases.
  drag(phase, point) {
    if (phase === "up") {
      if (!this.dragging) return { dragging: false };
      const cur = this.lastMove || screen.getCursorScreenPoint();
      this.mouse.send(`u ${cur.x} ${cur.y}`);
      this.dragging = false;
      this.ownClickAt = Date.now();
      return { dragging: false };
    }
    const { x, y } = this.toScreen(point);
    this.trustAccessibility();
    if (phase === "down") {
      if (this.dragging) this.mouse.send(`u ${x} ${y}`);
      this.mouse.send(`m ${x} ${y}`);
      this.mouse.send(`d ${x} ${y}`);
      this.dragging = true;
      this.ownClickAt = Date.now();
    } else if (this.dragging) {
      this.mouse.send(`g ${x} ${y}`);
    }
    this.lastMove = { at: Date.now(), x, y };
    return { dragging: this.dragging };
  }

  // Moves the real cursor unless the user just touched the trackpad / mouse: if the cursor moved
  // since we last looked and it is not on any spot we sent in the last 0.5 s, hands win for HANDS_OFF_MS.
  // (Comparing only against the last move misfired: osascript lags a frame or two behind, the
  // cursor is still on an older spot, and eyes kept losing the pointer for no reason.)
  moveTo(point) {
    if (this.dragging) return this.drag("move", point);
    const now = Date.now();
    // force: the overlay parks the cursor under the dot before scrolling, even with "eyes move pointer" off.
    if (point && point.force) {
      const { x, y } = this.toScreen(point);
      this.post(x, y, now);
      this.handsOffUntil = 0;
      return { moved: true };
    }
    if (!this.cursorOn || this.paused) return { moved: false };
    const cur = screen.getCursorScreenPoint();
    if (this.userMoved(cur, now)) this.handsOffUntil = now + GazeOverlay.HANDS_OFF_MS;
    if (now < this.handsOffUntil) {
      this.sent = [];
      this.seenCur = cur;
      return { hands: true, moved: false };
    }
    const { x, y } = this.toScreen(point);
    this.trustAccessibility();
    this.post(x, y, now);
    return { moved: true };
  }

  post(x, y, now) {
    this.mouse.send(`m ${x} ${y}`);
    this.lastMove = { at: now, x, y };
    this.sent.push({ at: now, x, y });
    while (this.sent.length && now - this.sent[0].at > 500) this.sent.shift();
  }

  userMoved(cur, now) {
    const seen = this.seenCur;
    this.seenCur = cur;
    if (!seen || !this.sent.length) return false;
    // Not moved since we last looked: whatever the OS did with our moves (clamping at a screen
    // edge, a dead corner between displays), the user did not touch anything.
    if (Math.hypot(cur.x - seen.x, cur.y - seen.y) < 2) return false;
    const ours = this.sent.some((p) => now - p.at < 500 && Math.hypot(cur.x - p.x, cur.y - p.y) <= 6);
    return !ours;
  }

  // Why the real pointer is or isn't following the eyes, for the Gaze pane.
  pointerState() {
    if (!this.win || this.win.isDestroyed()) return "";
    if (!this.cursorOn) return "off";
    if (this.paused) return "paused";
    if (process.platform === "darwin" && !this.accessOk()) return "no-access";
    if (!this.last.trained) return "untrained";
    if (Date.now() < this.handsOffUntil) return "yours";
    return "eyes";
  }

  accessOk() {
    const now = Date.now();
    if (!this.accessAt || now - this.accessAt > 3000) {
      this.accessAt = now;
      this.access = systemPreferences.isTrustedAccessibilityClient(false);
    }
    return this.access;
  }

  openAccessibility() {
    if (process.platform !== "darwin") return false;
    this.asked = false;
    this.trustAccessibility();
    spawn("/usr/bin/open", ["x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"]);
    return true;
  }

  // Keyboard shortcut for a hand gesture (swipe / ring or pinky tap). Only names from KEYS.
  key(name) {
    if (name === "dictation" && !this.paused) {
      this.trustAccessibility();
      this.mouse.send("f");
      return true;
    }
    if (name === "live" && !this.paused) return Boolean(this.onLive && this.onLive());
    const k = KEYS[name];
    if (!k || this.paused) return false;
    this.trustAccessibility();
    const flags = k.mods.reduce((f, m) => f | m.flag, k.extra || 0);
    this.mouse.send(`k ${k.code} ${flags} ${k.mods.map((m) => m.code).join(",")}`);
    return true;
  }

  realClick(p) {
    if (Date.now() - this.ownClickAt < 400) return; // our own pinch / wink click
    // A real mouse / trackpad click: the user has the pointer, eyes wait.
    this.handsOffUntil = Date.now() + GazeOverlay.HANDS_OFF_MS;
    const box = this.bounds();
    this.command({ type: "click-sample", x: (p.x - box.x) / box.width, y: (p.y - box.y) / box.height });
  }

  scroll(dy, dx) {
    const clamp = (v) => Math.max(-400, Math.min(400, Math.round(Number(v) || 0)));
    const y = clamp(dy);
    const x = clamp(dx);
    if (x || y) this.mouse.send(`s ${y} ${x}`);
    return true;
  }

  async askCamera() {
    if (process.platform !== "darwin") return true;
    const status = systemPreferences.getMediaAccessStatus("camera");
    if (status === "granted") return true;
    const ok = await systemPreferences.askForMediaAccess("camera");
    return Boolean(ok);
  }

  async start(engineId, opts) {
    const spec = gazeEngineById(engineId || this.engine);
    if (opts && opts.cursor != null) this.cursorOn = Boolean(opts.cursor);
    if (opts && opts.options) this.options = { ...this.options, ...opts.options };
    const allowed = await this.askCamera();
    if (!allowed) {
      this.last = {
        ...IDLE,
        engine: spec.id,
        error: "Camera denied. System Settings → Privacy & Security → Camera → Koveh Desk.",
        kind: spec.kind,
      };
      return this.status();
    }
    if (this.win && !this.win.isDestroyed() && this.engine === spec.id) {
      this.syncBounds();
      this.win.show();
      this.win.setAlwaysOnTop(true, "screen-saver");
      return this.status();
    }
    if (this.win && !this.win.isDestroyed()) this.stop();
    this.engine = spec.id;
    this.paused = false;
    const box = this.bounds();
    this.win = new BrowserWindow({
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      fullscreenable: false,
      hasShadow: false,
      resizable: false,
      movable: false,
      show: true,
      backgroundColor: "#00000000",
      type: "panel",
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        webSecurity: false,
        backgroundThrottling: false,
        preload: path.join(__dirname, "..", "gaze-preload.js"),
        spellcheck: false,
      },
    });
    this.win.setIgnoreMouseEvents(true, { forward: true });
    this.win.setAlwaysOnTop(true, "screen-saver");
    this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    this.attach(this.win);
    this.win.webContents.on("did-fail-load", (_e, code, desc) => {
      this.last.error = `Overlay failed to load (${code}) ${desc}`;
    });
    const log = path.join(app.getPath("userData"), "gaze", "overlay.log");
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.writeFileSync(log, "");
    this.win.webContents.on("console-message", (_e, level, message) => {
      if (level >= 2 && message) this.last.error = String(message).slice(0, 240);
      if (fs.statSync(log).size < 2e6) fs.appendFileSync(log, `${new Date().toISOString()} ${message}\n`);
    });
    const cache = pathToFileURL(this.cacheRoot()).href;
    const accent =
      process.platform === "darwin" && systemPreferences.getAccentColor
        ? `#${systemPreferences.getAccentColor().slice(0, 6)}`
        : "#0a84ff";
    const query = {
      accent,
      cache,
      cursor: this.cursorOn ? "1" : "0",
      engine: spec.id,
      options: JSON.stringify(this.options),
    };
    this.win.loadFile(path.join(__dirname, "..", "gaze", "overlay.html"), { query });
    this.clicks.start();
    this.last = {
      ...IDLE,
      cursor: this.cursorOn,
      engine: spec.id,
      kind: spec.kind,
      running: true,
      samples: this.loadSamples().length,
      x: 0.5,
      y: 0.5,
    };
    return this.status();
  }

  status() {
    return {
      ...this.last,
      access: process.platform !== "darwin" || this.accessOk(),
      cursor: this.cursorOn,
      dragging: this.dragging,
      options: this.options,
      paused: this.paused,
      pointer: this.pointerState(),
      running: Boolean(this.win && !this.win.isDestroyed()),
    };
  }

  stop() {
    this.drag("up");
    if (this.win && !this.win.isDestroyed()) this.win.close();
    this.win = null;
    this.mouse.stop();
    this.clicks.stop();
    this.last = { ...IDLE, cursor: this.cursorOn, engine: this.engine, samples: this.last.samples };
    return this.status();
  }

  syncBounds() {
    if (!this.win || this.win.isDestroyed()) return;
    this.win.setBounds(this.bounds());
  }
}

GazeOverlay.HANDS_OFF_MS = 1500;
GazeOverlay.MAX_SAMPLES = 12000;

module.exports = { GazeOverlay };
