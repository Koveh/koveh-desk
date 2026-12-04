const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Koveh Drop lives outside the app: ~/.koveh-drop holds the Python worker, its SQLite queue
// and config; launchd (com.koveh.drop) runs the worker. Desk only reads and nudges it.
const HOME = path.join(os.homedir(), ".koveh-drop");
const DB = path.join(HOME, "queue.db");
const CONFIG = path.join(HOME, "config");
const SCRIPT = path.join(HOME, "koveh-drop.py");
const LABEL = "com.koveh.drop";
const EDITABLE = [
  "KOVEH_API_KEY", "TG_USERNAME", "PREFIX", "TRANSCRIBE", "CLOUD_DIR", "KOVEH",
  "GDRIVE", "GDRIVE_EMAIL", "GDRIVE_CLIENT_ID", "GDRIVE_CLIENT_SECRET",
];

// Google Drive for desktop syncs "My Drive" from ~/Library/CloudStorage/GoogleDrive-<account>/.
// Copying a file there is all it takes to save it to Google Drive: no Google API, no OAuth app.
function googleDrive() {
  const root = path.join(os.homedir(), "Library", "CloudStorage");
  let accounts = [];
  try {
    accounts = fs.readdirSync(root).filter((name) => name.startsWith("GoogleDrive-"));
  } catch (_error) {
    return null;
  }
  for (const account of accounts) {
    for (const mine of ["My Drive", "Мой диск", "Meine Ablage", "Mon Drive", "Mi unidad"]) {
      const dir = path.join(root, account, mine);
      if (fs.existsSync(dir)) return { dir, account: account.replace(/^GoogleDrive-/, "") };
    }
  }
  return null;
}

function run(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 30000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, stdout: stdout || "", stderr: stderr || (error && error.message) || "" });
    });
  });
}

class DropManager {
  installed() {
    return fs.existsSync(SCRIPT);
  }

  readConfig() {
    const cfg = { PREFIX: "mac/", TRANSCRIBE: "1" };
    if (!fs.existsSync(CONFIG)) return cfg;
    for (const raw of fs.readFileSync(CONFIG, "utf8").split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("#") || !line.includes("=")) continue;
      const at = line.indexOf("=");
      cfg[line.slice(0, at).trim()] = line.slice(at + 1).trim().replace(/^["']|["']$/g, "");
    }
    return cfg;
  }

  // Rewrites only the keys being changed, so comments and unknown keys survive.
  writeConfig(patch) {
    const lines = fs.existsSync(CONFIG) ? fs.readFileSync(CONFIG, "utf8").split("\n") : ["# Koveh Drop config"];
    for (const key of EDITABLE) {
      if (!(key in (patch || {}))) continue;
      const value = String(patch[key] ?? "").replace(/[\r\n]/g, "").trim();
      const at = lines.findIndex((line) => line.trim().startsWith(`${key}=`));
      if (at >= 0) lines[at] = `${key}=${value}`;
      else lines.splice(lines.length && lines[lines.length - 1] === "" ? lines.length - 1 : lines.length, 0, `${key}=${value}`);
    }
    fs.mkdirSync(HOME, { recursive: true });
    fs.writeFileSync(CONFIG, lines.join("\n"), { mode: 0o600 });
  }

  async query(sql) {
    if (!fs.existsSync(DB)) return [];
    const res = await run("/usr/bin/sqlite3", ["-json", DB, sql]);
    if (!res.ok || !res.stdout.trim()) return [];
    return JSON.parse(res.stdout);
  }

  async agent() {
    const res = await run("/bin/launchctl", ["print", `gui/${process.getuid()}/${LABEL}`]);
    if (!res.ok) return { loaded: false, running: false, lastExit: null };
    const state = (res.stdout.match(/^\s*state = (.+)$/m) || [])[1] || "";
    const exit = (res.stdout.match(/last exit code = (.+)$/m) || [])[1] || null;
    return { loaded: true, running: state.trim() === "running", lastExit: exit && exit.trim() };
  }

  async status() {
    if (!this.installed()) return { installed: false };
    const cfg = this.readConfig();
    const key = cfg.KOVEH_API_KEY || "";
    const [counts, rows, agent] = await Promise.all([
      this.query("SELECT status, COUNT(*) AS n FROM queue GROUP BY status"),
      this.query(
        "SELECT id, path, status, attempts, relative_path AS relativePath, url, transcript, error, " +
          "created_at AS createdAt, updated_at AS updatedAt FROM queue ORDER BY id DESC LIMIT 60"
      ),
      this.agent(),
    ]);
    const byStatus = Object.fromEntries(counts.map((row) => [row.status, row.n]));
    return {
      installed: true,
      home: HOME,
      config: {
        hasKey: Boolean(key),
        keyHint: key ? `${key.slice(0, 5)}…${key.slice(-4)}` : "",
        TG_USERNAME: cfg.TG_USERNAME || "",
        PREFIX: cfg.PREFIX || "mac/",
        TRANSCRIBE: cfg.TRANSCRIBE !== "0",
        CLOUD_DIR: cfg.CLOUD_DIR || "",
        KOVEH: cfg.KOVEH !== "0",
      },
      drive: googleDrive(),
      counts: { pending: byStatus.pending || 0, done: byStatus.done || 0, failed: byStatus.failed || 0 },
      rows,
      agent,
    };
  }

  async enqueue(paths) {
    const list = (paths || []).filter(Boolean);
    if (!list.length) return this.status();
    await run("/usr/bin/python3", [SCRIPT, "enqueue", ...list]);
    return this.status();
  }

  async kick() {
    await run("/bin/launchctl", ["kickstart", `gui/${process.getuid()}/${LABEL}`]);
  }

  async runNow() {
    await this.kick();
    return this.status();
  }

  // Rows already uploaded only need the Telegram step again. The rest are queued afresh from
  // the original path, which re-copies them into the spool the worker can read.
  async retry(id) {
    const where = id == null ? "status = 'failed'" : `id = ${Number(id)}`;
    const rows = await this.query(`SELECT id, path, relative_path AS rel, spool FROM queue WHERE ${where}`);
    const fresh = rows.filter((row) => !row.rel && !(row.spool && fs.existsSync(row.spool)));
    await this.query(`UPDATE queue SET status = 'pending', attempts = 0 WHERE ${where}`);
    if (fresh.length) {
      await this.query(`DELETE FROM queue WHERE id IN (${fresh.map((row) => Number(row.id)).join(",")})`);
      await run("/usr/bin/python3", [SCRIPT, "enqueue", ...fresh.map((row) => row.path)]);
    }
    await this.kick();
    return this.status();
  }

  async remove(id) {
    const [row] = await this.query(`SELECT spool FROM queue WHERE id = ${Number(id)}`);
    if (row && row.spool && path.dirname(row.spool).startsWith(path.join(HOME, "spool") + path.sep)) {
      fs.rmSync(path.dirname(row.spool), { recursive: true, force: true });
    }
    await this.query(`DELETE FROM queue WHERE id = ${Number(id)}`);
    return this.status();
  }

  async clearDone() {
    await this.query("DELETE FROM queue WHERE status = 'done'");
    return this.status();
  }

  async setConfig(patch) {
    this.writeConfig(patch);
    return this.status();
  }
}

module.exports = { DropManager, googleDrive };
