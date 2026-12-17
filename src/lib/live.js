const { BrowserWindow, clipboard, screen } = require("electron");
const { spawn } = require("child_process");
const os = require("os");
const path = require("path");

// ⌃⌘5: a live transcript of the running recording in a panel at the top of the screen. The text
// can be scrolled, selected and copied while the meeting goes on. ~/.koveh-drop/live.py does the
// recognition: last N seconds first, then new speech, then the start of the meeting.
const DROP_HOME = path.join(os.homedir(), ".koveh-drop");
const ASR_PYTHON = path.join(DROP_HOME, "asr", "bin", "python");
const LIVE = path.join(DROP_HOME, "live.py");
const SIZE = { width: 640, height: 300 };

class LiveSession {
  constructor({ capture, hud, prefs, savePrefs, outRoot, preload }) {
    this.capture = capture;
    this.hud = hud;
    this.prefs = prefs;
    this.savePrefs = savePrefs;
    this.file = path.join(outRoot, "live.html");
    this.preload = preload;
    this.win = null;
    this.proc = null;
    // Transcript of one recording, kept across closing and reopening the panel.
    this.rec = null;
    this.segments = new Map(); // k -> { k, start, text, final }
    this.backfill = null;
    this.ended = false;
    capture.events.on("lane", (rec, lane) => {
      if (rec === this.rec) this.send({ lane: lane.name, pcm: lane.pcm, start: lane.start });
    });
    capture.events.on("paused", (rec) => {
      if (rec === this.rec) this.push({ type: "status", ...this.statusInfo() });
    });
    capture.events.on("stopped", (rec) => {
      if (rec !== this.rec) return;
      this.ended = true;
      this.send({ final: true });
      this.push({ type: "status", ...this.statusInfo() });
    });
  }

  toggle() {
    if (this.win) this.close();
    else this.open();
  }

  open() {
    if (!this.capture.recording && !this.capture.saving) this.capture.startRecording();
    const rec = this.capture.recording;
    if (rec && rec !== this.rec) {
      this.rec = rec;
      this.segments = new Map();
      this.backfill = null;
      this.ended = false;
    }
    this.capture.livePanel = true;
    this.hud.hide("rec", 0);
    this.createWindow();
    if (rec && !this.proc) this.startProcess(rec);
  }

  close() {
    if (this.proc) this.send({ stop: true });
    this.proc = null;
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
    this.capture.livePanel = false;
    this.hud.setAnchor(null);
    this.capture.showRecPill();
  }

  createWindow() {
    if (this.win) return;
    const saved = this.prefs().livePanelBounds;
    const { bounds, workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    // Reuse the last position only if it is still on a connected screen.
    const onScreen = (r) => {
      const area = screen.getDisplayMatching(r).workArea;
      return r.x >= area.x && r.y >= area.y && r.x < area.x + area.width && r.y < area.y + area.height;
    };
    const rect = saved && onScreen(saved)
      ? saved
      : { ...SIZE, x: Math.round(bounds.x + (bounds.width - SIZE.width) / 2), y: workArea.y + 6 };
    this.win = new BrowserWindow({
      ...rect,
      minWidth: 380,
      minHeight: 150,
      frame: false,
      transparent: true,
      backgroundColor: "#00000000",
      vibrancy: "hud",
      visualEffectState: "active",
      roundedCorners: true,
      hasShadow: true,
      resizable: true,
      fullscreenable: false,
      skipTaskbar: true,
      show: false,
      // A panel can take keyboard focus for selecting and copying without pulling Desk to the
      // front, so the meeting app stays active.
      type: "panel",
      webPreferences: { contextIsolation: true, sandbox: true, preload: this.preload, spellcheck: false },
    });
    this.win.setAlwaysOnTop(true, "floating");
    this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    const remember = () => {
      if (!this.win) return;
      const b = this.win.getBounds();
      this.hud.setAnchor(b);
      this.savePrefs({ livePanelBounds: b });
    };
    this.win.on("moved", remember);
    this.win.on("resized", remember);
    this.win.on("closed", () => {
      if (this.win) this.close();
    });
    this.win.loadFile(this.file).then(() => {
      if (!this.win) return;
      this.win.showInactive();
      this.hud.setAnchor(this.win.getBounds());
      this.push({ type: "reset", segments: [...this.segments.values()] });
      this.push({ type: "status", ...this.statusInfo() });
    });
  }

  startProcess(rec) {
    const engine = this.prefs().recordEngine || "parakeet";
    const first = String(this.prefs().liveFirstSeconds || 30);
    const proc = spawn(ASR_PYTHON, [LIVE, engine, first], { stdio: ["pipe", "pipe", "pipe"] });
    this.proc = proc;
    this.completed = false;
    this.ready = false;
    let partial = "";
    proc.stdout.on("data", (chunk) => {
      const lines = (partial + chunk.toString()).split("\n");
      partial = lines.pop();
      for (const line of lines) {
        try {
          this.onEvent(JSON.parse(line));
        } catch (_error) {
          // not one of ours
        }
      }
    });
    proc.stderr.on("data", () => {});
    // Without the speech runtime spawn fails with ENOENT; unhandled, that would crash Desk.
    proc.on("error", (error) => {
      if (this.proc === proc) this.proc = null;
      this.push({ type: "segment", k: 0, start: 0, final: false, text: error.code === "ENOENT" ? "Parakeet is not installed. Open Desk → Record → Install." : error.message });
    });
    proc.on("exit", () => {
      if (this.proc === proc) this.proc = null;
    });
    proc.stdin.on("error", () => {});
    const finals = [...this.segments.values()].filter((s) => s.final).map((s) => s.k);
    if (finals.length) this.send({ done: finals });
    Object.values(rec.lanes).forEach((lane) => this.send({ lane: lane.name, pcm: lane.pcm, start: lane.start }));
    if (this.ended) this.send({ final: true });
  }

  send(msg) {
    if (this.proc && this.proc.stdin.writable) this.proc.stdin.write(`${JSON.stringify(msg)}\n`);
  }

  push(event) {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send("live:event", event);
  }

  statusInfo() {
    const c = this.rec ? this.capture.recClock(this.rec) : { startedAt: null, paused: false, elapsed: 0 };
    return {
      engine: this.prefs().recordEngine || "parakeet",
      startedAt: c.startedAt,
      paused: c.paused,
      elapsed: c.elapsed,
      recording: Boolean(this.rec && this.capture.recording === this.rec),
      backfill: this.backfill,
      ready: Boolean(this.ready),
    };
  }

  /**
   * The live transcript of `rec` as the final one, if it covers the whole recording: then the
   * full transcription (a second model in memory) is not needed. Waits for live.py to finish
   * the tail after the recording stops.
   */
  async finalText(rec) {
    // live.py may already have finished the tail and exited: what counts is that it completed.
    if (rec !== this.rec || (!this.proc && !this.completed)) return null;
    if (!this.completed) {
      await new Promise((resolve) => {
        this.onComplete = resolve;
        setTimeout(resolve, 20000);
      });
    }
    const segs = [...this.segments.values()].filter((s) => s.final).sort((a, b) => a.k - b.k);
    const covered = segs.length && segs.every((s, i) => s.k === i);
    return covered ? segs.map((s) => s.text).filter(Boolean).join(" ") : null;
  }

  onEvent(event) {
    if (event.type === "complete") {
      this.completed = true;
      if (this.onComplete) this.onComplete();
      return;
    }
    if (event.type === "ready") {
      this.ready = true;
      this.push({ type: "status", ...this.statusInfo() });
      return;
    }
    if (event.type === "progress") {
      this.backfill = { done: event.done, total: event.total };
      this.push({ type: "status", ...this.statusInfo() });
      return;
    }
    if (event.type !== "segment") return;
    const prev = this.segments.get(event.k);
    if (prev && prev.final && !event.final) return;
    const seg = { k: event.k, start: event.start, text: event.text, final: event.final };
    this.segments.set(event.k, seg);
    this.push({ type: "segment", ...seg });
  }

  text() {
    return [...this.segments.values()]
      .sort((a, b) => a.k - b.k)
      .map((s) => s.text)
      .filter(Boolean)
      .join("\n");
  }

  command(cmd, arg) {
    if (cmd === "close") this.close();
    if (cmd === "stop") this.capture.stopRecording();
    if (cmd === "pause") this.capture.togglePause();
    if (cmd === "copy-all") clipboard.writeText(this.text());
    if (cmd === "copy") clipboard.writeText(String(arg || ""));
    return true;
  }
}

module.exports = { LiveSession };
