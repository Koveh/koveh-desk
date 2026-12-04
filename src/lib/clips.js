const { clipboard, safeStorage } = require("electron");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const OPEN = 50;
const KEEP = 20000;
const UNLOCK_MS = 5 * 60 * 1000;

class ClipboardHistory {
  constructor({ userData, srcRoot }) {
    this.file = path.join(userData, "clips.bin");
    this.userData = userData;
    this.src = path.join(srcRoot, "clips", "auth.swift");
    this.items = [];
    this.last = "";
    this.timer = null;
    this.unlockedUntil = 0;
  }

  start() {
    this.items = this.load();
    this.last = clipboard.readText() || "";
    if (this.last && (!this.items[0] || this.items[0].text !== this.last)) this.add(this.last);
    this.timer = setInterval(() => this.capture(), 1000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.unlockedUntil = 0;
  }

  capture() {
    let text = "";
    try {
      text = clipboard.readText() || "";
    } catch (_error) {
      return;
    }
    if (!text || text === this.last || text.startsWith("\u0000layout")) return;
    this.last = text;
    this.add(text);
  }

  add(text) {
    const clean = String(text).slice(0, 500000);
    if (this.items[0] && this.items[0].text === clean) return;
    this.items.unshift({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: clean, at: Date.now() });
    if (this.items.length > KEEP) this.items.length = KEEP;
    this.save();
  }

  load() {
    try {
      const blob = fs.readFileSync(this.file);
      const json = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(blob) : blob.toString("utf8");
      const items = JSON.parse(json).items;
      return Array.isArray(items) ? items : [];
    } catch (_error) {
      return [];
    }
  }

  save() {
    const json = JSON.stringify({ items: this.items });
    const blob = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(json) : Buffer.from(json);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, blob, { mode: 0o600 });
  }

  preview(item) {
    const line = item.text.replace(/\s+/g, " ").trim();
    return { id: item.id, at: item.at, preview: line.slice(0, 160), chars: item.text.length };
  }

  unlocked() {
    return Date.now() < this.unlockedUntil;
  }

  status() {
    return {
      recent: this.items.slice(0, OPEN).map((item) => this.preview(item)),
      olderCount: Math.max(0, this.items.length - OPEN),
      unlocked: this.unlocked(),
      older: this.unlocked() ? this.items.slice(OPEN).map((item) => this.preview(item)) : [],
    };
  }

  copy(id) {
    const item = this.items.find((row) => row.id === id);
    if (!item) return { ok: false };
    if (this.items.indexOf(item) >= OPEN && !this.unlocked()) return { ok: false, locked: true };
    this.last = item.text;
    clipboard.writeText(item.text);
    return { ok: true };
  }

  authBinary() {
    const pre = require("./native").prebuilt("clip-auth");
    if (pre) return pre;
    const bin = path.join(this.userData, "bin", "clip-auth");
    const stale = !fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(this.src).mtimeMs;
    if (stale) {
      fs.mkdirSync(path.dirname(bin), { recursive: true });
      execFileSync("/usr/bin/swiftc", ["-O", this.src, "-o", bin], { timeout: 180000 });
    }
    return bin;
  }

  unlock() {
    let bin;
    try {
      bin = this.authBinary();
    } catch (error) {
      return { ok: false, reason: String(error.message || error).split("\n").pop() };
    }
    try {
      const out = execFileSync(bin, { timeout: 120000, encoding: "utf8" }).trim();
      if (out !== "ok") return { ok: false, reason: "Not confirmed" };
    } catch (error) {
      const reason = String((error.stderr || error.message || "")).trim().split("\n").pop();
      return { ok: false, reason: reason || "Not confirmed" };
    }
    this.unlockedUntil = Date.now() + UNLOCK_MS;
    return { ok: true, ...this.status() };
  }

  lock() {
    this.unlockedUntil = 0;
    return this.status();
  }
}

module.exports = { ClipboardHistory };
