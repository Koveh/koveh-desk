#!/usr/bin/env node
// Build what people download: dist/release/Koveh-Desk-mac-arm64.{zip,dmg}.
//   npm run release:mac
// Steps: static UI -> .app (pack-mac.js) -> precompiled native helpers inside it -> ad-hoc
// signature -> zip (for the install script) and dmg (drag to Applications).
// Ad-hoc signed, not notarized: macOS asks once before the first launch (see README).
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const version = require(path.join(root, "package.json")).version;
const app = path.join(root, "dist", "mac", "Koveh Desk.app");
const payload = path.join(app, "Contents", "Resources", "app");
const outDir = path.join(root, "dist", "release");
// Fixed names, so ".../releases/latest/download/Koveh-Desk-mac-arm64.zip" always works.
const base = "Koveh-Desk-mac-arm64";
const run = (cmd, args) => execFileSync(cmd, args, { stdio: "inherit", cwd: root });

run(process.execPath, [path.join(__dirname, "export-static.js")]);
run(process.execPath, [path.join(__dirname, "pack-mac.js")]);
run(process.execPath, [path.join(__dirname, "build-helpers.js"), path.join(payload, "bin")]);

// The version people see in Finder's Get Info and in About.
const plist = path.join(app, "Contents", "Info.plist");
for (const key of ["CFBundleShortVersionString", "CFBundleVersion"]) {
  try { execFileSync("/usr/libexec/PlistBuddy", ["-c", `Set :${key} ${version}`, plist]); } catch (_e) {
    execFileSync("/usr/libexec/PlistBuddy", ["-c", `Add :${key} string ${version}`, plist]);
  }
}
const pkg = path.join(payload, "package.json");
fs.writeFileSync(pkg, JSON.stringify({ ...JSON.parse(fs.readFileSync(pkg, "utf8")), version }, null, 2) + "\n");

// Renaming Electron's binaries broke its signature; sign the whole bundle again (ad hoc).
// Signed in a temp folder: inside an iCloud-synced folder macOS keeps re-adding Finder
// attributes, and codesign refuses a bundle that has them.
const work = fs.mkdtempSync(path.join(require("os").tmpdir(), "koveh-release-"));
const signed = path.join(work, "Koveh Desk.app");
run("/usr/bin/ditto", ["--norsrc", "--noextattr", "--noacl", app, signed]);
run("/usr/bin/xattr", ["-cr", signed]);
run("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", signed]);
run("/usr/bin/codesign", ["--verify", "--deep", "--strict", signed]);

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
run("/usr/bin/ditto", ["-c", "-k", "--norsrc", "--keepParent", signed, path.join(outDir, `${base}.zip`)]);

// DMG: the app and an Applications shortcut, to drag one onto the other.
const stage = path.join(work, "dmg");
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
run("/usr/bin/ditto", [signed, path.join(stage, "Koveh Desk.app")]);
fs.symlinkSync("/Applications", path.join(stage, "Applications"));
run("/usr/bin/hdiutil", ["create", "-volname", "Koveh Desk", "-srcfolder", stage, "-ov", "-format", "UDZO", path.join(outDir, `${base}.dmg`)]);
fs.rmSync(work, { recursive: true, force: true });

for (const f of fs.readdirSync(outDir)) {
  const mb = (fs.statSync(path.join(outDir, f)).size / 1e6).toFixed(1);
  process.stdout.write(`${path.join("dist", "release", f)}  ${mb} MB\n`);
}
