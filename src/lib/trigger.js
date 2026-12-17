const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Sound triggers: each learned sound (5 takes) runs its own action — live transcript, recording,
// screenshot. One listener on the mic checks every sound at once; ~/.koveh-drop/trigger.py does
// the audio work. Sounds that must never fire (typing, the room) are recorded into "ignore".
const DROP_HOME = path.join(os.homedir(), ".koveh-drop");
const ASR_PYTHON = path.join(DROP_HOME, "asr", "bin", "python");
const SCRIPT = path.join(DROP_HOME, "trigger.py");
const TAKES = 5;
const TAKE_SECONDS = 2.5;
const IGNORE_SECONDS = 6;
const IGNORE_CLIPS = 3;
const MAX_SOUNDS = 4;
const ACTIONS = [
  { id: "live", label: "Live transcript (records too)" },
  { id: "record", label: "Start / stop recording" },
  { id: "screenshot", label: "Screenshot to Drop" },
];

function runJson(args) {
  return new Promise((resolve) => {
    const proc = spawn(ASR_PYTHON, [SCRIPT, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    proc.stdout.on("data", (c) => (out += c));
    proc.stderr.on("data", (c) => (err += c));
    proc.on("error", () => resolve({ ok: false, error: "The speech runtime is not installed." }));
    proc.on("exit", () => {
      const last = out.trim().split("\n").pop();
      try {
        resolve(JSON.parse(last));
      } catch (_error) {
        resolve({ ok: false, error: err.trim().split("\n").pop() || "trigger.py failed" });
      }
    });
  });
}

class SoundTrigger {
  constructor({ dir, prefs, savePrefs, onTrigger }) {
    this.root = dir;
    this.prefs = prefs;
    this.savePrefs = savePrefs;
    this.onTrigger = onTrigger;
    this.proc = null;
    this.busy = null; // { sound, take } or { ignore: n } while recording
    this.last = null;
    this.error = "";
    this.restarts = 0;
    fs.mkdirSync(path.join(this.root, "ignore"), { recursive: true });
    this.migrate();
  }

  // Before multiple sounds, the one sound lived directly in the root folder.
  migrate() {
    const old = fs.readdirSync(this.root).filter((n) => /^take\d\.wav$|^model\.npz$/.test(n));
    if (!old.length) return;
    const dest = path.join(this.root, "s1");
    fs.mkdirSync(dest, { recursive: true });
    old.forEach((n) => fs.renameSync(path.join(this.root, n), path.join(dest, n)));
    this.pendingTrain = ["s1"]; // its model used the old, looser threshold
    // Matching is stricter now (3 of 5 takes, typing ignored): start again from "as trained".
    this.savePrefs({ triggerSensitivity: 1 });
    if (!this.sounds().some((s) => s.id === "s1")) {
      this.saveSounds([...this.sounds(), { id: "s1", name: "Sound 1", action: "live" }]);
    }
  }

  sounds() {
    return this.prefs().triggerSounds || [];
  }

  saveSounds(list) {
    this.savePrefs({ triggerSounds: list });
  }

  dirOf(id) {
    return path.join(this.root, path.basename(id));
  }

  takes(id) {
    return Array.from({ length: TAKES }, (_, i) => fs.existsSync(path.join(this.dirOf(id), `take${i + 1}.wav`)));
  }

  ignoreClips() {
    return Array.from({ length: IGNORE_CLIPS }, (_, i) => fs.existsSync(path.join(this.root, "ignore", `clip${i + 1}.wav`)));
  }

  status() {
    return {
      sounds: this.sounds().map((s) => ({
        ...s,
        takes: this.takes(s.id),
        trained: fs.existsSync(path.join(this.dirOf(s.id), "model.npz")),
      })),
      actions: ACTIONS,
      maxSounds: MAX_SOUNDS,
      ignore: this.ignoreClips(),
      ignoreSeconds: IGNORE_SECONDS,
      busy: this.busy,
      listening: Boolean(this.proc),
      enabled: Boolean(this.prefs().triggerOn),
      ignoreTyping: this.prefs().triggerIgnoreTyping !== false,
      sensitivity: this.prefs().triggerSensitivity || 1,
      last: this.last,
      error: this.error,
      seconds: TAKE_SECONDS,
    };
  }

  anyTrained() {
    return this.sounds().some((s) => fs.existsSync(path.join(this.dirOf(s.id), "model.npz")));
  }

  addSound(name) {
    const list = this.sounds();
    if (list.length >= MAX_SOUNDS) return this.status();
    let n = 1;
    while (list.some((s) => s.id === `s${n}`)) n += 1;
    const used = new Set(list.map((s) => s.action));
    const action = (ACTIONS.find((a) => !used.has(a.id)) || ACTIONS[0]).id;
    this.saveSounds([...list, { id: `s${n}`, name: String(name || `Sound ${n}`).slice(0, 40), action }]);
    return this.status();
  }

  updateSound(id, patch) {
    const allowed = {};
    if (patch.name != null) allowed.name = String(patch.name).slice(0, 40) || "Sound";
    if (patch.action && ACTIONS.some((a) => a.id === patch.action)) allowed.action = patch.action;
    this.saveSounds(this.sounds().map((s) => (s.id === id ? { ...s, ...allowed } : s)));
    return this.status();
  }

  async removeSound(id) {
    await this.pauseFor(async () => {
      fs.rmSync(this.dirOf(id), { recursive: true, force: true });
      this.saveSounds(this.sounds().filter((s) => s.id !== id));
    });
    if (!this.anyTrained()) this.setEnabled(false);
    return this.status();
  }

  // The listener must not hear a take being recorded (it would fire), and it only loads the
  // models at start, so it is stopped around every change and restarted after.
  async pauseFor(fn) {
    const was = Boolean(this.proc);
    this.stop();
    try {
      await fn();
    } finally {
      if (was) this.start();
    }
  }

  async recordTake(id, n) {
    if (this.busy) return this.status();
    await this.pauseFor(async () => {
      this.busy = { sound: id, take: n };
      fs.mkdirSync(this.dirOf(id), { recursive: true });
      const res = await runJson(["record", path.join(this.dirOf(id), `take${n}.wav`), String(TAKE_SECONDS)]);
      this.busy = null;
      this.error = res.ok ? (res.quiet ? `Take ${n} was almost silent — try closer to the mic.` : "") : res.error;
      if (this.takes(id).filter(Boolean).length >= 3) {
        const trained = await runJson(["train", this.dirOf(id)]);
        if (!trained.ok) this.error = trained.error;
      }
    });
    return this.status();
  }

  async recordIgnore(n) {
    if (this.busy) return this.status();
    await this.pauseFor(async () => {
      this.busy = { ignore: n };
      const res = await runJson(["record", path.join(this.root, "ignore", `clip${n}.wav`), String(IGNORE_SECONDS)]);
      this.busy = null;
      this.error = res.ok ? "" : res.error;
    });
    return this.status();
  }

  async clearIgnore() {
    await this.pauseFor(async () => {
      fs.readdirSync(path.join(this.root, "ignore")).forEach((n) => fs.rmSync(path.join(this.root, "ignore", n), { force: true }));
    });
    return this.status();
  }

  setEnabled(on) {
    this.savePrefs({ triggerOn: Boolean(on) });
    if (on) this.start();
    else this.stop();
    return this.status();
  }

  async setOption(patch) {
    const allowed = {};
    if (patch.sensitivity != null) allowed.triggerSensitivity = Math.max(0.3, Math.min(1.6, Number(patch.sensitivity)));
    if (patch.ignoreTyping != null) allowed.triggerIgnoreTyping = Boolean(patch.ignoreTyping);
    this.savePrefs(allowed);
    // The slider sends a value per step: restart the listener once it settles.
    clearTimeout(this.restartTimer);
    this.restartTimer = setTimeout(() => this.pauseFor(async () => {}), 600);
    return this.status();
  }

  // Called at startup and after changes: listens only when switched on and something is trained.
  async start() {
    if (this.pendingTrain) {
      const ids = this.pendingTrain;
      this.pendingTrain = null;
      for (const id of ids) await runJson(["train", this.dirOf(id)]);
    }
    if (this.proc || !this.prefs().triggerOn || !this.anyTrained()) return;
    const args = ["listen", this.root, String(this.prefs().triggerSensitivity || 1), this.prefs().triggerIgnoreTyping === false ? "0" : "1"];
    const proc = spawn(ASR_PYTHON, [SCRIPT, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    this.proc = proc;
    this.error = "";
    let partial = "";
    let err = "";
    proc.stdout.on("data", (chunk) => {
      const lines = (partial + chunk.toString()).split("\n");
      partial = lines.pop();
      for (const line of lines) {
        if (line === "ready") this.restarts = 0;
        if (line.startsWith("{")) {
          try {
            const ev = JSON.parse(line);
            const sound = this.sounds().find((s) => s.id === ev.id);
            this.last = { score: ev.event, threshold: ev.threshold, hit: Boolean(ev.id), name: sound ? sound.name : "", reason: ev.reason, at: Date.now() };
          } catch (_error) {
            // ignore
          }
        }
        const hit = line.match(/^trigger (\S+)/);
        if (hit) {
          const sound = this.sounds().find((s) => s.id === hit[1]);
          if (sound) this.onTrigger(sound.action, sound);
        }
      }
    });
    proc.stderr.on("data", (c) => (err = (err + c).slice(-2000)));
    proc.on("error", () => {
      if (this.proc === proc) this.proc = null;
      this.error = "The speech runtime is not installed.";
    });
    proc.on("exit", () => {
      if (this.proc !== proc) return; // stopped on purpose
      this.proc = null;
      this.error = err.trim().split("\n").pop() || "Listener stopped";
      // Mic unplugged, permission revoked…: retry a few times, slower each time.
      if (this.prefs().triggerOn && this.restarts < 5) {
        this.restarts += 1;
        setTimeout(() => this.start(), 2000 * this.restarts);
      }
    });
  }

  stop() {
    const proc = this.proc;
    this.proc = null;
    if (proc) proc.kill();
  }
}

module.exports = { SoundTrigger };
