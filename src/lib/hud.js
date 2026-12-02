const { BrowserWindow, clipboard, screen } = require("electron");
const EventEmitter = require("events");
const fs = require("fs");
const path = require("path");

const WIDTH = 460;
const HEIGHT = 150; // room for three stacked pills
const DONE_MS = 2200;
const ERROR_MS = 4500;

// Watches the Koveh Drop queue (written by the Python worker) and turns row changes into
// events: queued, done, failed. Polls the db file's mtime, so it costs a stat per tick.
class DropWatcher extends EventEmitter {
  constructor(drop, dbPath) {
    super();
    this.drop = drop;
    this.dbPath = dbPath;
    this.mtime = 0;
    this.seen = new Map();
    this.busy = false;
    this.first = true;
  }

  start() {
    this.timer = setInterval(() => this.tick(), 400);
    this.tick();
  }

  stop() {
    clearInterval(this.timer);
  }

  async tick() {
    if (this.busy) return;
    let mtime = 0;
    try {
      mtime = fs.statSync(this.dbPath).mtimeMs;
    } catch (_error) {
      return;
    }
    if (mtime === this.mtime) return;
    this.busy = true;
    try {
      this.mtime = mtime;
      const since = Date.now() / 1000 - 3600;
      const rows = await this.drop.query(
        "SELECT id, path, status, attempts, relative_path AS rel, url, created_at AS createdAt FROM queue " +
          `WHERE status = 'pending' OR updated_at > ${since}`
      );
      for (const row of rows) {
        const key = `${row.status}|${row.attempts}|${row.rel ? 1 : 0}`;
        const prev = this.seen.get(row.id);
        this.seen.set(row.id, key);
        const name = path.basename(row.path || "");
        if (this.first) {
          // Desk was just launched by the Quick Action: those rows are the ones to show. Small
          // files can finish before Desk is up, so replay them from queued to their outcome.
          if (Date.now() / 1000 - row.createdAt < 30) {
            this.emit("queued", { id: row.id, name });
            if (row.status === "done") this.emit("done", { id: row.id, name, url: row.url });
            if (row.status === "failed") this.emit("failed", { id: row.id, name });
          }
          continue;
        }
        if (prev === key) continue;
        if (!prev && row.status === "pending") this.emit("queued", { id: row.id, name });
        else if (row.status === "done") this.emit("done", { id: row.id, name, url: row.url });
        else if (row.status === "failed") this.emit("failed", { id: row.id, name });
        else if (prev && row.attempts > Number(prev.split("|")[1])) this.emit("retry", { id: row.id, name });
      }
      this.first = false;
    } finally {
      this.busy = false;
    }
  }
}

// The pill stack at the top of the screen. Each lane ("rec", "drop", "asr") is one pill, so a
// recording, an upload and a transcription can show at once. The window exists only while a
// pill is visible, so it never keeps the app's "all windows closed" behaviour from firing.
class HudWindow {
  constructor(outRoot, prefs) {
    this.file = path.join(outRoot, "hud.html");
    this.prefs = prefs;
    this.win = null;
    this.ready = null;
    this.visible = new Set();
    this.timers = new Map();
    this.destroyTimer = null;
    this.anchor = null;
  }

  // While the live transcript panel is open, the pills sit right under it instead of the menu bar.
  position() {
    if (this.anchor) {
      return { x: Math.round(this.anchor.x + (this.anchor.width - WIDTH) / 2), y: this.anchor.y + this.anchor.height + 6 };
    }
    const { bounds, workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    return { x: Math.round(bounds.x + (bounds.width - WIDTH) / 2), y: workArea.y + 6 };
  }

  setAnchor(rect) {
    this.anchor = rect;
    if (this.win && !this.win.isDestroyed()) {
      const { x, y } = this.position();
      this.win.setPosition(x, y);
    }
  }

  ensureWindow() {
    if (this.win && !this.win.isDestroyed()) return this.ready;
    const { x, y } = this.position();
    this.win = new BrowserWindow({
      x,
      y,
      width: WIDTH,
      height: HEIGHT,
      frame: false,
      transparent: true,
      backgroundColor: "#00000000",
      hasShadow: false,
      resizable: false,
      movable: false,
      focusable: false,
      skipTaskbar: true,
      fullscreenable: false,
      show: false,
      type: "panel",
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        autoplayPolicy: "no-user-gesture-required",
        backgroundThrottling: false,
        spellcheck: false,
      },
    });
    this.win.setAlwaysOnTop(true, "status");
    this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    this.win.setIgnoreMouseEvents(true);
    this.win.on("closed", () => {
      this.win = null;
      this.ready = null;
      this.visible.clear();
    });
    this.ready = this.win.loadFile(this.file).then(() => {
      if (this.win) this.win.showInactive();
    });
    return this.ready;
  }

  run(state) {
    if (!this.win) return;
    this.win.webContents.executeJavaScript(`window.hud && window.hud(${JSON.stringify(state)})`).catch(() => {});
  }

  async show(lane, state) {
    clearTimeout(this.timers.get(lane));
    clearTimeout(this.destroyTimer);
    this.visible.add(lane);
    await this.ensureWindow();
    this.run({ ...state, lane, sounds: this.prefs().dropSounds !== false });
  }

  hide(lane, ms) {
    clearTimeout(this.timers.get(lane));
    this.timers.set(
      lane,
      setTimeout(() => {
        this.visible.delete(lane);
        this.run({ lane, mode: "hidden" });
        if (this.visible.size) return;
        this.destroyTimer = setTimeout(() => this.win && !this.visible.size && this.win.destroy(), 360);
      }, ms)
    );
  }
}

// Upload lane: follows the Koveh Drop queue.
class DropHud {
  constructor(hud, prefs) {
    this.hud = hud;
    this.prefs = prefs;
    this.active = new Map();
    this.urls = [];
    this.batch = 0;
    this.startedAt = 0;
    // Files whose link must not take the clipboard (a recording copies its transcript instead).
    this.keepClipboard = new Set();
  }

  send(state) {
    return this.hud.show("drop", state);
  }

  hideLater(ms) {
    this.hud.hide("drop", ms);
  }

  label() {
    const names = [...this.active.values()];
    const done = this.batch - names.length;
    if (this.batch === 1) return { label: `Отправляю ${names[0]}`, detail: "" };
    return { label: `Отправляю ${this.batch} файла${this.batch > 4 ? "в" : ""}`, detail: `${done}/${this.batch}` };
  }

  queued({ id, name }) {
    const fresh = this.active.size === 0;
    if (fresh) {
      this.batch = 0;
      this.urls = [];
      this.startedAt = Date.now();
    }
    this.active.set(id, name);
    this.batch += 1;
    if (this.prefs().dropHud === false) return;
    this.send({ mode: "busy", ...this.label(), startedAt: this.startedAt, sound: fresh ? "loading" : null });
  }

  done({ id, name, url }) {
    if (!this.active.has(id)) return;
    this.active.delete(id);
    if (url && !this.keepClipboard.delete(name)) this.urls.push(url);
    if (this.active.size && this.prefs().dropHud !== false) {
      this.send({ mode: "busy", ...this.label(), startedAt: this.startedAt, sound: null });
      return;
    }
    if (this.active.size) return;
    const prefs = this.prefs();
    // One link per line, in the order they finished, ready to paste.
    const copied = prefs.dropCopyLink !== false && this.urls.length > 0;
    if (copied) clipboard.writeText(this.urls.join("\n"));
    if (prefs.dropHud === false) return;
    if (prefs.dropHudDone === false) {
      this.hideLater(0);
      return;
    }
    const sent = this.batch === 1 ? "Отправлено" : `Отправлено ${this.batch} файла${this.batch > 4 ? "в" : ""}`;
    const label = copied ? `${sent} · ${this.urls.length > 1 ? "ссылки скопированы" : "ссылка скопирована"}` : sent;
    this.send({ mode: "done", label, detail: this.batch === 1 ? name : "", sound: prefs.dropDoneSound ? "success" : null });
    this.hideLater(DONE_MS);
  }

  failed({ id, name }) {
    this.active.delete(id);
    if (this.prefs().dropHud === false) return;
    this.send({ mode: "error", label: "Не удалось отправить", detail: name, sound: "error" });
    this.hideLater(ERROR_MS);
  }

  // The worker hit a network/server error and backs off for a few minutes: stop spinning.
  retry({ id, name }) {
    if (!this.active.has(id)) return;
    this.active.clear();
    if (this.prefs().dropHud === false) return;
    this.send({ mode: "error", label: "Нет связи, повторю позже", detail: name, sound: "warning" });
    this.hideLater(ERROR_MS);
  }
}

module.exports = { DropWatcher, DropHud, HudWindow, DONE_MS, ERROR_MS };
