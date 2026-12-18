// Runs inside the copied app (see scripts/e2e.js): sets up the isolation, starts the real
// src/main.js, then drives its window.
const cp = require("child_process");
const fs = require("fs");
const path = require("path");
const electron = require("electron");
const { app, BrowserWindow, nativeImage, shell, systemPreferences } = electron;

const { E2E_PART: PART, E2E_OUT: OUT, E2E_HOME: REAL_HOME } = process.env;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const result = (name, ok, note) => fs.appendFileSync(path.join(OUT, "results.jsonl"), `${JSON.stringify({ name, ok: Boolean(ok), note: String(note || "").slice(0, 300) })}\n`);

// ---------- isolation ----------
process.env.HOME = OUT; // os.homedir() follows it: documents, recordings, ~/.koveh-drop
const userData = path.join(OUT, "userData");
fs.mkdirSync(userData, { recursive: true });
app.setPath("userData", userData);
const PAGES = ["awake", "files", "drop", "clipboard", "record", "fathom", "links", "system", "chat", "gaze", "speech", "layout", "clips", "board", "write", "work", "tv", "vpn", "translate", "prompts"];
fs.writeFileSync(path.join(userData, "prefs.json"), JSON.stringify({
  onboarded: true, loginItem: false, clipHistory: true, clipRaycast: false, gazeAuto: false, gazeCursor: false,
  dockAnimated: false, triggerOn: false, stEnabled: true, stEngine: "ai", chatModel: "cc-haiku", sidebarShown: PAGES,
}));
const granted = { screen: PART !== "pages", camera: true, microphone: false };
systemPreferences.getMediaAccessStatus = (kind) => (granted[kind] ? "granted" : "denied");
systemPreferences.askForMediaAccess = async () => true;
systemPreferences.isTrustedAccessibilityClient = () => false;
const opened = [];
shell.openExternal = async (url) => { opened.push(url); };
shell.openPath = async (file) => { opened.push(file); return ""; };
// The real clipboard is neither read nor written.
let clip = { text: "", image: nativeImage.createEmpty() };
Object.assign(electron.clipboard, {
  availableFormats: () => (clip.image.isEmpty() ? ["text/plain"] : ["image/png"]),
  readText: () => clip.text,
  readImage: () => clip.image,
  read: () => "",
  writeText: (text) => { clip = { text, image: nativeImage.createEmpty() }; },
  writeImage: (image) => { clip = { text: "", image }; },
});
// Claude Code needs the real home for its login; the screen grab becomes a prepared picture.
const real = { spawn: cp.spawn, execFile: cp.execFile };
const isClaude = (bin) => /\/claude$/.test(bin);
const homeFix = (bin, o) => (isClaude(bin) ? { ...o, env: { ...((o && o.env) || process.env), HOME: REAL_HOME } } : o);
cp.spawn = (bin, args, o) => real.spawn(bin, args, homeFix(bin, o));
const execFile = (bin, args, o, cb) => {
  if (typeof o === "function") { cb = o; o = {}; }
  if (/screencapture$/.test(bin)) { fs.copyFileSync(path.join(OUT, "german.png"), args[args.length - 1]); return cb(null, "", ""); }
  if (/\/open$|tccutil$/.test(bin)) { opened.push([bin, ...args].join(" ")); return cb && cb(null, "", ""); }
  return real.execFile(bin, args, homeFix(bin, o), cb);
};
const { promisify } = require("util");
execFile[promisify.custom] = (bin, args, o) => new Promise((resolve, reject) => execFile(bin, args, o || {}, (error, stdout, stderr) => (error ? reject(error) : resolve({ stdout, stderr }))));
cp.execFile = execFile;
const bins = path.join(OUT, ".local", "bin");
fs.mkdirSync(bins, { recursive: true });
try { fs.symlinkSync(fs.realpathSync(path.join(REAL_HOME, ".local", "bin", "claude")), path.join(bins, "claude")); } catch (_e) { /* other install places still count */ }

const problems = [];
process.on("uncaughtException", (error) => problems.push(`main: ${error.message}`));
process.on("unhandledRejection", (error) => problems.push(`main promise: ${(error && error.message) || error}`));
setTimeout(() => { result("time limit", false, "still running after 100 s"); app.exit(1); }, 100000);

async function picture(html, name) {
  const win = new BrowserWindow({ width: 700, height: 260, show: false });
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<body style="background:#fff;font:26px Helvetica;padding:20px">${html}`)}`);
  await wait(300);
  const image = await win.webContents.capturePage();
  win.destroy();
  fs.writeFileSync(path.join(OUT, name), image.toPNG());
  return image;
}

// The copies run on the same screen as the person using this Mac: every window they open is see-
// through and lets clicks pass, so it neither gets in the way nor gets closed by a stray click.
app.on("browser-window-created", (_e, w) => {
  w.setOpacity(0);
  w.setIgnoreMouseEvents(true);
  w.setFocusable(false);
  w.on("show", () => w.setOpacity(0));
});

app.on("web-contents-created", (_e, contents) => {
  contents.on("console-message", (_ev, level, message) => {
    if (level >= 3 && !/Electron Security Warning|^INFO:|xnnpack|GL version|OpenGL error|landmark_projection/i.test(message)) problems.push(`window: ${message.slice(0, 200)}`);
  });
  contents.on("render-process-gone", (_ev, d) => problems.push(`window crashed: ${d.reason}`));
});

require("./src/main.js");

app.whenReady().then(async () => {
  let win = null;
  for (let t = 0; t < 60 && !win; t += 1) {
    await wait(250);
    win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith("index.html") && !w.webContents.isLoading());
  }
  if (!win) { result("main window", false, "did not open"); return app.exit(1); }
  const js = (code) => win.webContents.executeJavaScript(code);
  const until = async (code, ms) => {
    for (const t = Date.now(); Date.now() - t < ms; await wait(200)) {
      const value = await js(code).catch(() => null);
      if (value) return value;
    }
    return "";
  };
  const step = async (name, run) => {
    const from = problems.length;
    const t = Date.now();
    try {
      const note = await run();
      const bad = problems.slice(from);
      result(name, !bad.length, bad.length ? bad.join("; ") : [note, `${((Date.now() - t) / 1000).toFixed(1)} s`].filter(Boolean).join(", "));
    } catch (error) {
      result(name, false, [error.message, ...problems.slice(from)].join("; "));
    }
  };
  const must = (value, message) => { if (!value) throw new Error(message); return value; };
  await until('document.querySelectorAll("button").length > 5', 5000);
  await { pages, features, gaze }[PART]({ win, js, until, step, must });
  result("finished", true);
  app.exit(0);
});

const HERE = 'document.querySelector("button[aria-current=page]")?.getAttribute("aria-label")';

async function pages({ win, js, step, must }) {
  const labels = await js('[...document.querySelectorAll("button[aria-current], button[aria-label][data-cuelume-select]")].map((b) => b.getAttribute("aria-label"))');
  await step("side bar lists every page", async () => must(labels.length === PAGES.length + 1, `${labels.length} of ${PAGES.length + 1}: ${labels}`) && `${labels.length} pages`);
  for (let i = 0; i < labels.length; i += 1) {
    // Two pages are called Clipboard, so click by position, not by name.
    await step(`open ${labels[i]}`, async () => {
      await js(`document.querySelectorAll("button[aria-label][data-cuelume-select]")[${i}].click()`);
      await wait(900);
      must((await js(HERE)) === labels[i], "another page is showing");
      const text = await js('(document.querySelector(".scroll") || document.querySelector("main") || document.body).innerText.trim()');
      must(text.length > 10, "empty page");
      must(!/did not load:|undefined|\[object Object\]|NaN/.test(text), `bad text: ${(text.match(/.{0,50}(did not load:|undefined|\[object Object\]|NaN).{0,60}/) || [""])[0]}`);
      fs.writeFileSync(path.join(OUT, `${String(i).padStart(2, "0")}-${labels[i].replace(/\W+/g, "-")}.png`), (await win.webContents.capturePage()).toPNG());
    });
  }
  await step("System lists apps with memory", async () => {
    const s = await js("window.desk.systemStatus()");
    must(s && s.apps.length > 5 && s.memory.used_gb > 1 && s.apps[0].mem_mb > 50, JSON.stringify(s && s.memory));
    return `${s.apps.length} apps, ${s.memory.used_gb} of ${s.memory.total_gb} GB`;
  });
  await step("Disk scan finishes", async () => {
    await js("window.desk.diskScan()");
    let s = null;
    for (let t = 0; t < 120; t += 1) { await wait(250); s = await js("window.desk.diskStatus()"); if (!s.scanning) break; }
    must(s && !s.scanning && !s.error && s.data && s.data.tree.children.length > 2 && s.data.files > 1000, (s && s.error) || "no result");
    return `${s.data.files} files in ${Math.round(s.data.seconds)} s`;
  });
  await step("a missing permission can open Settings", async () => {
    await js('document.querySelectorAll("button[aria-label][data-cuelume-select]")[0].click()');
    win.webContents.send("desk:go", "settings");
    await wait(500);
    must((await js(HERE)) === "Settings", `on ${await js(HERE)}`);
  });
  await step("Access shows real states", async () => {
    const rows = await js("window.desk.permsStatus()");
    const state = Object.fromEntries(rows.map((r) => [r.id, r.state]));
    must(state.camera === "granted" && state.microphone === "denied" && state.screen === "ask", JSON.stringify(state));
  });
  await step("denied permission opens System Settings", async () => {
    await js('window.desk.permsAsk("microphone")');
    must(opened.some((o) => /Privacy_Microphone/.test(o)), `opened: ${opened}`);
  });
  await step("Claude plan is connected", async () => {
    const s = await js("window.desk.claudeStatus()");
    must(s.ok, s.message);
    return s.plan;
  });
  await step("a setting is saved", async () => {
    await js('window.desk.stSet({ stTarget: "de" })');
    must(JSON.parse(fs.readFileSync(path.join(userData, "prefs.json"), "utf8")).stTarget === "de", "not in prefs.json");
  });
  await step("Awake starts and stops", async () => {
    await js("window.desk.awakeStart({})");
    must((await js("window.desk.awakeStatus()")).running, "did not start");
    await js("window.desk.awakeStop()");
    must(!(await js("window.desk.awakeStatus()")).running, "did not stop");
  });
}

async function features({ js, must, step }) {
  const image = await picture("<h2>Datei öffnen</h2><p>Möchten Sie diese Datei wirklich löschen?</p>", "german.png");
  const recording = path.join(OUT, "sample.mp3");
  await Promise.all([
    (async () => {
      const chat = async (text, attach) => {
        await js(`window.desk.chatSend(${JSON.stringify(text)}, ${JSON.stringify(attach || {})})`);
        for (let t = 0; t < 150; t += 1) { await wait(200); if (!(await js("window.desk.chatStatus()")).busy) break; }
        return JSON.stringify((await js("window.desk.chatStatus()")).messages.slice(-1)[0] || {});
      };
      await step("Chat answers on the Claude plan", async () => { const a = await chat("What is 19 + 23? Reply with the number only."); must(/42/.test(a), a); });
      await step("Chat remembers the conversation", async () => { const a = await chat("Add 8 to that. Number only."); must(/50/.test(a), a); });
      electron.clipboard.writeImage(image);
      await step("Chat sees a picture", async () => { const a = await chat("Which language is the text in the picture? One English word.", { clipboard: true }); must(/German/i.test(a), a); });
    })(),
    step("Translator reads and translates the screen", async () => {
      const r = await js('window.desk.stRun("area")');
      must(r && r.ok, r && r.error);
      const d = await js("window.desk.stData()");
      must(/open/i.test(d.translations.join(" ")) && /delete/i.test(d.translations.join(" ")), JSON.stringify(d.translations));
      return d.translations.join(" / ");
    }),
    step("Sound trigger hears its sound and nothing else", async () => {
      const py = path.join(OUT, ".koveh-drop/asr/bin/python");
      const { stdout } = await promisify(execFile)(py, [path.join(__dirname, "scripts-e2e", "trigger_check.py"), path.join(__dirname, "src", "asr", "trigger.py")], { timeout: 40000 });
      must(stdout.trim().split("\n").filter(Boolean).length === 2, `fired: ${JSON.stringify(stdout.trim())}`);
      return "2 of 2 whistles, no false alarms";
    }),
    step("Parakeet transcribes speech", async () => {
      const aiff = path.join(OUT, "say.aiff");
      await promisify(execFile)("/usr/bin/say", ["-o", aiff, "Koveh Desk records the meeting on Thursday."], {});
      await promisify(execFile)("/opt/homebrew/bin/ffmpeg", ["-nostdin", "-y", "-i", aiff, recording], {});
      const txt = path.join(OUT, "sample.txt");
      await promisify(execFile)(path.join(OUT, ".koveh-drop/asr/bin/python"), [path.join(OUT, ".koveh-drop/transcribe.py"), "parakeet", recording, txt], { timeout: 45000 });
      const text = fs.readFileSync(txt, "utf8").trim();
      must(/meeting on Thursday/i.test(text), text);
      return text;
    }),
  ]);
}

async function gaze({ js, must, step }) {
  for (const engine of ["mediapipe", "tfmesh"]) {
    await step(`Gaze starts with ${engine}`, async () => {
      await js(`window.desk.gazeStart("${engine}")`);
      const log = path.join(userData, "gaze", "overlay.log");
      let text = "";
      // The first report covers loading the models, so wait for one at working speed.
      for (let t = 0; t < 140 && !/diag fps=(\d\d|[6-9])|Uncaught/.test(text); t += 1) { await wait(250); text = fs.existsSync(log) ? fs.readFileSync(log, "utf8") : ""; }
      must(new RegExp(`boot ${engine} video \\d{3,}`).test(text), text.slice(-200) || "no log");
      const fps = Number(([...text.matchAll(/diag fps=([\d.]+)/g)].pop() || [])[1] || 0);
      must(fps > 5, `no camera frames after the start (fps ${fps})`);
      await js("window.desk.gazeStop()");
      return `${fps} fps`;
    });
  }
}
