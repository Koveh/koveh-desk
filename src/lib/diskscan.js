const { shell } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Disk view of the System pane. ~/.koveh-drop/diskscan.py walks the disk at low priority and
// caches a folder tree in disk.json; Desk reads that cache instantly and rescans when it is
// older than STALE, on demand, or (only the affected folder) after something is trashed.
const HOME = os.homedir();
const SCRIPT = path.join(HOME, ".koveh-drop", "diskscan.py");
const CACHE = path.join(HOME, ".koveh-drop", "disk.json");
const STALE = 6 * 3600 * 1000;

// Never offered for Trash: whole areas whose removal breaks the Mac or Desk.
const PROTECTED = new Set(
  [
    "/",
    "/Applications",
    HOME,
    "Library",
    "Library/Application Support",
    "Library/Caches",
    "Library/Containers",
    "Library/Group Containers",
    "Library/Preferences",
    "Library/Mobile Documents",
    "Desktop",
    "Documents",
    "Downloads",
    "Pictures",
    "Movies",
    "Music",
    ".koveh-drop",
    ".cache",
    ".Trash",
  ].map((p) => (p.startsWith("/") ? p : path.join(HOME, p)))
);

// What may be offered for Trash. Inside ~/Library only cache contents (apps rebuild them);
// tools' dot-folders and app bundles' insides are theirs; whole apps and the user's own
// folders and files are fine (Trash is reversible). Mirrored in scripts/static-ui/app.js.
function canTrash(target) {
  const p = path.resolve(String(target || ""));
  if (PROTECTED.has(p) || /\.app\//.test(p)) return false;
  if (/^\/Applications\/[^/]+\.app$/.test(p)) return true;
  if (!p.startsWith(HOME + path.sep)) return false;
  const rel = p.slice(HOME.length + 1);
  if (rel.startsWith("Library/")) return /^Library\/(Caches|Developer\/Xcode\/DerivedData)\/[^/]/.test(rel);
  if (path.basename(p) === "node_modules") return true;
  return !rel.startsWith(".");
}

class DiskAnalyzer {
  constructor() {
    this.proc = null;
    this.progress = 0;
    this.error = "";
    this.cache = null;
    this.cacheMtime = 0;
  }

  read() {
    try {
      const mtime = fs.statSync(CACHE).mtimeMs;
      if (mtime !== this.cacheMtime) {
        this.cache = JSON.parse(fs.readFileSync(CACHE, "utf8"));
        this.cacheMtime = mtime;
      }
    } catch (_error) {
      this.cache = null;
    }
    return this.cache;
  }

  status({ auto = true } = {}) {
    const data = this.read();
    if (auto && !this.proc && (!data || Date.now() - data.at * 1000 > STALE)) this.scan();
    return { data, scanning: Boolean(this.proc), progress: this.progress, error: this.error, home: HOME, protected: [...PROTECTED] };
  }

  scan(target) {
    if (this.proc) return this.status({ auto: false });
    const extra = target ? ["--path", target] : [];
    // The old Python scanner if it is there, otherwise the built-in one (Desk's own runtime as Node).
    const proc = fs.existsSync(SCRIPT)
      ? spawn("/usr/bin/nice", ["-n", "5", "/usr/bin/python3", "-I", SCRIPT, "scan", ...extra], { stdio: ["ignore", "pipe", "pipe"] })
      : spawn("/usr/bin/nice", ["-n", "10", process.execPath, path.join(__dirname, "diskwalk.js"), CACHE, ...extra], {
          stdio: ["ignore", "pipe", "pipe"],
          env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
        });
    this.proc = proc;
    this.progress = 0;
    this.error = "";
    let err = "";
    proc.stdout.on("data", (chunk) => {
      const m = chunk.toString().match(/progress (\d+)\s*$/m);
      if (m) this.progress = Number(m[1]);
    });
    proc.stderr.on("data", (c) => (err = (err + c).slice(-2000)));
    proc.on("exit", (code) => {
      this.proc = null;
      if (code !== 0) this.error = err.trim().split("\n").pop() || "Scan failed";
    });
    return this.status({ auto: false });
  }

  async trash(target) {
    if (!canTrash(target) || !fs.existsSync(target)) return { ok: false, error: "This item is protected." };
    try {
      await shell.trashItem(target);
    } catch (error) {
      return { ok: false, error: String(error.message || error) };
    }
    this.scan(path.dirname(target)); // refresh just that part of the cached tree
    return { ok: true };
  }

  reveal(target) {
    if (fs.existsSync(target)) shell.showItemInFolder(target);
  }
}

module.exports = { DiskAnalyzer, canTrash };
