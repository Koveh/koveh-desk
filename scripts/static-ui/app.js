"use strict";

const EMPTY = {
  keepDisplay: true,
  keepIdle: true,
  keepDisk: true,
  keepSystem: true,
  defaultTimeoutMin: 0,
  imageQuality: 70,
  imageMaxWidth: 0,
  pdfPreset: "ebook",
  speechEngine: "none",
  gazeEngine: "tfmesh",
  gazeCursor: true,
  gazeOptions: { dwell: false, hands: true, preview: true, wink: true },
  tools: {},
};

const COPY = {
  awake: { title: "Awake", subtitle: "Keep this Mac from sleeping while you work." },
  files: {
    title: "Files",
    subtitle: "Compress photos and PDFs on this Mac. Nothing leaves the machine.",
  },
  settings: {
    title: "Settings",
    subtitle: "Prefs stay in Application Support. Room for later tools.",
  },
  speech: {
    title: "Speech",
    subtitle: "Draft chat while you talk. Chromium speech until GigaAM weights exist.",
  },
  gaze: {
    title: "Gaze",
    subtitle: "Eyes move the cursor, a pinch clicks. Train once, it remembers.",
  },
  system: {
    title: "System",
    subtitle: "Which apps hold memory and energy. Cached, refreshed every few seconds.",
  },
  chat: {
    title: "Assistant",
    subtitle: "Ask Claude anything. Attach the meeting transcript or your clipboard.",
  },
  keys: {
    title: "API keys",
    subtitle: "Encrypted with your macOS Keychain. Used only to call that provider.",
  },
  record: {
    title: "Record",
    subtitle: "Screenshots and meetings straight to Koveh Drop. Speech is transcribed on this Mac.",
  },
  drop: {
    title: "Koveh Drop",
    subtitle: "Send files to koveh.com/drop and Telegram. Finder: right-click or ⌘1.",
  },
  fathom: {
    title: "Fathom",
    subtitle: "Saved meetings. Send the video and the transcript, with the link, to Koveh Drop.",
  },
};

// SF Symbols-like glyphs on colored squares, the way System Settings lists panes.
const ICONS = {
  awake: {
    color: "linear-gradient(180deg,#ffb340,#ff9500)",
    path: "M12 3a1 1 0 0 1 1 1v1a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1zm0 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm-7 3a1 1 0 1 1 0 2H4a1 1 0 1 1 0-2h1zm15 0a1 1 0 1 1 0 2h-1a1 1 0 1 1 0-2h1zM12 18a1 1 0 0 1 1 1v1a1 1 0 1 1-2 0v-1a1 1 0 0 1 1-1zM6.3 5.3a1 1 0 0 1 1.4 0l.7.7A1 1 0 0 1 7 7.4l-.7-.7a1 1 0 0 1 0-1.4zm10.3 10.3a1 1 0 0 1 1.4 0l.7.7a1 1 0 0 1-1.4 1.4l-.7-.7a1 1 0 0 1 0-1.4zm1.4-10.3a1 1 0 0 1 1.4 1.4l-.7.7A1 1 0 0 1 17.3 6l.7-.7zM7 16.6A1 1 0 0 1 8.4 18l-.7.7a1 1 0 0 1-1.4-1.4l.7-.7z",
  },
  files: {
    color: "linear-gradient(180deg,#5ac8fa,#0a84ff)",
    path: "M7 3h6.6L19 8.4V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm6 1.5V8a1 1 0 0 0 1 1h3.5L13 4.5zM9 13h6a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2zm0 3.5h4a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2z",
  },
  drop: {
    color: "linear-gradient(180deg,#64d2ff,#30b0c7)",
    path: "M7.5 19A5.5 5.5 0 0 1 6.7 8.06 6 6 0 0 1 18.2 9.5 4.75 4.75 0 0 1 17.25 19H13v-5.6l1.8 1.8a1 1 0 0 0 1.4-1.4l-3.5-3.5a1 1 0 0 0-1.4 0l-3.5 3.5a1 1 0 0 0 1.4 1.4l1.8-1.8V19H7.5z",
  },
  system: {
    color: "linear-gradient(180deg,#5ee07c,#28b14c)",
    path: "M8 3a1 1 0 0 1 1 1v1h2V4a1 1 0 1 1 2 0v1h2V4a1 1 0 1 1 2 0v1a2 2 0 0 1 2 2v1h1a1 1 0 1 1 0 2h-1v2h1a1 1 0 1 1 0 2h-1v2h1a1 1 0 1 1 0 2h-1v1a2 2 0 0 1-2 2v1a1 1 0 1 1-2 0v-1h-2v1a1 1 0 1 1-2 0v-1H9v1a1 1 0 1 1-2 0v-1a2 2 0 0 1-2-2v-1H4a1 1 0 1 1 0-2h1v-2H4a1 1 0 1 1 0-2h1V8H4a1 1 0 1 1 0-2h1V7a2 2 0 0 1 2-2V4a1 1 0 0 1 1-1zm1 6a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1H9z",
  },
  keys: {
    color: "linear-gradient(180deg,#ffd60a,#ff9f0a)",
    path: "M14.5 3a6.5 6.5 0 1 1-2.06 12.67L11 17.1V19a1 1 0 0 1-1 1H8.5v1.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2.59a1 1 0 0 1 .29-.7l5.04-5.05A6.5 6.5 0 0 1 14.5 3zm1.5 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  },
  record: {
    color: "linear-gradient(180deg,#ff6961,#ff3b30)",
    path: "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  },
  fathom: {
    color: "linear-gradient(180deg,#7d7aff,#5e5ce6)",
    path: "M4 7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1.2l3.2-1.8a1 1 0 0 1 1.5.9v9.4a1 1 0 0 1-1.5.9L16 15.8V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7z",
  },
  gaze: {
    color: "linear-gradient(180deg,#bf8cff,#8e5cf7)",
    path: "M12 5c4.6 0 8.2 3.4 9.6 6.4a1.4 1.4 0 0 1 0 1.2C20.2 15.6 16.6 19 12 19s-8.2-3.4-9.6-6.4a1.4 1.4 0 0 1 0-1.2C3.8 8.4 7.4 5 12 5zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  },
  speech: {
    color: "linear-gradient(180deg,#ff6482,#ff2d55)",
    path: "M12 2a3.5 3.5 0 0 1 3.5 3.5v6a3.5 3.5 0 1 1-7 0v-6A3.5 3.5 0 0 1 12 2zM6 10.5a1 1 0 0 1 1 1 5 5 0 0 0 10 0 1 1 0 1 1 2 0 7 7 0 0 1-6 6.93V20h2a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2h2v-1.57A7 7 0 0 1 5 11.5a1 1 0 0 1 1-1z",
  },
  settings: {
    color: "linear-gradient(180deg,#a1a1a6,#7c7c80)",
    path: "M10.3 2.6a1 1 0 0 1 1-.6h1.4a1 1 0 0 1 1 .6l.6 1.7 1.3.6 1.7-.7a1 1 0 0 1 1.1.2l1 1a1 1 0 0 1 .2 1.1l-.7 1.7.6 1.3 1.7.6a1 1 0 0 1 .6 1v1.4a1 1 0 0 1-.6 1l-1.7.6-.6 1.3.7 1.7a1 1 0 0 1-.2 1.1l-1 1a1 1 0 0 1-1.1.2l-1.7-.7-1.3.6-.6 1.7a1 1 0 0 1-1 .6h-1.4a1 1 0 0 1-1-.6l-.6-1.7-1.3-.6-1.7.7a1 1 0 0 1-1.1-.2l-1-1a1 1 0 0 1-.2-1.1l.7-1.7-.6-1.3-1.7-.6a1 1 0 0 1-.6-1v-1.4a1 1 0 0 1 .6-1l1.7-.6.6-1.3-.7-1.7a1 1 0 0 1 .2-1.1l1-1a1 1 0 0 1 1.1-.2l1.7.7 1.3-.6.6-1.7zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  },
};

const NAV = [
  { section: null, items: ["awake", "files", "drop", "record", "fathom", "system"] },
  { section: "AI", items: ["chat", "keys"] },
  { section: "Input", items: ["gaze", "speech"] },
  { section: null, items: ["settings"] },
];

const ENGINES = [
  { id: "parakeet", title: "Parakeet v3", hint: "Fastest. English, Russian and 23 more European languages" },
  { id: "whisper", title: "Whisper medium", hint: "Most languages, slower on this Mac" },
  { id: "gigaam", title: "GigaAM", hint: "Russian only, the most accurate for it" },
];

const KEY_GLYPHS = { Control: "⌃", Alt: "⌥", Option: "⌥", Shift: "⇧", Command: "⌘", CommandOrControl: "⌘" };

function keyLabel(accel) {
  return String(accel || "")
    .split("+")
    .map((part) => KEY_GLYPHS[part] || part)
    .join("");
}

function clockText(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const TIMEOUTS = [0, 15, 30, 60, 120, 240];
const PDF_PRESETS = ["screen", "ebook", "printer", "prepress"];

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === "class") node.className = value;
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === "html") node.innerHTML = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  });
  // Every button gets cuelume's tap unless it already names its own cue.
  if (tag === "button" && !node.getAttributeNames().some((name) => name.startsWith("data-cuelume"))) {
    node.setAttribute("data-cuelume-tap", "");
  }
  (children || []).forEach((child) => {
    if (child == null) return;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  });
  return node;
}

function formatBytes(n) {
  if (n == null || Number.isNaN(n)) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let v = Math.abs(n);
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  const digits = v >= 10 || i === 0 ? 0 : 1;
  return `${n < 0 ? "−" : ""}${v.toFixed(digits)} ${units[i]}`;
}

function formatDuration(ms) {
  if (ms == null) return "until you stop";
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

// The Desk avatar: the resting bot from github.com/Dkrillex/grok-icon (MIT). Eyes are holes in
// the body, as in the original; they blink, and look around while the assistant is answering.
let avatarSeq = 0;
function avatar(size, mode) {
  avatarSeq += 1;
  const id = `eyes-${avatarSeq}`;
  const eye = "M-9.3 -11.3A9.3 9.3 0 0 1 0 -20.6L0 -20.6A9.3 9.3 0 0 1 9.3 -11.3L9.3 11.3A9.3 9.3 0 0 1 0 20.6L0 20.6A9.3 9.3 0 0 1 -9.3 11.3Z";
  const span = el("span", { class: `avatar${mode ? ` avatar-${mode}` : ""}`, style: `width:${size}px;height:${size}px` });
  span.innerHTML = `<svg viewBox="-108 -108 216 216" aria-hidden="true"><mask id="${id}"><circle r="100" fill="#fff"/><g class="avatar-eyes"><path d="${eye}" transform="matrix(0.87,-0.33,0.45,0.84,21.42,-43.32)"/><path d="${eye}" transform="matrix(0.64,-0.06,0.45,0.84,62.98,-53.9)"/></g></mask><circle r="100" class="avatar-body" mask="url(#${id})"/></svg>`;
  return span;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Small Markdown subset for chat answers: code blocks, inline code, bold, italics, headings,
// lists and https links. Everything is escaped first, so model output can't inject HTML.
function md(text) {
  const blocks = [];
  let src = escapeHtml(text).replace(/```[\w-]*\n?([\s\S]*?)(```|$)/g, (_m, code) => {
    blocks.push(`<pre><code>${code.replace(/\n$/, "")}</code></pre>`);
    return `\u0000${blocks.length - 1}\u0000`;
  });
  const inline = (t) =>
    t
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" data-external>$1</a>');
  const out = [];
  let list = null;
  for (const line of src.split("\n")) {
    const item = line.match(/^\s*(?:[-*•]|(\d+)\.)\s+(.*)$/);
    if (item) {
      const tag = item[1] ? "ol" : "ul";
      if (!list || list.tag !== tag) {
        if (list) out.push(`</${list.tag}>`);
        list = { tag };
        out.push(`<${tag}>`);
      }
      out.push(`<li>${inline(item[2])}</li>`);
      continue;
    }
    if (list) {
      out.push(`</${list.tag}>`);
      list = null;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) out.push(`<p class="md-h">${inline(heading[2])}</p>`);
    else if (/^\u0000\d+\u0000$/.test(line.trim())) out.push(line.trim());
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push(`</${list.tag}>`);
  return out.join("").replace(/\u0000(\d+)\u0000/g, (_m, i) => blocks[Number(i)]);
}

function icon(id, large) {
  if (id === "chat") {
    const face = large && window.desk_app ? window.desk_app.bot("hero", { size: 46, paper: "#f2efe2" }) : avatar(large ? 44 : 16);
    return el("span", { class: `icon icon-avatar${large ? " icon-lg" : ""}` }, [face]);
  }
  const def = ICONS[id] || ICONS.settings;
  const span = el("span", { class: `icon${large ? " icon-lg" : ""}`, style: `background:${def.color}` });
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${def.path}"/></svg>`;
  return span;
}

const GLYPHS = {
  tap: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6",
  double: "M9 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M15 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  menu: "M5 7h14M5 12h14M5 17h9",
  scroll: "M12 4v16M8.5 7.5 12 4l3.5 3.5M8.5 16.5 12 20l3.5-3.5",
  drag: "M12 3v18M3 12h18M9.5 5.5 12 3l2.5 2.5M9.5 18.5 12 21l2.5-2.5M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5",
  aim: "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4",
  wink: "M4 11c2.4 2.9 5 4.4 8 4.4s5.6-1.5 8-4.4M7 14.5 5.6 16.4M12 15.4v2.4M17 14.5l1.4 1.9",
  dwell: "M12 4a8 8 0 1 1-8 8M12 8v4l2.8 1.8",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6",
  hand: "M8.5 12.5V6a1.5 1.5 0 0 1 3 0v5M11.5 10.5V4.8a1.5 1.5 0 0 1 3 0v5.7M14.5 10.5V6.5a1.5 1.5 0 0 1 3 0V14c0 3.9-2.6 7-6.2 7-2.4 0-3.9-1.1-5.2-3l-2.3-3.5a1.5 1.5 0 0 1 2.4-1.8l2.3 2.3",
  camera: "M3.5 7.5h11v9h-11zM14.5 10.5l6-3v9l-6-3",
  learn: "M12 3.5 3 8l9 4.5L21 8zM6.5 10v4.5c1.5 1.6 3.4 2.4 5.5 2.4s4-.8 5.5-2.4V10",
  data: "M12 4c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
};

function glyph(id) {
  const span = el("span", { class: "glyph", "aria-hidden": "true" });
  span.innerHTML = `<svg viewBox="0 0 24 24"><path d="${GLYPHS[id] || GLYPHS.tap}"/></svg>`;
  return span;
}

function keycaps(text) {
  return el("span", { class: "keys" }, [...text].map((k) => el("span", { class: "keycap" }, [k])));
}

function timeAgo(sec) {
  if (!sec) return "";
  const d = Math.max(0, Date.now() / 1000 - sec);
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  return new Date(sec * 1000).toLocaleDateString();
}

function textField(value, placeholder, onCommit, type) {
  const input = el("input", { class: "field", type: type || "text", value: value || "", placeholder: placeholder || "" });
  let committed = value || "";
  const commit = () => {
    if (input.value === committed) return;
    committed = input.value;
    onCommit(input.value);
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") input.blur();
    if (e.key === "Escape") {
      input.value = committed;
      input.blur();
    }
  });
  input.addEventListener("blur", commit);
  return input;
}

function switchBtn(checked, onChange, label, disabled) {
  return el(
    "button",
    {
      type: "button",
      class: `switch${checked ? " switch-on" : ""}`,
      role: "switch",
      "data-cuelume-toggle": true,
      "aria-checked": String(Boolean(checked)),
      "aria-label": label,
      disabled: disabled || undefined,
      onClick: () => {
        if (!disabled) onChange(!checked);
      },
    },
    [el("span", { class: "switch-thumb" })]
  );
}

class DeskApp {
  constructor(root) {
    this.root = root;
    this.tab = "awake";
    this.settings = { ...EMPTY, tools: {} };
    this.status = null;
    this.tools = null;
    this.speech = null;
    this.gaze = null;
    this.ttsVoices = null;
    this.ttsStale = 0;
    this.reading = false;
    this.speechLines = [];
    this.speechInterim = "";
    this.speechListening = false;
    this.speechRec = null;
    this.results = [];
    this.busy = false;
    this.error = "";
    this.dragOver = false;
    this.timer = null;
    this.ticks = 0;
    this.drop = null;
    this.fathom = null;
    this.fathomExtra = [];
    this.fathomSending = null;
    this.fathomError = "";
    this.cal = null;
    this.calStart = null;
    this.capture = null;
    this.trigger = null;
    this.keys = null;
    this.keyTest = null;
    this.chat = null;
    this.chatStreaming = null; // text of the answer being streamed, or null
    this.chatError = "";
    this.chatDraft = "";
    this.chatAttach = { live: false, clipboard: false, system: false };
    this.sys = null;
    this.sysSort = "mem";
    this.sysOpen = new Set();
    this.sysConfirm = null;
    this.sysView = "memory";
    this.histSpan = "6h";
    this.disk = null;
    this.diskPath = []; // drill-down trail of folder paths in the disk tree
    this.diskConfirm = null;
    this.chatScroll = false;
    this.bots = {}; // animated avatars, kept across re-renders so their animation never restarts
    this.dropBusy = false;
    this.dropDragOver = false;
  }

  desk() {
    return window.desk || null;
  }

  async boot() {
    const api = this.desk();
    if (api && api.systemAccent) {
      const sys = await api.systemAccent();
      if (sys && sys.accent) document.documentElement.style.setProperty("--accent", sys.accent);
    }
    if (api && api.onChat) api.onChat((event) => this.onChatEvent(event));
    window.addEventListener("deskbot-ready", () => this.render());
    if (api && api.onCursor) api.onCursor((p) => window.DeskBot && window.DeskBot.lookAt(p.x, p.y));
    // Links in chat answers open in the browser, never inside Desk.
    document.addEventListener("click", (e) => {
      const link = e.target.closest && e.target.closest("a[data-external]");
      if (!link) return;
      e.preventDefault();
      if (api && api.openUrl) api.openUrl(link.getAttribute("href"));
    });
    await this.refresh();
    this.timer = setInterval(() => this.pollStatus(), 1000);
    this.render();
  }

  // Re-rendering replaces the DOM, so skip while the user types in a field.
  editing() {
    const active = document.activeElement;
    return Boolean(active && ((active.tagName === "INPUT" && active.type !== "range") || active.tagName === "TEXTAREA"));
  }

  async pollStatus() {
    if (!this.desk()) return;
    this.ticks += 1;
    if (this.tab === "record" && this.desk().captureStatus) {
      [this.capture, this.trigger] = await Promise.all([this.desk().captureStatus(), this.desk().triggerStatus()]);
      if (!this.editing()) this.render();
      return;
    }
    if (this.tab === "system" && this.sysView === "disk" && this.desk().diskStatus) {
      if (this.ticks % 2 && this.disk && !this.disk.scanning) return;
      const [disk, usage] = await Promise.all([
        this.desk().diskStatus(),
        this.desk().systemUsage ? this.desk().systemUsage() : [],
      ]);
      this.disk = disk;
      this.usage = usage;
      this.render();
      return;
    }
    if (this.tab === "system" && this.desk().systemStatus) {
      if (this.ticks % 2 && this.sys) return;
      this.sys = await this.desk().systemStatus();
      this.usage = (this.sys && this.sys.usage) || this.usage;
      this.render();
      return;
    }
    if ((this.tab === "chat" || this.tab === "keys") && this.desk().chatStatus) {
      if (this.ticks % 3 && this.chat) return;
      [this.chat, this.keys] = await Promise.all([this.desk().chatStatus(), this.desk().keysStatus()]);
      if (!this.editing() && this.chatStreaming == null) this.render();
      return;
    }
    if (this.tab === "fathom" && this.desk().fathomList) {
      const due = !this.fathom || this.ticks % 20 === 0;
      const calDue = !this.cal || this.ticks % 60 === 0;
      if (!due && !calDue) return;
      if (due) {
        const page = await this.desk().fathomList("");
        const seen = new Set((page.items || []).map((item) => item.id));
        this.fathom = page;
        this.fathomExtra = this.fathomExtra.filter((item) => !seen.has(item.id));
      }
      if (calDue && this.desk().calendarWeek) await this.loadCalendar();
      this.render();
      return;
    }
    if (this.tab === "drop" && this.desk().dropStatus) {
      if (this.ticks % 2) return;
      this.drop = await this.desk().dropStatus();
      if (!this.editing()) this.render();
      return;
    }
    if (this.tab === "awake") {
      this.status = await this.desk().awakeStatus();
      this.render();
      return;
    }
    if (this.tab === "speech" && this.desk().ttsVoices) {
      if (this.ttsStale && this.ticks > this.ttsStale) this.ttsStale = 0;
      const due = !this.ttsVoices || (this.ttsStale && this.ticks % 5 === 0);
      if (due) {
        const next = await this.desk().ttsVoices(Boolean(this.ttsVoices));
        const same =
          this.ttsVoices &&
          next.map((voice) => voice.id).join("\n") === this.ttsVoices.map((voice) => voice.id).join("\n");
        this.ttsVoices = next;
        if (!same) this.render();
      }
      return;
    }
    if (this.tab === "gaze" && this.desk().gazeStatus) {
      this.gaze = await this.desk().gazeStatus();
      this.render();
    }
  }

  async refresh() {
    const api = this.desk();
    if (!api) return;
    const [status, settings, tools, speech, drop] = await Promise.all([
      api.awakeStatus(),
      api.getSettings(),
      api.toolsStatus(),
      api.speechStatus(),
      api.dropStatus ? api.dropStatus() : null,
    ]);
    this.drop = drop;
    this.status = status;
    this.settings = settings;
    this.tools = tools;
    this.speech = speech;
  }

  async patch(next) {
    const api = this.desk();
    if (!api) {
      this.settings = { ...this.settings, ...next, tools: { ...this.settings.tools, ...(next.tools || {}) } };
      this.render();
      return;
    }
    this.settings = await api.setSettings(next);
    this.render();
  }

  async startAwake() {
    const api = this.desk();
    const prefs = api ? await api.getSettings() : this.settings;
    if (api) {
      await api.awakeStart({
        display: prefs.keepDisplay,
        idle: prefs.keepIdle,
        disk: prefs.keepDisk,
        system: prefs.keepSystem,
        timeoutSec: (prefs.defaultTimeoutMin || 0) * 60,
      });
      this.status = await api.awakeStatus();
    } else {
      this.status = { running: true, remainingMs: null, pid: 0 };
    }
    this.render();
  }

  async stopAwake() {
    const api = this.desk();
    if (api) {
      await api.awakeStop();
      this.status = await api.awakeStatus();
    } else {
      this.status = { running: false, remainingMs: null, pid: null };
    }
    this.render();
  }

  async compress(paths) {
    if (!paths || !paths.length) return;
    this.busy = true;
    this.error = "";
    this.render();
    const api = this.desk();
    const out = api
      ? await api.compressFiles({
          paths,
          quality: this.settings.imageQuality,
          maxWidth: this.settings.imageMaxWidth,
          preset: this.settings.pdfPreset,
        })
      : [];
    this.results = out || [];
    const failed = this.results.find((row) => row && row.ok === false);
    if (failed) this.error = failed.error;
    this.busy = false;
    this.render();
  }

  render() {
    const page = COPY[this.tab];
    const running = Boolean(this.status && this.status.running);
    const scroll = this.root.querySelector(".scroll");
    const keep = scroll && this.renderedTab === this.tab ? scroll.scrollTop : 0;
    // Re-rendering replaces the DOM: carry the focused field (and its caret) over by data-focus.
    const active = document.activeElement;
    const focusKey = active && active.dataset ? active.dataset.focus : null;
    const caret = focusKey && "selectionStart" in active ? [active.selectionStart, active.selectionEnd] : null;
    const entering = this.renderedTab !== this.tab;
    this.renderedTab = this.tab;
    this.root.replaceChildren(
      el("div", { class: "shell" }, [
        this.sidebar(running),
        el("main", { class: "main" }, [
          el("div", { class: "scroll" }, [
            el("div", { class: `toolbar${keep > 4 ? " toolbar-scrolled" : ""}` }, [page.title]),
            el("div", { class: `page${entering ? " page-enter" : ""}` }, [
              this.tab === "fathom"
                ? this.calendarHero()
                : el("section", { class: "card hero" }, [
                    icon(this.tab, true),
                    el("div", {}, [
                      el("p", { class: "hero-title" }, [page.title]),
                      el("p", { class: "hero-sub" }, [page.subtitle]),
                    ]),
                  ]),
              this.panel(),
            ]),
          ]),
        ]),
      ])
    );
    const next = this.root.querySelector(".scroll");
    if (next) {
      next.scrollTop = this.chatScroll && this.tab === "chat" ? next.scrollHeight : keep;
      const bar = next.querySelector(".toolbar");
      const edge = () => bar && bar.classList.toggle("toolbar-scrolled", next.scrollTop > 4);
      next.addEventListener("scroll", edge, { passive: true });
      edge();
    }
    this.chatScroll = false;
    if (focusKey) {
      const field = this.root.querySelector(`[data-focus="${focusKey}"]`);
      if (field) {
        field.focus();
        if (caret && field.setSelectionRange) field.setSelectionRange(caret[0], caret[1]);
      }
    }
  }

  sidebar(running) {
    const badge = (id) => {
      if (id !== "drop" || !this.drop || !this.drop.counts) return null;
      const n = this.drop.counts.pending + this.drop.counts.failed;
      return n ? el("span", { class: "badge" }, [String(n)]) : null;
    };
    const item = (id) =>
      el(
        "button",
        {
          type: "button",
          "aria-label": COPY[id].title,
          "aria-current": this.tab === id ? "page" : null,
          "data-cuelume-select": true,
          onClick: () => {
            this.tab = id;
            this.render();
            this.pollStatus();
          },
        },
        [icon(id), el("span", {}, [COPY[id].title]), badge(id)]
      );
    const q = (this.navQuery || "").trim().toLowerCase();
    const hit = (id) => !q || `${COPY[id].title} ${COPY[id].subtitle}`.toLowerCase().includes(q);
    const groups = NAV.map((group) => ({ ...group, items: group.items.filter(hit) })).filter((g) => g.items.length);
    const search = el("input", {
      type: "search",
      placeholder: "Search",
      value: this.navQuery || "",
      "data-focus": "nav-search",
      "aria-label": "Search panes",
      spellcheck: "false",
      onInput: (e) => {
        this.navQuery = e.target.value;
        this.render();
      },
      onKeydown: (e) => {
        if (e.key === "Escape") {
          this.navQuery = "";
          this.render();
        }
        if (e.key === "Enter" && groups.length) {
          this.tab = groups[0].items[0];
          this.navQuery = "";
          this.render();
          this.pollStatus();
        }
      },
    });
    const searchBox = el("div", { class: "search" }, [search]);
    searchBox.insertAdjacentHTML(
      "afterbegin",
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>'
    );
    return el("aside", { class: "sidebar" }, [
      el("div", { class: "brand" }, [
        el("span", { class: "brand-mark" }, [this.bot("brand", { size: 26, paper: "#f6f1dc" })]),
        el("div", {}, [el("p", { class: "brand-name" }, ["Koveh Desk"]), el("p", { class: "brand-sub" }, ["This Mac"])]),
      ]),
      searchBox,
      el(
        "nav",
        { class: "nav" },
        groups.length
          ? groups.flatMap((group) => [
              group.section && !q ? el("p", { class: "nav-section" }, [group.section]) : el("div", { style: "height:8px" }),
              ...group.items.map(item),
            ])
          : [el("p", { class: "nav-empty" }, ["No Results"])]
      ),
      el("p", { class: "sidebar-foot status" }, [
        el("span", { class: `dot${running ? " dot-on" : ""}` }),
        running ? "Awake is on" : "Awake is off",
      ]),
    ]);
  }

  panel() {
    if (this.tab === "files") return this.filesPanel();
    if (this.tab === "settings") return this.settingsPanel();
    if (this.tab === "gaze") return this.gazePanel();
    if (this.tab === "speech") return this.speechPanel();
    if (this.tab === "drop") return this.dropPanel();
    if (this.tab === "fathom") return this.fathomPanel();
    if (this.tab === "record") return this.recordPanel();
    if (this.tab === "chat") return this.chatPanel();
    if (this.tab === "system") return this.systemPanel();
    if (this.tab === "keys") return this.keysPanel();
    return this.awakePanel();
  }

  awakePanel() {
    const running = Boolean(this.status && this.status.running);
    const foreign = (this.status && this.status.foreignCaffeinate) || [];
    const apps = (this.status && this.status.keepAwakeApps) || [];
    const las = this.status && this.status.las;
    const empty = apps.length === 0 && foreign.length === 0;
    return el("div", { class: "stack" }, [
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack-tight" }, [
          el("div", { class: "row" }, [
            el("div", {}, [
              el("p", { class: "status-label" }, ["Status"]),
              el("p", { class: "status-title" }, [
                running ? "Display stays awake" : "Sleep is allowed",
              ]),
              el("p", { class: "copy-quiet status" }, [
                running ? `Remaining ${formatDuration(this.status.remainingMs)}` : "Not running",
              ]),
            ]),
            switchBtn(running, (on) => (on ? this.startAwake() : this.stopAwake()), running ? "Allow sleep" : "Keep awake"),
          ]),
          el("button", { class: `btn btn-lg${running ? "" : " btn-primary"}`, type: "button", style: "align-self:flex-start", onClick: () => (running ? this.stopAwake() : this.startAwake()) }, [
            running ? "Allow sleep" : "Keep awake",
          ]),
        ]),
      ]),
      this.groupBlock("What to keep awake", [
        this.flagRow("Keep display awake", "Stops the screen from sleeping", "keepDisplay"),
        this.flagRow("Keep idle sleep off", "System stays up while idle", "keepIdle"),
        this.flagRow("Keep disk awake", "Prevents idle disk sleep", "keepDisk"),
        this.flagRow("Keep system awake on AC", "Only while plugged in", "keepSystem"),
      ]),
      el("section", { class: "card" }, [
        el("div", { class: "card-body" }, [
          this.slider("Stop after (min)", this.settings.defaultTimeoutMin || 0, 0, 240, 15, (v) =>
            this.patch({ defaultTimeoutMin: v })
          ),
        ]),
      ]),
      this.groupBlock("What else is holding the Mac", [
        empty
          ? el("div", { class: "group-row" }, [
              el("p", { class: "muted" }, [
                "Nothing else is keeping the machine awake. You can start from here.",
              ]),
            ])
          : null,
        ...apps.map((app) =>
          el("div", { class: "group-row" }, [
            el("span", {}, [`${app.comm} `, el("span", { class: "muted status" }, [`pid ${app.pid}`])]),
          ])
        ),
        ...foreign.map((row) =>
          el("div", { class: "group-row" }, [el("span", { class: "mono" }, [`${row.pid} ${row.command}`])])
        ),
        las && las.present
          ? el("div", { class: "group-row" }, [
              el("p", { class: "muted" }, [
                "LAS leftover from 25.08 is on disk. Those files stay untouched.",
              ]),
            ])
          : null,
      ]),
    ]);
  }

  filesPanel() {
    const gs = this.tools && this.tools.compress && this.tools.compress.gs;
    const sips = this.tools && this.tools.compress && this.tools.compress.sips;
    const preset = PDF_PRESETS.indexOf(this.settings.pdfPreset);
    return el("div", { class: "stack" }, [
      el("section", { class: "card" }, [
        el("div", { class: "card-body" }, [
          el(
            "div",
            {
              class: `dropzone${this.dragOver ? " dropzone-hot" : ""}`,
              onDragover: (e) => {
                e.preventDefault();
                if (!this.dragOver) {
                  this.dragOver = true;
                  this.render();
                }
              },
              onDragleave: () => {
                this.dragOver = false;
                this.render();
              },
              onDrop: (e) => {
                e.preventDefault();
                this.dragOver = false;
                const files = Array.from(e.dataTransfer.files || []);
                const paths = files.map((f) => this.desk() && this.desk().pathForFile(f)).filter(Boolean);
                this.compress(paths);
              },
            },
            [
              el("p", { class: "dropzone-title" }, [
                this.busy ? "Compressing…" : this.results.length ? "Drop another file" : "Drop a photo or PDF",
              ]),
              el("p", { class: "copy-quiet" }, ["Save now, compress locally. JPG, PNG, WebP, HEIC, or PDF."]),
              el("button", {
                class: "btn btn-primary btn-lg",
                type: "button",
                style: "margin-top:14px",
                disabled: this.busy || undefined,
                onClick: async () => {
                  const paths = this.desk() ? await this.desk().pickFiles() : [];
                  this.compress(paths);
                },
              }, [this.busy ? "Compressing…" : "Choose files"]),
              el("p", { class: "hint", style: "margin-top:12px" }, [
                this.busy
                  ? "Working on this Mac…"
                  : `sips ${sips ? "ready" : "missing"} · Ghostscript ${gs ? "ready" : "not installed"}`,
              ]),
            ]
          ),
        ]),
      ]),
      gs
        ? null
        : el("p", { class: "muted" }, [
            "PDF compress needs Ghostscript. Install with brew install ghostscript, then reopen Desk.",
          ]),
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack-tight" }, [
          this.slider("JPEG quality", this.settings.imageQuality, 40, 90, 5, (v) =>
            this.patch({ imageQuality: v })
          ),
          this.slider("Max width", this.settings.imageMaxWidth || 0, 0, 2560, 80, (v) =>
            this.patch({ imageMaxWidth: v })
          ),
          this.slider("PDF preset", preset < 0 ? 1 : preset, 0, 3, 1, (v) =>
            this.patch({ pdfPreset: PDF_PRESETS[v] })
          ),
        ]),
      ]),
      this.error ? el("p", { class: "danger" }, [this.error]) : null,
      this.results.length
        ? this.groupBlock("Result", this.results.map((row) => this.resultRow(row)))
        : null,
    ]);
  }

  settingsPanel() {
    const tools = this.settings.tools || {};
    const list = [
      { id: "awake", title: "Keep awake", now: true, hint: "caffeinate on this Mac" },
      { id: "files", title: "Compress files", now: true, hint: "sips and Ghostscript" },
      { id: "gaze", title: "Eye control", now: true, hint: "Gaze cursor, pinch click, hand scroll" },
      { id: "monitor", title: "Process monitor", now: false, hint: "CPU, RAM, GPU later", lock: true },
      { id: "pdfTranslate", title: "Translate PDF", now: false, hint: "No heavy ML in this cut", lock: true },
      { id: "gigaam", title: "GigaAM", now: false, hint: "Russian ASR, opt-in, not with Parakeet" },
      { id: "parakeet", title: "Parakeet", now: false, hint: "Other languages, opt-in, not with GigaAM" },
    ];
    return el("div", { class: "stack" }, [
      this.groupBlock(
        "Tools",
        list.map((tool) =>
          el("div", { class: "group-row" }, [
            el("div", {}, [
              el("p", {}, [tool.title]),
              el("p", { class: "hint" }, [tool.hint]),
            ]),
            el("span", { class: "row-actions" }, [
              tool.now ? null : el("span", { class: "soon" }, ["Opt-in"]),
              switchBtn(
                Boolean(tools[tool.id]),
                (v) => {
                  const next = { ...tools, [tool.id]: v };
                  if (tool.id === "gigaam" && v) next.parakeet = false;
                  if (tool.id === "parakeet" && v) next.gigaam = false;
                  this.patch({ tools: next });
                },
                tool.title,
                Boolean(tool.lock)
              ),
            ]),
          ])
        )
      ),
      this.groupBlock("Avatar", [
        el("div", { class: "group-row" }, [
          el("div", {}, [el("p", {}, ["Animated Dock icon"]), el("p", { class: "hint" }, ["The bot plays its animations in the Dock while Desk is open"])]),
          switchBtn(this.settings.dockAnimated !== false, (on) => {
            this.desk().dockAnimate(on);
            this.patch({ dockAnimated: on });
          }, "Animated Dock icon"),
        ]),
      ]),
      this.groupBlock("Sound", [
        el("div", { class: "group-row" }, [
          el("div", {}, [el("p", {}, ["Interface sounds"]), el("p", { class: "hint" }, ["Soft clicks on buttons and switches (cuelume, Press)"])]),
          switchBtn(this.settings.uiSounds !== false, (on) => {
            if (window.deskSounds) window.deskSounds.setEnabled(on);
            this.patch({ uiSounds: on });
          }, "Interface sounds"),
        ]),
      ]),
      this.groupBlock("About", [
        el("div", { class: "group-row" }, [
          el("p", { class: "muted" }, [
            "Production build: Electron loads static files from out/. Prefs live in Application Support.",
          ]),
        ]),
        el("div", { class: "group-row" }, [
          el("button", {
            class: "btn",
            type: "button",
            onClick: () =>
              this.patch({
                keepDisplay: true,
                keepIdle: true,
                keepDisk: true,
                keepSystem: true,
                defaultTimeoutMin: 0,
                imageQuality: 70,
                imageMaxWidth: 0,
                pdfPreset: "ebook",
                speechEngine: "none",
              }),
          }, ["Reset awake and compress flags"]),
        ]),
      ]),
    ]);
  }

  gazePanel() {
    const g = this.gaze || {};
    const running = Boolean(g.running);
    const opts = { ...EMPTY.gazeOptions, ...(this.settings.gazeOptions || {}), ...(g.options || {}) };
    const trained = g.samples > 0;
    const cmd = (type) => () => this.desk() && this.desk().gazeCommand && this.desk().gazeCommand(type);
    const row = (glyphId, title, hint, control) =>
      el("div", { class: "group-row" }, [
        el("div", { class: "row-lead" }, [
          glyphId ? glyph(glyphId) : null,
          el("div", { class: "row-main" }, [el("p", {}, [title]), hint ? el("p", { class: "hint" }, [hint]) : null]),
        ]),
        control || null,
      ]);
    const iconed = (label, rows, foot) => {
      const block = this.groupBlock(label, rows, foot);
      block.querySelector(".group").classList.add("group-iconed");
      return block;
    };
    const live = (on, warn) => el("span", { class: `dot${on ? " dot-on" : warn ? " dot-warn" : ""}` });
    const gestureLabel = { drag: "Dragging", scroll: "Scrolling", down: "Pinched" }[g.gesture] || "";
    const title = !running
      ? "Eye control is off"
      : g.mode
        ? `Training · ${g.mode}`
        : g.paused
          ? "Paused"
          : gestureLabel || (g.face ? "Following your eyes" : "Looking for your face…");
    const sub = !running
      ? trained
        ? "Trained and ready. Turn it on to pick up where you left off."
        : "Turn it on, then Train: follow the dot for 45 seconds."
      : g.paused
        ? "⌃⌥G resumes."
        : trained
          ? "Pinch to click. Pinch and hold to scroll or drag."
          : "Not trained yet: press Train and follow the dot.";

    return el("div", { class: "stack" }, [
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack-tight" }, [
          el("div", { class: "row" }, [
            el("div", {}, [
              el("p", { class: "status-label" }, ["Status"]),
              el("p", { class: "status-title" }, [title]),
              el("p", { class: "copy-quiet" }, [sub]),
            ]),
            switchBtn(running, (on) => (on ? this.startGaze() : this.stopGaze()), running ? "Turn eye control off" : "Turn eye control on"),
          ]),
          el("div", { class: "pill-row" }, [
            el("button", { class: "btn btn-lg btn-primary", type: "button", disabled: !running, onClick: cmd("train") }, ["Train"]),
            el("button", { class: "btn btn-lg", type: "button", disabled: !running, onClick: cmd("calibrate") }, ["Calibrate"]),
            el("button", { class: "btn btn-lg", type: "button", disabled: !running || !trained, onClick: cmd("test") }, ["Test accuracy"]),
          ]),
        ]),
      ]),
      running
        ? el("div", { class: "stats" }, [
            el("div", { class: "stat" }, [
              el("p", { class: "stat-value" }, [live(g.face, true), g.face && g.distanceCm ? `${Math.round(g.distanceCm)} cm` : "—"]),
              el("p", { class: "stat-label" }, [g.face ? "Face distance" : "No face"]),
            ]),
            el("div", { class: "stat" }, [
              el("p", { class: "stat-value" }, [live(g.hand), g.hand ? gestureLabel || "Ready" : "—"]),
              el("p", { class: "stat-label" }, ["Hand"]),
            ]),
            el("div", { class: "stat" }, [
              el("p", { class: "stat-value" }, [g.accuracy ? `±${g.accuracy.px} px` : "—"]),
              el("p", { class: "stat-label" }, [g.accuracy ? "Accuracy" : "Run Test accuracy"]),
            ]),
            el("div", { class: "stat" }, [
              el("p", { class: "stat-value" }, [live(g.fps >= 20, g.fps > 0), g.fps ? `${g.fps} fps` : "—"]),
              el("p", { class: "stat-label" }, [g.fps && g.fps < 20 ? "Slow: try MediaPipe" : "Tracking speed"]),
            ]),
          ])
        : null,
      iconed("Control", [
        row("eye", "Eyes move the pointer", "Off: only the dot follows your eyes. Touching the trackpad hands control back for 1.5 s.",
          switchBtn(this.settings.gazeCursor !== false, (on) => this.setGazeCursor(on), "Eyes move the pointer")),
        row("hand", "Hand gestures", "Pinch, scroll and drag with one hand in front of the camera.",
          switchBtn(opts.hands, (on) => this.setGazeOption("hands", on), "Hand gestures")),
        row("wink", "Wink to click", "Wink twice: left eye clicks, right eye right-clicks. Normal blinks never count.",
          switchBtn(opts.wink, (on) => this.setGazeOption("wink", on), "Wink to click")),
        row("dwell", "Dwell to click", "Rest your eyes on one spot: a ring fills and it clicks. Paused while a hand is up.",
          switchBtn(opts.dwell, (on) => this.setGazeOption("dwell", on), "Dwell to click")),
        row("aim", "Face model", "Both run on this Mac. MediaPipe shares the hand model's runtime and is usually faster; retrain after switching.",
          el("div", { class: "segmented" }, [["tfmesh", "TF.js"], ["mediapipe", "MediaPipe"]].map(([id, label]) =>
            el("button", { type: "button", class: `seg${(this.settings.gazeEngine || "tfmesh") === id ? " seg-on" : ""}`, onClick: () => this.setGazeEngine(id) }, [label])))),
        row("camera", "Camera preview", "Small picture-in-picture in the corner while eye control runs.",
          switchBtn(opts.preview, (on) => this.setGazeOption("preview", on), "Camera preview")),
      ]),
      iconed("Gestures", [
        row("tap", "Click", "Tap thumb and index finger together. The pointer shrinks when a pinch is about to land."),
        row("double", "Double click", "Two quick pinches in the same place."),
        row("menu", "Right click", "Tap thumb and middle finger."),
        row("scroll", "Scroll", "Pinch thumb and index, hold, then move your hand. A small joystick shows direction and speed; whatever is under the pointer scrolls."),
        row("drag", "Drag", "Pinch thumb and middle, hold, move, open your fingers to drop."),
        row("aim", "Fine aim", "Move an open hand: it nudges the pointer from where your eyes put it."),
      ], "Clicks land where the pointer was when your fingers closed, and snap to the nearest button within ~45 pt."),
      this.groupBlock("Keyboard", [
        row(null, "Pause or resume", null, keycaps("⌃⌥G")),
        row(null, "Train: follow the moving dot", null, keycaps("⌃⌥T")),
        row(null, "Calibrate: 13 fixed dots", null, keycaps("⌃⌥C")),
        row(null, "Correct drift: look at the pointer, press", null, keycaps("⌃⌥R")),
        row(null, "Cancel training", null, el("span", { class: "keycap" }, ["esc"])),
      ]),
      iconed("Training data", [
        row("learn", "Learns from your clicks", "Every real mouse or trackpad click while eye control is on becomes a sample: you look where you click."),
        row(
          "data",
          trained ? `${g.samples.toLocaleString()} samples` : "No samples yet",
          "Kept in Application Support/koveh-desk/gaze. The model retrains on all of them.",
          this.gazeConfirm
            ? el("span", { class: "row-actions" }, [
                el("button", { class: "btn btn-sm", type: "button", onClick: () => { this.gazeConfirm = false; this.render(); } }, ["Cancel"]),
                el("button", { class: "btn btn-sm btn-danger", type: "button", onClick: () => this.resetGaze() }, ["Delete All"]),
              ])
            : el("button", { class: "btn btn-sm", type: "button", disabled: !trained, onClick: () => { this.gazeConfirm = true; this.render(); } }, ["Reset…"])
        ),
      ]),
      g.error ? el("p", { class: "danger" }, [g.error]) : null,
    ]);
  }

  async setGazeEngine(id) {
    if ((this.settings.gazeEngine || "tfmesh") === id) return;
    const api = this.desk();
    const running = Boolean(this.gaze && this.gaze.running);
    this.settings = api ? await api.setSettings({ gazeEngine: id }) : { ...this.settings, gazeEngine: id };
    if (running && api) {
      await api.gazeStop();
      this.gaze = await api.gazeStart(id);
    }
    this.render();
  }

  async setGazeOption(key, on) {
    const api = this.desk();
    this.settings.gazeOptions = { ...EMPTY.gazeOptions, ...(this.settings.gazeOptions || {}), [key]: on };
    if (api && api.gazeOptions) this.gaze = await api.gazeOptions({ [key]: on });
    this.render();
  }

  async setGazeCursor(on) {
    const api = this.desk();
    this.settings.gazeCursor = on;
    if (api && api.gazeCursor) this.gaze = await api.gazeCursor(on);
    this.render();
  }

  async resetGaze() {
    this.gazeConfirm = false;
    const api = this.desk();
    if (api && api.gazeReset) this.gaze = await api.gazeReset();
    this.render();
  }

  async startGaze() {
    const api = this.desk();
    if (api && api.gazeStart) this.gaze = await api.gazeStart(this.settings.gazeEngine || "tfmesh");
    this.render();
  }

  async stopGaze() {
    const api = this.desk();
    if (api && api.gazeStop) this.gaze = await api.gazeStop();
    this.render();
  }

  async readAloud() {
    const api = this.desk();
    if (!api || !api.ttsRead) return;
    if (this.reading) {
      this.reading = false;
      if (api.ttsStop) await api.ttsStop();
      this.render();
      return;
    }
    this.reading = true;
    this.render();
    await api.ttsRead();
    this.reading = false;
    this.render();
  }

  readingBlock() {
    const voices = this.ttsVoices || [];
    const model = this.settings.ttsModel || "neural";
    const rate = Number(this.settings.ttsRate) || 0.5;
    const models = [
      { id: "neural", title: "Neural" },
      { id: "compact", title: "Compact" },
      { id: "system", title: "System" },
      { id: "eloquence", title: "Eloquence" },
      { id: "classic", title: "Classic" },
      { id: "other", title: "Other" },
    ].filter((item) => voices.some((voice) => voice.model === item.id));
    const pool = voices.filter((voice) => voice.model === (models.some((item) => item.id === model) ? model : (models[0] && models[0].id)));
    const rates = [
      { id: 0.45, title: "Slow" },
      { id: 0.5, title: "Normal" },
      { id: 0.58, title: "Fast" },
    ];
    const byLang = new Map();
    for (const voice of pool) {
      const key = voice.lang || "Other";
      if (!byLang.has(key)) byLang.set(key, []);
      byLang.get(key).push(voice);
    }
    const langs = [...byLang.keys()].sort((a, b) => (a.toLowerCase().startsWith("ru") ? -1 : b.toLowerCase().startsWith("ru") ? 1 : a.localeCompare(b)));
    return this.groupBlock(
      "Reading settings",
      [
        el("div", { class: "group-row" }, [
          el("div", {}, [el("p", {}, ["Default speed"]), el("p", { class: "hint" }, ["Used the next time something is read aloud."])]),
          el("span", { class: "row-actions" }, rates.map((item) =>
            el("button", {
              class: `btn btn-sm${Math.abs(rate - item.id) < 0.005 ? " btn-primary" : ""}`,
              type: "button",
              onClick: () => this.patch({ ttsRate: item.id }),
            }, [item.title])
          )),
        ]),
        el("div", { class: "group-row" }, [
          el("div", {}, [el("p", {}, ["Default model"]), el("p", { class: "hint" }, ["Neural is the clearest. Compact and System are lighter."])]),
          el("span", { class: "row-actions" }, models.map((item) =>
            el("button", {
              class: `btn btn-sm${model === item.id ? " btn-primary" : ""}`,
              type: "button",
              onClick: () => {
                const next = voices.filter((voice) => voice.model === item.id);
                const keep = next.some((voice) => voice.id === this.settings.ttsVoice);
                const pick = next.find((voice) => String(voice.lang).toLowerCase().startsWith("ru")) || next[0];
                this.patch({ ttsModel: item.id, ...(keep ? {} : { ttsVoice: pick ? pick.id : "" }) });
              },
            }, [item.title])
          )),
        ]),
        el("div", { class: "group-row" }, [
          el("div", {}, [el("p", {}, ["Default voice"]), el("p", { class: "hint" }, [pool.length ? `${pool.length} in this model` : "None installed yet"])]),
          el("select", {
            "aria-label": "Default voice",
            "data-focus": "tts-voice",
            class: "select",
            onChange: (event) => {
              const voice = voices.find((row) => row.id === event.target.value);
              this.patch({ ttsVoice: event.target.value, ttsModel: voice ? voice.model : model });
            },
          }, langs.map((lang) =>
            el("optgroup", { label: lang }, byLang.get(lang).map((voice) =>
              el("option", { value: voice.id, selected: voice.id === this.settings.ttsVoice ? true : null }, [voice.name])
            ))
          )),
        ]),
        el("div", { class: "group-row" }, [
          el("div", {}, [el("p", {}, ["More voices"]), el("p", { class: "hint" }, ["Downloads open in Spoken Content. The list refreshes when you come back."])]),
          el("button", {
            class: "btn btn-sm",
            type: "button",
            onClick: async () => {
              this.ttsStale = this.ticks + 45;
              if (this.desk().ttsLoad) await this.desk().ttsLoad();
            },
          }, ["Load voices…"]),
        ]),
      ]
    );
  }

  speechPanel() {
    const engine = this.settings.speechEngine || "none";
    const local = (this.speech && this.speech.local) || {};
    const engines = [
      { id: "none", title: "None", hint: "Stay unloaded" },
      { id: "gigaam", title: "GigaAM", hint: "Russian, on-device, later" },
      { id: "parakeet", title: "Parakeet", hint: "Other languages, later" },
    ];
    return el("div", { class: "stack" }, [
      el("div", { class: "row" }, [
        el("button", {
          class: `btn btn-lg${this.reading ? "" : " btn-primary"}`,
          type: "button",
          onClick: () => this.readAloud(),
        }, [this.reading ? "Stop reading" : "Read aloud"]),
        el("button", {
          class: "btn btn-lg",
          type: "button",
          onClick: () => {
            const node = this.root.querySelector("[data-reading-settings]");
            if (node) node.scrollIntoView({ block: "start" });
          },
        }, ["Reading settings"]),
      ]),
      el("div", { "data-reading-settings": "1" }, [this.readingBlock()]),
      this.groupBlock(
        "Engine",
        engines.map((item) =>
          el("div", { class: "group-row" }, [
            el("div", {}, [
              el("p", {}, [item.title]),
              el("p", { class: "hint" }, [item.hint]),
            ]),
            el("button", {
              class: `btn btn-sm${engine === item.id ? " btn-primary" : ""}`,
              type: "button",
              onClick: () => {
                this.patch({
                  speechEngine: item.id,
                  tools: {
                    ...this.settings.tools,
                    gigaam: item.id === "gigaam",
                    parakeet: item.id === "parakeet",
                  },
                });
              },
            }, [engine === item.id ? "Selected" : "Choose"]),
          ])
        )
      ),
      el("p", { class: "muted" }, [
        "GigaAM весов нет. Черновик через Chromium speech. так-так / ээ отбрасываем.",
      ]),
      el("div", {}, [
        el("button", {
          class: "btn btn-primary btn-lg",
          type: "button",
          onClick: () => (this.speechListening ? this.stopSpeech() : this.startSpeech()),
        }, [this.speechListening ? "Stop listening" : "Listen / draft chat"]),
        el("p", { class: "hint", style: "margin-top:6px" }, [
          this.speechListening ? "Слушаю." : "Нажми и говори.",
        ]),
      ]),
      this.groupBlock(
        "Chat draft",
        [
          this.speechInterim
            ? el("div", { class: "group-row" }, [
                el("p", { class: "muted" }, [`… ${this.speechInterim}`]),
              ])
            : null,
          ...(this.speechLines.length
            ? this.speechLines.map((line) =>
                el("div", { class: "group-row" }, [
                  el("p", {}, [`${line.at}  ${line.text}`]),
                ])
              )
            : this.speechInterim
              ? []
              : [
                  el("div", { class: "group-row" }, [
                    el("p", { class: "muted" }, ["Пока пусто."]),
                  ]),
                ]),
        ]
      ),
      this.groupBlock("Already on disk", [
        el("div", { class: "group-row" }, [
          el("p", { class: "muted" }, [
            local.typeApp
              ? `Type.app / GigaType is at ${local.typeApp.path}. We do not open it.`
              : "GigaType.app is not here as a model source.",
          ]),
        ]),
        el("div", { class: "group-row" }, [
          el("p", { class: "muted" }, [
            local.fasterWhisperBase
              ? "faster-whisper-base is in the Hugging Face cache. We leave it unloaded."
              : "No local Parakeet or GigaAM weights.",
          ]),
        ]),
        el("div", { class: "group-row" }, [
          el("span", {}, ["Loaded ", el("span", { class: "muted status" }, [local.loaded || "none"])]),
        ]),
      ]),
    ]);
  }

  startSpeech() {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) return;
    this.stopSpeech();
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = this.settings.speechEngine === "parakeet" ? "en-US" : "ru-RU";
    rec.onresult = (event) => {
      let draft = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          const clean = chunk.replace(/\s+/g, " ").trim();
          const key = clean.toLowerCase().replace(/[.,!?]/g, "");
          if (clean.length >= 3 && !/^(так\s*)+$|^(э+м*|ну+|бля+)$/.test(key)) {
            this.speechLines.unshift({ at: new Date().toLocaleTimeString(), text: clean });
            this.speechLines = this.speechLines.slice(0, 40);
          }
        } else draft += chunk;
      }
      this.speechInterim = draft;
      this.render();
    };
    rec.onend = () => {
      if (this.speechRec === rec) {
        this.speechRec = null;
        this.speechListening = false;
        this.render();
      }
    };
    this.speechRec = rec;
    this.speechListening = true;
    rec.start();
    this.render();
  }

  stopSpeech() {
    if (this.speechRec) this.speechRec.stop();
    this.speechRec = null;
    this.speechListening = false;
    this.speechInterim = "";
    this.render();
  }

  async dropAction(fn) {
    const api = this.desk();
    if (!api || this.dropBusy) return;
    this.dropBusy = true;
    this.render();
    try {
      this.drop = await fn(api);
    } finally {
      this.dropBusy = false;
      this.render();
    }
  }

  mondayOf(input) {
    const d = input ? new Date(input) : new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }

  async loadCalendar(start) {
    const api = this.desk();
    if (!api || !api.calendarWeek) return;
    if (start) this.calStart = start;
    if (!this.calStart) this.calStart = this.mondayOf(new Date());
    this.cal = await api.calendarWeek(this.calStart.toISOString());
    this.render();
  }

  calendarHero() {
    const data = this.cal;
    const start = this.calStart || this.mondayOf(new Date());
    const shift = (days) => {
      const next = new Date(start);
      next.setDate(start.getDate() + days);
      this.cal = null;
      this.loadCalendar(next);
    };
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const range = `${start.toLocaleDateString([], { day: "numeric", month: "short" })} – ${end.toLocaleDateString([], { day: "numeric", month: "short" })}`;
    const names = [...new Set(((data && data.calendars) || []).map((cal) => cal.title))];
    const source = !data
      ? "Reading your calendars…"
      : data.granted === false
        ? "Calendar access is off"
        : names.length
          ? names.join(" · ")
          : "No calendars on this Mac yet";
    const today = new Date();
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
    const events = (data && data.events) || [];
    const sameDay = (d, iso) => {
      const t = new Date(iso);
      return t.getFullYear() === d.getFullYear() && t.getMonth() === d.getMonth() && t.getDate() === d.getDate();
    };
    return el("section", { class: "card cal" }, [
      el("div", { class: "cal-top" }, [
        el("div", { class: "cal-nav" }, [
          el("button", { class: "btn btn-sm btn-ghost", type: "button", "aria-label": "Previous week", onClick: () => shift(-7) }, ["‹"]),
          el("p", { class: "cal-range" }, [range]),
          el("button", { class: "btn btn-sm btn-ghost", type: "button", "aria-label": "Next week", onClick: () => shift(7) }, ["›"]),
        ]),
        el("div", { class: "cal-sources" }, [
          el("p", { class: "hint" }, [source]),
          el("button", {
            class: `chip${data && data.google ? " chip-on" : ""}`,
            type: "button",
            onClick: async () => {
              if (this.desk().calendarConnect) await this.desk().calendarConnect();
              this.cal = null;
              this.loadCalendar(start);
            },
          }, [data && data.google ? "Google Calendar" : "Connect Google Calendar"]),
        ]),
      ]),
      data && data.error ? el("p", { class: "danger" }, [data.error]) : null,
      el("div", { class: "cal-week" }, days.map((d) => {
        const mine = events
          .filter((ev) => sameDay(d, ev.start))
          .sort((a, b) => Number(a.allDay) - Number(b.allDay) || String(a.start).localeCompare(String(b.start)));
        const shown = mine.slice(0, 3);
        const isToday = sameDay(d, today.toISOString());
        return el("div", { class: `cal-day${isToday ? " is-today" : ""}` }, [
          el("p", { class: "cal-dow" }, [d.toLocaleDateString([], { weekday: "short" })]),
          el("p", { class: "cal-num" }, [String(d.getDate())]),
          ...shown.map((ev) =>
            el("p", { class: "cal-ev", title: ev.title }, [
              el("span", { class: "cal-dot", style: `background:${ev.color || "#8e8e93"}` }),
              ev.allDay ? "All day" : new Date(ev.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              " ",
              ev.title,
            ])
          ),
          mine.length > shown.length ? el("p", { class: "cal-more" }, [`+${mine.length - shown.length}`]) : null,
        ]);
      })),
    ]);
  }

  fathomPanel() {
    const page = this.fathom;
    const api = this.desk();
    if (!page) return el("p", { class: "muted" }, ["Loading meetings…"]);
    const when = (t) => (t ? new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
    const items = [...(page.items || []), ...this.fathomExtra];
    const rows = items.map((item) =>
      el("div", { class: "group-row" }, [
        el("div", { class: "row-main" }, [
          el("p", { class: "row-title" }, [item.title]),
          el("p", { class: "hint" }, [`${when(item.startedAt)} · ${item.minutes} min`]),
          item.summary ? el("p", { class: "hint" }, [item.summary]) : null,
        ]),
        el("span", { class: "row-actions" }, [
          el("button", {
            class: "btn btn-sm btn-ghost",
            type: "button",
            onClick: () => api.openUrl(item.shareUrl || item.permalink),
          }, ["Link"]),
          el("button", {
            class: `btn btn-sm${item.sent ? " btn-ghost" : ""}`,
            type: "button",
            disabled: this.fathomSending ? true : undefined,
            onClick: async () => {
              this.fathomSending = item.id;
              this.fathomError = "";
              this.render();
              const res = await api.fathomSend(item);
              this.fathomSending = null;
              this.fathomError = res && res.ok ? "" : (res && res.error) || "Could not send.";
              if (res && res.ok) item.sent = true;
              this.render();
            },
          }, [this.fathomSending === item.id ? "Sending…" : item.sent ? "Sent" : "Send"]),
        ]),
      ])
    );
    return el("div", { class: "stack" }, [
      el("div", { class: "row" }, [
        el("button", {
          type: "button",
          class: `chip${page.auto ? " chip-on" : ""}`,
          onClick: async () => {
            page.auto = await api.fathomAuto(!page.auto);
            this.render();
          },
        }, [page.auto ? "New meetings go to Drop" : "New meetings stay in Fathom"]),
      ]),
      page.error ? el("p", { class: "danger" }, [page.error]) : null,
      this.fathomError ? el("p", { class: "danger" }, [this.fathomError]) : null,
      this.groupBlock("Meetings", rows, "Send puts the video and a text file in Koveh Drop. The text starts with the call link and the share link."),
      page.cursor
        ? el("button", {
            class: "btn",
            type: "button",
            onClick: async () => {
              const more = await api.fathomList(page.cursor);
              const seen = new Set(items.map((item) => item.id));
              this.fathomExtra.push(...(more.items || []).filter((item) => !seen.has(item.id)));
              page.cursor = more.cursor || "";
              this.render();
            },
          }, ["More"])
        : null,
    ]);
  }

  dropPanel() {
    const d = this.drop;
    if (!d) return el("p", { class: "muted" }, ["Loading…"]);
    if (!d.installed) {
      return this.groupBlock("Not installed", [
        el("div", { class: "group-row" }, [
          el("p", { class: "muted" }, ["~/.koveh-drop/koveh-drop.py is missing. Set up the Finder Quick Action first."]),
        ]),
      ]);
    }
    const { counts, config, agent, rows } = d;
    const waiting = counts.pending;
    const headline = !config.hasKey
      ? "Add your API key"
      : counts.failed
        ? `${counts.failed} failed`
        : waiting
          ? agent.running
            ? `Uploading ${waiting}…`
            : `${waiting} waiting`
          : "Everything is uploaded";
    const tone = !config.hasKey || counts.failed ? "dot-bad" : waiting ? "dot-warn" : "dot-on";
    const name = (p) => String(p || "").split("/").pop();
    const queueRow = (row) => {
      const dot = row.status === "done" ? "dot-on" : row.status === "failed" ? "dot-bad" : "dot-warn";
      const sub =
        row.status === "done"
          ? `${row.relativePath || ""} · ${timeAgo(row.updatedAt)}`
          : row.status === "failed"
            ? row.error || "Failed"
            : row.relativePath
              ? `Uploaded, sending to Telegram${row.attempts ? ` · try ${row.attempts + 1}` : ""}`
              : row.attempts
                ? `Will retry · ${row.error || ""}`
                : `Queued · ${timeAgo(row.createdAt)}`;
      return el("div", { class: "group-row" }, [
        el("span", { class: `dot ${dot}` }),
        el("div", { class: "row-main" }, [
          el("p", { class: "row-title" }, [name(row.path)]),
          el("p", { class: `hint row-title${row.status === "failed" ? " danger" : ""}`, title: row.error || row.path }, [sub]),
        ]),
        el("span", { class: "row-actions" }, [
          row.url
            ? el("button", { class: "btn btn-sm", type: "button", onClick: () => this.desk().openUrl(row.url) }, ["Open"])
            : null,
          row.status === "failed"
            ? el("button", { class: "btn btn-sm", type: "button", onClick: () => this.dropAction((api) => api.dropRetry(row.id)) }, ["Retry"])
            : null,
          row.status !== "pending" || row.attempts
            ? el("button", {
                class: "btn btn-sm btn-ghost",
                type: "button",
                "aria-label": "Remove from list",
                title: "Remove from list",
                onClick: () => this.dropAction((api) => api.dropRemove(row.id)),
              }, ["✕"])
            : null,
        ]),
      ]);
    };
    const field = (title, hint, control) =>
      el("div", { class: "group-row" }, [
        el("div", { class: "row-main" }, [el("p", {}, [title]), hint ? el("p", { class: "hint" }, [hint]) : null]),
        control,
      ]);
    const enqueue = (paths) => this.dropAction((api) => api.dropEnqueue(paths));
    return el("div", { class: "stack" }, [
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack-tight" }, [
          el("div", { class: "row" }, [
            el("div", {}, [
              el("p", { class: "status-label" }, ["Status"]),
              el("p", { class: "status-title" }, [headline]),
              el("p", { class: "hint status" }, [
                `${counts.done} uploaded · ${waiting} in queue · ${counts.failed} failed`,
              ]),
            ]),
            el("span", { class: `dot ${tone}`, style: "width:10px;height:10px" }),
          ]),
          el("div", { class: "pill-row" }, [
            el("button", {
              class: "btn btn-primary btn-lg",
              type: "button",
              disabled: this.dropBusy || !config.hasKey || undefined,
              onClick: async () => enqueue(await this.desk().pickAny()),
            }, ["Upload files…"]),
            el("button", {
              class: "btn btn-lg",
              type: "button",
              disabled: this.dropBusy || !waiting || undefined,
              onClick: () => this.dropAction((api) => api.dropRun()),
            }, ["Upload now"]),
            counts.failed
              ? el("button", { class: "btn btn-lg", type: "button", onClick: () => this.dropAction((api) => api.dropRetry(null)) }, ["Retry failed"])
              : null,
          ]),
        ]),
      ]),
      el(
        "div",
        {
          class: `dropzone${this.dropDragOver ? " dropzone-hot" : ""}`,
          onDragover: (e) => {
            e.preventDefault();
            if (!this.dropDragOver) {
              this.dropDragOver = true;
              this.render();
            }
          },
          onDragleave: () => {
            this.dropDragOver = false;
            this.render();
          },
          onDrop: (e) => {
            e.preventDefault();
            this.dropDragOver = false;
            const paths = Array.from(e.dataTransfer.files || []).map((f) => this.desk() && this.desk().pathForFile(f));
            enqueue(paths.filter(Boolean));
          },
        },
        [
          el("p", { class: "dropzone-title" }, ["Drop files or folders here"]),
          el("p", { class: "hint" }, [`They go to ${config.PREFIX} in your drop and to Telegram.`]),
        ]
      ),
      this.groupBlock(
        "Recent",
        rows.length ? rows.map(queueRow) : [el("div", { class: "group-row" }, [el("p", { class: "muted" }, ["Nothing sent yet."])])],
        counts.done
          ? null
          : "Uploads retry on their own every 5 minutes, up to 5 times."
      ),
      counts.done
        ? el("div", { style: "margin-top:-14px" }, [
            el("button", { class: "btn btn-sm", type: "button", onClick: () => this.dropAction((api) => api.dropClearDone()) }, [
              "Clear uploaded",
            ]),
          ])
        : null,
      this.groupBlock("Notifications", [
        field(
          "Copy the link when sent",
          "The koveh.com link lands in the clipboard, one per line for several files",
          switchBtn(this.settings.dropCopyLink !== false, (on) => this.patch({ dropCopyLink: on }), "Copy link")
        ),
        field(
          "Show progress at the top of the screen",
          "A pill under the menu bar while files upload",
          switchBtn(this.settings.dropHud !== false, (on) => this.patch({ dropHud: on }), "Show progress")
        ),
        field(
          "Confirm when sent",
          "Shows «Отправлено» for two seconds",
          switchBtn(this.settings.dropHudDone !== false, (on) => this.patch({ dropHudDone: on }), "Confirm when sent", this.settings.dropHud === false)
        ),
        field(
          "Sounds",
          "Loading when the upload starts, a soft knock on errors",
          switchBtn(this.settings.dropSounds !== false, (on) => this.patch({ dropSounds: on }), "Sounds", this.settings.dropHud === false)
        ),
        field(
          "Sound when sent",
          "Off keeps it quiet: the pill is enough",
          switchBtn(Boolean(this.settings.dropDoneSound), (on) => this.patch({ dropDoneSound: on }), "Sound when sent", this.settings.dropHud === false || this.settings.dropSounds === false)
        ),
        el("div", { class: "group-row" }, [
          el("p", { class: "hint" }, ["Try it without sending anything"]),
          el("button", { class: "btn btn-sm", type: "button", onClick: () => this.desk().dropHudPreview() }, ["Preview"]),
        ]),
      ]),
      this.groupBlock("Account", [
        field(
          "API key",
          config.hasKey ? `Saved · ${config.keyHint}` : "From koveh.com. Uploads wait until it is set.",
          textField("", config.hasKey ? "Paste to replace" : "sk_…", (v) => v.trim() && this.dropAction((api) => api.dropConfig({ KOVEH_API_KEY: v.trim() })), "password")
        ),
        field(
          "Telegram recipient",
          "Empty = your own Telegram. Others must link @KovehDropBot.",
          textField(config.TG_USERNAME, "@koveh", (v) => this.dropAction((api) => api.dropConfig({ TG_USERNAME: v.trim().replace(/^@/, "") })))
        ),
        field(
          "Folder",
          "Where files land inside your drop.",
          textField(config.PREFIX, "mac/", (v) => {
            const clean = v.trim().replace(/^\/+/, "");
            this.dropAction((api) => api.dropConfig({ PREFIX: clean && !clean.endsWith("/") ? `${clean}/` : clean || "mac/" }));
          })
        ),
        field(
          "Transcribe audio and video",
          "Speech goes to Telegram as the caption.",
          switchBtn(config.TRANSCRIBE, (on) => this.dropAction((api) => api.dropConfig({ TRANSCRIBE: on ? "1" : "0" })), "Transcribe")
        ),
      ]),
      this.groupBlock("Finder", [
        field("Right-click a file", "Quick Actions → «Отправить в Koveh Drop»", null),
        field("Keyboard", "Select files in Finder and press", el("span", { class: "kbd" }, ["⌘1"])),
        field(
          "Background uploader",
          agent.loaded ? `launchd com.koveh.drop · last exit ${agent.lastExit ?? "—"}` : "launchd agent is not loaded",
          el("span", { class: `dot ${agent.loaded ? "dot-on" : "dot-bad"}` })
        ),
      ], d.home),
    ]);
  }

  recordPanel() {
    const c = this.capture;
    const api = this.desk();
    if (!c) return el("p", { class: "muted" }, ["Loading…"]);
    const rec = c.recording;
    const row = (title, hint, control) =>
      el("div", { class: "group-row" }, [
        el("div", { class: "row-main" }, [el("p", {}, [title]), hint ? el("p", { class: "hint" }, [hint]) : null]),
        control || null,
      ]);
    const after = (fn) => async () => {
      await fn();
      this.capture = await api.captureStatus();
      this.render();
    };
    const engine = this.settings.recordEngine || "parakeet";
    const headline = rec
      ? rec.started
        ? `${rec.paused ? "Paused" : "Recording"} · ${clockText(rec.paused ? rec.elapsed : Date.now() - rec.startedAt)}`
        : "Starting…"
      : c.saving
        ? "Saving the recording…"
        : c.transcribing
          ? `Transcribing · ${ENGINES.find((e) => e.id === c.transcribing.engine)?.title || ""}`
          : "Ready";
    const keys = c.keys || {};
    const keyRow = (action, title) =>
      row(title, (c.keyErrors || []).includes(action) ? "Taken by another app — pick another key" : null, el("span", { class: "kbd" }, [keyLabel(keys[action])]));
    return el("div", { class: "stack" }, [
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack-tight" }, [
          el("div", { class: "row" }, [
            el("div", {}, [
              el("p", { class: "status-label" }, ["Status"]),
              el("p", { class: "status-title status" }, [headline]),
              el("p", { class: "hint" }, [
                rec ? "Mic and Mac audio. Press again to stop; it uploads and transcribes on its own." : "Everything runs side by side: shoot while you record.",
              ]),
            ]),
            el("span", { class: `dot ${rec ? "dot-bad" : c.transcribing || c.saving ? "dot-warn" : "dot-on"}`, style: "width:10px;height:10px" }),
          ]),
          el("div", { class: "pill-row" }, [
            el("button", { class: "btn btn-lg btn-primary", type: "button", disabled: c.saving || undefined, onClick: after(() => api.captureRecord()) }, [
              rec ? "Stop recording" : "Start recording",
            ]),
            rec && rec.started
              ? el("button", { class: "btn btn-lg", type: "button", onClick: after(() => api.capturePause()) }, [rec.paused ? "Continue" : "Pause"])
              : null,
            el("button", { class: "btn btn-lg", type: "button", onClick: () => api.captureScreenshot(false) }, ["Screenshot"]),
            el("button", { class: "btn btn-lg", type: "button", onClick: () => api.captureScreenshot(true) }, ["Area…"]),
          ]),
        ]),
      ]),
      !c.screenAllowed || !c.micAllowed
        ? this.groupBlock("Permissions", [
            !c.screenAllowed
              ? row("Screen Recording", "Needed for screenshots and Mac audio", el("button", { class: "btn btn-sm", type: "button", onClick: () => api.captureOpenSettings("screen") }, ["Open Settings"]))
              : null,
            !c.micAllowed
              ? row("Microphone", "Needed for your voice in recordings", el("button", { class: "btn btn-sm", type: "button", onClick: () => api.captureOpenSettings("mic") }, ["Open Settings"]))
              : null,
          ], "macOS asks the first time; after allowing Screen Recording, quit and reopen Desk.")
        : null,
      this.groupBlock(
        "Transcriber",
        ENGINES.map((item) =>
          row(
            item.title,
            item.hint,
            el("button", {
              class: `btn btn-sm${engine === item.id ? " btn-primary" : ""}`,
              type: "button",
              "data-cuelume-select": true,
              onClick: () => this.patch({ recordEngine: item.id }),
            }, [engine === item.id ? "Selected" : "Use"])
          )
        ),
        c.engines.installed ? "Runs on this Mac. The text lands in the clipboard and goes to Drop as a .txt." : "Transcribers are not installed in ~/.koveh-drop/asr."
      ),
      this.groupBlock("Live transcript", [
        row(
          "Open the live panel",
          "Text of the meeting as it happens: select, copy, scroll. Closing it keeps recording.",
          el("button", { class: "btn btn-sm", type: "button", onClick: () => api.liveToggle() }, ["Open"])
        ),
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            this.slider("Start with the last … seconds", this.settings.liveFirstSeconds || 30, 10, 120, 10, (v) => this.patch({ liveFirstSeconds: v })),
            el("p", { class: "hint" }, ["Opened mid-meeting, these come first; the start of the meeting fills in after."]),
          ]),
        ]),
      ]),
      this.triggerBlock(),
      this.groupBlock("Shortcuts", [
        keyRow("screenshot", "Screenshot of the screen under the mouse"),
        keyRow("area", "Screenshot of an area"),
        keyRow("record", "Start / stop recording"),
        keyRow("live", "Live transcript panel (starts recording if needed)"),
        keyRow("pause", "Pause / continue the recording"),
        row(
          "Start Desk at login",
          "Shortcuts only work while Desk runs; it starts hidden",
          switchBtn(c.loginItem, async (on) => {
            await api.captureLoginItem(on);
            this.patch({ loginItem: on });
            this.capture = await api.captureStatus();
            this.render();
          }, "Start at login")
        ),
      ]),
      this.groupBlock(
        "Recordings",
        c.recordings.length
          ? c.recordings.map((item) =>
              el("div", { class: "group-row" }, [
                el("div", { class: "row-main" }, [
                  el("p", { class: "row-title" }, [item.name.replace(/^Meeting /, "")]),
                  el("p", { class: "hint row-title", title: item.text || "" }, [
                    item.transcribing ? "Transcribing…" : item.text ? item.text.slice(0, 140) : item.audio ? "No transcript" : "Not saved",
                    item.size ? ` · ${formatBytes(item.size)}` : "",
                  ]),
                ]),
                el("span", { class: "row-actions" }, [
                  item.text ? el("button", { class: "btn btn-sm", type: "button", onClick: () => api.captureCopy(item.name) }, ["Copy text"]) : null,
                  item.audio && !item.transcribing
                    ? el("button", { class: "btn btn-sm", type: "button", onClick: after(() => api.captureRetranscribe(item.name)) }, [item.text ? "Again" : "Transcribe"])
                    : null,
                  el("button", { class: "btn btn-sm btn-ghost", type: "button", onClick: () => api.captureReveal(item.dir) }, ["Show"]),
                ]),
              ])
            )
          : [row("No recordings yet", "Press the record shortcut in any app", null)]
      ),
    ]);
  }

  triggerBlock() {
    const t = this.trigger;
    const api = this.desk();
    if (!t) return null;
    const refresh = async (p) => {
      this.trigger = await p;
      this.render();
    };
    const recording = (sound, n) => t.busy && t.busy.sound === sound && t.busy.take === n;
    const soundRows = t.sounds.map((sound) => {
      const done = sound.takes.filter(Boolean).length;
      const next = sound.takes.findIndex((x) => !x) + 1;
      const busyHere = t.busy && t.busy.sound === sound.id;
      const take = (n, label, primary) =>
        el("button", {
          class: `btn btn-sm${primary ? " btn-primary" : ""}`,
          type: "button",
          disabled: Boolean(t.busy) || undefined,
          onClick: () => refresh(api.triggerRecord(sound.id, n)),
        }, [recording(sound.id, n) ? "Recording…" : label]);
      const actions = el(
        "select",
        { class: "select", "aria-label": "Action", onChange: (e) => refresh(api.triggerUpdate(sound.id, { action: e.target.value })) },
        t.actions.map((a) => {
          const opt = el("option", { value: a.id }, [a.label]);
          if (a.id === sound.action) opt.selected = true;
          return opt;
        })
      );
      return [
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            textField(sound.name, "Name", (v) => refresh(api.triggerUpdate(sound.id, { name: v }))),
            el("p", { class: "hint" }, [
              busyHere
                ? `Take ${t.busy.take}: make the sound now (${t.seconds} s)`
                : done < 5
                  ? `Take ${next} of 5. A clap, a whistle, a knock, or a short word.`
                  : sound.trained
                    ? "Learned. Re-record any take to improve it."
                    : "Record at least 3 takes.",
            ]),
          ]),
          el(
            "span",
            { class: "take-dots" },
            sound.takes.map((ok, i) => el("span", { class: `take-dot${ok ? " take-ok" : ""}${recording(sound.id, i + 1) ? " take-rec" : ""}` }))
          ),
          actions,
        ]),
        el("div", { class: "group-row" }, [
          el("span", { class: "row-actions" }, [
            done < 5 ? take(next, `Record take ${next}`, true) : null,
            ...(done ? [1, 2, 3, 4, 5].filter((n) => sound.takes[n - 1]).map((n) => take(n, `Redo ${n}`)) : []),
          ]),
          el("button", { class: "btn btn-sm btn-ghost", type: "button", disabled: Boolean(t.busy) || undefined, onClick: () => refresh(api.triggerRemove(sound.id)) }, ["Remove"]),
        ]),
      ];
    });
    const ignoreDone = t.ignore.filter(Boolean).length;
    const ignoreNext = t.ignore.findIndex((x) => !x) + 1;
    const last = t.last
      ? t.last.hit
        ? `Heard "${t.last.name}" (${t.last.score.toFixed(2)} ≤ ${t.last.threshold.toFixed(2)})`
        : `Last sound ${t.last.score.toFixed(2)} vs ${t.last.threshold.toFixed(2)}${{ typing: " — ignored, you were typing", "like-ignored": " — ignored, sounds like your ignore list" }[t.last.reason] || ""}`
      : t.listening
        ? "Listening…"
        : "";
    const anyTrained = t.sounds.some((x) => x.trained);
    return el("div", { class: "stack" }, [
      this.groupBlock(
        "Sound triggers",
        [
          ...soundRows.flat(),
          t.sounds.length < t.maxSounds
            ? el("div", { class: "group-row" }, [
                el("p", { class: "hint" }, [t.sounds.length ? "Another sound for another action" : "Teach Desk a sound: it then starts the live transcript hands-free."]),
                el("button", { class: "btn btn-sm", type: "button", onClick: () => refresh(api.triggerAdd()) }, ["Add sound"]),
              ])
            : null,
        ],
        "Live transcript: the sound starts recording with the live panel; the same sound again stops it."
      ),
      this.groupBlock(
        "Listening",
        [
          el("div", { class: "group-row" }, [
            el("div", { class: "row-main" }, [
              el("p", {}, ["Always listen"]),
              el("p", { class: "hint" }, [anyTrained ? "The mic indicator stays on while Desk listens." : "Teach a sound first."]),
            ]),
            switchBtn(t.enabled, (on) => refresh(api.triggerEnable(on)), "Always listen", !anyTrained),
          ]),
          el("div", { class: "group-row" }, [
            el("div", { class: "row-main" }, [
              el("p", {}, ["Ignore sounds while I type"]),
              el("p", { class: "hint" }, ["Nothing fires within a second of a key press or mouse move"]),
            ]),
            switchBtn(t.ignoreTyping, (on) => refresh(api.triggerOption({ ignoreTyping: on })), "Ignore while typing"),
          ]),
          el("div", { class: "group-row" }, [
            el("div", { class: "row-main" }, [
              el("p", {}, [`Teach what to ignore ${ignoreDone ? `(${ignoreDone}/3)` : ""}`]),
              el("p", { class: "hint" }, [
                t.busy && t.busy.ignore
                  ? `Recording ${t.ignoreSeconds} s: type, click, move your chair…`
                  : `Record ${t.ignoreSeconds} s of typing or room noise. Sounds like it never fire.`,
              ]),
            ]),
            ignoreDone < 3
              ? el("button", { class: "btn btn-sm", type: "button", disabled: Boolean(t.busy) || undefined, onClick: () => refresh(api.triggerIgnore(ignoreNext)) }, [
                  t.busy && t.busy.ignore ? "Recording…" : "Record",
                ])
              : null,
            ignoreDone
              ? el("button", { class: "btn btn-sm btn-ghost", type: "button", onClick: () => refresh(api.triggerClearIgnore()) }, ["Clear"])
              : null,
          ]),
          el("div", { class: "group-row" }, [
            el("div", { class: "row-main" }, [
              this.slider("Sensitivity", Number(t.sensitivity).toFixed(1), 0.3, 1.6, 0.1, (v) => refresh(api.triggerOption({ sensitivity: v }))),
              el("p", { class: "hint status" }, [last || "Lower = stricter, fewer false starts. 1.0 = as trained."]),
            ]),
          ]),
          t.error ? el("div", { class: "group-row" }, [el("p", { class: "danger" }, [t.error])]) : null,
        ],
        "Runs on this Mac; only the takes and ignore clips are kept."
      ),
    ]);
  }

  // An animated avatar for `key`, created once. Falls back to the still SVG until bot.js loads.
  bot(key, opts) {
    if (!window.DeskBot) return avatar(opts.size, opts.state === "thinking" ? "think" : null);
    if (!this.bots[key]) this.bots[key] = new window.DeskBot.Bot(opts);
    return this.bots[key].el;
  }

  botState(key, state) {
    if (this.bots[key]) this.bots[key].setState(state);
  }

  botPulse(key, state, seconds) {
    if (this.bots[key]) this.bots[key].pulse(state, seconds);
  }

  dropBot(key) {
    if (!this.bots[key]) return;
    this.bots[key].destroy();
    delete this.bots[key];
  }

  onChatEvent(event) {
    if (event.type === "start") {
      this.botState("brand", "thinking");
      this.chatStreaming = "";
      this.chatError = "";
      this.chatScroll = true;
      this.render();
      return;
    }
    if (event.type === "delta") {
      this.chatStreaming = (this.chatStreaming || "") + event.text;
      const node = this.root.querySelector("#chat-live");
      const scroll = this.root.querySelector(".scroll");
      const atEnd = scroll && scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 80;
      if (node) node.innerHTML = md(this.chatStreaming);
      if (scroll && atEnd) scroll.scrollTop = scroll.scrollHeight;
      return;
    }
    if (event.type === "done") this.botPulse("brand", "wink", 1.4);
    if (event.type === "error") {
      this.botPulse("brand", "alert", 2.2);
      this.chatError = event.message;
      if (!this.chatDraft && event.text) this.chatDraft = event.text;
    }
    // done / error: reload the conversation from main.
    this.chatStreaming = null;
    this.dropBot("chat-live");
    this.desk()
      .chatStatus()
      .then((status) => {
        this.chat = status;
        this.chatScroll = true;
        this.render();
      });
  }

  sendChat() {
    const text = this.chatDraft.trim();
    if (!text || this.chatStreaming != null) return;
    this.chatDraft = "";
    this.desk().chatSend(text, { ...this.chatAttach });
  }

  chatPanel() {
    const c = this.chat;
    const api = this.desk();
    if (!c) return el("p", { class: "muted" }, ["Loading…"]);
    const busy = this.chatStreaming != null;
    const lastBot = busy ? -1 : c.messages.map((m) => m.role).lastIndexOf("assistant");
    const messages = c.messages.map((m, i) =>
      m.role === "user"
        ? el("div", { class: "msg msg-user" }, [
            el("div", { class: "bubble" }, [m.text]),
            m.attached && m.attached.length ? el("p", { class: "msg-attached" }, [`+ ${m.attached.join(", ")}`]) : null,
          ])
        : el("div", { class: "msg msg-bot" }, [
            // Only the latest answer's avatar moves; older ones are a still frame (cheap in long chats).
            this.bot(i === lastBot ? "msg-last" : `msg-${i}`, { size: 26, frozen: i !== lastBot, ink: "var(--bot-ink)", paper: "var(--bg-content)" }),
            el("div", { class: "msg-body" }, [
              el("div", { class: "md", html: md(m.text || "") }),
              m.note ? el("p", { class: "hint" }, [m.note]) : null,
            ]),
          ])
    );
    if (busy) {
      messages.push(
        el("div", { class: "msg msg-bot" }, [
          this.bot("chat-live", { size: 26, state: "thinking", cycle: false, follow: false, ink: "var(--bot-ink)", paper: "var(--bg-content)" }),
          el("div", { class: "msg-body" }, [
            el("div", { class: "md", id: "chat-live", html: this.chatStreaming ? md(this.chatStreaming) : '<p class="muted">Thinking…</p>' }),
          ]),
        ])
      );
    }
    const chip = (key, label, disabled) =>
      el("button", {
        type: "button",
        class: `chip${this.chatAttach[key] ? " chip-on" : ""}`,
        disabled: disabled || undefined,
        "data-cuelume-toggle": true,
        onClick: () => {
          this.chatAttach = { ...this.chatAttach, [key]: !this.chatAttach[key] };
          this.render();
        },
      }, [label]);
    const textarea = el("textarea", {
      class: "composer-input",
      rows: "1",
      placeholder: c.hasKey ? "Message Claude…" : "Add an Anthropic key in API keys first",
      "data-focus": "chat",
      "data-cuelume-type": true,
      onInput: (e) => {
        this.chatDraft = e.target.value;
        e.target.style.height = "auto";
        e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
      },
      onKeydown: (e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          this.sendChat();
        }
      },
    }, [this.chatDraft]);
    return el("div", { class: "chat" }, [
      !c.hasKey
        ? el("div", { class: "card card-body row" }, [
            el("p", {}, ["Chat needs an Anthropic API key."]),
            el("button", { class: "btn btn-primary", type: "button", onClick: () => { this.tab = "keys"; this.render(); } }, ["Add key"]),
          ])
        : null,
      c.messages.length || busy
        ? el("div", { class: "msgs" }, messages)
        : el("div", { class: "chat-empty" }, [
            this.bot("hello", { size: 84, cycle: true, ink: "var(--bot-ink)", paper: "var(--bg-content)" }),
            el("p", { class: "hero-title" }, ["Hi, I'm Desk"]),
            el("p", { class: "hint" }, ["Ask anything. During a meeting, attach the live transcript and ask what was said."]),
          ]),
      this.chatError ? el("p", { class: "danger" }, [this.chatError]) : null,
      el("div", { class: "composer card" }, [
        textarea,
        el("div", { class: "composer-bar" }, [
          chip("live", c.liveChars ? "Meeting transcript" : "Meeting transcript (none)", !c.liveChars),
          chip("clipboard", "Clipboard"),
          chip("system", "System"),
          el("span", { class: "spacer" }),
          el(
            "select",
            {
              class: "select",
              "aria-label": "Model",
              onChange: (e) => this.patch({ chatModel: e.target.value }).then(() => api.chatStatus().then((s) => { this.chat = s; this.render(); })),
            },
            c.models.map((m) => {
              const opt = el("option", { value: m.id }, [m.label]);
              if (m.id === c.model) opt.selected = true;
              return opt;
            })
          ),
          c.messages.length && !busy
            ? el("button", { class: "btn btn-sm", type: "button", onClick: async () => { this.chat = await api.chatClear(); Object.keys(this.bots).filter((k) => k.startsWith("msg-")).forEach((k) => this.dropBot(k)); this.render(); } }, ["New chat"])
            : null,
          busy
            ? el("button", { class: "btn btn-sm", type: "button", onClick: () => api.chatCancel() }, ["Stop"])
            : el("button", { class: "btn btn-sm btn-primary", type: "button", disabled: !c.hasKey || undefined, onClick: () => this.sendChat() }, ["Send"]),
        ]),
      ]),
    ]);
  }

  historyPoints(key) {
    const all = this.usage || (this.sys && this.sys.usage) || [];
    const ms = { "1h": 3600000, "6h": 21600000, "24h": 86400000 }[this.histSpan] || 21600000;
    const cutoff = Date.now() - ms;
    return all.filter((point) => point.t >= cutoff && point[key] != null);
  }

  historyChips() {
    const chip = (id, label) =>
      el("button", {
        type: "button",
        class: `chip${this.histSpan === id ? " chip-on" : ""}`,
        "data-cuelume-select": true,
        onClick: () => {
          this.histSpan = id;
          this.render();
        },
      }, [label]);
    return el("span", { class: "pill-row" }, [chip("1h", "1 hour"), chip("6h", "6 hours"), chip("24h", "24 hours")]);
  }

  usageChart(points, { key, max, label }) {
    const w = 640;
    const h = 88;
    if (points.length < 2) {
      return el("p", { class: "hint" }, ["History starts as Desk runs. A point every 30 seconds, kept for a day."]);
    }
    const top = max > 0 ? max : Math.max(...points.map((point) => point[key] || 0), 1);
    const xy = (name) =>
      points.map((point, i) => {
        const x = (i / (points.length - 1)) * w;
        const y = h - 4 - ((point[name] || 0) / top) * (h - 8);
        return [x, y];
      });
    const path = (coords) => coords.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
    const line = path(xy(key));
    const swap = key === "ram" && points.some((point) => point.swap > 0.05) ? `<path class="usage-swap" d="${path(xy("swap"))}"/>` : "";
    const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return el("div", { class: "usage" }, [
      el("div", {
        class: "usage-graph",
        html: `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}"><path class="usage-area" d="${line} L${w} ${h} L0 ${h} Z"/><path class="usage-line" d="${line}"/>${swap}</svg>`,
      }),
      el("div", { class: "usage-scale" }, [
        el("span", {}, [clock(points[0].t)]),
        el("span", {}, [label]),
        el("span", {}, [clock(points[points.length - 1].t)]),
      ]),
      swap ? el("p", { class: "hint" }, ["Blue is memory in use. Orange is swap."]) : null,
    ]);
  }

  metersCard() {
    const meters = this.sys && this.sys.meters;
    if (!meters) return null;
    const when = (t) => (t ? new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
    const line = (text, pct) =>
      el("div", {}, [
        el("p", { class: "hint" }, [text]),
        pct == null ? null : el("div", { class: "sys-bar" }, [el("span", { style: `width:${pct}%` })]),
      ]);
    const row = (title, on, lines) =>
      el("div", { class: "group-row" }, [
        el("span", { class: `dot${on ? " dot-on" : ""}` }),
        el("div", { class: "row-main" }, [el("p", { class: "row-title" }, [title]), ...lines.filter(Boolean)]),
      ]);
    const happ = meters.happ || { on: false, missing: true };
    const claude = meters.claude;
    const cursor = meters.cursor;
    return this.groupBlock("Happ, Claude, Cursor", [
      row(
        "Happ",
        happ.on,
        happ.missing
          ? [el("p", { class: "hint" }, ["Not in the VPN list."])]
          : happ.on
            ? [
                el("p", { class: "hint" }, [happ.since ? `Connected since ${when(happ.since)}` : "Connected"]),
                happ.bytes_in != null ? el("p", { class: "hint" }, [`In ${formatBytes(happ.bytes_in)} · out ${formatBytes(happ.bytes_out)}`]) : null,
              ]
            : [el("p", { class: "hint" }, ["Not connected"])]
      ),
      row(
        "Claude",
        Boolean(claude),
        claude
          ? [
              line(`${claude.five_hour_left}% left of the 5-hour window`, claude.five_hour_left),
              line(`${claude.week_left}% left of the week`, claude.week_left),
              claude.age_h >= 1 ? el("p", { class: "hint" }, [`Last reading ${claude.age_h} h ago, while Claude was open.`]) : null,
            ]
          : [el("p", { class: "hint" }, ["No usage file from the Claude app."])]
      ),
      row(
        "Cursor",
        Boolean(cursor && cursor.status === "active"),
        cursor
          ? [
              el("p", { class: "hint" }, [`${cursor.plan}${cursor.status ? ` · ${cursor.status}` : ""}`]),
              el("p", { class: "hint" }, ["What's left of the allowance stays inside Cursor."]),
            ]
          : [el("p", { class: "hint" }, ["Plan isn't in Cursor's local state."])]
      ),
    ]);
  }

  systemSwitch() {
    const seg = (id, label) =>
      el("button", {
        type: "button",
        class: `seg${this.sysView === id ? " seg-on" : ""}`,
        "data-cuelume-select": true,
        onClick: () => {
          this.sysView = id;
          this.render();
          this.pollStatus();
        },
      }, [label]);
    return el("div", { class: "segmented" }, [seg("memory", "Memory"), seg("disk", "Disk")]);
  }

  systemPanel() {
    if (this.sysView === "disk") return el("div", { class: "stack" }, [this.systemSwitch(), this.diskPanel()]);
    const snap = this.sys;
    const api = this.desk();
    if (!snap) return el("div", { class: "stack" }, [this.systemSwitch(), el("p", { class: "muted" }, ["Taking a snapshot…"])]);
    const m = snap.memory;
    const gb = (mb) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`);
    const pct = (v) => `${Math.max(0, Math.min(100, (v / m.total_gb) * 100)).toFixed(1)}%`;
    const tight = m.free_pct != null && m.free_pct < 20;
    const apps = [...snap.apps].sort((a, b) => (this.sysSort === "energy" ? b.energy_avg - a.energy_avg : b.mem_mb - a.mem_mb)).slice(0, 25);
    const maxMem = Math.max(...snap.apps.map((a) => a.mem_mb), 1);
    const age = Math.max(0, Math.round(Date.now() / 1000 - snap.at));
    const quittable = (app) => app.name !== "macOS" && app.name !== "Koveh Desk" && app.processes.some((p) => p.path.includes(".app/"));
    const sortChip = (id, label) =>
      el("button", {
        type: "button",
        class: `chip${this.sysSort === id ? " chip-on" : ""}`,
        "data-cuelume-select": true,
        onClick: () => {
          this.sysSort = id;
          this.render();
        },
      }, [label]);
    const appRows = apps.flatMap((app) => {
      const open = this.sysOpen.has(app.name);
      const confirming = this.sysConfirm === app.name;
      const rows = [
        el("div", { class: "group-row sys-app" }, [
          el("button", {
            type: "button",
            class: "sys-toggle",
            "aria-expanded": String(open),
            onClick: () => {
              if (open) this.sysOpen.delete(app.name);
              else this.sysOpen.add(app.name);
              this.render();
            },
          }, [open ? "▾" : "▸"]),
          el("div", { class: "row-main" }, [
            el("p", { class: "row-title" }, [app.name]),
            el("div", { class: "sys-bar" }, [el("span", { style: `width:${((app.mem_mb / maxMem) * 100).toFixed(1)}%` })]),
          ]),
          el("span", { class: "sys-num status" }, [gb(app.mem_mb)]),
          el("span", { class: "sys-num status muted", title: "Energy impact: now / average" }, [`⚡${app.energy_avg}`]),
          quittable(app)
            ? el("button", {
                class: `btn btn-sm${confirming ? " btn-primary" : " btn-ghost"}`,
                type: "button",
                onClick: async () => {
                  if (!confirming) {
                    this.sysConfirm = app.name;
                    this.render();
                    return;
                  }
                  this.sysConfirm = null;
                  await api.systemQuit(app.name);
                  this.render();
                },
              }, [confirming ? "Quit?" : "Quit"])
            : el("span", { class: "sys-num" }),
        ]),
      ];
      if (open) {
        rows.push(
          ...app.processes.slice(0, 30).map((p) =>
            el("div", { class: "group-row sys-proc" }, [
              el("div", { class: "row-main" }, [el("p", { class: "row-title" }, [p.name]), el("p", { class: "hint mono" }, [`pid ${p.pid}`])]),
              el("span", { class: "sys-num status" }, [gb(p.mem_mb)]),
              el("span", { class: "sys-num status muted" }, [`${p.cpu}%`]),
              el("span", { class: "sys-num" }),
            ])
          )
        );
      }
      return rows;
    });
    return el("div", { class: "stack" }, [
      this.systemSwitch(),
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack-tight" }, [
          el("div", { class: "row" }, [
            el("div", {}, [
              el("p", { class: "status-label" }, ["Memory"]),
              el("p", { class: "status-title status" }, [`${m.used_gb} of ${m.total_gb} GB used`]),
              el("p", { class: "hint status" }, [
                `${m.compressed_gb} GB compressed · swap ${m.swap_used_gb} of ${m.swap_total_gb} GB · ${m.free_pct}% free`,
              ]),
            ]),
            el("span", { class: `dot ${tight ? "dot-bad" : m.free_pct < 35 ? "dot-warn" : "dot-on"}`, style: "width:10px;height:10px" }),
          ]),
          el("div", { class: "sys-mem" }, [
            el("span", { class: "sys-mem-wired", style: `width:${pct(m.wired_gb)}`, title: "Wired (macOS)" }),
            el("span", { class: "sys-mem-used", style: `width:${pct(Math.max(0, m.used_gb - m.wired_gb - m.compressed_gb))}`, title: "Apps" }),
            el("span", { class: "sys-mem-comp", style: `width:${pct(m.compressed_gb)}`, title: "Compressed" }),
          ]),
          el("div", { class: "sys-legend" }, [
            ["Wired", "sys-mem-wired"],
            ["Apps", "sys-mem-used"],
            ["Compressed", "sys-mem-comp"],
            ["Free", "sys-legend-free"],
          ].map(([name, cls]) => el("span", {}, [el("i", { class: cls }), name]))),
          el("div", { class: "row", style: "margin-top:8px" }, [
            el("p", { class: "group-label", style: "margin:0" }, ["Used over time"]),
            this.historyChips(),
          ]),
          this.usageChart(this.historyPoints("ram"), {
            key: "ram",
            max: m.total_gb,
            label: "Memory used",
          }),
          tight ? el("p", { class: "danger" }, ["Memory is tight: macOS is swapping. Quitting one of the top apps helps the most."]) : null,
        ]),
      ]),
      this.metersCard(),
      el("div", {}, [
        el("div", { class: "row", style: "margin:0 2px 6px" }, [
          el("p", { class: "group-label", style: "margin:0" }, ["Apps"]),
          el("span", { class: "pill-row" }, [sortChip("mem", "Memory"), sortChip("energy", "Energy")]),
        ]),
        el("div", { class: "group" }, appRows),
        el("p", { class: "group-foot" }, [
          `Updated ${age} s ago · ${snap.apps.length} apps, ${snap.apps.reduce((n, a) => n + a.processes.length, 0)} processes. Quit asks the app politely; it can still ask to save.`,
        ]),
      ]),
      this.groupBlock("For AI", [
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            el("p", {}, ["Same data from the terminal"]),
            el("p", { class: "hint mono" }, ["~/.koveh-drop/sysmon.py   (--json, --cached)"]),
          ]),
        ]),
        el("div", { class: "group-row" }, [
          el("p", { class: "hint" }, ["In Assistant, the System chip attaches this snapshot to your question."]),
        ]),
      ]),
    ]);
  }

  diskPanel() {
    const st = this.disk;
    const api = this.desk();
    if (!st) return el("p", { class: "muted" }, ["Loading…"]);
    const d = st.data;
    const home = st.home;
    const size = (n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : `${Math.round(n / 1048576)} MB`);
    const short = (p) => (p.startsWith(home) ? `~${p.slice(home.length)}` : p);
    // Mirrors canTrash() in src/lib/diskscan.js, which enforces it.
    const allowed = (p) => {
      if (st.protected.includes(p) || /\.app\//.test(p)) return false;
      if (/^\/Applications\/[^/]+\.app$/.test(p)) return true;
      if (!p.startsWith(`${home}/`)) return false;
      const rel = p.slice(home.length + 1);
      if (rel.startsWith("Library/")) return /^Library\/(Caches|Developer\/Xcode\/DerivedData)\/[^/]/.test(rel);
      if (p.split("/").pop() === "node_modules") return true;
      return !rel.startsWith(".");
    };
    const refresh = async () => {
      this.disk = await api.diskStatus();
      this.render();
    };
    const actions = (p, trashable, key) => {
      const confirming = this.diskConfirm === key;
      return el("span", { class: "row-actions" }, [
        el("button", { class: "btn btn-sm btn-ghost", type: "button", onClick: () => api.diskReveal(p) }, ["Show"]),
        trashable && allowed(p)
          ? el("button", {
              class: `btn btn-sm${confirming ? " btn-primary" : ""}`,
              type: "button",
              onClick: async () => {
                if (!confirming) {
                  this.diskConfirm = key;
                  this.render();
                  return;
                }
                this.diskConfirm = null;
                const res = await api.diskTrash(p);
                this.diskError = res.ok ? "" : res.error;
                refresh();
              },
            }, [confirming ? "Move to Trash?" : "Trash"])
          : null,
      ]);
    };
    const scanLine = st.scanning
      ? `Scanning… ${st.progress.toLocaleString()} files`
      : d
        ? `Scanned ${Math.round((Date.now() / 1000 - d.at) / 60)} min ago · ${d.files.toLocaleString()} files in ${Math.round(d.seconds)} s${d.unreadable ? ` · ${d.unreadable} private folders skipped` : ""}`
        : "Not scanned yet";
    const card = el("section", { class: "card" }, [
      el("div", { class: "card-body stack-tight" }, [
        el("div", { class: "row" }, [
          el("div", {}, [
            el("p", { class: "status-label" }, ["Disk"]),
            el("p", { class: "status-title status" }, [d ? `${size(d.disk.free)} free of ${size(d.disk.total)}` : "—"]),
            el("p", { class: "hint status" }, [scanLine]),
          ]),
          el("button", {
            class: "btn",
            type: "button",
            disabled: st.scanning || undefined,
            onClick: async () => {
              await api.diskScan();
              refresh();
            },
          }, [st.scanning ? "Scanning…" : "Rescan"]),
        ]),
        d ? el("div", { class: "sys-mem" }, [el("span", { class: "sys-mem-used", style: `width:${((d.disk.used / d.disk.total) * 100).toFixed(1)}%` })]) : null,
        d
          ? el("div", { class: "stack-tight" }, [
              el("div", { class: "row", style: "margin-top:8px" }, [
                el("p", { class: "group-label", style: "margin:0" }, ["Used over time"]),
                this.historyChips(),
              ]),
              this.usageChart(this.historyPoints("disk"), {
                key: "disk",
                max: (this.historyPoints("disk").slice(-1)[0] || {}).disk_total || d.disk.total / 1073741824,
                label: "Disk used",
              }),
            ])
          : null,
        d && d.disk.free / d.disk.total < 0.15 ? el("p", { class: "danger" }, ["Less than 15% free: macOS slows down and swap has little room."]) : null,
        this.diskError ? el("p", { class: "danger" }, [this.diskError]) : null,
      ]),
    ]);
    if (!d) return card;

    // Drill-down: the trail holds folder paths from the root; the last one's children are listed.
    let node = d.tree;
    const trail = [node];
    for (const p of this.diskPath) {
      const next = (node.children || []).find((c) => c.path === p && !c.rest);
      if (!next) break;
      node = next;
      trail.push(node);
    }
    const crumbs = el(
      "div",
      { class: "crumbs" },
      trail.map((n, i) =>
        el("button", {
          type: "button",
          class: "crumb",
          onClick: () => {
            this.diskPath = this.diskPath.slice(0, i);
            this.render();
          },
        }, [i === 0 ? "This Mac" : n.name])
      )
    );
    const maxChild = Math.max(...(node.children || []).map((c) => c.size), 1);
    const open = (c) => {
      this.diskPath = [...trail.slice(1).map((n) => n.path), c.path];
      this.render();
    };
    const rows = (node.children || []).map((c) =>
      el("div", { class: `group-row${c.children ? " disk-dir" : ""}` }, [
        el("button", { type: "button", class: "sys-toggle", disabled: !c.children || undefined, onClick: () => open(c) }, [c.children ? "▸" : ""]),
        el("div", { class: "row-main", onClick: () => c.children && open(c) }, [
          el("p", { class: "row-title" }, [c.rest ? "Smaller items" : c.name]),
          el("div", { class: "sys-bar" }, [el("span", { style: `width:${((c.size / maxChild) * 100).toFixed(1)}%` })]),
        ]),
        el("span", { class: "sys-num status" }, [size(c.size)]),
        c.rest ? el("span", { class: "row-actions" }) : actions(c.path, true, `tree:${c.path}`),
      ])
    );
    const hogs = (d.hogs || []).slice(0, 14).map((h) =>
      el("div", { class: "group-row" }, [
        el("div", { class: "row-main" }, [el("p", { class: "row-title" }, [h.title]), el("p", { class: "hint row-title" }, [h.hint || short(h.path)])]),
        el("span", { class: "sys-num status" }, [size(h.size)]),
        actions(h.path, h.action === "trash", `hog:${h.path}`),
      ])
    );
    const files = (d.big_files || []).slice(0, 10).map((f) =>
      el("div", { class: "group-row" }, [
        el("div", { class: "row-main" }, [el("p", { class: "row-title" }, [f.path.split("/").pop()]), el("p", { class: "hint row-title" }, [short(f.path)])]),
        el("span", { class: "sys-num status" }, [size(f.size)]),
        actions(f.path, true, `file:${f.path}`),
      ])
    );
    return el("div", { class: "stack" }, [
      card,
      hogs.length ? this.groupBlock("Space hogs", hogs, "Trash is reversible: items stay in the Trash until you empty it.") : null,
      el("div", {}, [
        el("p", { class: "group-label" }, ["Folders"]),
        crumbs,
        el("div", { class: "group" }, rows.length ? rows : [el("div", { class: "group-row" }, [el("p", { class: "muted" }, ["Nothing big in here."])])]),
        el("p", { class: "group-foot" }, [`${short(node.path)} · ${size(node.size)} · ${node.files.toLocaleString()} files. Folders under 64 MB are grouped.`]),
      ]),
      files.length ? this.groupBlock("Largest files", files) : null,
      this.groupBlock("For AI", [
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [el("p", {}, ["Same data from the terminal"]), el("p", { class: "hint mono" }, ["~/.koveh-drop/diskscan.py summary   (scan, json)"])]),
        ]),
      ]),
    ]);
  }

  keysPanel() {
    const list = this.keys;
    const api = this.desk();
    if (!list) return el("p", { class: "muted" }, ["Loading…"]);
    const drop = this.drop && this.drop.config;
    return el("div", { class: "stack" }, [
      this.groupBlock(
        "Providers",
        list.map((k) =>
          el("div", { class: "group-row" }, [
            el("div", { class: "row-main" }, [
              el("p", {}, [k.label]),
              el("p", { class: "hint" }, [k.set ? `Saved · ${k.keyHint} · ${k.used}` : `Not set · ${k.used}`]),
            ]),
            textField("", k.set ? "Paste to replace" : k.hint, async (v) => {
              if (!v.trim()) return;
              this.keys = await api.keysSet(k.id, v.trim());
              this.keyTest = null;
              if (k.id === "anthropic") this.chat = await api.chatStatus();
              this.render();
            }, "password"),
            k.set
              ? el("button", {
                  class: "btn btn-sm btn-ghost",
                  type: "button",
                  onClick: async () => {
                    this.keys = await api.keysSet(k.id, "");
                    this.render();
                  },
                }, ["Remove"])
              : null,
          ])
        ),
        "Stored encrypted with your macOS Keychain in Desk's Application Support folder."
      ),
      this.groupBlock("Check", [
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            el("p", {}, ["Anthropic key"]),
            el("p", { class: `hint${this.keyTest && !this.keyTest.ok ? " danger" : ""}` }, [
              this.keyTest ? (this.keyTest.ok ? "Works: Claude Opus 5.5 is reachable." : this.keyTest.message) : "Makes one free request to list the model.",
            ]),
          ]),
          el("button", {
            class: "btn btn-sm",
            type: "button",
            onClick: async () => {
              this.keyTest = { ok: false, message: "Checking…" };
              this.render();
              this.keyTest = await api.keysTest();
              this.render();
            },
          }, ["Test"]),
        ]),
      ]),
      this.groupBlock("Koveh", [
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            el("p", {}, ["koveh.com API key"]),
            el("p", { class: "hint" }, [drop && drop.hasKey ? `Saved · ${drop.keyHint} · Koveh Drop uploads` : "Set in Koveh Drop"]),
          ]),
          el("button", { class: "btn btn-sm", type: "button", onClick: () => { this.tab = "drop"; this.render(); this.pollStatus(); } }, ["Open Koveh Drop"]),
        ]),
      ]),
    ]);
  }

  flagRow(title, hint, key) {
    return el("div", { class: "group-row" }, [
      el("div", {}, [
        el("p", {}, [title]),
        el("p", { class: "hint" }, [hint]),
      ]),
      switchBtn(Boolean(this.settings[key]), (v) => this.patch({ [key]: v }), title),
    ]);
  }

  groupBlock(label, rows, foot) {
    return el("div", {}, [
      label ? el("p", { class: "group-label" }, [label]) : null,
      el("div", { class: "group" }, rows.filter(Boolean)),
      foot ? el("p", { class: "group-foot" }, [foot]) : null,
    ]);
  }

  slider(label, value, min, max, step, onChange) {
    return el("div", { class: "slider" }, [
      el("label", {}, [el("span", {}, [label]), el("span", { class: "status" }, [String(value)])]),
      el("input", {
        type: "range",
        min: String(min),
        max: String(max),
        step: String(step),
        value: String(value),
        onInput: (e) => onChange(Number(e.target.value)),
      }),
    ]);
  }

  resultRow(row) {
    if (row.ok === false) {
      return el("div", { class: "group-row" }, [el("p", {}, [row.error])]);
    }
    return el("div", { class: "group-row" }, [
      el("div", { style: "min-width:0;flex:1" }, [
        el("p", { class: "mono" }, [row.outputPath]),
        el("p", { class: "hint status" }, [
          `${formatBytes(row.beforeBytes)} – ${formatBytes(row.afterBytes)}`,
        ]),
        el("button", {
          class: "btn btn-sm",
          type: "button",
          style: "margin-top:6px",
          onClick: () => this.desk() && this.desk().revealFile(row.outputPath),
        }, ["Show in Finder"]),
      ]),
    ]);
  }
}

const app = new DeskApp(document.getElementById("root"));
window.desk_app = app;
app.boot();
