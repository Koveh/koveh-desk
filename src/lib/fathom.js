const { spawn, execFile } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const https = require("https");
const os = require("os");
const path = require("path");

// Saved Fathom meetings. The desktop app keeps the login; the meeting list is
// /calls/previous. Video is an HLS playlist, so ffmpeg copies it to one mp4.
// ponytail: auto-send starts from the moment the switch is on. Older meetings
// stay on the list until Send, so the archive is not uploaded in one go.
const HOME = path.join(os.homedir(), ".koveh-drop");
const DIR = path.join(HOME, "fathom");
const STATE = path.join(DIR, "state.json");
const SCRIPT = path.join(HOME, "koveh-drop.py");
const UA = "Mozilla/5.0 (arm64 Darwin) Fathom/3.15.0";

function decryptLogin(blob, password) {
  const key = crypto.pbkdf2Sync(password, "saltysalt", 1003, 16, "sha1");
  let raw = Buffer.from(blob, "base64");
  if (raw.slice(0, 3).toString() === "v10") raw = raw.slice(3);
  const decipher = crypto.createDecipheriv("aes-128-cbc", key, Buffer.alloc(16, 0x20));
  return Buffer.concat([decipher.update(raw), decipher.final()]).toString("utf8");
}

function mapItem(raw, sent) {
  const share = raw.universalShareable && raw.universalShareable.shareUrl;
  return {
    id: raw.id,
    title: raw.title || "Meeting",
    startedAt: raw.started_at || "",
    minutes: raw.duration_minutes || 0,
    permalink: raw.permalink || `https://fathom.video/calls/${raw.id}`,
    shareUrl: share || "",
    summary: raw.short_summary || "",
    sent: Boolean(sent[String(raw.id)]),
  };
}

function request(url, headers, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: body ? "POST" : "GET", headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

function ffmpegBin() {
  if (fs.existsSync("/opt/homebrew/bin/ffmpeg")) return "/opt/homebrew/bin/ffmpeg";
  if (fs.existsSync("/usr/local/bin/ffmpeg")) return "/usr/local/bin/ffmpeg";
  return "/usr/bin/ffmpeg";
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 120000 }, (error, stdout, stderr) => {
      if (error) reject(new Error(String(stderr || error.message || "command failed").slice(0, 240)));
      else resolve(String(stdout || ""));
    });
  });
}

function safeName(title, id) {
  const clean = String(title || "meeting").replace(/[^\p{L}\p{N} ._()-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${id} ${clean || "meeting"}`;
}

class FathomMeetings {
  constructor() {
    this.cookie = "";
    this.cookieAt = 0;
    this.sending = null;
    this.state = this.loadState();
  }

  loadState() {
    try {
      const data = JSON.parse(fs.readFileSync(STATE, "utf8"));
      return { auto: data.auto !== false, since: data.since || Date.now(), sent: data.sent || {} };
    } catch (_error) {
      const state = { auto: true, since: Date.now(), sent: {} };
      this.state = state;
      this.saveState();
      return state;
    }
  }

  note(id, patch) {
    this.state.sent[String(id)] = { ...(this.state.sent[String(id)] || {}), ...patch };
    this.saveState();
  }

  saveState() {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(STATE, JSON.stringify(this.state), { mode: 0o600 });
  }

  installed() {
    return fs.existsSync(path.join(os.homedir(), "Library/Application Support/Fathom/config.json"));
  }

  async session() {
    if (this.cookie && Date.now() - this.cookieAt < 20 * 60 * 1000) return this.cookie;
    let password = "";
    try {
      password = (await run("/usr/bin/security", ["find-generic-password", "-s", "Fathom Safe Storage", "-a", "Fathom", "-w"])).trim();
    } catch (_error) {
      password = "";
    }
    const file = path.join(os.homedir(), "Library/Application Support/Fathom/config.json");
    if (!password || !fs.existsSync(file)) throw new Error("Fathom is not signed in on this Mac.");
    const blob = JSON.parse(fs.readFileSync(file, "utf8")).credentials["fathom--video"];
    const token = JSON.parse(decryptLogin(blob, password)).access_token;
    const res = await request("https://fathom.video/api/v1/electron/session/authenticate", {
      Authorization: `Bearer ${token}`,
      "User-Agent": UA,
      "X-FATHOM-APP-VERSION": "3.15.0",
      "X-FATHOM-HEARTBEAT": "api",
      "X-FATHOM-UI-VERSION": "3",
      "Content-Type": "application/json",
      Accept: "application/json",
    }, "{}");
    const lines = res.headers["set-cookie"] || [];
    this.cookie = lines.map((line) => line.split(";")[0]).join("; ");
    if (!this.cookie || res.status >= 400) throw new Error("Fathom did not open a session.");
    this.cookieAt = Date.now();
    return this.cookie;
  }

  setAuto(on) {
    this.state.auto = Boolean(on);
    if (on && !this.state.since) this.state.since = Date.now();
    this.saveState();
    if (on) this.sweep();
    return this.state.auto;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.sweep(), 120000);
    if (this.timer.unref) this.timer.unref();
    setTimeout(() => this.sweep(), 15000).unref?.();
  }

  async sweep() {
    if (!this.state.auto || this.sending) return;
    const page = await this.list("");
    if (page.error) return;
    const fresh = page.items.filter((item) => Date.parse(item.startedAt) > this.state.since && !this.state.sent[String(item.id)]);
    const next = fresh[fresh.length - 1];
    if (next) await this.send(next);
  }

  async list(cursor) {
    try {
      const cookie = await this.session();
      const url = cursor ? `https://fathom.video/calls/previous?cursor=${encodeURIComponent(cursor)}` : "https://fathom.video/calls/previous";
      const res = await request(url, { Cookie: cookie, "User-Agent": UA, Accept: "application/json", "X-Requested-With": "XMLHttpRequest" });
      if (res.status >= 400) throw new Error("Fathom did not return the meeting list.");
      const data = JSON.parse(res.body.toString("utf8"));
      return {
        auto: this.state.auto,
        cursor: data.next_cursor || "",
        items: (data.items || []).map((item) => mapItem(item, this.state.sent)),
      };
    } catch (error) {
      return { auto: this.state.auto, cursor: "", items: [], error: error.message || "Fathom is not available." };
    }
  }

  async send(meeting) {
    const id = meeting && meeting.id;
    if (!id) return { ok: false, error: "No meeting." };
    if (this.sending) return { ok: false, error: "Another meeting is still sending." };
    if (!fs.existsSync(SCRIPT)) return { ok: false, error: "Koveh Drop is not installed." };
    this.sending = String(id);
    const base = safeName(meeting.title, id);
    const video = path.join(DIR, `${base}.mp4`);
    const text = path.join(DIR, `${base}.txt`);
    const caption = path.join(DIR, `${base}.caption.txt`);
    try {
      const cookie = await this.session();
      const res = await request(`https://fathom.video/calls/${id}/copy_transcript`, {
        Cookie: cookie, "User-Agent": UA, Accept: "application/json", "X-Requested-With": "XMLHttpRequest",
      });
      const transcript = res.status < 400 ? JSON.parse(res.body.toString("utf8")).plain_text || "" : "";
      const link = meeting.permalink || `https://fathom.video/calls/${id}`;
      const share = meeting.shareUrl || "";
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(text, [`${meeting.title || "Meeting"}`, link, share, "", transcript].filter((line) => line !== undefined).join("\n"));
      fs.writeFileSync(caption, [`${meeting.title || "Meeting"}`, link, share].filter(Boolean).join("\n"));
      await this.video(cookie, id, video);
      await run("/usr/bin/python3", [SCRIPT, "enqueue", "--caption-file", caption, video]);
      await run("/usr/bin/python3", [SCRIPT, "enqueue", "--no-transcribe", text]);
      this.note(id, { at: Date.now() });
      return { ok: true };
    } catch (error) {
      if (fs.existsSync(video)) fs.rmSync(video, { force: true });
      return { ok: false, error: String(error.message || error).replace(/Cookie:[^\n]*/g, "Cookie: …").slice(0, 240) };
    } finally {
      this.sending = null;
    }
  }

  video(cookie, id, dest) {
    return new Promise((resolve, reject) => {
      const child = spawn(ffmpegBin(), [
        "-y", "-hide_banner", "-loglevel", "error",
        "-headers", `Cookie: ${cookie}\r\nUser-Agent: ${UA}\r\n`,
        "-i", `https://fathom.video/calls/${id}/video.m3u8`,
        "-c", "copy", "-movflags", "+faststart", dest,
      ], { stdio: ["ignore", "ignore", "pipe"] });
      let err = "";
      child.stderr.on("data", (chunk) => { err = (err + chunk).slice(-500); });
      child.on("error", () => reject(new Error("ffmpeg is not installed.")));
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(err || "Could not save the video."))));
    });
  }
}

function demo() {
  const item = mapItem({
    id: 7,
    title: "Weekly Stand-Up",
    started_at: "2026-11-25T15:00:00.000Z",
    duration_minutes: 30,
    permalink: "https://fathom.video/calls/7",
    universalShareable: { shareUrl: "https://fathom.video/share/abc" },
    short_summary: "We talked.",
  }, { 7: { at: 1 } });
  if (!item.sent || item.shareUrl !== "https://fathom.video/share/abc" || item.minutes !== 30) throw new Error(JSON.stringify(item));
  if (safeName("A/B: hello", 7) !== "7 A B hello") throw new Error(safeName("A/B: hello", 7));
  console.log("fathom ok");
}

if (require.main === module) demo();

module.exports = { FathomMeetings, mapItem, safeName };
