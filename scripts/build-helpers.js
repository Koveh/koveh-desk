#!/usr/bin/env node
// Compile every native helper into <out> (default dist/helpers), for a release build:
//   node scripts/build-helpers.js "dist/mac/Koveh Desk.app/Contents/Resources/app/bin"
// The app uses these instead of compiling on the user's Mac (src/lib/native.js).
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { HELPERS } = require("../src/lib/native");

const out = path.resolve(process.argv[2] || path.join(__dirname, "..", "dist", "helpers"));
fs.mkdirSync(out, { recursive: true });
for (const [name, h] of Object.entries(HELPERS)) {
  const src = path.join(__dirname, "..", "src", h.src);
  const bin = path.join(out, name);
  const cc = h.cc === "swiftc" ? "/usr/bin/swiftc" : "/usr/bin/clang";
  process.stdout.write(`${name} ← ${h.src}\n`);
  execFileSync(cc, [...h.flags, src, "-o", bin], { stdio: "inherit", timeout: 600000 });
}
process.stdout.write(`${Object.keys(HELPERS).length} helpers in ${out}\n`);
