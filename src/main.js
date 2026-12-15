const { app, BrowserWindow, Menu, clipboard, globalShortcut, ipcMain, dialog, shell, screen, session, systemPreferences, nativeTheme } = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");
const { AwakeManager, listForeignCaffeinate, listKeepAwakeApps } = require("./lib/awake");
const { Speaker, clampRate } = require("./lib/speak");
const isDev =
  !app.isPackaged &&
  (process.argv.includes("--dev") || process.env.ELECTRON_DEV === "1");
const { compressPath, toolPaths } = require("./lib/compress");
const { SettingsStore, deskTitle } = require("./lib/settings");
const { detectLocalSpeech, lasTrace } = require("./lib/detect");
const { GazeOverlay } = require("./lib/gaze");
const { DropManager } = require("./lib/drop");
const { DropWatcher, DropHud, HudWindow } = require("./lib/hud");
const { CaptureManager } = require("./lib/capture");
const { LiveSession } = require("./lib/live");
const { Layout } = require("./lib/layout");
const { ClipboardHistory } = require("./lib/clips");
const { KeyStore } = require("./lib/keys");
const { ChatSession } = require("./lib/chat");
const { SoundTrigger } = require("./lib/trigger");
const { DockAnimator } = require("./lib/dock");
const { MenuBar } = require("./lib/menu-bar");
const { SystemMonitor, quitApp } = require("./lib/sysmon");
const { DiskAnalyzer, canTrash } = require("./lib/diskscan");
const { FathomMeetings } = require("./lib/fathom");
const { CalendarFeed } = require("./lib/calendar");
const account = require("./lib/account");
const connectors = require("./lib/connectors");
const { ClipHistory } = require("./lib/cliphistory");
const { GoogleDrive } = require("./lib/gdrive");
const workspace = require("./lib/workspace");
const { WorkTools } = require("./lib/worktools");
const { ScreenTranslator } = require("./lib/screentr");
const { Prompts } = require("./lib/prompts");
const { TvMirror } = require("./lib/tv");
const { TvBar } = require("./lib/tv-bar");
const syspanes = require("./lib/syspanes");
const selfsign = require("./lib/selfsign");
const { VpnManager } = require("./lib/vpn");

const awake = new AwakeManager();
const speaker = new Speaker();
const gaze = new GazeOverlay();
gaze.onLive = () => {
  if (!live) return false;
  live.toggle(); // pinky pinch held: Desk's own dictation (Live transcript)
  return true;
};
const drop = new DropManager();
const gdrive = new GoogleDrive(drop);
let mainWindow = null;
let settings = null;
let dropWatcher = null;
let dropHud = null;
let capture = null;
let live = null;
let layout = null;
let clips = null;
let keys = null;
let chat = null;
let trigger = null;
let dock = null;
let bar = null;
let clip = null;
let work = null;
let screenTr = null;
let prompts = null;
let stWindow = null;
let tv = null;
let tvBar = null;
let vpn = null;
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

// The translated picture: over the whole screen for a screen grab, a window at the mouse for an area.
function showTranslation(result) {
  const { screen } = require("electron");
  if (stWindow && !stWindow.isDestroyed()) stWindow.close();
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  let bounds = display.bounds;
  if (result.mode !== "screen") {
    const area = display.workArea;
    const scale = display.scaleFactor || 2;
    let w = result.width / scale;
    let h = result.height / scale;
    const fit = Math.min(1, (area.width * 0.9) / w, (area.height * 0.9) / h);
    w = Math.max(240, Math.round(w * fit));
    h = Math.max(120, Math.round(h * fit));
    bounds = { x: Math.round(area.x + (area.width - w) / 2), y: Math.round(area.y + (area.height - h) / 2), width: w, height: h };
  }
  stWindow = new BrowserWindow({
    ...bounds,
    frame: false,
    resizable: result.mode !== "screen",
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: result.mode !== "screen",
    roundedCorners: result.mode !== "screen",
    enableLargerThanScreen: true,
    backgroundColor: "#000000",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  if (result.mode === "screen") stWindow.setAlwaysOnTop(true, "screen-saver");
  stWindow.loadFile(path.join(outRoot(), "screentr.html"));
  stWindow.on("closed", () => { stWindow = null; });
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
    title: deskTitle(settings && settings.load()),
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 18, y: 18 },
    visualEffectState: "followWindow",
    // The page paints its own VS Code theme colours, sidebar included; no see-through vibrancy.
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#1F1F1F" : "#FFFFFF",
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
  applyWindowStyle();
  const sendState = () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("win:state", { maximized: mainWindow.isMaximized() });
  };
  for (const ev of ["maximize", "unmaximize", "enter-full-screen", "leave-full-screen"]) mainWindow.on(ev, sendState);
  // Interface size: ⌘+ / ⌘− / ⌘0 by the physical key, so they work on the Russian layout too
  // (the default View menu matches the typed character). The page decides: a focused Board
  // zooms the canvas, anything else zooms the whole interface (ui:zoom).
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || !(input.meta || input.control) || input.alt) return;
    const dir = { Equal: 1, NumpadAdd: 1, Minus: -1, NumpadSubtract: -1, Digit0: 0, Numpad0: 0 }[input.code];
    if (dir === undefined) return;
    event.preventDefault();
    mainWindow.webContents.send("zoom-key", dir);
  });
  mainWindow.webContents.on("did-finish-load", () => {
    const z = Number(settings.load().uiZoom) || 1;
    mainWindow.webContents.setZoomFactor(Math.min(2, Math.max(0.7, z)));
  });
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
    // Keep awake stays on: it lives in the menu bar and is meant to outlast the window.
    if (!others.length) stopTools({ keepAwake: true });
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
    settings.merge({ awakeOn: false });
    return;
  }
  const prefs = settings.load();
  const status = awake.start({
    display: prefs.keepDisplay !== false,
    idle: prefs.keepIdle !== false,
    disk: prefs.keepDisk !== false,
    system: prefs.keepSystem !== false,
    timeoutSec: (prefs.defaultTimeoutMin || 0) * 60,
  });
  settings.merge({ awakeOn: Boolean(status.running) });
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

// TV mirroring: its own menu bar button (src/lib/tv-bar.js) and the TV page (static-ui/tv.js).
function sendToPage(channel, data) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, data);
}

function startVpn() {
  vpn = new VpnManager();
  vpn.on("change", (status) => sendToPage("vpn:event", status));
}

function startTv() {
  tv = new TvMirror(settings);
  tv.on("change", (status) => sendToPage("tv:event", status));
  tvBar = new TvBar(tv, {
    openPage: () => {
      showMain();
      setTimeout(() => sendToPage("desk:go", "tv"), 300);
    },
    networkSettings: () => syspanes.open("localNetwork"),
    askHelp: () => {
      showMain();
      setTimeout(() => sendToPage("tv:help", tv.status()), 300);
    },
  });
  tvBar.start();
  setTimeout(() => tv.scan(), 4000);
}

function registerIpc() {
  ipcMain.handle("tv:status", () => (tv ? tv.status() : null));
  ipcMain.handle("tv:scan", () => (tv ? tv.scan() : null));
  ipcMain.handle("tv:start", (_event, options) => (tv ? tv.start(options || {}) : null));
  ipcMain.handle("tv:stop", () => (tv ? tv.stop() : null));
  ipcMain.handle("tv:set", (_event, patch) => (tv ? tv.setPrefs(patch || {}) : null));
  ipcMain.handle("tv:network-settings", () => syspanes.open("localNetwork"));
  // One door to System Settings for every page: the link is checked, the steps come along.
  ipcMain.handle("sys:pane", async (_event, id) => {
    const r = await syspanes.open(id);
    return { ...syspanes.info(id), landed: r.landed };
  });
  ipcMain.handle("sys:pane-info", (_event, id) => syspanes.info(id));
  ipcMain.handle("desk:relaunch", () => {
    app.relaunch({ args: process.argv.slice(1).filter((a) => a !== "--background") });
    app.exit(0);
  });
  ipcMain.handle("desk:signature", () => selfsign.status(appBundlePath()));
  ipcMain.handle("desk:fix-signature", () => selfsign.fix(appBundlePath()));
  ipcMain.handle("vpn:status", (_event, fresh) => vpn.status(Boolean(fresh)));
  ipcMain.handle("vpn:system", (_event, name, on) => vpn.toggleSystem(name, Boolean(on)));
  ipcMain.handle("vpn:import", (_event, text) => vpn.importText(String(text || "")));
  ipcMain.handle("vpn:refresh", (_event, id) => vpn.refreshSubscription(id));
  ipcMain.handle("vpn:remove", (_event, id) => vpn.remove(id));
  ipcMain.handle("vpn:ping", () => vpn.pingAll());
  ipcMain.handle("vpn:connect", (_event, id, opts) => vpn.connect(id, opts || {}));
  ipcMain.handle("vpn:disconnect", () => vpn.disconnect());
  ipcMain.handle("vpn:set", (_event, patch) => vpn.setPrefs(patch || {}));
  ipcMain.handle("vpn:ip", () => vpn.checkIp());
  ipcMain.handle("vpn:install-core", () => vpn.installCore());
  ipcMain.handle("awake:start", (_event, options) => {
    const status = awake.start(options || {});
    settings.merge({ awakeOn: Boolean(status.running) });
    return status;
  });
  ipcMain.handle("awake:stop", () => {
    const status = awake.stop();
    settings.merge({ awakeOn: false });
    return status;
  });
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
  // Windows-style title bar: the page draws the menus and the window buttons itself.
  ipcMain.handle("win:control", (event, action) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return null;
    if (action === "minimize") win.minimize();
    else if (action === "maximize") win.isMaximized() ? win.unmaximize() : win.maximize();
    else if (action === "close") win.close();
    return { maximized: win.isMaximized() };
  });
  ipcMain.handle("win:menu", () => {
    const menu = Menu.getApplicationMenu();
    return menu ? menu.items.filter((item) => item.visible !== false && item.submenu).map((item) => item.label) : [];
  });
  ipcMain.handle("win:menu-popup", (event, index, x, y) => {
    const menu = Menu.getApplicationMenu();
    const items = menu ? menu.items.filter((item) => item.visible !== false && item.submenu) : [];
    const item = items[Number(index)];
    const win = BrowserWindow.fromWebContents(event.sender);
    if (item && win) item.submenu.popup({ window: win, x: Math.round(Number(x) || 0), y: Math.round(Number(y) || 0) });
    return true;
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
  ipcMain.handle("account:status", () => account.status());
  ipcMain.handle("account:login", async (_event, email, password) => {
    try {
      return await account.login(email, password);
    } catch (_error) {
      return { ok: false, error: "Could not reach koveh.com." };
    }
  });
  ipcMain.handle("account:logout", () => account.logout());
  ipcMain.handle("connectors:status", async () => ({
    account: await account.status(),
    fathom: fathom.installed(),
  }));
  ipcMain.handle("connectors:check", async (_event, id) => {
    try {
      return await connectors.check(id, keys.get(id));
    } catch (_error) {
      return { ok: false, error: "Could not reach that service." };
    }
  });
  ipcMain.handle("calendar:week", (_event, start) => calendar.week(start || ""));
  ipcMain.handle("calendar:connect", () => calendar.connectGoogle());
  ipcMain.handle("drop:status", () => drop.status());
  ipcMain.handle("drop:enqueue", (_event, paths) => drop.enqueue(paths));
  ipcMain.handle("drop:run", () => drop.runNow());
  ipcMain.handle("drop:retry", (_event, id) => drop.retry(id));
  ipcMain.handle("drop:remove", (_event, id) => drop.remove(id));
  ipcMain.handle("drop:clear-done", () => drop.clearDone());
  ipcMain.handle("drop:config", (_event, patch) => drop.setConfig(patch));
  // Boards and Writing: plain files in ~/Documents/Koveh Desk, saved on every change.
  const ws = (fn) => async (_event, ...args) => {
    try {
      return await fn(...args);
    } catch (error) {
      return { ok: false, error: String(error.message || error) };
    }
  };
  ipcMain.handle("ws:list", ws((k) => workspace.list(k)));
  ipcMain.handle("ws:read", ws((k, name) => workspace.read(k, name)));
  ipcMain.handle("ws:write", ws((k, name, text) => workspace.write(k, name, text)));
  ipcMain.handle("ws:create", ws((k, base) => workspace.create(k, base)));
  ipcMain.handle("ws:rename", ws((k, from, to) => workspace.rename(k, from, to)));
  ipcMain.handle("ws:remove", ws((k, name) => workspace.remove(k, name)));
  ipcMain.handle("ws:reveal", ws((k, name) => workspace.reveal(k, name)));
  // Send a board or document to Koveh Drop: it snapshots the file and uploads it to koveh.com,
  // Telegram and Google Drive, and copies it to the synced folder, whichever are set up.
  ipcMain.handle("ws:drop", ws(async (k, name) => {
    if (!drop.installed()) return { ok: false, error: "Koveh Drop is not set up. Open the Koveh Drop pane." };
    const cfg = drop.readConfig();
    const where = [
      cfg.KOVEH !== "0" && cfg.KOVEH_API_KEY ? "koveh.com" : null,
      cfg.GDRIVE === "1" ? "Google Drive" : null,
      cfg.CLOUD_DIR ? "your synced folder" : null,
    ].filter(Boolean);
    if (!where.length) return { ok: false, error: "Drop has nowhere to send yet. Add a key, a synced folder or Google Drive in Koveh Drop." };
    await drop.enqueue([workspace.pathOf(k, name)]);
    return { ok: true, where };
  }));
  ipcMain.handle("win:fullscreen", (event, on) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.setFullScreen(on == null ? !win.isFullScreen() : Boolean(on));
    return win ? win.isFullScreen() : false;
  });
  ipcMain.handle("gdrive:status", () => gdrive.status());
  ipcMain.handle("gdrive:client", (_event, client) => gdrive.setClient(client || {}));
  ipcMain.handle("gdrive:connect", async () => {
    const result = await gdrive.connect();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
    return { ...result, status: await gdrive.status() };
  });
  ipcMain.handle("gdrive:disconnect", () => gdrive.disconnect());
  ipcMain.handle("drop:pick-folder", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Folder that gets a copy of every file",
      properties: ["openDirectory", "createDirectory"],
    });
    return result.canceled ? "" : result.filePaths[0];
  });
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
  // Work: Jira, Notion, Bitbucket, read-only, with the user's own tokens.
  ipcMain.handle("work:status", () => work.status());
  // Screen translator.
  ipcMain.handle("ui:zoom", (event, dir) => {
    const steps = [0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6, 1.8, 2];
    const now = Number(settings.load().uiZoom) || 1;
    let i = steps.reduce((best, s, k) => (Math.abs(s - now) < Math.abs(steps[best] - now) ? k : best), 0);
    i = dir === 0 ? steps.indexOf(1) : Math.min(steps.length - 1, Math.max(0, i + (dir > 0 ? 1 : -1)));
    settings.merge({ uiZoom: steps[i] });
    event.sender.setZoomFactor(steps[i]);
    return steps[i];
  });
  ipcMain.handle("st:status", () => screenTr.status());
  ipcMain.handle("st:set", (_event, patch) => {
    const allowed = {};
    for (const k of ["stEnabled", "stEngine", "stTarget"]) if (patch && k in patch) allowed[k] = patch[k];
    settings.merge(allowed);
    const keyErrors = screenTr.applyKeys(globalShortcut);
    return { keyErrors };
  });
  ipcMain.handle("st:run", (_event, mode) => screenTr.translate(mode === "screen" ? "screen" : "area"));
  ipcMain.handle("st:data", () => screenTr.last);
  ipcMain.handle("st:open-langs", () => shell.openExternal("x-apple.systempreferences:com.apple.Localization-Settings.extension"));
  ipcMain.handle("st:copy", (_event, text) => { require("electron").clipboard.writeText(String(text || "")); return true; });
  // Prompts.
  ipcMain.handle("prompts:status", () => { prompts.seed(); return prompts.status(); });
  ipcMain.handle("prompts:set-key", (_event, name, key) => prompts.setKey(globalShortcut, String(name), key ? String(key) : null));
  ipcMain.handle("prompts:rename", (_event, from, to) => prompts.rename(globalShortcut, String(from), String(to)));
  ipcMain.handle("prompts:use", (_event, name, paste) => {
    if (paste && mainWindow) mainWindow.hide(); // paste goes to the app behind Desk
    return prompts.use(String(name), Boolean(paste));
  });
  ipcMain.handle("work:connect", async (_event, id, input) => {
    try {
      return { ok: true, status: await work.connect(String(id), input) };
    } catch (error) {
      return { ok: false, error: String(error.message || error) };
    }
  });
  ipcMain.handle("work:disconnect", (_event, id) => work.disconnect(String(id)));
  ipcMain.handle("work:items", (_event, id) => work.items(String(id)));

  ipcMain.handle("clip:status", () => clip.status());
  ipcMain.handle("clip:list", (_event, opts) => clip.list(opts || {}));
  ipcMain.handle("clip:unlock", () => clip.unlock());
  ipcMain.handle("clip:lock", () => clip.lock());
  ipcMain.handle("clip:copy", (_event, id) => clip.copy(String(id)));
  ipcMain.handle("clip:paste", (_event, id) => clip.paste(String(id)));
  ipcMain.handle("clip:pin", (_event, id) => clip.pin(String(id)));
  ipcMain.handle("clip:remove", (_event, id) => clip.remove(String(id)));
  ipcMain.handle("clip:sync", () => clip.syncRaycast());
  // Turning history or Raycast on/off restarts the watcher; the rest is read live from prefs.
  ipcMain.handle("clip:settings", (_event, patch) => {
    const clean = {};
    const p = patch || {};
    if (p.clipHistory != null) clean.clipHistory = Boolean(p.clipHistory);
    if (p.clipRaycast != null) clean.clipRaycast = Boolean(p.clipRaycast);
    if (p.clipFree != null) clean.clipFree = Math.max(0, Math.min(1000, Math.floor(Number(p.clipFree) || 0)));
    if (p.clipUnlockMin != null) clean.clipUnlockMin = Math.max(1, Math.min(240, Math.floor(Number(p.clipUnlockMin) || 5)));
    if (p.clipLock === "mac" || p.clipLock === "off") clean.clipLock = p.clipLock;
    // Turning the lock off opens everything, so it needs the same unlock first.
    if (clean.clipLock === "off" && settings.load().clipLock !== "off" && !clip.unlocked()) {
      return clip.unlock().then((r) => {
        if (r.ok) settings.merge(clean);
        return clip.status();
      });
    }
    settings.merge(clean);
    if ("clipHistory" in clean || "clipRaycast" in clean) clip.start();
    return clip.status();
  });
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

  ipcMain.handle("clips:status", () => (clips ? clips.status() : { recent: [], older: [], olderCount: 0, unlocked: false }));
  ipcMain.handle("clips:unlock", () => (clips ? clips.unlock() : { ok: false }));
  ipcMain.handle("clips:lock", () => (clips ? clips.lock() : {}));
  ipcMain.handle("clips:copy", (_event, id) => (clips ? clips.copy(id) : { ok: false }));
  ipcMain.handle("layout:status", () => (layout ? layout.status() : { tap: "off", source: "" }));
  ipcMain.handle("layout:flip", (_event, text) => (layout ? layout.flip(text) : ""));
  ipcMain.handle("layout:fix", () => (layout ? layout.fixSelection() : { ok: false }));
  ipcMain.handle("layout:switch", () => (layout ? layout.switchNow() : { ok: false }));
  ipcMain.handle("layout:access", () => {
    gaze.openAccessibility();
    return true;
  });
  ipcMain.handle("live:toggle", () => live.toggle());
  ipcMain.handle("live:command", (_event, cmd, arg) => live.command(cmd, arg));
  ipcMain.handle("capture:status", () => ({ ...capture.status(), keys: captureKeys(), keyErrors: captureKeyErrors }));
  ipcMain.handle("capture:screenshot", (_event, area) => capture.screenshot(Boolean(area)));
  ipcMain.handle("capture:record", () => capture.toggleRecording());
  ipcMain.handle("capture:pause", () => capture.togglePause());
  ipcMain.handle("capture:copy", (_event, name) => capture.copyTranscript(name));
  ipcMain.handle("capture:retranscribe", (_event, name) => capture.retranscribe(name));
  ipcMain.handle("capture:reveal", (_event, dir) => shell.openPath(dir));
  ipcMain.handle("capture:open-settings", (_event, pane) => syspanes.open(pane === "mic" ? "microphone" : "screen"));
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
  ipcMain.handle("settings:set", (_event, patch) => {
    const next = settings.merge(patch || {});
    applyDeskTitle();
    applyNativeTheme();
    applyWindowStyle();
    return next;
  });
  ipcMain.handle("perms:status", () => permStatus());
  ipcMain.handle("perms:ask", async (_event, id) => {
    await askPerm(id);
    return permStatus();
  });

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
    for (const key of ["dwell", "ghost", "hands", "learn", "more", "preview", "sound", "wink"]) {
      if (patch && patch[key] != null) clean[key] = Boolean(patch[key]);
    }
    if (patch && ["grab", "joystick", "off"].includes(patch.scroll)) clean.scroll = patch.scroll;
    if (patch && ["eyes", "hand", "both"].includes(patch.pointer)) clean.pointer = patch.pointer === "hand" ? "hand" : "eyes";
    if (patch && ["left", "right"].includes(patch.lead)) clean.lead = patch.lead;
    if (patch && ["palm", "finger"].includes(patch.aim)) clean.aim = patch.aim;
    if (patch && patch.actions && typeof patch.actions === "object") {
      const ok = ["", "none", "left", "right", "switcher", "spotlight", "dictation", "live", "back", "forward", "mission", "windows"];
      clean.actions = {};
      for (const finger of ["index", "middle", "ring", "pinky"]) {
        const row = patch.actions[finger];
        if (!row || typeof row !== "object") continue;
        clean.actions[finger] = {};
        for (const kind of ["tap", "hold"]) if (ok.includes(row[kind])) clean.actions[finger][kind] = row[kind];
      }
    }
    settings.merge({ gazeOptions: { ...(settings.load().gazeOptions || {}), ...clean } });
    return gaze.setOptions(clean);
  });
  ipcMain.handle("gaze:samples-reset", () => {
    gazeSent = 0;
    return gaze.resetSamples();
  });
  ipcMain.handle("gaze:samples-load", () => gaze.loadSamples());
  ipcMain.on("gaze:samples-save", (_event, rows) => {
    gaze.saveSamples(rows);
    if (settings.load().gazeShare) uploadGaze(rows);
  });
  ipcMain.handle("models:pull", (_event, id) => pullModel(id));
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
  applyNativeTheme();
  awake.userData = app.getPath("userData");
  awake.src = path.join(__dirname, "awake", "hold.c");
  if (settings.load().awakeOn) toggleAwake();
  // Keep Awake is sticky: if the helper dies, start it again while prefs still say on.
  setInterval(() => {
    try {
      if (!settings || !settings.load().awakeOn) return;
      if (awake.status().running) return;
      const prefs = settings.load();
      awake.start({
        display: prefs.keepDisplay !== false,
        idle: prefs.keepIdle !== false,
        disk: prefs.keepDisk !== false,
        system: prefs.keepSystem !== false,
        timeoutSec: (prefs.defaultTimeoutMin || 0) * 60,
      });
    } catch (_error) {
      /* ignore */
    }
  }, 15000);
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
  clips = new ClipboardHistory({ userData: app.getPath("userData"), srcRoot: __dirname });
  clips.start();
  layout = new Layout({ userData: app.getPath("userData"), srcRoot: __dirname });
  layout.start();
  globalShortcut.register("Control+Alt+L", () => layout.fixSelection());
  live = new LiveSession({
    capture,
    hud,
    prefs: () => settings.load(),
    savePrefs: (patch) => settings.merge(patch),
    outRoot: outRoot(),
    preload: path.join(__dirname, "preload.js"),
  });
  keys = new KeyStore(path.join(app.getPath("userData"), "keys.json"));
  work = new WorkTools(path.join(app.getPath("userData"), "work.json"));
  chat = new ChatSession({
    file: path.join(app.getPath("userData"), "chat.json"),
    keys,
    prefs: () => settings.load(),
    liveText: () => live.text(),
    systemText: () => sysmon.summary(),
    clipHistory: () => (clip ? clip.forChat() : ""),
  });
  // Screen translator: shortcuts only once the user turns it on; the helper compiles on first use.
  screenTr = new ScreenTranslator({
    userData: app.getPath("userData"),
    srcRoot: __dirname,
    prefs: () => settings.load(),
    chat,
    onResult: showTranslation,
  });
  screenTr.applyKeys(globalShortcut);
  prompts = new Prompts({ prefs: () => settings.load(), savePrefs: (patch) => settings.merge(patch) });
  prompts.applyKeys(globalShortcut);
  clip = new ClipHistory({ userData: app.getPath("userData"), srcRoot: __dirname, prefs: () => settings.load() });
  clip.start();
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
    title: () => deskTitle(settings.load()),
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
  startTv();
  startVpn();
  applyDeskTitle();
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

function stopTools(opts = {}) {
  GAZE_KEYS.forEach((key) => globalShortcut.unregister(key));
  globalShortcut.unregister("Control+Alt+L");
  if (!opts.keepAwake) stopAwake();
  gaze.stop();
  speaker.stop();
}

app.on("window-all-closed", () => {
  stopTools({ keepAwake: true });
  if (process.platform !== "darwin") app.quit();
});

let gazeSent = 0;

function uploadGaze(rows) {
  if (!Array.isArray(rows) || rows.length <= gazeSent) return;
  const fresh = rows.slice(gazeSent).slice(-200);
  gazeSent = rows.length;
  const body = Buffer.from(JSON.stringify({ samples: fresh }));
  const req = require("https").request(
    {
      hostname: "koveh.com",
      path: "/api/gaze/samples",
      method: "POST",
      headers: { "content-type": "application/json", "content-length": body.length },
    },
    (res) => res.resume()
  );
  req.on("error", () => {});
  req.end(body);
}

function pullModel(id) {
  const repos = {
    parakeet: "mlx-community/parakeet-tdt-0.6b-v3",
    whisper: "mlx-community/whisper-medium-mlx",
  };
  const py = require("path").join(require("os").homedir(), ".koveh-drop", "asr", "bin", "python");
  const script = id === "gigaam"
    ? "import gigaam; gigaam.load_model('v2_rnnt', fp16_encoder=False, device='cpu')"
    : repos[id]
      ? `from huggingface_hub import snapshot_download; snapshot_download(${JSON.stringify(repos[id])})`
      : "";
  return new Promise((resolve) => {
    if (!script || !require("fs").existsSync(py)) {
      resolve({ ok: false, error: "Speech runtime is not installed." });
      return;
    }
    require("child_process").execFile(py, ["-c", script], { timeout: 30 * 60 * 1000 }, (error) => {
      resolve({ ok: !error, error: error ? String(error.message).split("\n").pop() : "" });
    });
  });
}

// "windows": hide the traffic lights; the page draws a VS Code (Windows) title bar instead.
function applyWindowStyle() {
  if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.setWindowButtonVisibility) return;
  mainWindow.setWindowButtonVisibility(!(settings && settings.load().windowStyle === "windows"));
}

// Title bar, menus and native scrollbars follow the chosen theme's light/dark type.
function applyNativeTheme() {
  const type = settings && settings.load().themeType;
  nativeTheme.themeSource = type === "dark" || type === "light" ? type : "system";
}

function applyDeskTitle() {
  const title = deskTitle(settings && settings.load());
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setTitle(title);
  if (bar && bar.tray) bar.tray.setToolTip(title);
}

const PERMS = [
  { id: "microphone", title: "Microphone", hint: "Your voice in recordings" },
  { id: "screen", title: "Screen recording", hint: "Screenshots and the Mac's audio" },
  { id: "camera", title: "Camera", hint: "Gaze" },
  { id: "accessibility", title: "Accessibility", hint: "Clicks, and sounds that start a recording" },
  { id: "calendar", title: "Calendar", hint: "This Mac's calendars. A Google account is added in System Settings" },
  { id: "speech", title: "Spoken content", hint: "Voices for read aloud" },
];

function permGranted(id) {
  if (id === "microphone") return systemPreferences.getMediaAccessStatus("microphone") === "granted";
  if (id === "screen") return systemPreferences.getMediaAccessStatus("screen") === "granted";
  if (id === "camera") return systemPreferences.getMediaAccessStatus("camera") === "granted";
  if (id === "accessibility") return systemPreferences.isTrustedAccessibilityClient(false);
  return false;
}

function permStatus() {
  return PERMS.map((item) => ({ ...item, granted: permGranted(item.id) }));
}

async function askPerm(id) {
  if (id === "microphone" || id === "camera") {
    try {
      await systemPreferences.askForMediaAccess(id);
    } catch (_error) {
      // the pane below is the fallback
    }
  } else if (id === "screen") {
    await syspanes.open("screen");
  } else if (id === "accessibility") {
    gaze.openAccessibility();
  } else if (id === "calendar") {
    calendar.connectGoogle();
  } else if (id === "speech") {
    await syspanes.open("speech");
  }
  if (id === "microphone" && systemPreferences.getMediaAccessStatus("microphone") !== "granted") {
    await syspanes.open("microphone");
  }
  if (id === "camera" && systemPreferences.getMediaAccessStatus("camera") !== "granted") {
    await syspanes.open("camera");
  }
}

app.on("before-quit", stopTools);
// Child processes would outlive Desk otherwise; the mic listener above all.
const stopChildren = () => {
  if (bar) bar.stop();
  if (vpn) vpn.kill();
  if (trigger) trigger.stop();
  if (dock && dock.win && !dock.win.isDestroyed()) dock.win.destroy();
  if (clips) clips.stop();
  if (layout) layout.stop();
  if (clip) clip.stop();
  if (live) live.close();
  if (tvBar) tvBar.stop();
  if (tv) tv.kill();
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
