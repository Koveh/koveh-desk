"use strict";

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const PRODUCT = "Koveh Desk";
const BUNDLE_ID = "com.koveh.desk";
const HELPERS = [
  { from: "Electron Helper.app", to: `${PRODUCT} Helper.app`, id: `${BUNDLE_ID}.helper` },
  {
    from: "Electron Helper (GPU).app",
    to: `${PRODUCT} Helper (GPU).app`,
    id: `${BUNDLE_ID}.helper.GPU`,
  },
  {
    from: "Electron Helper (Plugin).app",
    to: `${PRODUCT} Helper (Plugin).app`,
    id: `${BUNDLE_ID}.helper.Plugin`,
  },
  {
    from: "Electron Helper (Renderer).app",
    to: `${PRODUCT} Helper (Renderer).app`,
    id: `${BUNDLE_ID}.helper.Renderer`,
  },
];

class MacPackager {
  constructor() {
    this.root = path.join(__dirname, "..");
    this.electronApp = path.join(
      this.root,
      "node_modules",
      "electron",
      "dist",
      "Electron.app"
    );
    this.outDir = path.join(this.root, "dist", "mac");
    this.destApp = path.join(this.outDir, `${PRODUCT}.app`);
  }

  copyPayload() {
    const payload = path.join(this.destApp, "Contents", "Resources", "app");
    fs.rmSync(payload, { recursive: true, force: true });
    fs.mkdirSync(path.join(payload, "src", "lib"), { recursive: true });
    fs.writeFileSync(
      path.join(payload, "package.json"),
      `${JSON.stringify({ name: "koveh-desk", version: require("../package.json").version, main: "src/main.js" }, null, 2)}\n`
    );
    fs.copyFileSync(path.join(this.root, "src", "main.js"), path.join(payload, "src", "main.js"));
    fs.copyFileSync(
      path.join(this.root, "src", "preload.js"),
      path.join(payload, "src", "preload.js")
    );
    fs.copyFileSync(
      path.join(this.root, "src", "gaze-preload.js"),
      path.join(payload, "src", "gaze-preload.js")
    );
    this.runCmd("ditto", [path.join(this.root, "src", "record"), path.join(payload, "src", "record")]);
    this.runCmd("ditto", [
      path.join(this.root, "src", "gaze"),
      path.join(payload, "src", "gaze"),
    ]);
    // Native helpers compiled on first run (clang): keep-awake, layout switch, clipboard.
    for (const dir of ["awake", "layout", "clip", "screen", "calendar", "tv"]) {
      if (fs.existsSync(path.join(this.root, "src", dir))) {
        this.runCmd("ditto", [path.join(this.root, "src", dir), path.join(payload, "src", dir)]);
      }
    }
    // Speech scripts: src/lib/speech-setup.js puts them into ~/.koveh-drop on a new Mac.
    fs.mkdirSync(path.join(payload, "src", "asr"), { recursive: true });
    for (const name of ["engines.py", "live.py", "transcribe.py", "trigger.py"]) {
      fs.copyFileSync(path.join(this.root, "scripts", "asr", name), path.join(payload, "src", "asr", name));
    }
    for (const name of fs.readdirSync(path.join(this.root, "src", "lib"))) {
      fs.copyFileSync(
        path.join(this.root, "src", "lib", name),
        path.join(payload, "src", "lib", name)
      );
    }
    fs.mkdirSync(path.join(payload, "assets"), { recursive: true });
    for (const name of ["tray.png", "tray@2x.png", "tvTemplate.png", "tvTemplate@2x.png", "tvOnTemplate.png", "tvOnTemplate@2x.png"]) {
      fs.copyFileSync(path.join(this.root, "assets", name), path.join(payload, "assets", name));
    }
    this.runCmd("ditto", [fs.realpathSync(path.join(this.root, "out")), path.join(payload, "out")]); // out may be a symlink to out.nosync
    this.copyModules(["@anthropic-ai/sdk"], path.join(payload, "node_modules"));
  }

  // Copies runtime packages and everything they depend on (hoisted npm layout).
  copyModules(names, dest) {
    const seen = new Set();
    const visit = (name) => {
      if (seen.has(name)) return;
      seen.add(name);
      const dir = path.join(this.root, "node_modules", name);
      if (!fs.existsSync(dir)) throw new Error(`missing node_modules/${name} — run npm install`);
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
      Object.keys(pkg.dependencies || {}).forEach(visit);
    };
    names.forEach(visit);
    for (const name of seen) {
      this.runCmd("ditto", [path.join(this.root, "node_modules", name), path.join(dest, name)]);
    }
  }

  electronSource() {
    if (!fs.existsSync(this.electronApp)) {
      throw new Error(`Electron.app missing at ${this.electronApp}`);
    }
    if (!fs.existsSync(path.join(this.root, "out", "index.html"))) {
      throw new Error("out/index.html missing — run next build first");
    }
  }

  plistSet(plist, key, value) {
    const escaped = String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const set = spawnSync(
      "/usr/libexec/PlistBuddy",
      ["-c", `Set :${key} "${escaped}"`, plist],
      { encoding: "utf8" }
    );
    if (set.status === 0) return;
    spawnSync(
      "/usr/libexec/PlistBuddy",
      ["-c", `Add :${key} string "${escaped}"`, plist],
      { encoding: "utf8" }
    );
  }

  pruneLocales() {
    const resources = path.join(this.destApp, "Contents", "Resources");
    for (const name of fs.readdirSync(resources)) {
      if (!name.endsWith(".lproj")) continue;
      if (name === "en.lproj" || name === "en_GB.lproj") continue;
      fs.rmSync(path.join(resources, name), { recursive: true, force: true });
    }
  }

  renameHelpers() {
    const frameworks = path.join(this.destApp, "Contents", "Frameworks");
    for (const helper of HELPERS) {
      const src = path.join(frameworks, helper.from);
      if (!fs.existsSync(src)) continue;
      const stem = helper.from.replace(/\.app$/, "");
      const nextStem = helper.to.replace(/\.app$/, "");
      const execFrom = path.join(src, "Contents", "MacOS", stem);
      const execTo = path.join(src, "Contents", "MacOS", nextStem);
      if (fs.existsSync(execFrom)) fs.renameSync(execFrom, execTo);
      const plist = path.join(src, "Contents", "Info.plist");
      this.plistSet(plist, "CFBundleName", nextStem);
      this.plistSet(plist, "CFBundleIdentifier", helper.id);
      const dest = path.join(frameworks, helper.to);
      if (src !== dest) fs.renameSync(src, dest);
    }
  }

  renameMainBinary() {
    const macos = path.join(this.destApp, "Contents", "MacOS");
    const from = path.join(macos, "Electron");
    const to = path.join(macos, PRODUCT);
    if (fs.existsSync(from)) fs.renameSync(from, to);
  }

  run() {
    this.electronSource();
    fs.mkdirSync(this.outDir, { recursive: true });
    fs.rmSync(this.destApp, { recursive: true, force: true });
    this.runCmd("ditto", [this.electronApp, this.destApp]);
    fs.rmSync(path.join(this.destApp, "Contents", "Resources", "default_app.asar"), {
      force: true,
    });
    this.copyPayload();
    fs.copyFileSync(path.join(this.root, "assets", "icon.icns"), path.join(this.destApp, "Contents", "Resources", "electron.icns"));
    this.renameMainBinary();
    this.renameHelpers();
    this.updateMainPlist();
    this.pruneLocales();
    process.stdout.write(`${this.destApp}\n`);
  }

  runCmd(command, args) {
    const result = spawnSync(command, args, { encoding: "utf8" });
    if (result.status !== 0) {
      throw new Error(`${command} ${args.join(" ")} failed: ${result.stderr || result.stdout}`);
    }
  }

  updateMainPlist() {
    const plist = path.join(this.destApp, "Contents", "Info.plist");
    this.plistSet(plist, "CFBundleDisplayName", PRODUCT);
    this.plistSet(plist, "CFBundleName", PRODUCT);
    this.plistSet(plist, "CFBundleExecutable", PRODUCT);
    this.plistSet(plist, "CFBundleIdentifier", BUNDLE_ID);
    for (const key of ["CFBundleShortVersionString", "CFBundleVersion"]) this.plistSet(plist, key, require("../package.json").version);
    this.plistSet(plist, "LSApplicationCategoryType", "public.app-category.utilities");
    this.plistSet(
      plist,
      "NSCameraUsageDescription",
      "Koveh Desk watches your eyes and hands locally. Video stays on this Mac."
    );
    this.plistSet(
      plist,
      "NSMicrophoneUsageDescription",
      "Koveh Desk records speech drafts on this Mac when you talk."
    );
    this.plistSet(plist, "NSCalendarsFullAccessUsageDescription", "Koveh Desk shows your week next to your meetings. Nothing leaves this Mac.");
    this.plistSet(plist, "NSAppleEventsUsageDescription", "Koveh Desk asks an app to quit when you press Quit in the System page.");
    // TV mirroring finds smart TVs (SSDP) and streams to them. Without this macOS blocks every
    // local-network packet from Desk and its helpers ("No route to host") and never asks.
    this.plistSet(
      plist,
      "NSLocalNetworkUsageDescription",
      "Koveh Desk finds TVs on your Wi-Fi and shows your screen on them."
    );
    spawnSync("/usr/libexec/PlistBuddy", ["-c", "Delete :ElectronAsarIntegrity", plist], {
      encoding: "utf8",
    });
  }
}

new MacPackager().run();
