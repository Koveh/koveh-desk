"use strict";

// The Disk view's scan, built in: what ~/.koveh-drop/diskscan.py did, without Python.
// Runs as its own low-priority process (Electron as Node), never in Desk's main process:
//   ELECTRON_RUN_AS_NODE=1 <Desk> diskwalk.js <cache.json> [--path <folder>]
// Prints "progress <files>" lines, writes the cache atomically, exits 0.
// Sizes are blocks on disk, so iCloud files that only live online count as 0 and are never
// downloaded. Symlinks are not followed. Folders macOS keeps private are counted as skipped.
const fs = require("fs");
const os = require("os");
const path = require("path");

const HOME = os.homedir();
const KEEP = 24; // children kept per folder; the rest becomes one "Smaller items" row
const DEEP_MB = 64; // folders at least this big keep their own children in the tree
const BIG_FILE = 200 * 1048576;
// Reading these makes macOS ask "Koveh Desk would like to access data from other apps" (or they
// are its own): their size still counts through du-free stat of the folder, but no walk.
const SKIP = new Set(["/System", "/Volumes", "/dev", "/private/var/vm", ...["Library/Containers", "Library/Group Containers"].map((p) => path.join(HOME, p))]);
// Cloud folders (iCloud Drive, Google Drive, Dropbox…): listing a folder that is only online makes
// macOS download it first, which can take minutes. Their local copies are left out of the total.
const CLOUD = new Set(["Library/Mobile Documents", "Library/CloudStorage"].map((p) => path.join(HOME, p)));

const HOGS = [
  ["Library/Caches", "App caches", "Apps rebuild them when needed", "reveal"],
  ["Library/Developer/Xcode/DerivedData", "Xcode build files", "Safe to delete, Xcode rebuilds them", "trash"],
  ["Library/Developer/CoreSimulator", "iOS simulators", "Delete old ones in Xcode", "reveal"],
  ["Library/Application Support/MobileSync/Backup", "iPhone backups", "Manage in Finder › your iPhone", "reveal"],
  [".cache/huggingface", "AI models", "Parakeet and other downloaded models", "reveal"],
  ["Library/Caches/Homebrew", "Homebrew downloads", "brew cleanup removes them", "reveal"],
  [".Trash", "Trash", "Empty it in the Finder", "reveal"],
  ["Library/Containers/com.docker.docker", "Docker", "Prune images in Docker Desktop", "reveal"],
  ["Downloads", "Downloads", "", "reveal"],
  ["Movies", "Movies", "", "reveal"],
];

let files = 0;
let unreadable = 0;
let lastProgress = 0;
const big = [];
const sizes = new Map(); // folder path -> bytes, for the hog list
let modules = 0;

function walk(dir, depth) {
  const node = { name: path.basename(dir) || dir, path: dir, size: 0 };
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (_error) {
    unreadable += 1;
    return node;
  }
  const kids = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) {
      if (SKIP.has(full) || CLOUD.has(full)) { unreadable += 1; continue; }
      const child = walk(full, depth + 1);
      if (e.name === "node_modules") modules += child.size;
      node.size += child.size;
      kids.push(child);
    } else if (e.isFile()) {
      let st;
      try { st = fs.lstatSync(full); } catch (_error) { continue; }
      const bytes = st.blocks * 512;
      files += 1;
      node.size += bytes;
      if (bytes >= BIG_FILE) big.push({ path: full, size: bytes });
      if (bytes >= 4 * 1048576) kids.push({ name: e.name, path: full, size: bytes });
    }
  }
  if (files - lastProgress >= 5000) {
    lastProgress = files;
    process.stdout.write(`progress ${files}\n`);
  }
  sizes.set(dir, node.size);
  kids.sort((a, b) => b.size - a.size);
  const shown = kids.slice(0, KEEP).filter((k) => k.size > 0);
  const rest = node.size - shown.reduce((sum, k) => sum + k.size, 0);
  for (const k of shown) if (k.children && k.size < DEEP_MB * 1048576 && depth > 1) delete k.children;
  node.children = shown;
  if (rest > 1048576) node.children.push({ name: "Smaller items", path: `${dir}/…`, size: rest, rest: true });
  return node;
}

function main() {
  const [cache, flag, target] = process.argv.slice(2);
  const started = Date.now();
  let old = null;
  try { old = JSON.parse(fs.readFileSync(cache, "utf8")); } catch (_error) { /* first scan */ }
  let tree;
  if (flag === "--path" && target && old && old.tree) {
    // Only one folder changed (something went to the Trash): rescan it and fix the sizes above it.
    const fresh = walk(target, 2);
    const fix = (node) => {
      if (node.path === target) return fresh;
      if (!node.children || !target.startsWith(`${node.path === "/" ? "" : node.path}/`)) return node;
      const children = node.children.map(fix);
      const size = node.size + children.reduce((s, c) => s + c.size, 0) - node.children.reduce((s, c) => s + c.size, 0);
      return { ...node, size, children };
    };
    tree = fix(old.tree);
  } else {
    const roots = [HOME, "/Applications", "/Library", "/opt", "/usr/local"].filter((p) => fs.existsSync(p));
    const children = roots.map((p) => walk(p, 1)).sort((a, b) => b.size - a.size);
    tree = { name: "This Mac", path: "/", size: children.reduce((s, c) => s + c.size, 0), children };
  }
  const st = fs.statfsSync(HOME);
  const total = st.blocks * st.bsize;
  const free = st.bavail * st.bsize;
  // What the walk cannot see: macOS itself, local iCloud copies, other apps' private data.
  if (tree.path === "/") {
    tree.children = tree.children.filter((c) => c.path !== "/System");
    const other = total - free - tree.children.reduce((s, c) => s + c.size, 0);
    if (other > 0) tree.children.push({ name: "macOS, iCloud copies and app data", path: "/System", size: other });
    tree.children.sort((a, b) => b.size - a.size);
    tree.size = total - free;
  }
  const hogs = HOGS.map(([rel, title, hint, action]) => ({ path: path.join(HOME, rel), title, hint, action, size: sizes.get(path.join(HOME, rel)) || 0 }))
    .filter((h) => h.size > 100 * 1048576);
  if (modules > 100 * 1048576) hogs.push({ path: HOME, title: "node_modules folders", hint: "Every project's packages; npm install brings them back", action: "reveal", size: modules });
  const partial = flag === "--path" && old;
  const data = {
    at: Math.round(Date.now() / 1000),
    seconds: (Date.now() - started) / 1000,
    files: partial ? old.files : files,
    unreadable: partial ? old.unreadable : unreadable,
    disk: { total, free, used: total - free },
    tree,
    hogs: partial ? old.hogs : hogs.sort((a, b) => b.size - a.size),
    big_files: partial ? (old.big_files || []).filter((f) => fs.existsSync(f.path)) : big.sort((a, b) => b.size - a.size).slice(0, 30),
  };
  fs.mkdirSync(path.dirname(cache), { recursive: true });
  fs.writeFileSync(`${cache}.tmp`, JSON.stringify(data));
  fs.renameSync(`${cache}.tmp`, cache);
  process.stdout.write(`done ${files}\n`);
}

if (require.main === module) main();
module.exports = { walk };
