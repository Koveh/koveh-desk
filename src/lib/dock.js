const { app, BrowserWindow, nativeImage } = require("electron");
const fs = require("fs");
const path = require("path");

// Animated Dock icon: scripts/static-ui/dock.html draws the bot off-screen and every painted
// frame becomes the Dock icon. Runs only while Desk is in the Dock (not in --background mode).
const FPS = 12; // a wink is a third of a second; 6 fps turned it into a pop

class DockAnimator {
  constructor({ outRoot, prefs }) {
    this.file = path.join(outRoot, "dock.html");
    this.prefs = prefs;
    this.win = null;
  }

  start() {
    if (this.win || !app.dock || !app.dock.isVisible() || this.prefs().dockAnimated === false) return;
    this.win = new BrowserWindow({
      width: 256,
      height: 256,
      show: false,
      frame: false,
      transparent: true,
      skipTaskbar: true,
      webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, backgroundThrottling: false },
    });
    this.win.webContents.setFrameRate(FPS);
    this.win.webContents.on("paint", (_event, _dirty, image) => {
      if (!image.isEmpty() && app.dock) app.dock.setIcon(image);
    });
    this.win.on("closed", () => (this.win = null));
    this.win.loadFile(this.file);
  }

  stop() {
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
    // Put the still icon back.
    const still = [path.join(process.resourcesPath || "", "electron.icns"), path.join(__dirname, "..", "..", "assets", "icon.png")].find(
      (p) => p && fs.existsSync(p)
    );
    if (still && app.dock) app.dock.setIcon(nativeImage.createFromPath(still));
  }
}

module.exports = { DockAnimator };
