const { safeStorage } = require("electron");
const fs = require("fs");
const path = require("path");

// API keys, encrypted with the macOS Keychain (Electron safeStorage) before they touch disk.
// The renderer only ever sees whether a key is set and a short hint, never the key itself.
const PROVIDERS = [
  { id: "anthropic", label: "Anthropic (Claude)", hint: "sk-ant-…", used: "Chat" },
  { id: "openai", label: "OpenAI", hint: "sk-…", used: "Chat" },
  { id: "xai", label: "xAI (Grok)", hint: "xai-…", used: "Chat" },
  { id: "fireflies", label: "Fireflies", hint: "API key", used: "Meetings" },
  { id: "tldv", label: "tl;dv", hint: "API key", used: "Meetings" },
];

class KeyStore {
  constructor(file) {
    this.file = file;
  }

  read() {
    try {
      return JSON.parse(fs.readFileSync(this.file, "utf8"));
    } catch (_error) {
      return {};
    }
  }

  get(id) {
    const blob = this.read()[id];
    if (!blob) return "";
    try {
      return safeStorage.decryptString(Buffer.from(blob, "base64"));
    } catch (_error) {
      return "";
    }
  }

  set(id, value) {
    if (!PROVIDERS.some((p) => p.id === id)) throw new Error(`unknown provider ${id}`);
    const data = this.read();
    const clean = String(value || "").trim();
    if (clean) data[id] = safeStorage.encryptString(clean).toString("base64");
    else delete data[id];
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(data, null, 2), { mode: 0o600 });
  }

  status() {
    return PROVIDERS.map((p) => {
      const key = this.get(p.id);
      return { ...p, set: Boolean(key), keyHint: key ? `${key.slice(0, 6)}…${key.slice(-4)}` : "" };
    });
  }
}

module.exports = { KeyStore, PROVIDERS };
