const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const SIPS = "/usr/bin/sips";
const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".heic", ".gif", ".tif", ".tiff"]);
const PDF_EXTS = new Set([".pdf"]);
const JPEG_EXTS = new Set([".jpg", ".jpeg", ".webp", ".heic"]);

function bytesOf(filePath) {
  return fs.statSync(filePath).size;
}

function findOnPath(name) {
  const dirs = ["/opt/homebrew/bin", "/usr/local/bin", ...(process.env.PATH || "").split(":")];
  for (const dir of dirs) {
    if (!dir) continue;
    const candidate = path.join(dir, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function findGs() {
  return findOnPath("gs");
}

function kindOf(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (IMAGE_EXTS.has(ext)) return "image";
  if (PDF_EXTS.has(ext)) return "pdf";
  return null;
}

function outputPathFor(inputPath, outExt) {
  const dir = path.dirname(inputPath);
  const base = path.basename(inputPath, path.extname(inputPath));
  const ext = outExt || path.extname(inputPath).toLowerCase();
  let candidate = path.join(dir, `${base}.min${ext}`);
  let i = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base}.min${i}${ext}`);
    i += 1;
  }
  return candidate;
}

async function compressImage(inputPath, options = {}) {
  const quality = Math.min(90, Math.max(30, Number(options.quality) || 70));
  const maxWidth = Number(options.maxWidth) || 0;
  const ext = path.extname(inputPath).toLowerCase();
  const writeJpeg = JPEG_EXTS.has(ext) || ext === ".gif";
  const outExt = writeJpeg ? ".jpg" : ext;
  const outputPath = outputPathFor(inputPath, outExt);
  const args = [];
  if (maxWidth > 0) {
    args.push("--resampleWidth", String(maxWidth));
  }
  if (writeJpeg) {
    args.push("-s", "format", "jpeg", "-s", "formatOptions", String(quality));
  } else {
    args.push("-s", "format", "png");
  }
  args.push(inputPath, "--out", outputPath);
  await execFileAsync(SIPS, args);
  return summarize(inputPath, outputPath);
}

async function compressPdf(inputPath, options = {}) {
  const gs = findGs();
  if (!gs) {
    return {
      ok: false,
      error: "Ghostscript (gs) не найден. brew install ghostscript",
    };
  }
  const preset = ["screen", "ebook", "printer", "prepress"].includes(options.preset)
    ? options.preset
    : "ebook";
  const outputPath = outputPathFor(inputPath, ".pdf");
  await execFileAsync(gs, [
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.4",
    `-dPDFSETTINGS=/${preset}`,
    "-dNOPAUSE",
    "-dQUIET",
    "-dBATCH",
    `-sOutputFile=${outputPath}`,
    inputPath,
  ]);
  return summarize(inputPath, outputPath);
}

async function compressPath(inputPath, options = {}) {
  if (!fs.existsSync(inputPath)) {
    return { ok: false, error: `Файл не найден: ${inputPath}` };
  }
  const kind = kindOf(inputPath);
  if (kind === "image") return { ok: true, kind, ...(await compressImage(inputPath, options)) };
  if (kind === "pdf") {
    const result = await compressPdf(inputPath, options);
    if (result.ok === false) return result;
    return { ok: true, kind, ...result };
  }
  return { ok: false, error: `Неподдерживаемый тип: ${path.extname(inputPath)}` };
}

function summarize(inputPath, outputPath) {
  const before = bytesOf(inputPath);
  const after = bytesOf(outputPath);
  return {
    inputPath,
    outputPath,
    beforeBytes: before,
    afterBytes: after,
    savedBytes: before - after,
    ratio: before > 0 ? after / before : 1,
  };
}

function toolPaths() {
  return {
    sips: fs.existsSync(SIPS) ? SIPS : null,
    gs: findGs(),
    hostname: os.hostname(),
  };
}

module.exports = {
  compressPath,
  findGs,
  kindOf,
  toolPaths,
};
