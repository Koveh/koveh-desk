"use strict";

// Renders assets/icon.svg to assets/icon.icns (run with electron: electron scripts/make-icon.js).
const { app, BrowserWindow } = require("electron");
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const svg = fs.readFileSync(path.join(root, "assets", "icon.svg"), "utf8");
const SIZES = [16, 32, 64, 128, 256, 512, 1024];

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1024, height: 1024, show: false, transparent: true, frame: false, webPreferences: { offscreen: true } });
  await win.loadURL(`data:text/html,<body style="margin:0;background:transparent">${encodeURIComponent(svg.replace("<svg ", '<svg width="1024" height="1024" '))}</body>`);
  await new Promise((r) => setTimeout(r, 300));
  const png = (await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 })).toPNG();
  const set = fs.mkdtempSync(path.join(os.tmpdir(), "icon-")) + "/icon.iconset";
  fs.mkdirSync(set);
  const master = path.join(set, "..", "master.png");
  fs.writeFileSync(master, png);
  fs.copyFileSync(master, path.join(root, "assets", "icon.png"));
  for (const size of SIZES.slice(0, -1)) {
    execFileSync("/usr/bin/sips", ["-z", String(size), String(size), master, "--out", path.join(set, `icon_${size}x${size}.png`)]);
    execFileSync("/usr/bin/sips", ["-z", String(size * 2), String(size * 2), master, "--out", path.join(set, `icon_${size}x${size}@2x.png`)]);
  }
  execFileSync("/usr/bin/iconutil", ["-c", "icns", set, "-o", path.join(root, "assets", "icon.icns")]);
  process.stdout.write(`${path.join(root, "assets", "icon.icns")}\n`);
  app.exit(0);
});
