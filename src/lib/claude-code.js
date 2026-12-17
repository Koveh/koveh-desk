const { spawn, execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Chat through the Claude Code CLI already signed in on this Mac: usage counts toward the user's
// own Claude plan, no API key. Desk never reads or stores the login; it only runs `claude -p`.
// No tools, settings, plugins or MCP servers are loaded, so an answer can only be text.
const BINS = [
  path.join(os.homedir(), ".local", "bin", "claude"),
  path.join(os.homedir(), ".claude", "local", "claude"),
  "/opt/homebrew/bin/claude",
  "/usr/local/bin/claude",
];

function binary() {
  return BINS.find((p) => fs.existsSync(p)) || "";
}

// An API key in the environment would silently win over the plan login.
function cleanEnv() {
  const env = { ...process.env };
  for (const name of Object.keys(env)) if (/^(ANTHROPIC_|CLAUDECODE$|CLAUDE_CODE_)/.test(name)) delete env[name];
  return env;
}

function fail(message) {
  const error = new Error(message);
  error.name = "ClaudeCodeError";
  return error;
}

function args({ model, effort, system }) {
  const out = [
    "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--include-partial-messages", "--verbose",
    "--model", model, "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands",
    "--no-session-persistence", "--system-prompt", system,
  ];
  if (effort) out.push("--effort", effort);
  return out;
}

/** One request. `content` is a list of API content blocks. Returns { done: Promise<text>, abort() }. */
function ask({ model, effort, system, content, onText, bin = binary() }) {
  if (!bin) return { done: Promise.reject(fail("Claude Code is not installed on this Mac.")), abort() {} };
  const proc = spawn(bin, args({ model, effort, system }), { cwd: os.tmpdir(), env: cleanEnv(), stdio: ["pipe", "pipe", "pipe"] });
  let aborted = false;
  const done = new Promise((resolve, reject) => {
    let buf = "";
    let err = "";
    let text = "";
    let result = null;
    proc.stdout.setEncoding("utf8");
    proc.stdout.on("data", (chunk) => {
      const lines = (buf + chunk).split("\n");
      buf = lines.pop();
      for (const line of lines) {
        let event;
        try { event = JSON.parse(line); } catch (_error) { continue; }
        if (event.type === "result") result = event;
        const e = event.type === "stream_event" && event.event;
        if (e && e.type === "content_block_delta" && e.delta.type === "text_delta") {
          text += e.delta.text;
          if (onText) onText(e.delta.text);
        }
      }
    });
    proc.stderr.setEncoding("utf8");
    proc.stderr.on("data", (chunk) => { err = (err + chunk).slice(-2000); });
    proc.stdin.on("error", () => {}); // it died early; "close" reports why
    proc.on("error", (error) => reject(fail(`Claude Code did not start: ${error.message}`)));
    proc.on("close", () => {
      if (aborted) {
        const error = new Error("Stopped.");
        error.name = "AbortError";
        reject(error);
      } else if (result && !result.is_error) {
        resolve(text || result.result || "");
      } else {
        const why = String((result && result.result) || err.trim().split("\n").pop() || "no answer");
        reject(fail(/log ?in|authenticat|oauth|401/i.test(why)
          ? "Claude Code is signed out. Run `claude` in Terminal and sign in."
          : `Claude Code: ${why.slice(0, 280)}`));
      }
    });
  });
  proc.stdin.end(`${JSON.stringify({ type: "user", message: { role: "user", content } })}\n`);
  return { done, abort() { aborted = true; proc.kill("SIGTERM"); } };
}

/** The whole conversation as one user turn: each CLI call is stateless. */
function flatten(messages) {
  const blocks = (m) => (typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content)
    .filter((b) => b.type === "text" || b.type === "image");
  const last = messages[messages.length - 1];
  if (messages.length === 1) return blocks(last);
  const earlier = messages.slice(0, -1).flatMap((m) => [{ type: "text", text: `[${m.role}]` }, ...blocks(m)]);
  return [
    { type: "text", text: "<conversation_so_far>" },
    ...earlier,
    { type: "text", text: "</conversation_so_far>\nAnswer the user's next message:" },
    ...blocks(last),
  ];
}

function loginStatus() {
  const bin = binary();
  return new Promise((resolve) => {
    if (!bin) return resolve({ ok: false, installed: false, plan: "", message: "Claude Code is not installed on this Mac." });
    execFile(bin, ["auth", "status"], { env: cleanEnv(), timeout: 20000 }, (_error, stdout) => {
      let s = {};
      try { s = JSON.parse(stdout); } catch (_e) { /* signed out or an old CLI */ }
      resolve(s.loggedIn
        ? { ok: true, installed: true, plan: s.subscriptionType || "", message: `Claude Code is signed in${s.subscriptionType ? ` (${s.subscriptionType} plan)` : ""}.` }
        : { ok: false, installed: true, plan: "", message: "Claude Code is signed out. Run `claude` in Terminal and sign in." });
    });
  });
}

/**
 * Claude Code's own sign-in, in a Terminal window: it opens the browser and may ask for a code.
 * Desk sees neither the code nor the login. Returns the file to open.
 */
function loginScript(dir, bin = binary()) {
  if (!bin) return "";
  const file = path.join(dir, "Connect Claude.command");
  const quoted = `'${bin.replace(/'/g, "'\\''")}'`;
  fs.writeFileSync(file, `#!/bin/bash\nclear\necho "Sign in to Claude in the browser window that opens."\n${quoted} auth login --claudeai && echo "Connected. You can close this window."\n`, { mode: 0o700 });
  return file;
}

module.exports = { ask, available: () => Boolean(binary()), flatten, loginScript, loginStatus };
