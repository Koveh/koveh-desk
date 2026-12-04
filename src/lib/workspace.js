const fs = require("fs");
const os = require("os");
const path = require("path");
const { shell } = require("electron");

// Boards (whiteboard) and Writing (zen editor) are plain files the user owns:
//   ~/Documents/Koveh Desk/Boards/<name>.json
//   ~/Documents/Koveh Desk/Writing/<name>.md
// Every change is written at once (atomically: temp file, then rename), so a crash or quit never
// loses more than the last keystroke. Put the folder in a synced place and they sync too.
const ROOT = path.join(os.homedir(), "Documents", "Koveh Desk");
const KINDS = {
  boards: { dir: "Boards", ext: ".json", blank: () => JSON.stringify({ version: 1, items: [], view: { x: 0, y: 0, zoom: 1 } }) },
  writing: { dir: "Writing", ext: ".md", blank: () => "" },
  prompts: { dir: "Prompts", ext: ".md", blank: () => "" },
};

function kind(k) {
  const def = KINDS[k];
  if (!def) throw new Error(`unknown kind ${k}`);
  return def;
}

function folder(k) {
  const dir = path.join(ROOT, kind(k).dir);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// A name from the renderer becomes a plain file name inside the kind's folder, nothing else.
function fileOf(k, name) {
  const clean = String(name || "").replace(/[\/\\:\0]/g, "-").replace(/^\.+/, "").trim().slice(0, 120);
  if (!clean) throw new Error("empty name");
  return path.join(folder(k), clean + kind(k).ext);
}

function list(k) {
  const def = kind(k);
  const dir = folder(k);
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(def.ext) && !f.startsWith("."))
    .map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { name: f.slice(0, -def.ext.length), mtime: st.mtimeMs, size: st.size };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

function read(k, name) {
  try {
    return fs.readFileSync(fileOf(k, name), "utf8");
  } catch (_error) {
    return null;
  }
}

function write(k, name, text) {
  const file = fileOf(k, name);
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, String(text));
  fs.renameSync(tmp, file);
  return { ok: true, at: Date.now() };
}

// New file with a free name: "Untitled", "Untitled 2", ...
function create(k, base) {
  const stem = String(base || (k === "boards" ? "Board" : k === "prompts" ? "New prompt" : "Untitled")).trim() || "Untitled";
  let name = stem;
  for (let n = 2; fs.existsSync(fileOf(k, name)); n += 1) name = `${stem} ${n}`;
  write(k, name, kind(k).blank());
  return name;
}

function rename(k, from, to) {
  const src = fileOf(k, from);
  const dest = fileOf(k, to);
  if (src === dest) return { ok: true, name: to };
  if (fs.existsSync(dest)) return { ok: false, error: "A file with that name already exists." };
  fs.renameSync(src, dest);
  return { ok: true, name: path.basename(dest, kind(k).ext) };
}

async function remove(k, name) {
  await shell.trashItem(fileOf(k, name)); // to the Trash, never deleted outright
  return { ok: true };
}

function reveal(k, name) {
  if (name) shell.showItemInFolder(fileOf(k, name));
  else shell.openPath(folder(k));
  return true;
}

// Full path of an existing file (for handing it to Koveh Drop).
function pathOf(k, name) {
  const file = fileOf(k, name);
  if (!fs.existsSync(file)) throw new Error("The file is not there any more.");
  return file;
}

module.exports = { list, read, write, create, rename, remove, reveal, pathOf, ROOT };
