const { app, BrowserWindow, clipboard, globalShortcut, ipcMain, dialog, shell, screen, session, systemPreferences, nativeTheme } = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");
const { AwakeManager, listForeignCaffeinate, listKeepAwakeApps } = require("./lib/awake");
const { Speaker, clampRate } = require("./lib/speak");
const isDev =
  !app.isPackaged &&
  (process.argv.includes("--dev") || process.env.ELECTRON_DEV === "1");
const { compressPath, toolPaths } = require("./lib/compress");
const { SettingsStore } = require("./lib/settings");
const { detectLocalSpeech, lasTrace } = require("./lib/detect");
const { GazeOverlay } = require("./lib/gaze");
const { DropManager } = require("./lib/drop");
const { DropWatcher, DropHud, HudWindow } = require("./lib/hud");
const { CaptureManager } = require("./lib/capture");
const { LiveSession } = require("./lib/live");
const { KeyStore } = require("./lib/keys");
const { ChatSession } = require("./lib/chat");
const { SoundTrigger } = require("./lib/trigger");
const { DockAnimator } = require("./lib/dock");
const { MenuBar } = require("./lib/menu-bar");
const { SystemMonitor, quitApp } = require("./lib/sysmon");
const { DiskAnalyzer, canTrash } = require("./lib/diskscan");
const { FathomMeetings } = require("./lib/fathom");
const { CalendarFeed } = require("./lib/calendar");

const awake = new AwakeManager();
const speaker = new Speaker();
const gaze = new GazeOverlay();
const drop = new DropManager();
let mainWindow = null;
let settings = null;
let dropWatcher = null;
let dropHud = null;
let capture = null;
let live = null;
let keys = null;
let chat = null;
let trigger = null;
let dock = null;
let bar = null;
const sysmon = new SystemMonitor();
const fathom = new FathomMeetings();
const calendar = new CalendarFeed();
const disk = new DiskAnalyzer();
const GAZE_KEYS = ["Control+Alt+G", "Control+Alt+T", "Control+Alt+C", "Control+Alt+R", "Escape"];
const CAPTURE_KEYS = {
  screenshot: "Control+Command+2",
  area: "Control+Command+3",
  record: "Control+Command+4",
  live: "Control+Command+5",
  pause: "Control+Command+6",
};
let captureKeyErrors = [];
// The Finder Quick Action starts Desk with --background just to show the upload pill.
const background = process.argv.includes("--background");

function extraPath() {
  const bits = ["/opt/homebrew/bin", "/usr/local/bin", process.env.PATH || ""];
  process.env.PATH = bits.join(":");
}

function outRoot() {
  return path.join(__dirname, "..", "out");
}

function interceptExportAssets(win) {
  const root = outRoot();
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["file:///*"] }, (details, callback) => {
    let pathname = "";
    try {
      pathname = decodeURIComponent(new URL(details.url).pathname);
    } catch (_error) {
      callback({});
      return;
    }
    if (!pathname.startsWith("/_next/") && !pathname.startsWith("/fonts/")) {
      callback({});
      return;
    }
    const mapped = path.join(root, pathname.slice(1));
    callback({ redirectURL: pathToFileURL(mapped).href });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 780,
    minHeight: 560,
    title: "Koveh Desk",
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 18, y: 18 },
    vibrancy: "sidebar",
    visualEffectState: "followWindow",
    backgroundColor: "#00000000",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
      devTools: isDev,
      spellcheck: false,
    },
    show: true,
  });

  let retries = 0;
  const loadStart = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (isDev) {
      mainWindow.loadURL(process.env.ELECTRON_DEV_URL || "http://127.0.0.1:3000");
      return;
    }
    interceptExportAssets(mainWindow);
    mainWindow.loadFile(path.join(outRoot(), "index.html"));
  };
  loadStart();
  mainWindow.once("ready-to-show", () => {
    if (mainWindow) mainWindow.show();
  });
  mainWindow.show();
  mainWindow.webContents.on("did-fail-load", (_event, code, desc) => {
    if (isDev) {
      console.error("load failed", code, desc);
    }
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.show();
    if (isDev && retries < 90) {
      retries += 1;
      setTimeout(loadStart, 2000);
    }
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
    // The off-screen Dock renderer is a window too, so "window-all-closed" no longer fires on
    // its own; keep the old behaviour of stopping tools when the last real window goes.
    const others = BrowserWindow.getAllWindows().filter((w) => !dock || w !== dock.win);
    if (!others.length) stopTools();
  });
}

function showMain() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return;
  }
  createWindow();
}

function stopAwake() {
  awake.stop();
}

function toggleAwake() {
  if (awake.status().running) {
    awake.stop();
    return;
  }
  const prefs = settings.load();
  awake.start({
    display: prefs.keepDisplay !== false,
    idle: prefs.keepIdle !== false,
    disk: prefs.keepDisk !== false,
    system: prefs.keepSystem !== false,
    timeoutSec: (prefs.defaultTimeoutMin || 0) * 60,
  });
}

function toggleGaze() {
  if (gaze.status().running) {
    settings.merge({ gazeAuto: false });
    gaze.stop();
    return;
  }
  const prefs = settings.load();
  settings.merge({ gazeAuto: true });
  gaze.start(prefs.gazeEngine, gazeStartOptions());
}

async function readClipboard() {
  const text = clipboard.readText().replace(/\s+/g, " ").trim();
  if (!text) return;
  const prefs = settings.load();
  const voices = await speaker.list();
  const voice =
    voices.find((row) => row.id === prefs.ttsVoice) ||
    voices.find((row) => row.model === (prefs.ttsModel || "neural") && row.lang.toLowerCase().startsWith("ru")) ||
    voices[0];
  if (!voice) return;
  return speaker.speak({ voice: voice.id, text, rate: prefs.ttsRate });
}

function registerIpc() {
  ipcMain.handle("awake:start", (_event, options) => awake.start(options || {}));
  ipcMain.handle("awake:stop", () => awake.stop());
  ipcMain.handle("awake:status", async () => {
    const own = awake.status();
    const foreign = await listForeignCaffeinate(own.pid);
    const apps = await listKeepAwakeApps();
    return {
      ...own,
      foreignCaffeinate: foreign,
      keepAwakeApps: apps,
      las: lasTrace(),
    };
  });

  ipcMain.handle("files:pick", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile", "multiSelections"],
      filters: [
        { name: "Images & PDF", extensions: ["jpg", "jpeg", "png", "webp", "heic", "gif", "pdf"] },
        { name: "All", extensions: ["*"] },
      ],
    });
    if (result.canceled) return [];
    return result.filePaths;
  });

  ipcMain.handle("files:compress", async (_event, payload) => {
    const prefs = settings.load();
    const paths = payload.paths || [];
    const options = {
      quality: payload.quality ?? prefs.imageQuality,
      maxWidth: payload.maxWidth ?? prefs.imageMaxWidth,
      preset: payload.preset ?? prefs.pdfPreset,
    };
    const results = [];
    for (const filePath of paths) {
      const item = await compressPath(filePath, options);
      results.push(item);
    }
    return results;
  });

  ipcMain.handle("files:reveal", (_event, filePath) => {
    if (filePath) shell.showItemInFolder(filePath);
    return true;
  });

  ipcMain.handle("files:pick-any", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile", "openDirectory", "multiSelections"],
    });
    return result.canceled ? [] : result.filePaths;
  });
  ipcMain.handle("open:url", (_event, url) => {
    if (/^https:\/\//.test(String(url))) shell.openExternal(url);
    return true;
  });
  ipcMain.handle("system:accent", () => ({
    accent: systemPreferences.getAccentColor ? `#${systemPreferences.getAccentColor().slice(0, 6)}` : null,
    dark: nativeTheme.shouldUseDarkColors,
  }));

  ipcMain.handle("fathom:list", (_event, cursor) => fathom.list(cursor || ""));
  ipcMain.handle("fathom:send", (_event, meeting) => fathom.send(meeting || {}));
  ipcMain.handle("fathom:auto", (_event, on) => fathom.setAuto(on));
  ipcMain.handle("calendar:week", (_event, start) => calendar.week(start || ""));
  ipcMain.handle("calendar:connect", () => calendar.connectGoogle());
  ipcMain.handle("drop:status", () => drop.status());
  ipcMain.handle("drop:enqueue", (_event, paths) => drop.enqueue(paths));
  ipcMain.handle("drop:run", () => drop.runNow());
  ipcMain.handle("drop:retry", (_event, id) => drop.retry(id));
  ipcMain.handle("drop:remove", (_event, id) => drop.remove(id));
  ipcMain.handle("drop:clear-done", () => drop.clearDone());
  ipcMain.handle("drop:config", (_event, patch) => drop.setConfig(patch));
  ipcMain.handle("dock:animate", (_event, on) => {
    settings.merge({ dockAnimated: Boolean(on) });
    if (on) dock.start();
    else dock.stop();
    return Boolean(on);
  });
  ipcMain.handle("system:status", () => sysmon.status());
  ipcMain.handle("system:usage", () => sysmon.usage());
  ipcMain.handle("disk:status", () => disk.status());
  ipcMain.handle("disk:scan", (_event, target) => disk.scan(target || null));
  ipcMain.handle("disk:trash", (_event, target) => disk.trash(String(target)));
  ipcMain.handle("disk:reveal", (_event, target) => disk.reveal(String(target)));
  ipcMain.handle("disk:can-trash", (_event, target) => canTrash(target));
  ipcMain.handle("system:quit", async (_event, name) => {
    const ok = await quitApp(name);
    setTimeout(() => sysmon.refresh(), 1500);
    return ok;
  });
  ipcMain.handle("keys:status", () => keys.status());
  ipcMain.handle("keys:set", (_event, id, value) => {
    keys.set(id, value);
    return keys.status();
  });
  ipcMain.handle("keys:test", () => chat.test());

  ipcMain.handle("chat:status", () => chat.status());
  ipcMain.handle("chat:send", (event, text, attach) =>
    chat.send(text, attach, (msg) => {
      if (!event.sender.isDestroyed()) event.sender.send("chat:event", msg);
    })
  );
  ipcMain.handle("chat:cancel", () => chat.cancel());
  ipcMain.handle("chat:clear", () => chat.clear());

  ipcMain.handle("trigger:status", () => trigger.status());
  ipcMain.handle("trigger:record", (_event, id, n) => trigger.recordTake(String(id), Number(n)));
  ipcMain.handle("trigger:ignore", (_event, n) => trigger.recordIgnore(Number(n)));
  ipcMain.handle("trigger:clear-ignore", () => trigger.clearIgnore());
  ipcMain.handle("trigger:add", (_event, name) => trigger.addSound(name));
  ipcMain.handle("trigger:update", (_event, id, patch) => trigger.updateSound(String(id), patch || {}));
  ipcMain.handle("trigger:remove", (_event, id) => trigger.removeSound(String(id)));
  ipcMain.handle("trigger:enable", (_event, on) => trigger.setEnabled(on));
  ipcMain.handle("trigger:option", (_event, patch) => trigger.setOption(patch || {}));

  ipcMain.handle("live:toggle", () => live.toggle());
  ipcMain.handle("live:command", (_event, cmd, arg) => live.command(cmd, arg));
  ipcMain.handle("capture:status", () => ({ ...capture.status(), keys: captureKeys(), keyErrors: captureKeyErrors }));
  ipcMain.handle("capture:screenshot", (_event, area) => capture.screenshot(Boolean(area)));
  ipcMain.handle("capture:record", () => capture.toggleRecording());
  ipcMain.handle("capture:pause", () => capture.togglePause());
  ipcMain.handle("capture:copy", (_event, name) => capture.copyTranscript(name));
  ipcMain.handle("capture:retranscribe", (_event, name) => capture.retranscribe(name));
  ipcMain.handle("capture:reveal", (_event, dir) => shell.openPath(dir));
  ipcMain.handle("capture:open-settings", (_event, pane) =>
    shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?Privacy_${pane === "mic" ? "Microphone" : "ScreenCapture"}`)
  );
  ipcMain.handle("capture:login-item", (_event, on) => {
    capture.setLoginItem(Boolean(on), appBundlePath());
    return capture.status().loginItem;
  });
  ipcMain.handle("capture:keys", (_event, keys) => {
    settings.merge({ captureKeys: { ...captureKeys(), ...(keys || {}) } });
    registerCaptureKeys();
    return { keys: captureKeys(), keyErrors: captureKeyErrors };
  });

  ipcMain.handle("drop:hud-preview", () => {
    const steps = [
      () => dropHud.queued({ id: "preview", name: "Screenshot.png" }),
      () => dropHud.done({ id: "preview", name: "Screenshot.png" }),
    ];
    steps[0]();
    setTimeout(steps[1], 2600);
    return true;
  });

  ipcMain.handle("settings:get", () => settings.load());
  ipcMain.handle("settings:set", (_event, patch) => settings.merge(patch || {}));

  ipcMain.handle("speech:status", () => ({
    engine: settings.load().speechEngine,
    local: detectLocalSpeech(),
    note: "GigaAM и Parakeet не стартуют сами. Одновременно — никогда.",
  }));
  ipcMain.handle("tts:voices", (_event, refresh) => {
    if (refresh) speaker.voices = [];
    return speaker.list();
  });
  ipcMain.handle("tts:speak", (_event, payload) => speaker.speak(payload || {}));
  ipcMain.handle("tts:stop", () => speaker.stop());
  ipcMain.handle("tts:status", () => speaker.status());
  ipcMain.handle("tts:read", () => readClipboard());
  ipcMain.handle("tts:load", async () => {
    speaker.voices = [];
    const urls = [
      "x-apple.systempreferences:com.apple.Accessibility-Settings.extension?SpokenContent",
      "x-apple.systempreferences:com.apple.preference.universalaccess?SpeakableItems",
    ];
    for (const url of urls) {
      try {
        await shell.openExternal(url);
        return true;
      } catch (_error) {
        // try the next pane
      }
    }
    return false;
  });

  ipcMain.handle("tools:status", () => ({
    compress: toolPaths(),
    speech: detectLocalSpeech(),
    las: lasTrace(),
  }));

  ipcMain.handle("gaze:start", (_event, engine) => {
    settings.merge({ gazeAuto: true, ...(engine ? { gazeEngine: String(engine) } : {}) });
    return gaze.start(engine, gazeStartOptions());
  });
  ipcMain.handle("gaze:stop", () => {
    settings.merge({ gazeAuto: false });
    return gaze.stop();
  });
  ipcMain.handle("gaze:status", () => gaze.status());
  ipcMain.handle("gaze:click", (_event, point) => gaze.clickAt(point || {}));
  ipcMain.handle("gaze:move", (_event, point) => gaze.moveTo(point || {}));
  ipcMain.handle("gaze:calibrate", () => gaze.requestCalibrate());
  ipcMain.handle("gaze:command", (_event, type, extra) => gaze.command({ ...(extra && typeof extra === "object" ? extra : {}), type: String(type) }));
  ipcMain.handle("gaze:key", (_event, name) => gaze.key(String(name)));
  ipcMain.handle("gaze:open-access", () => gaze.openAccessibility());
  ipcMain.handle("gaze:cursor", (_event, on) => {
    settings.merge({ gazeCursor: Boolean(on) });
    return gaze.setCursor(on);
  });
  ipcMain.handle("gaze:options", (_event, patch) => {
    const clean = {};
    for (const key of ["dwell", "ghost", "hands", "learn", "more", "preview", "wink"]) {
      if (patch && patch[key] != null) clean[key] = Boolean(patch[key]);
    }
    if (patch && (patch.scroll === "grab" || patch.scroll === "joystick")) clean.scroll = patch.scroll;
    settings.merge({ gazeOptions: { ...(settings.load().gazeOptions || {}), ...clean } });
    return gaze.setOptions(clean);
  });
  ipcMain.handle("gaze:samples-reset", () => gaze.resetSamples());
  ipcMain.handle("gaze:samples-load", () => gaze.loadSamples());
  ipcMain.on("gaze:samples-save", (_event, rows) => gaze.saveSamples(rows));
  ipcMain.on("gaze:scroll", (_event, dy, dx) => gaze.scroll(dy, dx));
  ipcMain.handle("gaze:drag", (_event, phase, point) => gaze.drag(String(phase), point || {}));
  ipcMain.on("gaze:frame", (_event, payload) => {
    const before = gaze.last.mode;
    gaze.ingest(payload);
    if (gaze.last.mode && !before) globalShortcut.register("Escape", () => gaze.command({ type: "cancel" }));
    if (!gaze.last.mode && before) globalShortcut.unregister("Escape");
  });
  ipcMain.on("gaze:interactive", (_event, on) => gaze.setClickThrough(!on));
}

app.whenReady().then(() => {
  extraPath();
  if (!isDev) {
    process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = "true";
  }
  settings = new SettingsStore(path.join(app.getPath("userData"), "prefs.json"));
  settings.load();
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === "media" || permission === "camera" || permission === "microphone");
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return permission === "media" || permission === "camera" || permission === "microphone";
  });
  const hud = new HudWindow(outRoot(), () => settings.load());
  dropHud = new DropHud(hud, () => settings.load());
  capture = new CaptureManager({
    hud,
    dropHud,
    prefs: () => settings.load(),
    userData: app.getPath("userData"),
    srcRoot: __dirname,
  });
  capture.liveText = (rec) => live.finalText(rec);
  setTimeout(() => capture.recover(), 5000); // after startup, so the window comes up first
  live = new LiveSession({
    capture,
    hud,
    prefs: () => settings.load(),
    savePrefs: (patch) => settings.merge(patch),
    outRoot: outRoot(),
    preload: path.join(__dirname, "preload.js"),
  });
  keys = new KeyStore(path.join(app.getPath("userData"), "keys.json"));
  chat = new ChatSession({
    file: path.join(app.getPath("userData"), "chat.json"),
    keys,
    prefs: () => settings.load(),
    liveText: () => live.text(),
    systemText: () => sysmon.summary(),
  });
  trigger = new SoundTrigger({
    dir: path.join(app.getPath("userData"), "trigger"),
    prefs: () => settings.load(),
    savePrefs: (patch) => settings.merge(patch),
    onTrigger: (action) => runTriggerAction(action),
  });
  trigger.start();
  dock = new DockAnimator({ outRoot: outRoot(), prefs: () => settings.load() });
  dock.start();
  sysmon.start();
  fathom.start();
  // Avatars in the window watch the mouse anywhere on screen: send its position while visible.
  let lastCursor = null;
  setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible() || mainWindow.isMinimized()) return;
    const point = screen.getCursorScreenPoint();
    if (lastCursor && point.x === lastCursor.x && point.y === lastCursor.y) return;
    lastCursor = point;
    mainWindow.webContents.send("cursor", point);
  }, 33);
  registerCaptureKeys();
  if (settings.load().loginItem !== false && !capture.status().loginItem && app.isPackaged) {
    capture.setLoginItem(true, appBundlePath());
  }
  dropWatcher = new DropWatcher(drop, path.join(require("os").homedir(), ".koveh-drop", "queue.db"));
  for (const type of ["queued", "done", "failed", "retry"]) dropWatcher.on(type, (event) => dropHud[type](event));
  dropWatcher.start();
  registerIpc();
  if (background && app.dock) app.dock.hide();
  else createWindow();
  bar = new MenuBar({
    open: showMain,
    awakeOn: () => awake.status().running,
    toggleAwake,
    gazeOn: () => gaze.status().running,
    toggleGaze,
    readClipboard,
    voices: () => speaker.list(),
    speechState: () => {
      const prefs = settings.load();
      return { running: speaker.status().running, voice: prefs.ttsVoice, rate: prefs.ttsRate };
    },
    stopSpeech: () => speaker.stop(),
    setRate: (rate) => settings.merge({ ttsRate: clampRate(rate) }),
    setVoice: (id) => {
      const voice = speaker.voices.find((row) => row.id === id);
      if (!voice) return;
      settings.merge({ ttsVoice: voice.id, ttsModel: voice.model });
    },
    loadVoices: () => {
      speaker.voices = [];
      return shell.openExternal("x-apple.systempreferences:com.apple.Accessibility-Settings.extension?SpokenContent").catch(() =>
        shell.openExternal("x-apple.systempreferences:com.apple.preference.universalaccess?SpeakableItems")
      );
    },
    captureState: () => ({ recording: Boolean(capture.recording), saving: Boolean(capture.saving) }),
    recordScreen: () => capture.screenshot(false),
    recordMeeting: () => capture.toggleRecording(),
  });
  bar.start();
  const gazeKeys = {
    "Control+Alt+G": () => gaze.togglePause(),
    "Control+Alt+T": () => gaze.command({ type: "train" }),
    "Control+Alt+C": () => gaze.command({ type: "calibrate" }),
    "Control+Alt+R": () => gaze.command({ type: "recenter" }),
    "Control+Alt+F": () => gaze.command({ type: "feedback" }),
  };
  Object.entries(gazeKeys).forEach(([key, fn]) => globalShortcut.register(key, fn));
  const prefs = settings.load();
  if (prefs.gazeAuto) gaze.start(prefs.gazeEngine, gazeStartOptions());
  screen.on("display-metrics-changed", () => gaze.syncBounds());
  screen.on("display-added", () => gaze.syncBounds());
  screen.on("display-removed", () => gaze.syncBounds());
});

// What a learned sound does. "live" is the full mode: recording plus the live transcript panel;
// heard again while it runs, it stops the recording (the panel stays with the text).
function runTriggerAction(action) {
  if (action === "screenshot") return capture.screenshot(false);
  if (action === "record") return capture.toggleRecording();
  if (capture.recording && live.win) return capture.stopRecording();
  return live.open();
}

function gazeStartOptions() {
  const prefs = settings.load();
  return { cursor: prefs.gazeCursor !== false, options: prefs.gazeOptions || {} };
}

function captureKeys() {
  return { ...CAPTURE_KEYS, ...((settings && settings.load().captureKeys) || {}) };
}

// ⌃⌘2 / ⌃⌘3 / ⌃⌘4 stay registered while Desk runs, window or not.
function registerCaptureKeys() {
  const actions = {
    screenshot: () => capture.screenshot(false),
    area: () => capture.screenshot(true),
    record: () => capture.toggleRecording(),
    live: () => live.toggle(),
    pause: () => capture.togglePause(),
  };
  for (const key of Object.values(CAPTURE_KEYS)) globalShortcut.unregister(key);
  for (const key of Object.values(captureKeys())) globalShortcut.unregister(key);
  captureKeyErrors = [];
  for (const [action, key] of Object.entries(captureKeys())) {
    if (!key) continue;
    let ok = false;
    try {
      ok = globalShortcut.register(key, actions[action]);
    } catch (_error) {
      ok = false;
    }
    if (!ok) captureKeyErrors.push(action);
  }
}

function appBundlePath() {
  return path.resolve(app.getPath("exe"), "..", "..", "..");
}

function stopTools() {
  GAZE_KEYS.forEach((key) => globalShortcut.unregister(key));
  stopAwake();
  gaze.stop();
  speaker.stop();
}

app.on("window-all-closed", () => {
  stopTools();
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", stopTools);
// Child processes would outlive Desk otherwise; the mic listener above all.
const stopChildren = () => {
  if (bar) bar.stop();
  if (trigger) trigger.stop();
  if (dock && dock.win && !dock.win.isDestroyed()) dock.win.destroy();
  if (live) live.close();
};
app.on("will-quit", stopChildren);
process.on("exit", stopChildren);
app.on("will-quit", stopTools);
app.on("activate", () => {
  if (app.dock) app.dock.show().then(() => dock && dock.start());
  if (!mainWindow) createWindow();
});

process.on("exit", stopTools);
process.on("SIGINT", () => {
  stopTools();
  process.exit(0);
});
process.on("SIGTERM", () => {
  stopTools();
  process.exit(0);
});
