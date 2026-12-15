"use strict";

// TV: mirror the Mac screen to a smart TV on the same Wi-Fi, no AirPlay or Chromecast needed.
// Two modes, both run as a Python helper from src/tv (see the README there):
//   sound: DLNA push of an H.264 stream with the Mac's sound, ~3 s behind (the TV buffers that much)
//   fast:  Samsung Smart TVs open a page in their own browser that shows JPEG frames, <1 s, no sound
// This file finds the TVs, starts and stops the helper, and turns its output into a status.
const { execFile, spawn } = require("child_process");
const { EventEmitter } = require("events");
const fs = require("fs");
const os = require("os");
const path = require("path");

const DIR = path.join(__dirname, "..", "tv");
const BIN_DIRS = ["/opt/homebrew/bin", "/usr/local/bin", "/opt/local/bin", "/usr/bin", "/bin"];
const FITS = ["fill", "fit", "stretch"];
const MODES = ["sound", "fast"];

function which(name) {
  for (const dir of BIN_DIRS) {
    const file = path.join(dir, name);
    try {
      fs.accessSync(file, fs.constants.X_OK);
      return file;
    } catch (_error) {
      // next
    }
  }
  return null;
}

// Desk starts from Finder or at login with a bare PATH; ffmpeg and SwitchAudioSource live in Homebrew.
function env() {
  const extra = BIN_DIRS.filter((dir) => !String(process.env.PATH || "").split(":").includes(dir));
  return {
    ...process.env,
    PATH: [process.env.PATH, ...extra].filter(Boolean).join(":"),
    PYTHONUNBUFFERED: "1",
    MIRRORCAST_CONFIG: path.join(os.homedir(), "Library", "Application Support", "koveh-desk", "tv.json"),
  };
}

// The helper's output also goes to a file, for when something needs explaining later.
const LOG_FILE = path.join(os.homedir(), "Library", "Application Support", "koveh-desk", "tv.log");

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

class TvMirror extends EventEmitter {
  constructor(settings) {
    super();
    this.settings = settings;
    this.child = null;
    this.devices = [];
    this.scanning = false;
    this.state = "idle"; // idle | starting | playing | error
    this.message = "";
    this.log = [];
    this.stopping = false;
  }

  prefs() {
    const saved = (this.settings && this.settings.load().tv) || {};
    return {
      ip: IPV4.test(saved.ip || "") ? saved.ip : "",
      name: saved.name || "",
      mode: MODES.includes(saved.mode) ? saved.mode : "sound",
      fit: FITS.includes(saved.fit) ? saved.fit : "fill",
    };
  }

  setPrefs(patch) {
    const next = { ...this.prefs() };
    if (patch && IPV4.test(patch.ip || "")) {
      next.ip = patch.ip;
      const dev = this.devices.find((d) => d.ip === patch.ip);
      next.name = (dev && dev.name) || patch.name || next.name;
    }
    if (patch && MODES.includes(patch.mode)) next.mode = patch.mode;
    if (patch && FITS.includes(patch.fit)) next.fit = patch.fit;
    if (this.settings) this.settings.merge({ tv: next });
    this.changed();
    return this.status();
  }

  tools() {
    return {
      python: Boolean(which("python3")),
      ffmpeg: Boolean(which("ffmpeg")),
      switchAudio: Boolean(which("SwitchAudioSource")),
    };
  }

  // The Mac's own LAN address, to explain an empty search: a TV is only found on the same subnet,
  // and an iPhone hotspot (172.20.10.x) never has one.
  lan() {
    const prefs = this.prefs();
    for (const [name, list] of Object.entries(os.networkInterfaces())) {
      if (!/^en\d/.test(name)) continue;
      const v4 = (list || []).find((a) => a.family === "IPv4" && !a.internal);
      if (!v4) continue;
      const net = (ip) => String(ip || "").split(".").slice(0, 3).join(".");
      return {
        ip: v4.address,
        hotspot: /^172\.20\.10\./.test(v4.address),
        sameSubnet: prefs.ip ? net(prefs.ip) === net(v4.address) : null,
      };
    }
    return { ip: "", hotspot: false, sameSubnet: null };
  }

  status() {
    const prefs = this.prefs();
    const tv = this.devices.find((d) => d.ip === prefs.ip);
    return {
      lan: this.lan(),
      state: this.state,
      running: Boolean(this.child),
      message: this.message,
      mode: this.mode || prefs.mode,
      prefs,
      devices: this.devices,
      scanning: this.scanning,
      blocked: Boolean(this.blocked),
      fastAvailable: Boolean(tv ? tv.samsung : /samsung/i.test(prefs.name)),
      tools: this.tools(),
      log: this.log.slice(-40),
    };
  }

  changed() {
    this.emit("change", this.status());
  }

  note(line) {
    const text = String(line).replace(/\s+$/, "");
    if (!text || /NSKVONotifying|^\s*$/.test(text)) return;
    this.log.push(text);
    try {
      fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${text}\n`);
    } catch (_error) {
      // logging is a convenience
    }
    if (this.log.length > 200) this.log.splice(0, this.log.length - 200);
  }

  // SSDP search for DLNA renderers, through the same helper that streams.
  scan() {
    if (this.scanning) return Promise.resolve(this.status());
    const python = which("python3");
    if (!python) return Promise.resolve(this.status());
    this.scanning = true;
    this.changed();
    return new Promise((resolve) => {
      execFile(python, [path.join(DIR, "mirror.py"), "list"], { env: env(), timeout: 20000 }, (error, stdout, stderr) => {
        if (error) this.note(`Search: ${error.message}`);
        // macOS Local Network privacy turns every packet into EHOSTUNREACH, without a prompt
        // when Desk was refused once. Only the switch in System Settings brings it back.
        this.blocked = /No route to host/.test(String(stderr || ""));
        if (this.blocked) {
          this.state = "error";
          this.message = "macOS blocks Desk from the local network: the card below says what to do.";
        } else if (this.state === "error" && /local network/.test(this.message)) {
          this.state = "idle";
          this.message = "";
        }
        if (stderr) String(stderr).split("\n").forEach((l) => this.note(l));
        const found = [];
        for (const line of String(stdout || "").split("\n")) {
          const m = line.match(/^(\d{1,3}(?:\.\d{1,3}){3})\s+(.*?)\s+uuid:(\S+)/);
          if (!m) continue;
          const name = m[2].replace(/^\[TV\]\s*/, "") || m[1];
          found.push({ ip: m[1], name, uuid: m[3], samsung: /samsung/i.test(m[2]) });
        }
        this.note(`Search: ${found.length} TV(s)${found.length ? ` — ${found.map((d) => `${d.name} ${d.ip}`).join(", ")}` : ""}`);
        this.devices = found;
        this.scanning = false;
        const prefs = this.prefs();
        if (!prefs.ip && found.length === 1) this.setPrefs({ ip: found[0].ip });
        this.changed();
        resolve(this.status());
      });
    });
  }

  start(options) {
    if (this.child) return this.status();
    if (options) this.setPrefs(options);
    const prefs = this.prefs();
    const python = which("python3");
    if (!python || !which("ffmpeg")) {
      this.state = "error";
      this.message = !python ? "python3 is missing." : "ffmpeg is missing: brew install ffmpeg";
      this.changed();
      return this.status();
    }
    if (!prefs.ip) {
      this.state = "error";
      this.message = "Pick a TV first.";
      this.changed();
      return this.status();
    }
    const mode = prefs.mode === "fast" ? "fast" : "sound";
    const args =
      mode === "fast"
        ? [path.join(DIR, "fastview.py"), "--tv", prefs.ip, "--fit", prefs.fit]
        : [path.join(DIR, "mirror.py"), "--tv", prefs.ip, "--profile", "1080", "--audio", "auto", "--fit", prefs.fit];
    this.log = [];
    this.mode = mode;
    this.state = "starting";
    this.message = "Connecting…";
    this.stopping = false;
    const child = spawn(python, args, { env: env(), stdio: ["ignore", "pipe", "pipe"] });
    this.child = child;
    const onData = (chunk) => {
      for (const line of String(chunk).split("\n")) this.read(line);
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("error", (error) => {
      this.note(error.message);
      this.finish(`Could not start: ${error.message}`);
    });
    child.on("exit", (code) => {
      if (this.child !== child) return;
      if (this.stopping || code === 0) return this.finish("");
      // A crash: the last line of the helper (a Python error) says the most.
      const last = this.log.filter((l) => l.trim()).slice(-1)[0] || `code ${code}`;
      this.finish(this.state === "error" ? this.message : `Stopped: ${last.trim().slice(0, 160)}`);
    });
    this.changed();
    return this.status();
  }

  // The helpers speak German (they come from MirrorCast); map the lines that matter.
  read(line) {
    if (!line.trim()) return;
    this.note(line);
    let m;
    if ((m = line.match(/TV spielt nach ([\d.]+) s/))) {
      this.state = "playing";
      this.message = `On the TV after ${m[1]} s, with sound.`;
    } else if (/Browser geöffnet/.test(line)) {
      this.state = "playing";
      this.message = "On the TV in its browser.";
    } else if ((m = line.match(/TV holt ([\d.]+) Bilder/))) {
      const fps = Number(m[1]);
      this.message = fps > 0.5 ? `On the TV, ${Math.round(fps)} frames a second.` : "Waiting for the TV browser…";
    } else if (/Warte auf den Encoder/.test(line)) {
      this.message = "Starting the encoder…";
    } else if (/Stream-URL/.test(line)) {
      this.message = "The TV is loading…";
    } else if (/Kein Loopback-Audiogerät/.test(line)) {
      this.message = "No sound device to capture from: picture only.";
    } else if (/RunBrowser abgelehnt|verweigert|Kein DLNA-Renderer|bietet keinen AVTransport/.test(line)) {
      this.state = "error";
      this.message = line.trim().slice(0, 160);
    } else {
      return this.changed();
    }
    this.changed();
  }

  finish(message) {
    this.child = null;
    this.mode = null;
    this.state = message ? "error" : "idle";
    this.message = message || "";
    this.changed();
  }

  stop() {
    const child = this.child;
    if (!child) return Promise.resolve(this.status());
    this.stopping = true;
    this.message = "Stopping…";
    this.changed();
    return new Promise((resolve) => {
      const done = () => resolve(this.status());
      const hard = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch (_error) {
          // gone
        }
      }, 4000);
      child.once("exit", () => {
        clearTimeout(hard);
        done();
      });
      try {
        child.kill("SIGTERM"); // the helper stops the TV, restores the sound output, kills ffmpeg
      } catch (_error) {
        clearTimeout(hard);
        this.finish("");
        done();
      }
    });
  }

  // On quit there is no time to wait: ask politely, the helper cleans up on its own.
  kill() {
    if (this.child) {
      this.stopping = true;
      try {
        this.child.kill("SIGTERM");
      } catch (_error) {
        // gone
      }
    }
  }
}

module.exports = { TvMirror };
