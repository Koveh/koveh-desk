const { clipboard } = require("electron");
const { execFile } = require("child_process");
const workspace = require("./workspace");

// Prompts: a library of prompts as plain files, ~/Documents/Koveh Desk/Prompts/<name>.md.
// Copy one, or give it a global shortcut that pastes it into the app in front. {{clipboard}}
// in a prompt becomes whatever is on the clipboard at that moment.
// Shortcuts are kept in prefs.promptKeys = { "<prompt name>": "Control+Alt+1", ... }.
const STARTERS = {
  "Explain this code":
    "Explain what this code does, for someone who knows the language but not this codebase.\n" +
    "Start with one sentence on its purpose, then walk through the parts that matter. Point out anything surprising or risky.\n\n{{clipboard}}",
  "Review this code":
    "Review this change like a senior engineer. List real problems only, most serious first: bugs, edge cases, security, " +
    "performance, unclear names. For each, say where, why it matters and the fix. Skip style nits.\n\n{{clipboard}}",
  "Write tests":
    "Write tests for this code. Cover the normal case, edge cases and failure paths. Use the test framework the code already uses; " +
    "if unclear, ask. Each test checks one behavior and has a name that says which.\n\n{{clipboard}}",
  "Fix this error":
    "Here is an error and the code around it. Find the cause, not just the line that failed. Explain it in two sentences, " +
    "then give the smallest fix.\n\n{{clipboard}}",
  "Make it plain":
    "Rewrite this text so it is clear and short. Cut filler, clichés and hedging. Prefer concrete facts and verbs over " +
    "adjectives. Keep the meaning and the language of the original.\n\n{{clipboard}}",
  "Summarize":
    "Summarize this in five bullet points or fewer. Lead with the decision or conclusion, then what supports it. " +
    "Keep names, numbers and dates.\n\n{{clipboard}}",
  "Translate naturally":
    "Translate this into English as a native speaker would write it, not word for word. Keep the tone, formatting, names " +
    "and code. If something has no good equivalent, keep it and explain in a note.\n\n{{clipboard}}",
  "Reply to this":
    "Draft a reply to this message. Be friendly and direct, answer every question in it, and end with a clear next step. " +
    "Match the language and how formal it is.\n\n{{clipboard}}",
  "Meeting to actions":
    "From these meeting notes, list: decisions made; action items as \"who — what — by when\"; open questions. " +
    "Do not invent owners or dates; mark them as missing.\n\n{{clipboard}}",
  "Commit message":
    "Write a git commit message for this diff: a subject under 60 characters in the imperative, a blank line, then " +
    "why the change was made and anything a reviewer must know. No filler.\n\n{{clipboard}}",
  "Think it through":
    "Help me decide. Lay out the options, the strongest argument for and against each, what would change the answer, " +
    "and your recommendation with the reason.\n\n{{clipboard}}",
};

class Prompts {
  constructor({ prefs, savePrefs }) {
    this.prefs = prefs;
    this.savePrefs = savePrefs;
    this.registered = [];
    this.errors = [];
  }

  // First open: fill the empty library with the starters, once.
  seed() {
    if (this.prefs().promptsSeeded) return;
    if (workspace.list("prompts").length === 0) {
      for (const [name, text] of Object.entries(STARTERS)) workspace.write("prompts", name, text);
    }
    this.savePrefs({ promptsSeeded: true });
  }

  keys() {
    return { ...(this.prefs().promptKeys || {}) };
  }

  status() {
    return { keys: this.keys(), errors: this.errors };
  }

  applyKeys(globalShortcut) {
    for (const k of this.registered) globalShortcut.unregister(k);
    this.registered = [];
    this.errors = [];
    for (const [name, key] of Object.entries(this.keys())) {
      if (!key) continue;
      let ok = false;
      try {
        ok = globalShortcut.register(key, () => this.use(name, true));
      } catch (_error) {
        ok = false;
      }
      if (ok) this.registered.push(key);
      else this.errors.push(name);
    }
    return this.status();
  }

  setKey(globalShortcut, name, key) {
    const keys = this.keys();
    if (key) {
      for (const [other, k] of Object.entries(keys)) if (k === key && other !== name) delete keys[other]; // one key, one prompt
      keys[name] = key;
    } else {
      delete keys[name];
    }
    this.savePrefs({ promptKeys: keys });
    return this.applyKeys(globalShortcut);
  }

  rename(globalShortcut, from, to) {
    const keys = this.keys();
    if (!keys[from]) return this.status();
    keys[to] = keys[from];
    delete keys[from];
    this.savePrefs({ promptKeys: keys });
    return this.applyKeys(globalShortcut);
  }

  fill(text) {
    return String(text || "").replace(/\{\{\s*clipboard\s*\}\}/g, () => clipboard.readText());
  }

  // Copy the prompt (with the clipboard filled in); paste = also press ⌘V in the app in front.
  use(name, paste) {
    const text = workspace.read("prompts", name);
    if (text == null) return { ok: false, error: "That prompt is gone." };
    clipboard.writeText(this.fill(text));
    if (paste) {
      setTimeout(() => {
        execFile("/usr/bin/osascript", ["-e", 'tell application "System Events" to keystroke "v" using command down'], () => {});
      }, 120);
    }
    return { ok: true };
  }
}

module.exports = { Prompts, STARTERS };
