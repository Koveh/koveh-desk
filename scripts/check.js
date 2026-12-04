#!/usr/bin/env node
// npm run check: what every change (and every pull request) must pass.
//   1. Every JavaScript file parses (main process, preload, UI, pages).
//   2. The Markdown preview never lets HTML or javascript: links through.
//   3. Every page in scripts/static-ui registers with a valid id and a create().
// No network, no Electron needed; runs in a second.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
let failed = 0;
const ok = (name) => console.log(`  ok    ${name}`);
const bad = (name, why) => { failed += 1; console.log(`  FAIL  ${name}: ${why}`); };

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return /node_modules|vendor|\.nosync/.test(d.name) ? [] : jsFiles(p);
    return d.name.endsWith(".js") && !d.name.endsWith(".min.js") ? [p] : [];
  });
}

console.log("Syntax");
const files = [...jsFiles(path.join(ROOT, "src")), ...jsFiles(path.join(ROOT, "scripts"))];
for (const f of files) {
  try {
    execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
  } catch (error) {
    bad(path.relative(ROOT, f), String(error.stderr).split("\n").slice(0, 3).join(" "));
  }
}
if (!failed) ok(`${files.length} files parse`);

console.log("Markdown preview");
const md = require("./static-ui/markdown.js");
const cases = [
  ["escapes HTML", "<script>alert(1)</script><img src=x onerror=1>", (h) => !/<script|<img/i.test(h)],
  ["drops javascript: links", "[x](javascript:alert(1))", (h) => !/href="javascript/i.test(h)],
  ["keeps https links", "[k](https://koveh.com)", (h) => h.includes('<a href="https://koveh.com">k</a>')],
  ["no attribute breakout", '[k](https://a.com/"onmouseover="x)', (h) => !/"onmouseover=/.test(h)],
  ["code is literal", "`<b>**x**</b>`", (h) => h.includes("<code>&lt;b&gt;**x**&lt;/b&gt;</code>")],
  ["headings, lists, tables", "# H\n\n- a\n\n| A |\n|---|\n| 1 |", (h) => /<h1>H<\/h1>/.test(h) && /<ul>/.test(h) && /<table>/.test(h)],
];
for (const [name, src, test] of cases) (test(md.render(src)) ? ok : (n) => bad(n, md.render(src)))(name);

console.log("Pages");
const registered = [];
global.window = { DeskPages: { register: (def) => registered.push(def) } };
global.document = { documentElement: { classList: { toggle() {} } } };
const pageFiles = fs.readdirSync(path.join(__dirname, "static-ui")).filter((f) => {
  const text = fs.readFileSync(path.join(__dirname, "static-ui", f), "utf8");
  return f.endsWith(".js") && f !== "pages.js" && text.includes("DeskPages.register(");
});
for (const f of pageFiles) require(path.join(__dirname, "static-ui", f));
const ids = new Set();
for (const p of registered) {
  if (!/^[a-z][a-z0-9-]*$/.test(p.id || "")) bad(`page ${p.id}`, "id must be lower-case letters, digits or -");
  else if (ids.has(p.id)) bad(`page ${p.id}`, "id used twice");
  else if (typeof p.create !== "function" || !p.title) bad(`page ${p.id}`, "needs title and create(api)");
  else ok(`page ${p.id} (${pageFiles.find((f) => fs.readFileSync(path.join(__dirname, "static-ui", f), "utf8").includes(`id: "${p.id}"`))})`);
  ids.add(p.id);
}

console.log(failed ? `\n${failed} failed` : "\nAll good");
process.exit(failed ? 1 : 0);
