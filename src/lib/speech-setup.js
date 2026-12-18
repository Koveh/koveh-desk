const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Parakeet / Whisper run in their own Python at ~/.koveh-drop/asr, next to the scripts that use
// it. A new Mac has neither: this puts both in place.
const HOME = path.join(os.homedir(), ".koveh-drop");
const PYTHON = path.join(HOME, "asr", "bin", "python");
const SCRIPTS = ["engines.py", "live.py", "transcribe.py", "trigger.py"];
// Packaged app: src/asr. Source checkout: scripts/asr.
const SOURCE = [path.join(__dirname, "..", "asr"), path.join(__dirname, "..", "..", "scripts", "asr")];
const UV = ["/opt/homebrew/bin/uv", "/usr/local/bin/uv", path.join(os.homedir(), ".local", "bin", "uv")];
// Pinned: engines.py uses parakeet_mlx internals, which move between versions.
const PACKAGES = ["parakeet-mlx==0.8.2", "mlx-whisper==0.4.3", "mlx==0.32.5", "numpy==2.5.5", "huggingface_hub==2.8.0"];
const REPOS = {
  parakeet: "mlx-community/parakeet-tdt-0.6b-v3",
  whisper: "mlx-community/whisper-medium-mlx",
};

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 30 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 }, (error, _out, stderr) =>
      error ? reject(new Error(String(stderr || error.message).trim().split("\n").pop())) : resolve()
    );
  });
}

// Only what is missing: a script edited by hand stays as it is.
function placeScripts() {
  const from = SOURCE.find((dir) => fs.existsSync(path.join(dir, "engines.py")));
  if (!from) return;
  fs.mkdirSync(HOME, { recursive: true });
  for (const name of SCRIPTS) {
    const dest = path.join(HOME, name);
    if (!fs.existsSync(dest)) fs.copyFileSync(path.join(from, name), dest);
  }
}

async function ensureRuntime() {
  placeScripts();
  const ready = await run(PYTHON, ["-c", "import parakeet_mlx, mlx_whisper"]).then(() => true, () => false);
  if (ready) return;
  const uv = UV.find((p) => fs.existsSync(p));
  if (!uv) throw new Error("Needs uv. In Terminal: brew install uv ffmpeg");
  if (!fs.existsSync(PYTHON)) await run(uv, ["venv", "--python", "3.12", path.join(HOME, "asr")]);
  await run(uv, ["pip", "install", "--python", PYTHON, ...PACKAGES]);
}

let pending = Promise.resolve();

/** Install what is missing, then download one model. One at a time: two installs would collide. */
function pull(id) {
  const job = pending.then(async () => {
    if (id !== "gigaam" && !REPOS[id]) return { ok: false, error: "Unknown model." };
    try {
      await ensureRuntime();
      await run(PYTHON, ["-c", id === "gigaam"
        ? "import gigaam; gigaam.load_model('v2_rnnt', fp16_encoder=False, device='cpu')"
        : `from huggingface_hub import snapshot_download; snapshot_download(${JSON.stringify(REPOS[id])})`]);
      return { ok: true, error: "" };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });
  pending = job;
  return job;
}

module.exports = { placeScripts, pull };
