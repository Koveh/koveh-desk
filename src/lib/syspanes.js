"use strict";

// Every place in Desk that sends you to System Settings goes through here, so the link and the
// words next to it stay true. Each URL below was opened on macOS 27 and the window title read
// back (System Events › name of window 1). What it showed is in `lands`.
//
// Local Network has no anchor any more: Privacy_LocalNetwork (and every spelling tried) opens
// the top of Privacy & Security. So the steps say where to scroll.
const os = require("os");
const { execFile } = require("child_process");

const SEC = "x-apple.systempreferences:com.apple.preference.security?";

// macOS 27 renamed some panes; the steps use the name the user will actually see.
function macMajor() {
  const v = typeof process.getSystemVersion === "function" ? process.getSystemVersion() : "";
  const major = Number(String(v).split(".")[0]);
  if (major) return major;
  const darwin = Number(String(os.release()).split(".")[0]) || 0;
  return darwin >= 25 ? darwin : darwin - 9; // a guess outside Electron, only for the pane names
}

function panes() {
  const new27 = macMajor() >= 27;
  return {
    screen: {
      url: `${SEC}Privacy_ScreenCapture`,
      lands: "Screen & System Audio Recording",
      steps: "Turn on Koveh Desk, then press Restart Desk.",
    },
    microphone: { url: `${SEC}Privacy_Microphone`, lands: "Microphone", steps: "Turn on Koveh Desk." },
    camera: { url: `${SEC}Privacy_Camera`, lands: "Camera", steps: "Turn on Koveh Desk." },
    accessibility: {
      url: `${SEC}Privacy_Accessibility`,
      lands: new27 ? "Device Control and Data Access" : "Accessibility",
      steps: "Turn on Koveh Desk. If it is on but Desk still asks, turn it off and on again.",
    },
    calendars: { url: `${SEC}Privacy_Calendars`, lands: "Calendars", steps: "Turn on Koveh Desk." },
    files: { url: `${SEC}Privacy_AllFiles`, lands: "Full Disk Access", steps: "Turn on Koveh Desk." },
    localNetwork: {
      url: "x-apple.systempreferences:com.apple.preference.security",
      lands: "Privacy & Security",
      steps: "Scroll down to Local Network, open it and turn on Koveh Desk. Then press Search again.",
    },
    accounts: {
      url: "x-apple.systempreferences:com.apple.Internet-Accounts-Settings.extension",
      lands: "Internet Accounts",
      steps: "Add your Google account and turn on Calendars.",
    },
    speech: {
      url: "x-apple.systempreferences:com.apple.Accessibility-Settings.extension?SpokenContent",
      fallback: "x-apple.systempreferences:com.apple.preference.universalaccess?SpeakableItems",
      lands: "Read & Speak",
      steps: "Pick System voice › Manage Voices and download the voices you want.",
    },
    sound: { url: "x-apple.systempreferences:com.apple.Sound-Settings.extension?output", lands: "Sound", steps: "" },
    vpn: { url: "x-apple.systempreferences:com.apple.NetworkExtensionSettingsUI.NESettingsUIExtension", lands: "VPN", steps: "" },
    network: { url: "x-apple.systempreferences:com.apple.Network-Settings.extension", lands: "Network", steps: "" },
    loginItems: { url: "x-apple.systempreferences:com.apple.LoginItems-Settings.extension", lands: "Login Items", steps: "" },
  };
}

function info(id) {
  const pane = panes()[id];
  return pane ? { id, lands: pane.lands, steps: pane.steps } : null;
}

const go = (url) => new Promise((resolve) => execFile("/usr/bin/open", [url], (error) => resolve(!error)));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Already open? (pgrep, not System Events: reading its window title would need one more permission.)
const running = () => new Promise((resolve) => execFile("/usr/bin/pgrep", ["-x", "System Settings"], (error) => resolve(!error)));

// Checked on macOS 27: a deep link can leave System Settings where it was when it is already open
// on another privacy pane. So then go through a neutral pane first.
async function open(id) {
  const pane = panes()[id];
  if (!pane) return { ok: false, landed: "" };
  if (process.platform === "darwin" && (await running())) {
    await go("x-apple.systempreferences:com.apple.Network-Settings.extension");
    await wait(500);
  }
  let ok = await go(pane.url);
  if (!ok && pane.fallback) ok = await go(pane.fallback);
  return { ok, landed: "" };
}

module.exports = { open, info, panes };
