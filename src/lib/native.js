const fs = require("fs");
const path = require("path");

// Desk's small native helpers. From source, each one is compiled on first use into
// Application Support/koveh-desk/bin (needs Apple's Command Line Tools). A release build ships
// them precompiled in <app>/bin (scripts/build-helpers.js), so people without developer tools
// get every feature too.
const HELPERS = {
  "awake-hold": { src: "awake/hold.c", cc: "clang", flags: ["-O2", "-framework", "IOKit", "-framework", "CoreFoundation"] },
  "layout-switch": { src: "layout/switch.c", cc: "clang", flags: ["-O2", "-framework", "Carbon", "-framework", "CoreGraphics"] },
  "clip-helper": { src: "clip/helper.m", cc: "clang", flags: ["-O2", "-fobjc-arc", "-framework", "AppKit", "-framework", "LocalAuthentication"] },
  "clip-auth": { src: "clips/auth.swift", cc: "swiftc", flags: ["-O"] },
  recorder: { src: "record/recorder.swift", cc: "swiftc", flags: ["-O"] },
  "click-watch": { src: "gaze/native/click-watch.swift", cc: "swiftc", flags: ["-O"] },
  "calendar-helper": { src: "calendar/helper.swift", cc: "swiftc", flags: ["-O"] },
  "screen-helper": { src: "screen/helper.swift", cc: "swiftc", flags: ["-O"] },
};

// The shipped binary, if this is a release build.
function prebuilt(name) {
  const bin = path.join(__dirname, "..", "..", "bin", name);
  return fs.existsSync(bin) ? bin : null;
}

module.exports = { HELPERS, prebuilt };
