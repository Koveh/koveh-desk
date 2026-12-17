const { desktopCapturer, systemPreferences } = require("electron");
const { execFile } = require("child_process");
const syspanes = require("./syspanes");

// Every macOS permission Desk uses, in one place: what it is for, its real state, and how to get it.
//
// state  granted  macOS says yes
//        ask      never answered: the button shows the macOS dialog
//        denied   only System Settings (or "Ask again", which forgets the old answer) can change it
//        restart  asked in this run; macOS applies it when Desk starts again
//        link     no on/off state to read, only a place in System Settings
const ITEMS = [
  { id: "microphone", title: "Microphone", hint: "Your voice in recordings", service: "Microphone", pane: "microphone" },
  { id: "screen", title: "Screen & system audio", hint: "Screenshots, the other side of a call, TV mirroring", service: "ScreenCapture", pane: "screen" },
  { id: "camera", title: "Camera", hint: "Eye and hand control. Video stays on this Mac", service: "Camera", pane: "camera" },
  { id: "accessibility", title: "Accessibility", hint: "Move the pointer, click, paste, ⌃Space", service: "Accessibility", pane: "accessibility" },
  { id: "calendar", title: "Calendar", hint: "Your week on the Fathom page", service: "Calendar", pane: "calendars" },
  { id: "network", title: "Local network", hint: "Find TVs on your Wi-Fi. macOS does not tell apps if it is on", pane: "localNetwork" },
  { id: "speech", title: "Voices", hint: "Better voices for read aloud, a download in System Settings", pane: "speech" },
];
const LIVE_MS = 3000; // how long the calendar answer (a helper process) is reused

class Permissions {
  constructor({ calendar, bundleId = "com.koveh.desk", onGranted = () => {} }) {
    this.calendar = calendar;
    this.bundleId = bundleId;
    this.onGranted = onGranted; // (id) the moment a permission turns on
    this.asked = new Set();
    this.before = {};
    this.cal = { at: 0, state: "ask" };
  }

  async state(id) {
    if (id === "microphone" || id === "camera") {
      const s = systemPreferences.getMediaAccessStatus(id);
      return s === "granted" ? "granted" : s === "not-determined" ? "ask" : "denied";
    }
    if (id === "screen") {
      if (systemPreferences.getMediaAccessStatus("screen") === "granted") return "granted";
      return this.asked.has(id) ? "restart" : "ask";
    }
    if (id === "accessibility") {
      if (systemPreferences.isTrustedAccessibilityClient(false)) return "granted";
      return this.asked.has(id) ? "denied" : "ask";
    }
    if (id === "calendar") {
      if (Date.now() - this.cal.at > LIVE_MS) this.cal = { at: Date.now(), state: await this.calendar.access() };
      return this.cal.state;
    }
    return "link";
  }

  async status() {
    const rows = await Promise.all(ITEMS.map(async ({ id, title, hint, pane }) => {
      const state = await this.state(id);
      const info = syspanes.info(pane) || {};
      return { id, title, hint, state, granted: state === "granted", steps: info.steps || "", pane: info.lands || "" };
    }));
    for (const row of rows) {
      if (row.granted && this.before[row.id] === false) this.onGranted(row.id);
      this.before[row.id] = row.granted;
    }
    return rows;
  }

  /** Ask the way macOS wants it for this permission; System Settings only when a dialog can't help. */
  async ask(id) {
    const item = ITEMS.find((i) => i.id === id);
    if (!item) return;
    const state = await this.state(id);
    if (state === "granted") return;
    this.asked.add(id);
    if ((id === "microphone" || id === "camera") && state === "ask") {
      await systemPreferences.askForMediaAccess(id); // "Don't Allow" is an answer: no Settings window on top
      return;
    }
    if (id === "calendar" && state === "ask") {
      this.cal = { at: Date.now(), state: await this.calendar.ask() };
      return;
    }
    // Both calls put Koveh Desk into the list in System Settings; without them there is no switch.
    if (id === "accessibility") systemPreferences.isTrustedAccessibilityClient(true);
    if (id === "screen") {
      await Promise.race([
        desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1, height: 1 } }).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    }
    await syspanes.open(item.pane);
  }

  /** Forget macOS's saved answer for Desk (a denial, or a switch that is on for an older build), then ask. */
  async again(id) {
    const item = ITEMS.find((i) => i.id === id);
    if (!item || !item.service) return;
    await new Promise((resolve) => execFile("/usr/bin/tccutil", ["reset", item.service, this.bundleId], { timeout: 10000 }, () => resolve()));
    this.cal.at = 0;
    await this.ask(id);
  }
}

module.exports = { ITEMS, Permissions };
