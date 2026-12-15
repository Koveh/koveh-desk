"use strict";

// Desk's own code signature, as macOS sees it.
//
// Why it matters: an Electron app copied together without re-signing keeps Electron's linker
// signature, identifier "Electron", with Info.plist not bound. macOS then files Local Network,
// Accessibility and Screen Recording under a name that is not Koveh Desk: the switch in System
// Settings says "on" and the TV search still gets "No route to host" (tested 2026-12-13, macOS
// 27.2: the same copy failed as "Electron" and worked once signed as com.koveh.desk).
//
// The fix signs ad hoc (no Apple account needed) and pins the designated requirement to the
// bundle id, not the cdhash, so permissions survive the next update instead of resetting.
const { execFile } = require("child_process");

const ID = "com.koveh.desk";
const REQ = `designated => identifier "${ID}"`;

function run(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 120000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) =>
      resolve({ ok: !error, out: `${stdout || ""}${stderr || ""}` })
    );
  });
}

async function status(bundle) {
  if (process.platform !== "darwin" || !/\.app$/.test(bundle || "")) return { ok: true, dev: true };
  const info = await run("/usr/bin/codesign", ["-d", "-v", "-r-", bundle]);
  const identifier = (/^Identifier=(.+)$/m.exec(info.out) || [])[1] || "";
  const bound = !/Info\.plist=not bound/.test(info.out);
  const stable = info.out.includes(`identifier "${ID}"`);
  return { ok: identifier === ID && bound, identifier, bound, stable, bundle };
}

async function fix(bundle) {
  if (!/\.app$/.test(bundle || "")) return { ok: false, error: "Not running from an app bundle." };
  // Finder info and other extended attributes make codesign refuse the bundle.
  await run("/usr/bin/xattr", ["-cr", bundle]);
  const deep = await run("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", bundle]);
  if (!deep.ok) return { ok: false, error: deep.out.trim().split("\n").pop() };
  const outer = await run("/usr/bin/codesign", ["--force", "--sign", "-", `-r=${REQ}`, bundle]);
  if (!outer.ok) return { ok: false, error: outer.out.trim().split("\n").pop() };
  return { ...(await status(bundle)), fixed: true };
}

module.exports = { status, fix, ID, REQ };
