const { clipboard, screen, shell, systemPreferences } = require("electron");
const { execFile, execFileSync, spawn } = require("child_process");
const EventEmitter = require("events");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DONE_MS, ERROR_MS } = require("./hud");

// Screenshots (⌃⌘2 / ⌃⌘3) and meeting recordings (⌃⌘4) that go to Koveh Drop. Each part runs
// on its own: a screenshot can be taken and uploaded while a recording runs and an earlier
// recording is still being transcribed. Transcription is on-device and one job at a time.
const DROP_HOME = path.join(os.homedir(), ".koveh-drop");
const SCRIPT = path.join(DROP_HOME, "koveh-drop.py");
const TRANSCRIBE = path.join(DROP_HOME, "transcribe.py");
const ASR_PYTHON = path.join(DROP_HOME, "asr", "bin", "python");
const SHOTS = path.join(DROP_HOME, "captures");
const RECORDINGS = path.join(DROP_HOME, "recordings");
const FFMPEG = "/opt/homebrew/bin/ffmpeg";
const LOGIN_AGENT = path.join(os.homedir(), "Library", "LaunchAgents", "com.koveh.desk.plist");
const SCREEN_SETTINGS = "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";

const ENGINES = {
  parakeet: "Parakeet",
  whisper: "Whisper medium",
  gigaam: "GigaAM",
};

function stamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} at ${pad(date.getHours())}.${pad(date.getMinutes())}.${pad(date.getSeconds())}`;
}

function run(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 30 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, stdout: stdout || "", stderr: stderr || (error && error.message) || "" });
    });
  });
}

class CaptureManager {
  constructor({ hud, dropHud, prefs, userData, srcRoot, openAccess }) {
    this.hud = hud;
    this.openAccess = openAccess || (() => shell.openExternal(SCREEN_SETTINGS)); // Desk's Settings › Access
    this.dropHud = dropHud;
    this.prefs = prefs;
    this.userData = userData;
    this.srcRoot = srcRoot;
    this.recording = null;
    this.saving = false;
    this.jobs = [];
    this.current = null;
    this.lastError = "";
    // "lane" (rec, {name, pcm, start}) and "stopped" (rec) feed the live transcript panel.
    this.events = new EventEmitter();
    this.livePanel = false; // the live panel shows the recording itself, so its pill stays hidden
  }

  showRecPill(rec = this.recording) {
    if (!rec || !rec.started || this.livePanel) return;
    const c = this.recClock(rec);
    if (c.paused) {
      this.hud.show("rec", { mode: "rec", label: "Пауза", detail: "⌃⌘6 — продолжить", startedAt: Date.now() - c.elapsed, still: true });
    } else {
      this.hud.show("rec", { mode: "rec", label: "Запись", detail: "⌃⌘4 — стоп", startedAt: c.startedAt });
    }
  }

  // Elapsed recording time without the pauses; startedAt is shifted so timers just count from it.
  recClock(rec = this.recording) {
    if (!rec) return { startedAt: null, paused: false, elapsed: 0 };
    const pausedFor = rec.pausedTotal + (rec.paused ? Date.now() - rec.pausedAt : 0);
    return { startedAt: rec.startedAt + pausedFor, paused: Boolean(rec.paused), elapsed: Date.now() - rec.startedAt - pausedFor };
  }

  // ⌃⌘6 / the live panel: the recorder drops sound while paused and closes the gap on resume.
  togglePause() {
    const rec = this.recording;
    if (!rec || !rec.started) return;
    if (rec.paused) {
      rec.pausedTotal += Date.now() - rec.pausedAt;
      rec.paused = false;
      rec.proc.stdin.write("resume\n");
    } else {
      rec.paused = true;
      rec.pausedAt = Date.now();
      rec.proc.stdin.write("pause\n");
    }
    this.events.emit("paused", rec);
    if (this.livePanel) this.hud.hide("rec", 0);
    else this.showRecPill(rec);
  }

  enqueue(files, flags = []) {
    return run("/usr/bin/python3", [SCRIPT, "enqueue", ...flags, ...files]);
  }

  error(lane, label, detail) {
    this.lastError = detail ? `${label}: ${detail}` : label;
    this.hud.show(lane, { mode: "error", label, detail: detail || "", sound: "error" });
    this.hud.hide(lane, ERROR_MS);
  }

  screenAllowed() {
    return systemPreferences.getMediaAccessStatus("screen") === "granted";
  }

  // ⌃⌘2 (whole screen under the mouse) and ⌃⌘3 (pick an area).
  async screenshot(area) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const file = path.join(SHOTS, `Screenshot ${stamp()}.png`);
    let args = ["-x", file];
    if (area) {
      args = ["-i", "-x", file];
    } else {
      const { bounds } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      args = ["-x", "-R", `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`, file];
    }
    await run("/usr/sbin/screencapture", args);
    if (!fs.existsSync(file)) return; // area picking cancelled with Esc
    if (!this.screenAllowed()) {
      // Without the permission macOS hands back only the wallpaper; say so instead of uploading it.
      fs.rmSync(file, { force: true });
      this.error("drop", "Нужен доступ к записи экрана", "Koveh Desk → Privacy");
      shell.openExternal(SCREEN_SETTINGS);
      return;
    }
    await this.enqueue([file]);
  }

  recorderBinary() {
    const src = path.join(this.srcRoot, "record", "recorder.swift");
    const pre = require("./native").prebuilt("recorder");
    if (pre) return pre;
    const bin = path.join(this.userData, "bin", "recorder");
    const stale = !fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(src).mtimeMs;
    if (stale) {
      fs.mkdirSync(path.dirname(bin), { recursive: true });
      execFileSync("/usr/bin/swiftc", ["-O", src, "-o", bin], { timeout: 180000 });
    }
    return bin;
  }

  // ⌃⌘4: start, or stop and hand the recording on.
  toggleRecording() {
    if (this.saving) return;
    if (this.recording) this.stopRecording();
    else this.startRecording();
  }

  startRecording() {
    let bin;
    try {
      this.hud.show("rec", { mode: "busy", label: "Готовлю запись", startedAt: Date.now() });
      bin = this.recorderBinary();
    } catch (error) {
      this.error("rec", "Не собрался рекордер", "нужен Xcode Command Line Tools");
      return;
    }
    const startedAt = new Date();
    const title = `Meeting ${stamp(startedAt)}`;
    const dir = path.join(RECORDINGS, title);
    fs.mkdirSync(dir, { recursive: true });
    const screenOk = this.screenAllowed();
    const micOk = systemPreferences.getMediaAccessStatus("microphone") !== "denied";
    if (!micOk && !screenOk) {
      fs.rmSync(dir, { recursive: true, force: true });
      this.error("rec", "Запись не началась", "нет доступа к микрофону и экрану: Desk → Settings → Access");
      this.openAccess();
      return;
    }
    // Without Screen Recording only the microphone is recorded: your voice, not the other side.
    const flags = screenOk ? [] : ["--mic-only"];
    const proc = spawn(bin, [path.join(dir, "system.m4a"), path.join(dir, "mic.m4a"), ...flags], { stdio: ["pipe", "pipe", "pipe"] });
    proc.on("error", () => {}); // reported by "exit" below
    const rec = { proc, dir, title, startedAt: startedAt.getTime(), out: "", err: "", started: false, lanes: {}, paused: false, pausedTotal: 0 };
    this.recording = rec;
    let partial = "";
    proc.stdout.on("data", (chunk) => {
      rec.out += chunk.toString();
      const lines = (partial + chunk.toString()).split("\n");
      partial = lines.pop();
      for (const line of lines) {
        const lane = line.match(/^lane (system|mic) ([\d.]+)$/);
        if (lane) {
          rec.lanes[lane[1]] = { name: lane[1], pcm: path.join(dir, `${lane[1]}.pcm`), start: Number(lane[2]) };
          this.events.emit("lane", rec, rec.lanes[lane[1]]);
        }
        if (line.startsWith("mic-only")) rec.micOnly = true;
        if (line === "started" && !rec.started) {
          rec.started = true;
          rec.startedAt = Date.now();
          if (this.livePanel) this.hud.hide("rec", 0);
          else this.hud.show("rec", { mode: "rec", label: rec.micOnly ? "Запись · только микрофон" : "Запись", detail: rec.micOnly ? "без звука экрана · ⌃⌘4 — стоп" : "⌃⌘4 — стоп", startedAt: rec.startedAt, sound: "open" });
        }
      }
    });
    proc.stderr.on("data", (chunk) => {
      rec.err += chunk.toString();
    });
    proc.on("exit", (code) => {
      rec.code = code;
      if (rec.started || this.recording !== rec) return;
      // Died before capture began: say what the recorder said, in words.
      this.recording = null;
      fs.rmSync(dir, { recursive: true, force: true });
      const why = rec.err.trim().split("\n").pop() || `code ${code}`;
      const access = /no-microphone-access|not authorized|denied|TCC|permission/i.test(why);
      this.error("rec", "Запись не началась", /no-microphone-access/.test(why) ? "нет доступа к микрофону: Desk → Settings → Access" : why.replace(/^cannot start: /, "").slice(0, 120));
      if (access) this.openAccess();
    });
  }

  stopRecording() {
    const rec = this.recording;
    if (!rec) return;
    this.recording = null;
    this.saving = true;
    this.events.emit("stopped", rec);
    this.hud.show("rec", { mode: "busy", label: "Сохраняю запись", startedAt: Date.now(), sound: "close" });
    rec.proc.stdin.end("stop\n");
    rec.proc.once("exit", () => this.finishRecording(rec).finally(() => (this.saving = false)));
    if (rec.proc.exitCode != null) rec.proc.emit("exit", rec.proc.exitCode);
  }

  async finishRecording(rec) {
    let tracks = {};
    try {
      tracks = JSON.parse(rec.out.trim().split("\n").pop());
    } catch (_error) {
      this.error("rec", "Запись не сохранилась", rec.err.trim().split("\n").pop());
      return;
    }
    const inputs = [
      tracks.system && { file: tracks.system, start: tracks.systemStart },
      tracks.mic && { file: tracks.mic, start: tracks.micStart },
    ].filter(Boolean);
    if (!inputs.length) {
      this.error("rec", "В записи нет звука");
      return;
    }
    // mp3: Koveh Drop does not accept .m4a, and Telegram plays mp3 inline.
    const audio = path.join(rec.dir, `${rec.title}.mp3`);
    const mixed = await this.mix(inputs, audio);
    if (!mixed.ok) {
      this.error("rec", "Не смог свести дорожки", mixed.stderr.trim().split("\n").pop());
      return;
    }
    inputs.forEach((input) => fs.rmSync(input.file, { force: true }));
    // The live copies are only needed until the live panel has read the tail.
    setTimeout(() => Object.values(rec.lanes).forEach((lane) => fs.rmSync(lane.pcm, { force: true })), 120000);
    this.hud.hide("rec", 0);
    // Upload the audio now; its link stays out of the clipboard, the transcript goes there.
    this.dropHud.keepClipboard.add(path.basename(audio));
    this.enqueue([audio], ["--no-transcribe"]);
    // The live panel may already hold the whole text: reuse it instead of loading a second model.
    const live = this.liveText ? await this.liveText(rec) : null;
    if (live) {
      const txt = audio.replace(/\.mp3$/, ".txt");
      fs.writeFileSync(txt, `${live}\n`);
      this.finishJob(0, txt, "");
      return;
    }
    this.transcribe(audio);
  }

  // Both tracks carry their own start time; delay the later one so voices line up.
  mix(inputs, out) {
    const encode = ["-c:a", "libmp3lame", "-b:a", "128k", out];
    if (inputs.length === 1) return run(FFMPEG, ["-nostdin", "-y", "-i", inputs[0].file, ...encode]);
    const base = Math.min(...inputs.map((i) => i.start));
    const chains = inputs.map((input, i) => {
      const delay = Math.max(0, Math.round((input.start - base) * 1000));
      return `[${i}:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay=${delay}:all=1[a${i}]`;
    });
    const filter = `${chains.join(";")};[a0][a1]amix=inputs=2:duration=longest:normalize=0[m]`;
    const args = ["-nostdin", "-y", ...inputs.flatMap((i) => ["-i", i.file]), "-filter_complex", filter, "-map", "[m]", ...encode];
    return run(FFMPEG, args);
  }

  transcribe(audio) {
    this.jobs.push(audio);
    if (!this.current) this.nextJob();
  }

  nextJob() {
    const audio = this.jobs.shift();
    if (!audio) {
      this.current = null;
      return;
    }
    const engine = ENGINES[this.prefs().recordEngine] ? this.prefs().recordEngine : "parakeet";
    const txt = audio.replace(/\.mp3$/, ".txt");
    const startedAt = Date.now();
    const show = (progress) =>
      this.hud.show("asr", {
        mode: "busy",
        label: `Расшифровываю · ${ENGINES[engine]}`,
        detail: this.jobs.length ? `+${this.jobs.length} в очереди` : "",
        progress,
        startedAt,
      });
    this.current = { audio, engine, startedAt };
    show(null);
    const proc = spawn(ASR_PYTHON, [TRANSCRIBE, engine, audio, txt], { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    let shown = 0;
    proc.stdout.on("data", (chunk) => {
      const m = chunk.toString().match(/progress ([\d.]+)\s*$/m);
      if (m && Date.now() - shown > 500) {
        shown = Date.now();
        show(Number(m[1]));
      }
    });
    proc.stderr.on("data", (chunk) => {
      err = (err + chunk.toString()).slice(-4000);
    });
    // "close", not "exit": a missing Python never exits, it only errors, and stderr must be complete.
    proc.on("error", (error) => {
      err = error.code === "ENOENT" ? "Parakeet не установлен: Record → Install" : error.message;
    });
    proc.on("close", (code) => {
      this.finishJob(code, txt, err);
      this.nextJob();
    });
  }

  finishJob(code, txt, err) {
    const text = code === 0 && fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : null;
    if (text == null) {
      this.error("asr", "Расшифровка не удалась", err.trim().split("\n").pop());
      return;
    }
    if (!text) {
      this.hud.show("asr", { mode: "error", label: "Речи не слышно", detail: path.basename(txt), sound: "warning" });
      this.hud.hide("asr", ERROR_MS);
      return;
    }
    clipboard.writeText(text);
    this.hud.show("asr", { mode: "done", label: "Текст скопирован", detail: `${text.length} симв.`, sound: this.prefs().dropDoneSound ? "success" : null });
    this.hud.hide("asr", DONE_MS + 1000);
    this.dropHud.keepClipboard.add(path.basename(txt));
    this.enqueue([txt], ["--caption-file", txt]);
  }

  status() {
    const engines = { installed: fs.existsSync(ASR_PYTHON) };
    let recordings = [];
    if (fs.existsSync(RECORDINGS)) {
      recordings = fs
        .readdirSync(RECORDINGS)
        .filter((name) => name.startsWith("Meeting "))
        .sort()
        .reverse()
        .slice(0, 20)
        .map((name) => {
          const dir = path.join(RECORDINGS, name);
          const audio = path.join(dir, `${name}.mp3`);
          const txt = path.join(dir, `${name}.txt`);
          const text = fs.existsSync(txt) ? fs.readFileSync(txt, "utf8").trim() : null;
          return {
            name,
            dir,
            audio: fs.existsSync(audio) ? audio : null,
            size: fs.existsSync(audio) ? fs.statSync(audio).size : 0,
            text,
            transcribing: Boolean(this.current && this.current.audio === audio) || this.jobs.includes(audio),
          };
        });
    }
    return {
      recording: this.recording ? { ...this.recClock(), started: Boolean(this.recording.started) } : null,
      saving: this.saving,
      transcribing: this.current ? { engine: this.current.engine, startedAt: this.current.startedAt, queued: this.jobs.length } : null,
      screenAllowed: this.screenAllowed(),
      micAllowed: systemPreferences.getMediaAccessStatus("microphone") === "granted",
      loginItem: fs.existsSync(LOGIN_AGENT),
      engines,
      recordings,
      lastError: this.lastError,
    };
  }

  /**
   * Work cut short by a quit (or a crash): recordings with audio but no transcript are queued
   * again, and leftover live copies (.pcm) and unmixed tracks are removed. Runs at startup.
   */
  recover() {
    if (!fs.existsSync(RECORDINGS)) return;
    for (const name of fs.readdirSync(RECORDINGS)) {
      const dir = path.join(RECORDINGS, name);
      if (!name.startsWith("Meeting ") || !fs.statSync(dir).isDirectory()) continue;
      const audio = path.join(dir, `${name}.mp3`);
      if (!fs.existsSync(audio)) continue; // never mixed: leave the raw tracks for a human
      for (const f of fs.readdirSync(dir)) {
        if (/\.pcm$|^(system|mic)\.m4a$/.test(f)) fs.rmSync(path.join(dir, f), { force: true });
      }
      if (!fs.existsSync(path.join(dir, `${name}.txt`))) this.transcribe(audio);
    }
  }

  copyTranscript(name) {
    const txt = path.join(RECORDINGS, path.basename(name), `${path.basename(name)}.txt`);
    if (!fs.existsSync(txt)) return false;
    clipboard.writeText(fs.readFileSync(txt, "utf8").trim());
    return true;
  }

  retranscribe(name) {
    const audio = path.join(RECORDINGS, path.basename(name), `${path.basename(name)}.mp3`);
    if (fs.existsSync(audio)) this.transcribe(audio);
  }

  // Desk must be running for the shortcuts to work, so it can start hidden at login.
  setLoginItem(on, appPath) {
    if (!on) {
      run("/bin/launchctl", ["bootout", `gui/${process.getuid()}/com.koveh.desk`]);
      fs.rmSync(LOGIN_AGENT, { force: true });
      return;
    }
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key><string>com.koveh.desk</string>
	<key>ProgramArguments</key>
	<array><string>/usr/bin/open</string><string>-g</string><string>-j</string><string>-a</string><string>${appPath}</string><string>--args</string><string>--background</string></array>
	<key>RunAtLoad</key><true/>
</dict>
</plist>
`;
    fs.mkdirSync(path.dirname(LOGIN_AGENT), { recursive: true });
    fs.writeFileSync(LOGIN_AGENT, plist);
  }
}

module.exports = { CaptureManager, ENGINES, RECORDINGS };
