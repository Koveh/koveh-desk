// End-to-end test: the packed app, driven like a person would, in a throwaway home folder.
//   node scripts/e2e.js ["/path/to/Koveh Desk.app"] [--keep]
// Three copies run side by side: "pages" opens every page, "features" uses Chat, the translator and
// Parakeet for real, "gaze" starts both engines on a simulated camera.
// It needs the signed-in Claude Code CLI and the Parakeet model, and spends a few plan tokens.
// Nothing here touches the real prefs, documents, clipboard, recordings or macOS permissions.
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const keep = process.argv.includes("--keep");
const source = process.argv.slice(2).find((a) => !a.startsWith("--")) || "/Applications/Koveh Desk.app";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "koveh-e2e-"));
const app = path.join(root, "Desk E2E.app");

// cp -c clones on APFS: instant, no extra disk space.
const copied = spawnSync("/bin/cp", ["-Rc", source, app]);
if (copied.status !== 0) throw new Error(`copy failed: ${copied.stderr}`);
const payload = path.join(app, "Contents", "Resources", "app");
fs.copyFileSync(path.join(__dirname, "e2e", "main.js"), path.join(payload, "e2e-main.js"));
fs.mkdirSync(path.join(payload, "scripts-e2e"), { recursive: true });
fs.copyFileSync(path.join(__dirname, "e2e", "trigger_check.py"), path.join(payload, "scripts-e2e", "trigger_check.py"));
const pkg = JSON.parse(fs.readFileSync(path.join(payload, "package.json"), "utf8"));
fs.writeFileSync(path.join(payload, "package.json"), JSON.stringify({ ...pkg, main: "e2e-main.js" }));

function part(name) {
  const home = path.join(root, name);
  fs.mkdirSync(path.join(home, ".koveh-drop"), { recursive: true });
  for (const f of ["asr", "engines.py", "live.py", "transcribe.py"]) {
    const real = path.join(os.homedir(), ".koveh-drop", f);
    if (fs.existsSync(real)) fs.symlinkSync(real, path.join(home, ".koveh-drop", f));
  }
  const env = { ...process.env, E2E_PART: name, E2E_OUT: home, E2E_HOME: os.homedir(), HF_HOME: path.join(os.homedir(), ".cache", "huggingface") };
  const flags = ["--use-mock-keychain", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"];
  return new Promise((resolve) => {
    const proc = spawn(path.join(app, "Contents", "MacOS", "Koveh Desk"), flags, { env, stdio: "ignore" });
    const limit = setTimeout(() => proc.kill("SIGKILL"), 110000); // a blocked app cannot stop itself
    proc.on("close", () => {
      clearTimeout(limit);
      let rows = [];
      try { rows = fs.readFileSync(path.join(home, "results.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)); } catch (_e) { /* reported below */ }
      if (!rows.some((r) => r.name === "finished")) rows.push({ name: "finished", ok: false, note: "the app stopped early" });
      resolve(rows.map((r) => ({ ...r, part: name })));
    });
  });
}

Promise.all([part("pages"), part("features"), part("gaze")]).then((all) => {
  const rows = all.flat();
  for (const r of rows) console.log(`${r.ok ? "ok   " : "FAIL "} ${r.part}: ${r.name}${r.note ? `  (${r.note})` : ""}`);
  const bad = rows.filter((r) => !r.ok).length;
  console.log(bad ? `${bad} failed` : `all ${rows.length} passed`);
  if (keep) console.log(root);
  else fs.rmSync(root, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
});
