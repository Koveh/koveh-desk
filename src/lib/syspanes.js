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

// Title of the front System Settings window, or "" (no Accessibility permission, not open yet).
function title() {
  return new Promise((resolve) =>
    execFile(
      "/usr/bin/osascript",
      ["-e", 'tell application "System Events" to tell process "System Settings" to return name of window 1'],
      { timeout: 3000 },
      (error, stdout) => resolve(error ? "" : String(stdout).trim())
    )
  );
}

async function landedOn(lands, ms) {
  let seen = "";
  for (let t = 0; t < ms; t += 250) {
    await wait(250);
    seen = await title();
    if (seen === lands) return seen;
  }
  return seen;
}

// Checked on macOS 27: a deep link sometimes leaves System Settings where it was (or at the top of
// Privacy & Security) when it is already open on another privacy pane or still starting. So we
// read the window title back and, on a miss, go through a neutral pane and try again.
// Resolves { ok, landed } — landed is the window title the user actually sees ("" if unknown).
async function open(id) {
  const pane = panes()[id];
  if (!pane) return { ok: false, landed: "" };
  let ok = await go(pane.url);
  if (!ok && pane.fallback) ok = await go(pane.fallback);
  if (!ok || process.platform !== "darwin") return { ok, landed: "" };
  let landed = await landedOn(pane.lands, 2500);
  if (landed && landed !== pane.lands) {
    await go("x-apple.systempreferences:com.apple.Network-Settings.extension");
    await wait(400);
    await go(pane.url);
    landed = await landedOn(pane.lands, 2500);
    if (landed !== pane.lands && pane.fallback) {
      await go(pane.fallback);
      landed = await landedOn(pane.lands, 1500);
    }
  }
  return { ok, landed };
}

module.exports = { open, info, panes };
