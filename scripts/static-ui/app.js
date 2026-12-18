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
  gazeEngine: "mediapipe",
  gazeCursor: true,
  gazeOptions: { dwell: false, hands: true, pointer: "both", preview: true, scroll: "grab", sound: true, wink: true },
  tools: {},
  sidebarShown: [],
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
  layout: {
    title: "Layout",
    subtitle: "A word typed in the other layout becomes the word you meant. ⌃Space changes language at once.",
  },
  clips: {
    title: "Clipboard",
    subtitle: "The last 50 copies are open. Older ones ask for Touch ID or your password.",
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
    title: "Chat",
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
  clipboard: {
    title: "Clipboard",
    subtitle: "Everything you copy, kept on this Mac, with Raycast's history merged in. Older items open with Touch ID.",
  },
  links: {
    title: "Connectors",
    subtitle: "Sign in to koveh.com, and connect the places meetings come from.",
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
  clipboard: {
    color: "linear-gradient(180deg,#ffcc00,#ff9f0a)",
    path: "M9 3h6a1 1 0 0 1 1 1v1h1.5A2.5 2.5 0 0 1 20 7.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-11A2.5 2.5 0 0 1 6.5 5H8V4a1 1 0 0 1 1-1zm1 2v1.5h4V5h-4zm-2 6a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2H8zm0 4a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2H8z",
  },
  links: {
    color: "linear-gradient(180deg,#8e8e93,#636366)",
    path: "M10 13a5 5 0 0 0 7.5.4l1.8-1.8a5 5 0 0 0-7.1-7.1l-1 1a1 1 0 1 0 1.4 1.4l1-1a3 3 0 0 1 4.3 4.2l-1.8 1.8a3 3 0 0 1-4.5-.2 1 1 0 0 0-1.6 1.3zM14 11a5 5 0 0 0-7.5-.4l-1.8 1.8a5 5 0 0 0 7.1 7.1l1-1a1 1 0 0 0-1.4-1.4l-1 1a3 3 0 0 1-4.3-4.2l1.8-1.8a3 3 0 0 1 4.5.2 1 1 0 1 0 1.6-1.3z",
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
  clips: {
    color: "linear-gradient(180deg,#ffd60a,#ff9f0a)",
    path: "M8 4h8a2 2 0 0 1 2 2v14l-3-2-3 2-3-2-3 2V6a2 2 0 0 1 2-2zm1.5 4h5a1 1 0 1 1 0 2h-5a1 1 0 1 1 0-2zm0 4h7a1 1 0 1 1 0 2h-7a1 1 0 1 1 0-2z",
  },
  layout: {
    color: "linear-gradient(180deg,#64d2ff,#0a84ff)",
    path: "M4 7h16a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.5 2.2v1.6h2V9.2h-2zm3.2 0v1.6h2V9.2h-2zm3.2 0v1.6h2V9.2h-2zm3.2 0v1.6h2V9.2h-2zM5.5 12.2v1.6h4v-1.6h-4zm5.2 0v1.6h8v-1.6h-8z",
  },
  settings: {
    color: "linear-gradient(180deg,#a1a1a6,#7c7c80)",
    path: "M10.3 2.6a1 1 0 0 1 1-.6h1.4a1 1 0 0 1 1 .6l.6 1.7 1.3.6 1.7-.7a1 1 0 0 1 1.1.2l1 1a1 1 0 0 1 .2 1.1l-.7 1.7.6 1.3 1.7.6a1 1 0 0 1 .6 1v1.4a1 1 0 0 1-.6 1l-1.7.6-.6 1.3.7 1.7a1 1 0 0 1-.2 1.1l-1 1a1 1 0 0 1-1.1.2l-1.7-.7-1.3.6-.6 1.7a1 1 0 0 1-1 .6h-1.4a1 1 0 0 1-1-.6l-.6-1.7-1.3-.6-1.7.7a1 1 0 0 1-1.1-.2l-1-1a1 1 0 0 1-.2-1.1l.7-1.7-.6-1.3-1.7-.6a1 1 0 0 1-.6-1v-1.4a1 1 0 0 1 .6-1l1.7-.6.6-1.3-.7-1.7a1 1 0 0 1 .2-1.1l1-1a1 1 0 0 1 1.1-.2l1.7.7 1.3-.6.6-1.7zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  },
};

const NAV = [
  { section: null, items: ["awake", "files", "drop", "clipboard", "record", "fathom", "links", "system"] },
  { section: "AI", items: ["chat"] },
  { section: "Create", items: [] },
  { section: "Input", items: ["gaze", "speech", "layout", "clips"] },
  { section: null, items: ["settings"] },
];

// Pages in their own files (pages.js registry: Board, Write, and anything added later) join the
// side bar here: into their section if it exists, else a new section just above Settings.
function registeredPage(id) {
  return (window.DeskPages && window.DeskPages.get(id)) || null;
}
for (const page of (window.DeskPages && window.DeskPages.list()) || []) {
  if (COPY[page.id]) continue; // a built-in pane already owns this id
  COPY[page.id] = { title: page.title, subtitle: page.subtitle };
  if (page.icon) ICONS[page.id] = page.icon;
  let group = NAV.find((g) => g.section === page.section);
  if (!group) {
    group = { section: page.section, items: [] };
    NAV.splice(NAV.length - 1, 0, group);
  }
  group.items.push(page.id);
}
for (let i = NAV.length - 1; i >= 0; i -= 1) if (!NAV[i].items.length) NAV.splice(i, 1);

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
    this.tab = "blank";
    this.settings = { ...EMPTY, tools: {} };
    this.onStep = 0;
    this.onName = null;
    this.onKey = "";
    this.perms = [];
    this.claude = null; // { ok, installed, plan } of the Claude plan login
    this.claudeBusy = false;
    this.permsBusy = false;
    this.signature = null;
    this.sigError = "";
    this.modelNote = {};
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
    this.account = null;
    this.fathomOn = false;
    this.linkNote = {};
    this.linkMail = "";
    this.linkPass = "";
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
    this.chatAttach = { live: false, clipboard: false, history: false, system: false };
    this.clip = null;
    this.clipQuery = "";
    this.clipNote = "";
    this.clipBusy = false;
    this.clipOffset = 0;
    this.clipPage = 40;
    this.clipLoadingMore = false;
    this.clipCopiedId = null;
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
      this.macAccent = sys && sys.accent;
    }
    if (api && api.onChat) api.onChat((event) => this.onChatEvent(event));
    if (api && api.onWinState) api.onWinState((st) => { this.winMaximized = st.maximized; if (this.windowStyle() === "windows") this.render(); });
    window.addEventListener("deskbot-ready", () => this.render());
    // ⌘+ / ⌘− / ⌘0 (any keyboard layout, sent by the main process): a focused Board zooms its
    // canvas; everywhere else the whole interface gets bigger or smaller, and Desk remembers it.
    if (api && api.onZoomKey) api.onZoomKey((dir) => {
      const board = window.DeskPages && window.DeskPages.get("board");
      const b = board && board.instance;
      if (this.tab === "board" && b && document.activeElement === b.stage) {
        if (dir === 0) b.fit();
        else b.zoomBy(dir > 0 ? 1.2 : 1 / 1.2);
        return;
      }
      api.uiZoom(dir).then((z) => {
        this.settings = { ...this.settings, uiZoom: z };
        this.flash(`Size ${Math.round(z * 100)}%`);
        if (this.tab === "settings") this.render();
      });
    });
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

  // A short note at the bottom of the window (zoom level and the like).
  flash(text) {
    let n = document.getElementById("desk-flash");
    if (!n) {
      n = document.createElement("div");
      n.id = "desk-flash";
      document.body.appendChild(n);
    }
    n.textContent = text;
    n.classList.add("on");
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => n.classList.remove("on"), 1200);
  }

  // Re-rendering replaces the DOM, so skip while the user types in a field.
  editing() {
    const active = document.activeElement;
    return Boolean(active && ((active.tagName === "INPUT" && active.type !== "range") || active.tagName === "TEXTAREA"));
  }

  async pollStatus() {
    if (!this.desk()) return;
    this.ticks += 1;
    // Permissions change outside Desk, so look again while a page that shows them is open.
    if (!this.settings.onboarded || ["settings", "gaze", "record", "layout", "fathom"].includes(this.tab)) this.loadPerms();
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
    if (this.tab === "links" && this.desk().connectorsStatus) {
      if (this.account && this.ticks % 30) return;
      const [page, keys] = await Promise.all([
        this.desk().connectorsStatus(),
        this.desk().keysStatus ? this.desk().keysStatus() : null,
      ]);
      this.account = page.account || { signedIn: false };
      this.fathomOn = Boolean(page.fathom);
      if (keys) this.keys = keys;
      if (!this.editing()) this.render();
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
    if (this.tab === "clipboard" && this.desk().clipList) {
      if (this.clip && this.ticks % 3) return;
      if (this.editing()) return;
      await this.loadClip();
      return;
    }
    if (this.tab === "awake") {
      this.status = await this.desk().awakeStatus();
      if (!this.editing()) this.render(); // not while typing in "Stop after"
      return;
    }
    if (this.tab === "clips" && this.desk().clipsStatus) {
      this.clips = await this.desk().clipsStatus();
      if (!this.editing()) this.render();
      return;
    }
    if (this.tab === "layout" && this.desk().layoutStatus) {
      this.layoutStatus = await this.desk().layoutStatus();
      if (!this.editing()) this.render();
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
    this.applyTheme();
    this.tools = tools;
    this.speech = speech;
  }

  // Older Desk themes map onto the closest VS Code theme.
  themeId() {
    const legacy = {
      light: "light-modern", "github-light": "light-modern", beige: "quiet-light", dark: "dark-modern",
      nord: "dark-modern", dracula: "dark-modern", "one-dark": "dark-plus",
    };
    const raw = (this.settings && this.settings.theme) || "system";
    const id = legacy[raw] || raw;
    return id === "system" || (window.DESK_THEMES || []).some((t) => t.id === id) ? id : "system";
  }

  windowStyle() {
    return this.settings && this.settings.windowStyle === "windows" ? "windows" : "mac";
  }

  applyTheme() {
    const id = this.themeId();
    const root = document.documentElement;
    root.dataset.style = this.windowStyle() === "windows" ? "win" : "mac";
    root.dataset.icons = this.settings && this.settings.iconStyle === "color" ? "color" : "mono";
    const w = Number(this.settings && this.settings.sidebarWidth) || 240;
    root.style.setProperty("--sidebar-w", `${Math.min(420, Math.max(180, w))}px`);
    if (id === "system") root.removeAttribute("data-theme");
    else root.dataset.theme = id;
  }

  async patch(next) {
    const api = this.desk();
    if (!api) {
      this.settings = { ...this.settings, ...next, tools: { ...this.settings.tools, ...(next.tools || {}) } };
      this.applyTheme();
      this.render();
      return;
    }
    this.settings = await api.setSettings(next);
    this.applyTheme();
    const wakeKeys = ["keepDisplay", "keepIdle", "keepDisk", "keepSystem", "defaultTimeoutMin"];
    if (this.status && this.status.running && wakeKeys.some((key) => key in next)) {
      await this.startAwake();
      return;
    }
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

  deskName() {
    const name = String(this.settings.ownerName || "").trim();
    return name ? `${name} Desk` : "Koveh Desk";
  }

  async loadPerms() {
    const api = this.desk();
    if (!api || !api.permsStatus || this.permsBusy) return;
    this.permsBusy = true;
    try {
      const [next, sig] = await Promise.all([
        api.permsStatus(),
        this.signature || !api.deskSignature ? this.signature : api.deskSignature().catch(() => null),
      ]);
      const same = JSON.stringify(next) === JSON.stringify(this.perms) && sig === this.signature;
      this.perms = next;
      this.signature = sig;
      if (!same && !this.editing()) this.render();
    } finally {
      this.permsBusy = false;
    }
  }

  async askPerm(id, again) {
    const api = this.desk();
    this.perms = await (again ? api.permsAgain(id) : api.permsAsk(id));
    if (id === "calendar") this.cal = null;
    this.render();
  }

  permRow(item) {
    const api = this.desk();
    const btn = (label, onClick, primary) => el("button", { class: `btn btn-sm${primary ? " btn-primary" : ""}`, type: "button", onClick }, [label]);
    const open = () => this.askPerm(item.id);
    const again = () => this.askPerm(item.id, true);
    const controls = {
      granted: () => [el("span", { class: "dot dot-on" }), el("p", { class: "hint" }, ["Allowed"])],
      ask: () => [btn("Allow", open, true)],
      denied: () => [btn("Ask again", again), btn("Open Settings", open, true)],
      restart: () => [btn("Ask again", again), btn("Open Settings", open), btn("Restart Desk", () => api.deskRelaunch(), true)],
      link: () => [btn("Open Settings", open)],
    }[item.state] || (() => []);
    const help = item.state === "denied" || item.state === "restart" ? `${item.pane}: ${item.steps}` : item.state === "link" && item.id === "network" ? item.steps : "";
    return el("div", { class: "group-row" }, [
      el("div", { class: "row-main" }, [
        el("p", {}, [item.title]),
        el("p", { class: "hint" }, [item.hint]),
        help ? el("p", { class: "hint" }, [help]) : null,
      ]),
      el("div", { class: "row", style: "gap:8px;flex-shrink:0" }, controls()),
    ]);
  }

  // ids: only these, and only while one is missing (a banner on the page that needs them).
  // No ids: the whole list.
  permsBlock(ids, label = "Access") {
    const rows = ids ? this.perms.filter((p) => ids.includes(p.id) && !p.granted) : this.perms;
    if (ids && !rows.length) return null;
    const sig = this.signature;
    const broken = sig && !sig.dev && (!sig.ok || !sig.stable);
    return this.groupBlock(ids ? "This page needs" : label, [
      broken
        ? el("div", { class: "group-row" }, [
            el("div", { class: "row-main" }, [
              el("p", {}, ["macOS forgets these after each update"]),
              el("p", { class: "hint" }, ["This copy of Desk is signed for one build only. Repair signs it on this Mac and restarts Desk; allow things once more after that."]),
              this.sigError ? el("p", { class: "danger" }, [this.sigError]) : null,
            ]),
            el("button", { class: "btn btn-sm btn-primary", type: "button", onClick: async () => {
              const r = await this.desk().deskFixSignature();
              if (r && r.ok) return this.desk().deskRelaunch();
              this.sigError = (r && r.error) || "Could not sign.";
              this.render();
            } }, ["Repair and restart"]),
          ])
        : null,
      ...(rows.length ? rows.map((p) => this.permRow(p)) : [el("div", { class: "group-row" }, [el("p", { class: "muted" }, ["Checking…"])])]),
    ], ids ? "" : "Allow only what you use. This list updates by itself when you change something in System Settings.");
  }

  async dropSet(patch) {
    const api = this.desk();
    if (api && api.dropConfig) this.drop = await api.dropConfig(patch);
    this.render();
  }

  // Where saved files go: koveh.com + Telegram (Drop bot), a Google Drive (or any synced)
  // folder, both, or neither. Used by onboarding and the Koveh Drop pane.
  saveChoices() {
    const api = this.desk();
    const d = this.drop || {};
    const cfg = d.config || {};
    const drive = d.drive;
    const cloud = cfg.CLOUD_DIR || "";
    const onDrive = Boolean(drive && cloud === drive.dir);
    const open = (url) => api && api.openUrl && api.openUrl(url);
    const pickFolder = async () => {
      const dir = api && api.dropPickFolder ? await api.dropPickFolder() : "";
      if (dir) this.dropSet({ CLOUD_DIR: dir });
    };
    const shortPath = (p) => p.replace(/^\/Users\/[^/]+/, "~");
    if (d.installed === false) return null;
    return this.groupBlock("Where files go", [
      el("div", { class: "group-row" }, [
        el("div", {}, [
          el("p", {}, ["Drop bot: koveh.com and Telegram"]),
          el("p", { class: "hint" }, [
            cfg.hasKey
              ? `Connected · ${cfg.keyHint}. Every file goes to koveh.com/drop and to you in Telegram via @KovehDropBot. 5 GB free.`
              : "Free account with 5 GB. Files land on koveh.com/drop and arrive in Telegram from @KovehDropBot.",
          ]),
          cfg.hasKey
            ? null
            : el("div", { class: "row", style: "gap:6px;margin-top:8px;justify-content:flex-start" }, [
                el("input", {
                  class: "field",
                  type: "password",
                  placeholder: "Drop key",
                  "data-focus": "drop-key",
                  value: this.dropKeyDraft || "",
                  onInput: (e) => { this.dropKeyDraft = e.target.value; },
                }),
                el("button", {
                  class: "btn btn-primary btn-sm",
                  type: "button",
                  onClick: async () => {
                    const key = String(this.dropKeyDraft || "").trim();
                    if (!key) return;
                    this.dropKeyDraft = "";
                    await this.dropSet({ KOVEH_API_KEY: key, KOVEH: "1" });
                  },
                }, ["Connect"]),
              ]),
          el("div", { class: "row", style: "gap:6px;margin-top:8px;justify-content:flex-start" }, [
            el("button", { class: "btn btn-sm", type: "button", onClick: () => open("https://koveh.com/drop") }, ["Get a key on koveh.com"]),
            el("button", { class: "btn btn-sm", type: "button", onClick: () => open("https://t.me/KovehDropBot") }, ["Open @KovehDropBot"]),
          ]),
        ]),
        switchBtn(cfg.KOVEH !== false && Boolean(cfg.hasKey), (on) => this.dropSet({ KOVEH: on ? "1" : "0" }), "Upload to koveh.com", !cfg.hasKey),
      ]),
      this.gdriveRow(),
      el("div", { class: "group-row" }, [
        el("div", {}, [
          el("p", {}, ["Synced folder"]),
          el("p", { class: "hint" }, [
            drive
              ? onDrive
                ? `Every file is copied to the Google Drive app's My Drive › Koveh Drop (${drive.account}).`
                : `Copy every file into a folder that an app already syncs: Google Drive app (${drive.account}), Dropbox, iCloud.`
              : "Copy every file into a folder that an app already syncs: Google Drive app, Dropbox, iCloud, a NAS.",
          ]),
          cloud
            ? el("p", { class: "hint mono", style: "margin-top:4px" }, [`Copying to ${shortPath(cloud)}/Koveh Drop`])
            : null,
          el("div", { class: "row", style: "gap:6px;margin-top:8px;justify-content:flex-start" }, [
            drive && !onDrive ? el("button", { class: "btn btn-sm", type: "button", onClick: () => this.dropSet({ CLOUD_DIR: drive.dir }) }, ["Use Google Drive app"]) : null,
            el("button", { class: "btn btn-sm", type: "button", onClick: pickFolder }, [cloud ? "Change folder" : "Choose folder"]),
            cloud ? el("button", { class: "btn btn-sm", type: "button", onClick: () => this.dropSet({ CLOUD_DIR: "" }) }, ["Stop copying"]) : null,
          ]),
        ]),
      ]),
    ], "Nothing on: everything stays on this Mac. Several on: each place gets its own copy.");
  }

  // Google Drive through the web: sign in with Google, Koveh Drop uploads with the Drive API.
  gdriveRow() {
    const api = this.desk();
    if (!api || !api.gdriveStatus) return null;
    if (this.gd === undefined) {
      this.gd = null;
      api.gdriveStatus().then((st) => { this.gd = st; this.render(); });
    }
    const gd = this.gd || {};
    const open = (url) => api.openUrl && api.openUrl(url);
    const connect = async () => {
      this.gdNote = "Finish signing in in your browser…";
      this.gd = { ...gd, connecting: true };
      this.render();
      const res = await api.gdriveConnect();
      this.gd = res.status;
      this.gdNote = res.ok ? "" : res.error || "";
      if (this.drop && api.dropStatus) this.drop = await api.dropStatus();
      this.render();
    };
    let body;
    if (gd.connected) {
      body = [
        el("p", { class: "hint" }, [`Connected as ${gd.email || "your Google account"}. Every file uploads to My Drive › Koveh Drop. Desk can only see files it created there.`]),
        el("div", { class: "row", style: "gap:6px;margin-top:8px;justify-content:flex-start" }, [
          el("button", { class: "btn btn-sm", type: "button", onClick: () => open("https://drive.google.com/drive/my-drive") }, ["Open Drive"]),
          el("button", { class: "btn btn-sm", type: "button", onClick: async () => { this.gd = await api.gdriveDisconnect(); this.render(); } }, ["Disconnect"]),
        ]),
      ];
    } else if (gd.hasClient) {
      body = [
        el("p", { class: "hint" }, ["Sign in with Google in your browser. Files upload straight to My Drive › Koveh Drop, no Google Drive app needed. Desk only gets access to files it creates."]),
        el("div", { class: "row", style: "gap:6px;margin-top:8px;justify-content:flex-start" }, [
          el("button", { class: "btn btn-primary btn-sm", type: "button", disabled: gd.connecting || undefined, onClick: connect }, [gd.connecting ? "Waiting for the browser…" : "Sign in with Google"]),
          gd.ownClient ? el("button", { class: "btn btn-sm", type: "button", onClick: async () => { this.gd = await api.gdriveClient({ id: "", secret: "" }); this.render(); } }, ["Change OAuth client"]) : null,
        ]),
      ];
    } else {
      body = [
        el("p", { class: "hint" }, ["Uses your own free Google OAuth client, so no one else's app touches your Drive. In Google Cloud: turn on the Drive API, then Credentials › Create › OAuth client ID › Desktop app, and paste it here."]),
        el("div", { class: "row", style: "gap:6px;margin-top:8px;justify-content:flex-start" }, [
          el("button", { class: "btn btn-sm", type: "button", onClick: () => open("https://console.cloud.google.com/apis/library/drive.googleapis.com") }, ["1. Turn on Drive API"]),
          el("button", { class: "btn btn-sm", type: "button", onClick: () => open("https://console.cloud.google.com/apis/credentials") }, ["2. Create Desktop client"]),
        ]),
        el("div", { class: "row", style: "gap:6px;margin-top:8px;justify-content:flex-start;flex-wrap:wrap" }, [
          el("input", { class: "field", placeholder: "Client ID", "data-focus": "gd-id", value: this.gdId || "", onInput: (e) => { this.gdId = e.target.value; } }),
          el("input", { class: "field", type: "password", placeholder: "Client secret", "data-focus": "gd-secret", value: this.gdSecret || "", onInput: (e) => { this.gdSecret = e.target.value; } }),
          el("button", {
            class: "btn btn-primary btn-sm",
            type: "button",
            onClick: async () => {
              if (!String(this.gdId || "").trim()) return;
              this.gd = await api.gdriveClient({ id: this.gdId, secret: this.gdSecret });
              this.gdId = "";
              this.gdSecret = "";
              this.render();
            },
          }, ["Save"]),
        ]),
      ];
    }
    return el("div", { class: "group-row" }, [
      el("div", {}, [
        el("p", {}, ["Google Drive"]),
        ...body,
        this.gdNote ? el("p", { class: gd.connected ? "hint" : "danger", style: "margin-top:6px" }, [this.gdNote]) : null,
      ]),
      switchBtn(Boolean(gd.connected), (on) => (on ? connect() : api.gdriveDisconnect().then((st) => { this.gd = st; this.render(); })), "Upload to Google Drive", !gd.hasClient),
    ]);
  }

  onboard() {
    const step = this.onStep;
    const name = this.onName != null ? this.onName : this.settings.ownerName || "";
    const next = (patch) => {
      this.onStep += 1;
      if (patch) this.patch(patch);
      else this.render();
      if (this.onStep === 3) this.loadPerms();
    };
    const body = [
      el("p", { class: "status-title" }, ["Free. Totally."]),
      el("p", { class: "hero-sub" }, [
        "No trial, no subscription, no card. Keep awake, compress, record, transcribe, clipboard history, eye control: all of it runs on this Mac.",
      ]),
      el("p", { class: "hero-sub" }, [
        "Your files stay yours. Keep them on this Mac, or send them to the Drop bot (koveh.com and Telegram), your own Google Drive, or any synced folder: you choose at the end.",
      ]),
      el("button", { class: "btn btn-primary", type: "button", onClick: () => next() }, ["Get started"]),
    ];
    if (step === 1) {
      body.splice(0, body.length,
        el("p", { class: "hero-sub" }, ["What should we call you? The app takes that name."]),
        el("input", {
          class: "field",
          "data-focus": "on-name",
          placeholder: "Alex",
          value: name,
          onInput: (e) => {
            this.onName = e.target.value;
            this.render();
          },
        }),
        el("button", {
          class: "btn btn-primary",
          type: "button",
          disabled: !name.trim() || undefined,
          onClick: () => next({ ownerName: name.trim() }),
        }, ["Continue"])
      );
    }
    if (step === 2) {
      body.splice(0, body.length,
        el("p", { class: "hero-sub" }, [
          "Have Claude Pro or Max? Skip this: after setup, Settings › Claude connects your plan. A key is only for paying per use, billed by Anthropic.",
        ]),
        el("input", {
          class: "field",
          type: "password",
          "data-focus": "on-key",
          placeholder: "API key, optional",
          value: this.onKey,
          onInput: (e) => {
            this.onKey = e.target.value;
            this.render();
          },
        }),
        el("div", { class: "row" }, [
          el("button", { class: "btn", type: "button", onClick: () => next() }, ["Skip"]),
          el("button", {
            class: "btn btn-primary",
            type: "button",
            disabled: !this.onKey.trim() || undefined,
            onClick: async () => {
              const api = this.desk();
              if (api && api.keysSet) await api.keysSet("anthropic", this.onKey.trim());
              next();
            },
          }, ["Save key"]),
        ])
      );
    }
    if (step === 3) {
      body.splice(0, body.length,
        el("p", { class: "hero-sub" }, ["Allow only what you want. Each one is a macOS permission."]),
        this.permsBlock(null, ""),
        el("button", { class: "btn btn-primary", type: "button", onClick: () => next() }, ["Continue"])
      );
    }
    if (step === 4) {
      const models = [
        { id: "parakeet", title: "Parakeet", hint: "Fast, many languages" },
        { id: "whisper", title: "Whisper", hint: "Slower, more languages" },
        { id: "gigaam", title: "GigaAM", hint: "Russian, on this Mac" },
      ];
      body.splice(0, body.length,
        el("p", { class: "hero-sub" }, ["Download speech models onto this Mac. They run here, not in the cloud."]),
        ...models.map((item) =>
          el("div", { class: "group-row" }, [
            el("div", {}, [el("p", {}, [item.title]), el("p", { class: "hint" }, [this.modelNote[item.id] || item.hint])]),
            el("button", {
              class: "btn btn-sm",
              type: "button",
              disabled: this.modelNote[item.id] === "Downloading…" || undefined,
              onClick: async () => {
                this.modelNote[item.id] = "Downloading…";
                this.render();
                const api = this.desk();
                const res = api && api.modelsPull ? await api.modelsPull(item.id) : { ok: false, error: "Open the app." };
                this.modelNote[item.id] = res.ok ? "On this Mac" : (res.error || "Could not download");
                this.render();
              },
            }, [this.modelNote[item.id] === "Downloading…" ? "Downloading…" : "Download"])
          ])
        ),
        el("button", { class: "btn btn-primary", type: "button", onClick: () => next() }, ["Continue"])
      );
    }
    if (step === 5) {
      body.splice(0, body.length,
        el("p", { class: "hero-sub" }, [
          "The eye model can learn from where you look. Better to keep that on this Mac. Only if you agree are those training samples sent to koveh.com.",
        ]),
        el("div", { class: "row" }, [
          el("button", { class: "btn btn-primary", type: "button", onClick: () => next({ gazeShare: false }) }, ["Keep on this Mac"]),
          el("button", { class: "btn", type: "button", onClick: () => next({ gazeShare: true }) }, ["Send training data"]),
        ])
      );
    }
    if (step === 6) {
      if (!this.drop && this.desk() && this.desk().dropStatus) this.desk().dropStatus().then((d) => { this.drop = d; this.render(); });
      body.splice(0, body.length,
        el("p", { class: "hero-sub" }, ["Where should saved files and recordings go? Both are free, and you can change it later in Koveh Drop."]),
        this.saveChoices(),
        el("button", { class: "btn btn-primary", type: "button", onClick: () => next({ onboarded: true }) }, ["Finish"])
      );
    }
    return el("div", { class: "onboard" }, [
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack" }, [
          el("div", { class: "row" }, [
            el("p", { class: "hero-title" }, [step === 1 && name.trim() ? `${name.trim()} Desk` : "Koveh Desk"]),
            el("p", { class: "hint status" }, [`${step + 1} of 7`]),
          ]),
          ...body,
          step > 0
            ? el("button", { class: "btn btn-ghost btn-sm", type: "button", style: "align-self:flex-start", onClick: () => { this.onStep -= 1; this.render(); } }, ["Back"])
            : null,
        ]),
      ]),
    ]);
  }

  render() {
    if (this.tab !== "settings" && this.tab !== "blank" && !this.sidebarOn(this.tab)) this.tab = "blank";
    if (!this.settings.onboarded) {
      document.title = "Koveh Desk";
      const active = document.activeElement;
      const focusKey = active && active.dataset ? active.dataset.focus : null;
      const caret = focusKey && "selectionStart" in active ? [active.selectionStart, active.selectionEnd] : null;
      this.root.replaceChildren(this.onboard());
      if (focusKey) {
        const field = this.root.querySelector(`[data-focus="${focusKey}"]`);
        if (field) {
          field.focus();
          if (caret && field.setSelectionRange) field.setSelectionRange(caret[0], caret[1]);
        }
      }
      return;
    }
    if (this.tab !== "links") this.linkPass = "";
    document.title = this.deskName();
    const blank = this.tab === "blank";
    const page = COPY[this.tab] || { title: "" };
    const running = Boolean(this.status && this.status.running);
    const scroll = this.root.querySelector(".scroll");
    const keep = scroll && this.renderedTab === this.tab ? scroll.scrollTop : 0;
    // Inner scrolling lists (the side bar, anything with data-keep-scroll) are rebuilt too: carry
    // their positions over, or every refresh throws them back to the top.
    const inner = {};
    this.root.querySelectorAll("[data-keep-scroll]").forEach((n) => { inner[n.dataset.keepScroll] = n.scrollTop; });
    // Re-rendering replaces the DOM: carry the focused field (and its caret) over by data-focus.
    const active = document.activeElement;
    const focusKey = active && active.dataset ? active.dataset.focus : null;
    const caret = focusKey && "selectionStart" in active ? [active.selectionStart, active.selectionEnd] : null;
    const entering = this.renderedTab !== this.tab;
    const reg = registeredPage(this.tab);
    const full = Boolean(reg && reg.full);
    // Leaving a registered page (Board, Write, ...): it writes what is pending, leaves Zen.
    const left = entering && registeredPage(this.renderedTab);
    if (left && left.instance && left.instance.leave) left.instance.leave();
    this.renderedTab = this.tab;
    const win = this.windowStyle() === "windows";
    if (win && !this.winMenus && this.desk() && this.desk().winMenu) {
      this.winMenus = [];
      this.desk().winMenu().then((labels) => { this.winMenus = labels || []; this.render(); });
    }
    this.root.replaceChildren(
      el("div", { class: "frame" }, [
      win ? this.titlebar(page.title) : null,
      el("div", { class: "shell" }, [
        this.sidebar(running),
        el("main", { class: "main" }, [
          full ? this.panel() : blank ? el("div", { class: "scroll" }) : el("div", { class: "scroll" }, [
            el("div", { class: `toolbar${keep > 4 ? " toolbar-scrolled" : ""}` }, [page.title]),
            el("div", { class: `page${entering ? " page-enter" : ""}` }, [
              this.tab === "fathom"
                ? this.calendarHero()
                : el("section", { class: "card hero" }, [
                    icon(this.tab, true),
                    el("div", {}, [
                      el("p", { class: "hero-title" }, [page.title]),
                    ]),
                  ]),
              this.panel(),
            ]),
          ]),
        ]),
      ]),
      ])
    );
    this.root.querySelectorAll("[data-keep-scroll]").forEach((n) => {
      if (inner[n.dataset.keepScroll]) n.scrollTop = inner[n.dataset.keepScroll];
    });
    const next = this.root.querySelector(".scroll");
    if (next && this.tab === "clipboard") {
      next.dataset.keepScroll = next.dataset.keepScroll || "main";
      next.onscroll = () => {
        if (this.tab !== "clipboard") return;
        if (next.scrollTop + next.clientHeight >= next.scrollHeight - 120) this.loadMoreClip();
      };
    } else if (next) {
      next.onscroll = null;
    }
    if (next) {
      next.scrollTop = this.chatScroll && this.tab === "chat" ? next.scrollHeight : keep;
      const bar = next.querySelector(".toolbar");
      const edge = () => bar && bar.classList.toggle("toolbar-scrolled", next.scrollTop > 4);
      next.addEventListener("scroll", edge, { passive: true });
      edge();
    }
    this.chatScroll = false;
    // Registered pages load their files once the element is on screen (they measure it).
    if (entering && reg && reg.instance && reg.instance.show) reg.instance.show();
    if (focusKey) {
      const field = this.root.querySelector(`[data-focus="${focusKey}"]`);
      if (field) {
        field.focus();
        if (caret && field.setSelectionRange) field.setSelectionRange(caret[0], caret[1]);
      }
    }
  }

  // VS Code's title bar as it looks on Windows: icon, menus, centred title, window buttons.
  titlebar(title) {
    const api = this.desk();
    const max = Boolean(this.winMaximized);
    const svg = (d) => {
      const span = el("span", { class: "wc-glyph", "aria-hidden": "true" });
      span.innerHTML = `<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1">${d}</svg>`;
      return span;
    };
    const control = (action, label, glyph, extra) =>
      el("button", {
        type: "button",
        class: `wc${extra ? ` ${extra}` : ""}`,
        "aria-label": label,
        title: label,
        "data-cuelume-tap": "off",
        onClick: async () => {
          const st = api && api.winControl ? await api.winControl(action) : null;
          if (st) { this.winMaximized = st.maximized; this.render(); }
        },
      }, [glyph]);
    return el("div", { class: "titlebar" }, [
      el("span", { class: "titlebar-icon" }, [this.bot("titlebar", { size: 16, ink: "var(--titlebar-fg)", paper: "var(--titlebar-bg)", follow: true })]),
      el("div", { class: "titlebar-menu" }, (this.winMenus || []).map((label, i) =>
        el("button", {
          type: "button",
          "data-cuelume-tap": "off",
          onClick: (e) => {
            const r = e.currentTarget.getBoundingClientRect();
            if (api && api.winMenuPopup) api.winMenuPopup(i, r.left, r.bottom);
          },
        }, [label])
      )),
      el("p", { class: "titlebar-title" }, [`${title} — ${this.deskName()}`]),
      el("div", { class: "titlebar-controls" }, [
        control("minimize", "Minimize", svg('<path d="M0 5.5h10"/>')),
        control("maximize", max ? "Restore" : "Maximize", max
          ? svg('<path d="M2.5 2.5V.5h7v7h-2"/><path d="M.5 2.5h7v7h-7z"/>')
          : svg('<path d="M.5.5h9v9h-9z"/>')),
        control("close", "Close", svg('<path d="M0 0l10 10M10 0 0 10"/>'), "wc-close"),
      ]),
    ]);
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
    const groups = NAV.map((group) => ({
      ...group,
      items: group.items.filter((id) => this.sidebarOn(id) && hit(id)),
    })).filter((g) => g.items.length);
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
        // No tile: a bigger bot straight on the side bar, in the theme's text colour; it watches the cursor.
        el("span", { class: "brand-mark" }, [this.bot("brand", { size: 40, ink: "var(--sidebar-fg)", paper: "var(--bg-sidebar)", follow: true })]),
        el("div", {}, [el("p", { class: "brand-name" }, [this.deskName()]), el("p", { class: "brand-sub" }, ["This Mac"])]),
      ]),
      searchBox,
      el(
        "nav",
        { class: "nav", "data-keep-scroll": "nav" },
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
      this.sidebarGrip(),
    ]);
  }

  // Drag the side bar's right edge to make it wider or narrower; double-click resets it.
  sidebarGrip() {
    const root = document.documentElement;
    const set = (w) => root.style.setProperty("--sidebar-w", `${Math.round(Math.min(420, Math.max(180, w)))}px`);
    return el("div", {
      class: "sb-grip",
      title: "Drag to resize. Double-click to reset.",
      onPointerdown: (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const grip = e.currentTarget;
        const left = grip.parentElement.getBoundingClientRect().left;
        grip.setPointerCapture(e.pointerId);
        root.classList.add("sb-dragging");
        const move = (ev) => set(ev.clientX - left);
        const up = () => {
          grip.removeEventListener("pointermove", move);
          grip.removeEventListener("pointerup", up);
          grip.removeEventListener("pointercancel", up);
          root.classList.remove("sb-dragging");
          const w = parseInt(getComputedStyle(root).getPropertyValue("--sidebar-w"), 10) || 240;
          if (w !== (this.settings.sidebarWidth || 240)) this.patch({ sidebarWidth: w });
        };
        grip.addEventListener("pointermove", move);
        grip.addEventListener("pointerup", up);
        grip.addEventListener("pointercancel", up);
      },
      onDblclick: () => { set(240); this.patch({ sidebarWidth: 240 }); },
    });
  }

  panel() {
    if (this.tab === "files") return this.filesPanel();
    if (this.tab === "settings") return this.settingsPanel();
    if (this.tab === "gaze") return this.gazePanel();
    if (this.tab === "speech") return this.speechPanel();
    if (this.tab === "layout") return this.layoutPanel();
    if (this.tab === "clips") return this.clipsPanel();
    if (this.tab === "drop") return this.dropPanel();
    if (this.tab === "fathom") return this.fathomPanel();
    if (this.tab === "links") return this.linksPanel();
    if (this.tab === "record") return this.recordPanel();
    if (this.tab === "chat") return this.chatPanel();
    if (this.tab === "system") return this.systemPanel();
    if (this.tab === "keys") return this.keysPanel();
    if (this.tab === "clipboard") return this.clipboardPanel();
    if (registeredPage(this.tab)) return window.DeskPages.view(this.tab, this.desk()).el;
    return this.awakePanel();
  }

  clipWhen(at) {
    return new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  clipRows(items) {
    const api = this.desk();
    if (!items.length) return [el("div", { class: "group-row" }, [el("p", { class: "muted" }, ["Nothing copied yet."])])];
    return items.map((item) =>
      el("button", {
        type: "button",
        class: "group-row",
        style: "width:100%;text-align:left;background:transparent;border:0;color:inherit;cursor:pointer",
        onClick: () => api.clipsCopy(item.id),
      }, [
        el("div", {}, [
          el("p", {}, [item.preview || "—"]),
          el("p", { class: "hint" }, [`${this.clipWhen(item.at)} · ${item.chars} characters`]),
        ]),
      ])
    );
  }

  clipsPanel() {
    const data = this.clips || { recent: [], older: [], olderCount: 0, unlocked: false };
    const api = this.desk();
    return el("div", { class: "stack" }, [
      this.groupBlock("Last 50", this.clipRows(data.recent), "Open, no password. Click a line to copy it back."),
      this.groupBlock(
        "Older",
        data.unlocked
          ? data.older.length
            ? this.clipRows(data.older)
            : [el("div", { class: "group-row" }, [el("p", { class: "muted" }, ["None yet."])])]
          : [
              el("div", { class: "group-row" }, [
                el("div", { class: "row-main" }, [
                  el("p", {}, [data.olderCount ? `${data.olderCount} older copies` : "Nothing older yet"]),
                  el("p", { class: "hint" }, ["Touch ID, or the Mac password if Touch ID is off. Stays open for 5 minutes."]),
                ]),
                el("button", {
                  class: "btn btn-primary",
                  type: "button",
                  disabled: !data.olderCount || undefined,
                  onClick: async () => {
                    const next = await api.clipsUnlock();
                    if (next && next.ok !== false && next.recent) {
                      this.clips = next;
                      this.clipsNote = "";
                    } else this.clipsNote = (next && next.reason) || "Not confirmed";
                    this.render();
                  },
                }, ["Unlock"]),
              ]),
            ],
        "Raycast keeps its own history encrypted. Desk cannot read that database. Copies from now on are saved here."
      ),
      data.unlocked
        ? el("button", { class: "btn", type: "button", style: "align-self:flex-start", onClick: async () => { this.clips = await api.clipsLock(); this.render(); } }, ["Lock older items"])
        : null,
      this.clipsNote ? el("p", { class: "danger" }, [this.clipsNote]) : null,
    ]);
  }

  layoutPanel() {
    const st = this.layoutStatus || {};
    const tap = st.tap === "ok" ? "⌃Space switches at once" : st.tap === "denied" ? "Allow Accessibility, then ⌃Space is instant" : "Starting the switch";
    const out = this.layoutOut || "";
    return el("div", { class: "stack" }, [
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack-tight" }, [
          el("div", { class: "row" }, [
            el("div", {}, [
              el("p", { class: "status-label" }, ["Language"]),
              el("p", { class: "status-title" }, [st.source || "—"]),
              el("p", { class: "copy-quiet" }, [tap]),
            ]),
            el("button", { class: "btn btn-primary", type: "button", onClick: () => this.desk().layoutSwitch().then((r) => { this.layoutStatus = { ...st, source: (r && r.source) || st.source }; this.render(); }) }, ["Switch"]),
          ]),
        ]),
      ]),
      this.permsBlock(["accessibility"]),
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack" }, [
          el("p", { class: "status-label" }, ["Wrong layout"]),
          el("textarea", {
            class: "field",
            rows: "4",
            placeholder: "Paste text typed in the wrong layout, e.g. руддщ",
            "data-focus": "layout-text",
            spellcheck: "false",
            onInput: (e) => {
              this.layoutText = e.target.value;
              this.desk().layoutFlip(this.layoutText).then((text) => {
                this.layoutOut = text;
                const node = this.root.querySelector("[data-layout-out]");
                if (node) node.textContent = text || "";
              });
            },
          }, [this.layoutText || ""]),
          el("p", { class: "status-title layout-out", "data-layout-out": true }, out ? [out] : []),
          el("div", { class: "row" }, [
            el("p", { class: "copy-quiet" }, ["Select the word, then ", keycaps("⌃⌥L"), "."]),
            el("button", { class: "btn", type: "button", onClick: () => this.desk().layoutFix() }, ["Fix selection"]),
          ]),
        ]),
      ]),
    ]);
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
                this.status && this.status.error
                  ? this.status.error
                  : running
                    ? `Remaining ${formatDuration(this.status.remainingMs)}`
                    : "Not running",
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
          // Typed, not slid: any number of minutes, 0 = never. Saved on Enter or leaving the field
          // (saving restarts Awake, so not on every keystroke); the draft survives re-renders.
          el("label", { class: "num-row" }, [
            el("span", { class: "num-label" }, ["Stop after"]),
            el("input", {
              class: "field num-field",
              type: "text",
              inputmode: "numeric",
              "data-focus": "awake-timeout",
              "aria-label": "Stop after, minutes",
              value: this.timeoutDraft != null ? this.timeoutDraft : String(this.settings.defaultTimeoutMin || 0),
              onInput: (e) => {
                e.target.value = e.target.value.replace(/[^0-9]/g, "").slice(0, 5);
                this.timeoutDraft = e.target.value;
              },
              onKeydown: (e) => {
                if (e.key === "Enter") e.target.blur();
                if (e.key === "Escape") { this.timeoutDraft = null; e.target.value = String(this.settings.defaultTimeoutMin || 0); e.target.blur(); }
              },
              onBlur: () => {
                if (this.timeoutDraft == null) return;
                const min = Math.min(10080, Number(this.timeoutDraft) || 0);
                this.timeoutDraft = null;
                if (min !== (this.settings.defaultTimeoutMin || 0)) this.patch({ defaultTimeoutMin: min });
                else this.render();
              },
            }),
            el("span", { class: "muted" }, ["min · 0 = never"]),
          ]),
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
    const current = this.themeId();
    const all = window.DESK_THEMES || [];
    const item = (t) => {
      const p = t.preview;
      const on = current === t.id;
      return el("button", {
        type: "button",
        class: "theme-item",
        "aria-current": on ? "true" : undefined,
        "data-cuelume-select": true,
        onClick: () => this.patch({ theme: t.id, themeType: t.id === "system" ? "system" : t.dark ? "dark" : "light" }),
      }, [
        p
          ? el("span", { class: "theme-preview", style: `background:${p.bg}` }, [
              el("b", { style: `background:${p.side}` }),
              el("span", {}, [el("i", { style: `background:${p.fg}` }), el("i", { style: `background:${p.fg}` }), el("u", { style: `background:${p.accent}` })]),
            ])
          : el("span", { class: "theme-preview" }, [
              el("b", { style: "background:#181818" }),
              el("span", { style: "background:linear-gradient(135deg,#fff 50%,#1f1f1f 50%)" }),
            ]),
        el("span", {}, [t.label]),
        on ? el("span", { class: "theme-check" }, ["✓"]) : null,
      ]);
    };
    const section = (label, types) => {
      const rows = all.filter((t) => types.includes(t.type));
      return rows.length ? [el("p", { class: "theme-head" }, [label]), ...rows.map(item)] : [];
    };
    // API keys live here too (Chat, meetings). Loaded once when Settings opens.
    if (!this.keys && !this.keysLoading && this.desk() && this.desk().keysStatus) {
      this.keysLoading = true;
      this.desk().keysStatus().then((k) => { this.keys = k; this.keysLoading = false; this.render(); });
    }
    return el("div", { class: "stack" }, [
      this.groupBlock(
        "Sidebar",
        this.sidebarIds().map((id) =>
          el("div", { class: "group-row" }, [
            el("div", {}, [el("p", {}, [COPY[id].title])]),
            switchBtn(this.sidebarOn(id), (on) => this.toggleSidebar(id, on), COPY[id].title),
          ])
        ),
        "Off until you turn it on. Settings stays at the bottom."
      ),
      this.permsBlock(),
      this.keysPanel(),
      this.groupBlock("Text Size", [
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            el("p", {}, [`${Math.round((Number(this.settings.uiZoom) || 1) * 100)}%`]),
            el("p", { class: "hint" }, ["⌘+ bigger, ⌘− smaller, ⌘0 back to 100%. Works with any keyboard layout."]),
          ]),
          el("div", { class: "row-actions" }, [
            ...[[-1, "A−"], [1, "A+"], [0, "Reset"]].map(([dir, label]) =>
              el("button", { class: "btn btn-sm", type: "button", onClick: () => this.desk().uiZoom(dir).then((z) => { this.settings = { ...this.settings, uiZoom: z }; this.render(); }) }, [label])),
          ]),
        ]),
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            el("p", {}, [`Side bar ${Number(this.settings.sidebarWidth) || 240} px`]),
            el("p", { class: "hint" }, ["Drag the side bar's right edge to resize it. Double-click the edge to reset."]),
          ]),
          el("button", { class: "btn btn-sm", type: "button", onClick: () => this.patch({ sidebarWidth: 240 }) }, ["Reset"]),
        ]),
      ]),
      this.groupBlock("Window Style", [
        el("div", { class: "theme-list" }, [
          ["mac", "Mac", "Traffic lights at the top left, as VS Code looks on macOS"],
          ["windows", "Windows", "Title bar with menus and − ▢ ✕ on the right, as VS Code looks on Windows"],
        ].map(([id, label, hint]) =>
          el("button", {
            type: "button",
            class: "theme-item",
            "aria-current": this.windowStyle() === id ? "true" : undefined,
            "data-cuelume-select": true,
            onClick: () => { this.winMenus = null; this.patch({ windowStyle: id }); },
          }, [
            el("span", { class: `style-preview style-${id}` }, [el("b"), el("i"), el("i"), el("i")]),
            el("span", {}, [el("span", {}, [label]), el("span", { class: "hint", style: "display:block" }, [hint])]),
            this.windowStyle() === id ? el("span", { class: "theme-check" }, ["✓"]) : null,
          ])
        )),
      ]),
      this.groupBlock("Icons", [
        el("div", { class: "theme-list" }, [
          ["mono", "Monochrome", "One color, like VS Code", ["var(--text)", "var(--text)", "var(--text)"]],
          ["color", "Colorful", "A colored tile per section, easier to tell apart", ["#ff9500", "#0a84ff", "#28b14c"]],
        ].map(([id, label, hint, dots]) => {
          const on = (this.settings.iconStyle === "color" ? "color" : "mono") === id;
          return el("button", {
            type: "button",
            class: "theme-item",
            "aria-current": on ? "true" : undefined,
            "data-cuelume-select": true,
            onClick: () => this.patch({ iconStyle: id }),
          }, [
            el("span", { class: "icons-preview" }, dots.map((c) => el("i", { style: `background:${c}${id === "mono" ? ";opacity:.7" : ""}` }))),
            el("span", {}, [el("span", {}, [label]), el("span", { class: "hint", style: "display:block" }, [hint])]),
            on ? el("span", { class: "theme-check" }, ["✓"]) : null,
          ]);
        })),
      ]),
      this.groupBlock("Color Theme", [
        el("div", { class: "theme-list" }, [
          item({ id: "system", label: "Follow the Mac (Light Modern / Dark Modern)", preview: null }),
          ...section("Light", ["light"]),
          ...section("Dark", ["dark"]),
          ...section("High contrast", ["hcLight", "hcDark"]),
        ]),
      ], "VS Code's own color themes, copied from its theme files."),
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
    const seg = (key, choices, fallback) =>
      el("div", { class: "segmented" }, choices.map(([id, label]) =>
        el("button", { type: "button", class: `seg${(opts[key] || fallback) === id ? " seg-on" : ""}`, onClick: () => this.setGazeOption(key, id) }, [label])));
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
          ? "Pinch to click. Pinch and move to scroll or drag."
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
      this.permsBlock(["camera", "accessibility"]),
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
      iconed("Who controls what", [
        row("eye", "Pointer", opts.pointer === "hand"
          ? "Fingers only: the eyes are off (no face model runs). The open hand moves the pointer like a trackpad in the air; pinch with either hand."
          : "Your eyes put the pointer near the target; move an open hand to fine-tune it.",
          el("div", { class: "segmented" }, [["eyes", "Eyes"], ["hand", "Fingers"]].map(([id, label]) =>
            el("button", { type: "button", class: `seg${(opts.pointer === "hand" ? "hand" : "eyes") === id ? " seg-on" : ""}`, onClick: () => this.setGazeOption("pointer", id) }, [label])))),
        opts.pointer === "hand"
          ? row("hand", "Pointing hand", "With both hands up, this one points and the other one just pinches.",
              seg("lead", [["right", "Right"], ["left", "Left"]], "right"))
          : null,
        row("hand", "Point with", opts.aim === "finger"
          ? "The index fingertip moves the pointer: more direct, a bit shakier."
          : "The whole hand (palm centre) moves the pointer: steadier, it barely moves while you pinch.",
          seg("aim", [["palm", "Hand"], ["finger", "Index finger"]], "palm")),
        row("scroll", "Pinch and move", "Pinch, then move your hand. Grab: the page follows your hand. Joystick: hold off-centre to keep scrolling. Off: pinches only click.",
          seg("scroll", [["grab", "Grab"], ["joystick", "Joystick"], ["off", "Off"]], "grab")),
        ...[["index", "Index"], ["middle", "Middle"], ["ring", "Ring"], ["pinky", "Pinky"]].map(([finger, name]) => {
          const base = { index: ["left", ""], middle: ["right", ""], ring: ["switcher", "dictation"], pinky: ["spotlight", "live"] }[finger];
          const own = (opts.actions || {})[finger] || {};
          const pick = (kind, value, choices) => el("select", {
            "aria-label": `${name} ${kind}`,
            class: "select",
            onChange: (event) => {
              const actions = { ...(opts.actions || {}) };
              actions[finger] = { ...(actions[finger] || {}), [kind]: event.target.value };
              this.setGazeOption("actions", actions);
            },
          }, choices.map(([id, label]) => el("option", { value: id, selected: id === value ? true : null }, [label])));
          const acts = [["left", "Click"], ["right", "Right click"], ["dictation", "Dictation (macOS)"], ["live", "Dictation (Desk)"],
            ["switcher", "Previous app ⌘Tab"], ["spotlight", "Spotlight"], ["back", "Back"], ["forward", "Forward"],
            ["mission", "Mission Control"], ["windows", "App windows"], ["none", "Nothing"]];
          const holdFirst = finger === "index" || finger === "middle" ? [["", "Same as pinch (move = scroll / drag)"]] : [["", "Same as pinch"]];
          return row("hand", `Thumb + ${name.toLowerCase()}`, "Quick pinch · hold still ½ s",
            el("div", { style: "display:flex;gap:6px" }, [
              pick("tap", own.tap != null ? own.tap : base[0], acts),
              pick("hold", own.hold != null ? own.hold : base[1], [...holdFirst, ...acts]),
            ]));
        }),
        row("hand", "Click with a pinch", "Thumb + index clicks, thumb + middle right-clicks. Turn off to ignore your hands completely.",
          switchBtn(opts.hands, (on) => this.setGazeOption("hands", on), "Hand gestures")),
        row("hand", "Click sound", "A soft tick on every pinch click. The ring around the pointer fills as your fingers close.",
          switchBtn(opts.sound !== false, (on) => this.setGazeOption("sound", on), "Click sound")),
        row("wink", "Wink to click", "Wink twice: left eye clicks, right eye right-clicks. Normal blinks never count.",
          switchBtn(opts.wink, (on) => this.setGazeOption("wink", on), "Wink to click")),
        row("dwell", "Dwell to click", "Rest your eyes on one spot: a ring fills and it clicks. Paused while a hand is up.",
          switchBtn(opts.dwell, (on) => this.setGazeOption("dwell", on), "Dwell to click")),
        row("aim", "Face model", "Both run on this Mac. MediaPipe shares the hand model's runtime and is usually faster; retrain after switching.",
          el("div", { class: "segmented" }, [["tfmesh", "TF.js"], ["mediapipe", "MediaPipe"]].map(([id, label]) =>
            el("button", { type: "button", class: `seg${(this.settings.gazeEngine || "tfmesh") === id ? " seg-on" : ""}`, onClick: () => this.setGazeEngine(id) }, [label])))),
        row("eye", "Move the real pointer", "Off: only the dot moves. Touching the trackpad hands control back for 1.5 s.",
          switchBtn(this.settings.gazeCursor !== false, (on) => this.setGazeCursor(on), "Move the real pointer")),
        row("camera", "Camera preview", "Small picture-in-picture in the corner while eye control runs.",
          switchBtn(opts.preview, (on) => this.setGazeOption("preview", on), "Camera preview")),
      ]),
      iconed("Gestures", [
        row("tap", "Click", "Tap thumb and index finger together. The pointer shrinks when a pinch is about to land."),
        row("double", "Double click", "Two quick pinches in the same place."),
        row("menu", "Right click", "Tap thumb and middle finger."),
        row("scroll", "Scroll", "Pinch thumb and index and move your hand. A pinch held still is always a click; held over 2.5 s it is cancelled."),
        row("drag", "Drag", "Pinch thumb and middle, move, open your fingers to drop."),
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
      this.permsBlock(["calendar"]),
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

  linksPanel() {
    const api = this.desk();
    const account = this.account;
    if (!account) return el("p", { class: "muted" }, ["Loading…"]);
    const signIn = async () => {
      this.linkNote.koveh = "Signing in…";
      this.render();
      const res = api && api.accountLogin ? await api.accountLogin(this.linkMail, this.linkPass) : { ok: false, error: "Open the app." };
      this.linkPass = "";
      this.linkNote.koveh = res.ok ? "" : (res.error || "Could not sign in.");
      if (res.ok) this.account = res;
      this.render();
    };
    const keyRow = (id, title, hint) => {
      const saved = (this.keys || []).find((item) => item.id === id);
      return el("div", { class: "group-row" }, [
        el("div", { class: "row-main" }, [
          el("p", {}, [title]),
          el("p", { class: "hint" }, [this.linkNote[id] || (saved && saved.set ? `Saved · ${saved.keyHint}` : hint)]),
        ]),
        el("span", { class: "row-actions" }, [
          textField("", "API key", async (value) => {
            if (!value.trim() || !api || !api.keysSet) return;
            this.keys = await api.keysSet(id, value.trim());
            const res = api.connectorsCheck ? await api.connectorsCheck(id) : { ok: false, error: "Open the app." };
            this.linkNote[id] = res.ok ? (res.detail || "Connected") : (res.error || "Not accepted");
            this.render();
          }, "password"),
        ]),
      ]);
    };
    const accountBlock = account.signedIn
      ? [
          el("div", { class: "group-row" }, [
            el("div", { class: "row-main" }, [
              el("p", {}, [account.email]),
              el("p", { class: "hint" }, ["Signed in to koveh.com. Drop uploads still use the API key on the Drop page."]),
            ]),
            el("button", {
              class: "btn btn-sm",
              type: "button",
              onClick: async () => {
                this.account = api.accountLogout ? await api.accountLogout() : { signedIn: false };
                this.render();
              },
            }, ["Sign out"]),
          ]),
        ]
      : [
          el("div", { class: "group-row" }, [
            el("div", { class: "row-main" }, [
              el("p", {}, ["koveh.com"]),
              el("p", { class: "hint" }, [this.linkNote.koveh || "Email and password. 5 GB for files and recordings, and AI tokens when the account is topped up."]),
            ]),
          ]),
          el("div", { class: "group-row" }, [
            el("input", {
              class: "field",
              type: "email",
              placeholder: "Email",
              "data-focus": "link-mail",
              value: this.linkMail,
              onInput: (e) => { this.linkMail = e.target.value; },
            }),
            el("input", {
              class: "field",
              type: "password",
              placeholder: "Password",
              "data-focus": "link-pass",
              value: this.linkPass,
              onInput: (e) => { this.linkPass = e.target.value; },
              onKeydown: (e) => { if (e.key === "Enter") signIn(); },
            }),
            el("button", { class: "btn btn-sm btn-primary", type: "button", onClick: signIn }, ["Sign in"]),
            el("button", {
              class: "btn btn-sm",
              type: "button",
              onClick: () => api && api.openUrl && api.openUrl("https://koveh.com/login"),
            }, ["In browser"]),
          ]),
        ];
    return el("div", { class: "stack" }, [
      this.groupBlock("koveh.com", accountBlock),
      this.groupBlock("Meetings", [
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            el("p", {}, ["Fathom"]),
            el("p", { class: "hint" }, [this.fathomOn ? "The Fathom app on this Mac is signed in." : "Sign in to the Fathom app on this Mac. Desk reads it from there."]),
          ]),
          el("button", {
            class: "btn btn-sm",
            type: "button",
            onClick: () => {
              if (this.fathomOn) { this.tab = "fathom"; this.render(); this.pollStatus(); }
              else if (api && api.openUrl) api.openUrl("https://fathom.video");
            },
          }, [this.fathomOn ? "Open" : "Get Fathom"]),
        ]),
        keyRow("fireflies", "Fireflies", "Paste an API key. Desk checks it with Fireflies."),
        keyRow("tldv", "tl;dv", "Paste an API key. Desk checks it with tl;dv."),
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            el("p", {}, ["Google Calendar"]),
            el("p", { class: "hint" }, ["Add another Google account in System Settings. The week view is on Fathom."]),
          ]),
          el("button", { class: "btn btn-sm", type: "button", onClick: () => api && api.calendarConnect && api.calendarConnect() }, ["Add account"]),
        ]),
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [
            el("p", {}, ["Telegram"]),
            el("p", { class: "hint" }, ["Files sent through Drop can also go to Telegram."]),
          ]),
          el("button", {
            class: "btn btn-sm",
            type: "button",
            onClick: () => { this.tab = "drop"; this.render(); this.pollStatus(); },
          }, ["Open Drop"]),
        ]),
      ]),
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
      this.saveChoices(),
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
      this.permsBlock(["screen", "microphone"]),
      this.groupBlock(
        "Transcriber",
        ENGINES.map((item) =>
          row(
            item.title,
            item.hint,
            el("div", { class: "row", style: "gap:8px" }, [
              this.modelNote[item.id] ? el("p", { class: "hint" }, [this.modelNote[item.id]]) : null,
              item.id === "gigaam"
                ? null
                : el("button", {
                    class: "btn btn-sm",
                    type: "button",
                    disabled: this.modelNote[item.id] === "Downloading…" || undefined,
                    onClick: async () => {
                      this.modelNote[item.id] = "Downloading…";
                      this.render();
                      const res = await api.modelsPull(item.id);
                      this.modelNote[item.id] = res.ok ? "On this Mac" : res.error || "Could not install";
                      this.render();
                    },
                  }, ["Install"]),
              el("button", {
                class: `btn btn-sm${engine === item.id ? " btn-primary" : ""}`,
                type: "button",
                "data-cuelume-select": true,
                onClick: () => this.patch({ recordEngine: item.id }),
              }, [engine === item.id ? "Selected" : "Use"]),
            ])
          )
        ),
        c.engines.installed ? "Runs on this Mac. The text lands in the clipboard and goes to Drop as a .txt." : "Speech recognition is not installed yet. Press Install next to a model."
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
            m.thumb ? el("img", { class: "msg-image", src: m.thumb, alt: "Attached image" }) : null,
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
      placeholder: c.hasKey ? "Message… (⌘V adds a copied picture)" : "Sign in to Claude Code or add an API key",
      "data-focus": "chat",
      "data-cuelume-type": true,
      onInput: (e) => {
        this.chatDraft = e.target.value;
        e.target.style.height = "auto";
        e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
      },
      // A pasted picture goes along through the Clipboard chip, which reads it when you send.
      onPaste: (e) => {
        const data = e.clipboardData;
        if (!data || data.getData("text/plain") || ![...data.items].some((i) => i.type.startsWith("image/"))) return;
        e.preventDefault();
        this.chatAttach = { ...this.chatAttach, clipboard: true };
        this.render();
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
            el("p", {}, ["Chat needs Claude Code signed in on this Mac, or an OpenAI, Claude or Grok key."]),
            el("button", { class: "btn btn-primary", type: "button", onClick: () => { this.tab = "settings"; this.render(); } }, ["Add key in Settings"]),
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
          chip("history", "Clipboard history"),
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
    const st = this.sysTable || { id: this.sysSort === "energy" ? "energy" : "mem", dir: "desc" };
    const val = { name: (x) => x.name.toLowerCase(), mem: (x) => x.mem_mb, cpu: (x) => x.cpu || 0, energy: (x) => x.energy_avg || 0 }[st.id];
    const apps = [...snap.apps]
      .sort((a, b) => {
        const x = val(a), y = val(b);
        const c = x < y ? -1 : x > y ? 1 : 0;
        return st.dir === "asc" ? c : -c;
      })
      .slice(0, 40);
    const maxMem = Math.max(...snap.apps.map((a) => a.mem_mb), 1);
    const age = Math.max(0, Math.round(Date.now() / 1000 - snap.at));
    const quittable = (app) => app.name !== "macOS" && app.name !== "Koveh Desk" && app.processes.some((p) => p.path.includes(".app/"));
    const tableRows = apps.flatMap((app) => {
      const open = this.sysOpen.has(app.name);
      const confirming = this.sysConfirm === app.name;
      const toggle = () => {
        if (open) this.sysOpen.delete(app.name);
        else this.sysOpen.add(app.name);
        this.render();
      };
      const rows = [{
        key: app.name,
        onClick: toggle,
        cells: {
          caret: el("span", { class: "dt-caret", "aria-hidden": "true" }, [open ? "▾" : "▸"]),
          name: el("span", { class: "dt-name" }, [app.name, el("span", { class: "dt-count" }, [`${app.processes.length}`])]),
          mem: this.memCell(gb(app.mem_mb), app.mem_mb / maxMem),
          cpu: `${(app.cpu || 0).toFixed(1)}%`,
          energy: String(app.energy_avg),
          act: quittable(app)
            ? el("button", {
                class: `btn btn-sm${confirming ? " btn-primary" : " btn-ghost"}`,
                type: "button",
                onClick: async (e) => {
                  e.stopPropagation();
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
            : null,
        },
      }];
      if (open) {
        rows.push(...app.processes.slice(0, 30).map((p) => ({
          key: `${app.name}:${p.pid}`,
          sub: true,
          cells: {
            name: el("span", { class: "dt-name" }, [p.name, el("span", { class: "dt-pid mono" }, [`${p.pid}`])]),
            mem: this.memCell(gb(p.mem_mb), p.mem_mb / maxMem),
            cpu: `${p.cpu}%`,
            energy: p.energy != null ? String(p.energy) : "",
          },
        })));
      }
      return rows;
    });
    const appsTable = this.dataTable({
      cols: [
        { id: "caret", width: "22px" },
        { id: "name", label: "App", width: "minmax(0,1fr)", sort: true },
        { id: "mem", label: "Memory", width: "150px", align: "right", sort: true },
        { id: "cpu", label: "CPU", width: "64px", align: "right", sort: true },
        { id: "energy", label: "Energy", width: "64px", align: "right", sort: true },
        { id: "act", width: "62px", align: "right" },
      ],
      rows: tableRows,
      sort: st.id,
      dir: st.dir,
      onSort: (id) => { this.sysTable = st; this.sortBy("sysTable", id); },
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
        el("p", { class: "group-label" }, ["Apps"]),
        appsTable,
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
          el("p", { class: "hint" }, ["In Chat, the System chip attaches this snapshot to your question."]),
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
    const sizeCols = (first) => [
      { id: "caret", width: "22px" },
      { id: "name", label: first, width: "minmax(0,1fr)" },
      { id: "size", label: "Size", width: "150px", align: "right" },
      { id: "act", width: "190px", align: "right" },
    ];
    const folderTable = this.dataTable({
      cols: sizeCols("Folder"),
      empty: "Nothing big in here.",
      rows: (node.children || []).map((c) => ({
        key: c.path,
        onClick: c.children ? () => open(c) : null,
        cells: {
          caret: c.children ? el("span", { class: "dt-caret" }, ["▸"]) : null,
          name: el("span", { class: "dt-name" }, [c.rest ? "Smaller items" : c.name]),
          size: this.memCell(size(c.size), c.size / maxChild),
          act: c.rest ? null : el("span", { onClick: (e) => e.stopPropagation() }, [actions(c.path, true, `tree:${c.path}`)]),
        },
      })),
    });
    const maxHog = Math.max(...(d.hogs || []).map((h) => h.size), 1);
    const hogTable = (d.hogs || []).length
      ? this.dataTable({
          cols: sizeCols("What"),
          rows: d.hogs.slice(0, 14).map((h) => ({
            key: h.path,
            cells: {
              name: el("span", { class: "dt-two" }, [el("span", { class: "dt-name" }, [h.title]), el("span", { class: "hint dt-name" }, [h.hint || short(h.path)])]),
              size: this.memCell(size(h.size), h.size / maxHog),
              act: actions(h.path, h.action === "trash", `hog:${h.path}`),
            },
          })),
        })
      : null;
    const maxFile = Math.max(...(d.big_files || []).map((f) => f.size), 1);
    const fileTable = (d.big_files || []).length
      ? this.dataTable({
          cols: sizeCols("File"),
          rows: d.big_files.slice(0, 10).map((f) => ({
            key: f.path,
            cells: {
              name: el("span", { class: "dt-two" }, [el("span", { class: "dt-name" }, [f.path.split("/").pop()]), el("span", { class: "hint dt-name" }, [short(f.path)])]),
              size: this.memCell(size(f.size), f.size / maxFile),
              act: actions(f.path, true, `file:${f.path}`),
            },
          })),
        })
      : null;
    return el("div", { class: "stack" }, [
      card,
      hogTable ? el("div", {}, [el("p", { class: "group-label" }, ["Space hogs"]), hogTable, el("p", { class: "group-foot" }, ["Trash is reversible: items stay in the Trash until you empty it."])]) : null,
      el("div", {}, [
        el("p", { class: "group-label" }, ["Folders"]),
        crumbs,
        folderTable,
        el("p", { class: "group-foot" }, [`${short(node.path)} · ${size(node.size)} · ${node.files.toLocaleString()} files. Folders under 64 MB are grouped.`]),
      ]),
      fileTable ? el("div", {}, [el("p", { class: "group-label" }, ["Largest files"]), fileTable]) : null,
      this.groupBlock("For AI", [
        el("div", { class: "group-row" }, [
          el("div", { class: "row-main" }, [el("p", {}, ["Same data from the terminal"]), el("p", { class: "hint mono" }, ["~/.koveh-drop/diskscan.py summary   (scan, json)"])]),
        ]),
      ]),
    ]);
  }

  async loadClaude() {
    if (this.claudeBusy) return;
    this.claudeBusy = true;
    try {
      [this.claude, this.chat] = await Promise.all([this.desk().claudeStatus(), this.desk().chatStatus()]);
    } finally {
      this.claudeBusy = false;
    }
    if (!this.editing()) this.render();
  }

  // The Claude plan (Pro, Max) through Claude Code's login on this Mac.
  claudeBlock() {
    const api = this.desk();
    if (!api || !api.claudeStatus) return null;
    const c = this.claude;
    if (!c) this.loadClaude();
    const inUse = this.chat && /^cc-/.test(this.chat.model || "");
    const plan = c && c.plan ? `Claude ${c.plan[0].toUpperCase()}${c.plan.slice(1)}` : "Claude plan";
    const hint = !c
      ? "Checking…"
      : !c.installed
        ? "Needs Claude Code, Anthropic's free app. Install it, then come back and press Connect."
        : !c.ok
          ? "Sign in with your Claude account. No API key needed."
          : inUse
            ? "Connected. Chat counts toward your plan's limits, not an API key."
            : "Connected, but Chat is set to another model.";
    const connect = async () => {
      await api.claudeConnect();
      // The sign-in happens in the browser: look again for three minutes.
      for (let i = 0; i < 36 && !(this.claude && this.claude.ok); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        await this.loadClaude();
      }
    };
    return this.groupBlock("Claude", [
      el("div", { class: "group-row" }, [
        el("div", { class: "row-main" }, [el("p", {}, [plan]), el("p", { class: "hint" }, [hint])]),
        el("div", { class: "row", style: "gap:8px;flex-shrink:0" }, [
          c && c.ok ? el("span", { class: "dot dot-on" }) : null,
          c && c.ok && !inUse
            ? el("button", { class: "btn btn-sm btn-primary", type: "button", onClick: async () => { await this.patch({ chatModel: "cc-opus" }); await this.loadClaude(); } }, ["Use in Chat"])
            : null,
          c && c.ok && inUse ? el("button", { class: "btn btn-sm", type: "button", onClick: () => { this.tab = "chat"; this.render(); this.pollStatus(); } }, ["Open Chat"]) : null,
          c && !c.ok ? el("button", { class: "btn btn-sm btn-primary", type: "button", onClick: connect }, [c.installed ? "Connect" : "Get Claude Code"]) : null,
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
      this.claudeBlock(),
      this.groupBlock(
        "API Keys (optional)",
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
              if (k.used === "Chat") this.chat = await api.chatStatus();
              this.render();
            }, "password"),
            k.set
              ? el("button", {
                  class: "btn btn-sm btn-ghost",
                  type: "button",
                  onClick: async () => {
                    this.keys = await api.keysSet(k.id, "");
                    if (k.used === "Chat") this.chat = await api.chatStatus();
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
            el("p", {}, ["Chat key"]),
            el("p", { class: `hint${this.keyTest && !this.keyTest.ok ? " danger" : ""}` }, [
              this.keyTest ? (this.keyTest.ok ? this.keyTest.message || "The selected model is reachable." : this.keyTest.message) : "Checks whichever model Chat is using.",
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

  async loadClip() {
    this.clipOffset = 0;
    this.clipLoadingMore = false;
    const page = await this.desk().clipList({ query: this.clipQuery, limit: this.clipPage, offset: 0 });
    this.clip = page;
    this.clipOffset = (page.items || []).length;
    this.render();
  }

  async loadMoreClip() {
    if (!this.clip || this.clipLoadingMore || this.clip.hasMore === false) return;
    this.clipLoadingMore = true;
    try {
      const page = await this.desk().clipList({
        query: this.clipQuery,
        limit: this.clipPage,
        offset: this.clipOffset,
      });
      const seen = new Set((this.clip.items || []).map((i) => i.id));
      const extra = (page.items || []).filter((i) => !seen.has(i.id));
      this.clip = {
        ...page,
        items: [...(this.clip.items || []), ...extra],
        pinned: page.pinned || this.clip.pinned || [],
      };
      this.clipOffset = (this.clip.items || []).length;
    } finally {
      this.clipLoadingMore = false;
      this.render();
    }
  }

  async copyClip(id) {
    const api = this.desk();
    const ok = await api.clipCopy(id);
    if (!ok) {
      this.flash("Could not copy");
      return;
    }
    this.clipCopiedId = id;
    this.clipNote = "Copied to clipboard";
    this.flash("Copied to clipboard");
    this.render();
    clearTimeout(this.clipCopiedTimer);
    this.clipCopiedTimer = setTimeout(() => {
      if (this.clipCopiedId === id) {
        this.clipCopiedId = null;
        if (this.clipNote === "Copied to clipboard") this.clipNote = "";
        if (this.tab === "clipboard") this.render();
      }
    }, 1600);
  }

  async clipSet(patch) {
    this.clipNote = "";
    await this.desk().clipSettings(patch);
    this.settings = await this.desk().getSettings();
    await this.loadClip();
  }

  async clipUnlock() {
    this.clipBusy = true;
    this.render();
    const r = await this.desk().clipUnlock();
    this.clipBusy = false;
    this.clipNote = r && !r.ok ? r.error || "" : "";
    await this.loadClip();
  }

  clipboardPanel() {
    const api = this.desk();
    const c = this.clip;
    if (!c) return el("p", { class: "muted" }, ["Loading…"]);
    const free = c.free;
    const rc = c.raycast || {};
    const when = (ms) => {
      const d = new Date(ms);
      const today = new Date().toDateString() === d.toDateString();
      return today ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
    };
    const lockedNote = c.locked
      ? el("div", { class: "group-row" }, [
          el("div", {}, [
            el("p", {}, [`${c.locked} older item${c.locked === 1 ? "" : "s"} locked`]),
            el("p", { class: "hint" }, [`The newest ${free} are open. Touch ID, or your Mac password, opens the rest for ${c.unlockMin} min.`]),
          ]),
          el("button", { class: "btn btn-primary", type: "button", disabled: this.clipBusy || undefined, onClick: () => this.clipUnlock() }, [this.clipBusy ? "Waiting…" : "Unlock"]),
        ])
      : null;
    const search = el("input", {
      class: "field",
      type: "search",
      placeholder: "Search history",
      value: this.clipQuery,
      "data-focus": "clip-search",
      onInput: (e) => {
        this.clipQuery = e.target.value;
        clearTimeout(this.clipSearchTimer);
        this.clipSearchTimer = setTimeout(() => this.loadClip(), 200);
      },
    });
    const rows = c.items.map((i) => {
      const copied = this.clipCopiedId === i.id;
      return el("div", { class: `group-row clip-row${copied ? " clip-copied" : ""}` }, [
        el("div", {
          class: "clip-main",
          style: "cursor:pointer",
          title: "Copy",
          onClick: () => this.copyClip(i.id),
        }, [
          i.thumb ? el("img", { class: "clip-thumb", src: i.thumb, alt: i.text }) : null,
          el("p", { class: `clip-text${i.kind === "file" || i.kind === "link" ? " mono" : ""}` }, [i.text]),
          el("p", { class: "hint status" }, [
            [when(i.at), i.app, i.kind !== "text" ? i.kind : "", i.src === "raycast" ? "Raycast" : "", i.count > 1 ? `×${i.count}` : "", copied ? "Copied" : ""].filter(Boolean).join(" · "),
          ]),
        ]),
        el("div", { class: "clip-actions" }, [
          el("button", {
            class: `btn btn-sm${copied ? " btn-primary" : ""}`,
            type: "button",
            onClick: () => this.copyClip(i.id),
          }, [copied ? "Copied!" : "Copy"]),
          el("button", {
            class: "btn btn-sm",
            type: "button",
            title: "Paste into the app behind Desk",
            onClick: async () => {
              await this.copyClip(i.id);
              await api.clipPaste(i.id);
            },
          }, ["Paste"]),
          el("button", { class: `btn btn-sm${i.pinned ? " btn-primary" : ""}`, type: "button", onClick: async () => { await api.clipPin(i.id); await this.loadClip(); } }, [i.pinned ? "Marked" : "Mark"]),
          el("button", { class: "btn btn-sm", type: "button", "aria-label": "Delete", onClick: async () => { await api.clipRemove(i.id); await this.loadClip(); } }, ["Delete"]),
        ]),
      ]);
    });
    const more = c.hasMore
      ? el("div", { class: "group-row clip-more" }, [
          el("button", {
            class: "btn",
            type: "button",
            disabled: this.clipLoadingMore || undefined,
            onClick: () => this.loadMoreClip(),
          }, [this.clipLoadingMore ? "Loading…" : "Load more"]),
        ])
      : (c.items || []).length
        ? el("p", { class: "hint status", style: "padding:8px 12px" }, ["End of history"])
        : null;

    const seg = (id, label) =>
      el("button", { type: "button", class: `seg${c.lock === id ? " seg-on" : ""}`, "data-cuelume-select": true, onClick: () => this.clipSet({ clipLock: id }) }, [label]);
    const raycastLine = !rc.installed
      ? "Raycast is not installed."
      : rc.state === "error"
        ? rc.error
        : rc.state === "syncing"
          ? "Syncing…"
          : rc.syncedAt
            ? `Synced ${timeAgo(rc.syncedAt / 1000)}. Every 10 minutes while Desk runs.`
            : "First sync asks the Keychain for Raycast's key. Choose Always Allow.";
    return el("div", { class: "stack" }, [
      el("section", { class: "card" }, [
        el("div", { class: "card-body stack-tight" }, [
          el("div", { class: "row" }, [
            el("div", {}, [
              el("p", { class: "status-label" }, ["History"]),
              el("p", { class: "status-title" }, [c.state === "on" ? `${c.count.toLocaleString()} items` : c.state === "off" ? "Not recording" : "Not running"]),
              el("p", { class: "copy-quiet status" }, [
                c.error ||
                  (c.lock === "off"
                    ? "Everything is open, to you and the assistant."
                    : c.unlocked
                      ? `Unlocked until ${new Date(c.unlockedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                      : `Newest ${free} open · older need Touch ID`),
              ]),
            ]),
            c.unlocked && c.lock !== "off"
              ? el("button", { class: "btn", type: "button", onClick: async () => { await api.clipLock(); await this.loadClip(); } }, ["Lock now"])
              : null,
          ]),
          search,
          this.clipNote ? el("p", { class: this.clipNote.startsWith("Copied") ? "clip-note-ok" : "hint" }, [this.clipNote]) : null,
        ]),
      ]),
      el("div", { class: "group" }, [
        ...rows,
        more,
        !rows.length ? el("div", { class: "group-row" }, [el("p", { class: "muted" }, [this.clipQuery ? "Nothing matches in the open items." : "Copy something; it shows up here."])]) : null,
        lockedNote,
      ].filter(Boolean)),
      c.total > c.items.length ? el("p", { class: "group-foot" }, [`Showing ${c.items.length} of ${c.total.toLocaleString()}. Scroll or Load more for older items.`]) : el("p", { class: "group-foot" }, ["Click a line or Copy — you’ll see Copied! Paste sends it to the app behind Desk."]),
      this.groupBlock(
        "Marked",
        (c.pinned || []).length
          ? c.pinned.map((i) =>
              el("div", { class: "group-row" }, [
                el("div", { class: "clip-main", style: "cursor:pointer", onClick: () => api.clipPaste(i.id) }, [
                  i.thumb ? el("img", { class: "clip-thumb", src: i.thumb, alt: i.text }) : null,
                  el("p", { style: "white-space:pre-wrap;margin:0" }, [i.text]),
                  el("p", { class: "hint status" }, [[when(i.at), i.app].filter(Boolean).join(" · ")]),
                ]),
                el("button", { class: "btn btn-sm", type: "button", onClick: async () => { await api.clipPin(i.id); await this.loadClip(); } }, ["Unmark"]),
              ])
            )
          : [el("div", { class: "group-row" }, [el("p", { class: "muted" }, ["Nothing marked. Mark keeps a copy here, open, even when the rest is locked."])])],
        "Your marks only. The whole text stays visible."
      ),
      this.groupBlock("Access", [
        el("div", { class: "group-row" }, [
          el("div", {}, [el("p", {}, ["Older items"]), el("p", { class: "hint" }, ["Touch ID, with your Mac password as the fallback. Off opens everything."])]),
          el("div", { class: "segmented" }, [seg("mac", "Touch ID or password"), seg("off", "Off")]),
        ]),
        el("div", { class: "group-row" }, [
          el("div", { style: "flex:1" }, [
            this.slider("Open without unlocking (newest items)", free, 0, 300, 10, (v) => {
              clearTimeout(this.clipFreeTimer);
              this.clip = { ...c, free: v };
              this.clipFreeTimer = setTimeout(() => this.clipSet({ clipFree: v }), 300);
            }),
          ]),
        ]),
        el("div", { class: "group-row" }, [
          el("div", { style: "flex:1" }, [
            this.slider("Unlock lasts (min)", c.unlockMin, 1, 60, 1, (v) => {
              clearTimeout(this.clipMinTimer);
              this.clipMinTimer = setTimeout(() => this.clipSet({ clipUnlockMin: v }), 300);
            }),
          ]),
        ]),
      ], "The assistant's “Clipboard history” chip sees exactly what this pane shows: the open items, or all of them while unlocked. Passwords copied from 1Password, Bitwarden or the Passwords app are never stored."),
      this.groupBlock("Sources", [
        el("div", { class: "group-row" }, [
          el("div", {}, [el("p", {}, ["Record clipboard"]), el("p", { class: "hint" }, ["Encrypted with your Keychain, kept until you delete it"])]),
          switchBtn(c.state !== "off", (on) => this.clipSet({ clipHistory: on }), "Record clipboard"),
        ]),
        el("div", { class: "group-row" }, [
          el("div", {}, [el("p", {}, ["Raycast clipboard history"]), el("p", { class: "hint" }, [raycastLine])]),
          el("div", { class: "row", style: "gap:8px" }, [
            rc.installed && this.settings.clipRaycast !== false
              ? el("button", { class: "btn btn-sm", type: "button", disabled: rc.state === "syncing" || undefined, onClick: async () => { this.clip = { ...c, raycast: { ...rc, state: "syncing" } }; this.render(); await api.clipSync(); await this.loadClip(); } }, ["Sync now"])
              : null,
            switchBtn(this.settings.clipRaycast !== false, (on) => this.clipSet({ clipRaycast: on }), "Raycast clipboard history"),
          ]),
        ]),
      ]),
    ]);
  }

  // A real table: fixed columns so every row lines up, a sticky header whose sortable columns
  // toggle ▲/▼, compact rows, numbers right-aligned in tabular figures.
  //   cols: [{ id, label, width: "1fr" | "90px", align: "right", sort: true }]
  //   rows: [{ key, cells: { [colId]: node | string }, sub: bool, muted: bool, onClick }]
  dataTable({ cols, rows, sort, dir, onSort, empty }) {
    const template = cols.map((c) => c.width || "1fr").join(" ");
    const head = el("div", { class: "dt-row dt-head", role: "row" }, cols.map((c) => {
      const on = c.sort && sort === c.id;
      const label = [c.label || "", on ? el("span", { class: "dt-arrow" }, [dir === "asc" ? "▲" : "▼"]) : null];
      return c.sort
        ? el("button", {
            type: "button",
            role: "columnheader",
            class: `dt-cell dt-sort${c.align === "right" ? " dt-right" : ""}${on ? " dt-on" : ""}`,
            "aria-sort": on ? (dir === "asc" ? "ascending" : "descending") : undefined,
            onClick: () => onSort && onSort(c.id),
          }, label)
        : el("span", { role: "columnheader", class: `dt-cell${c.align === "right" ? " dt-right" : ""}` }, label);
    }));
    const body = rows.length
      ? rows.map((r) =>
          el("div", {
            role: "row",
            class: `dt-row${r.sub ? " dt-sub" : ""}${r.muted ? " dt-muted" : ""}${r.onClick ? " dt-click" : ""}`,
            onClick: r.onClick || null,
          }, cols.map((c) => {
            const v = r.cells[c.id];
            return el("span", { role: "cell", class: `dt-cell${c.align === "right" ? " dt-right" : ""}${c.cls ? ` ${c.cls}` : ""}` }, v == null ? [] : [v]);
          }))
        )
      : [el("div", { class: "dt-empty" }, [empty || "Nothing here."])];
    return el("div", { class: "dtable", role: "table", style: `--dt-cols:${template}` }, [head, ...body]);
  }

  // Click a column: sort by it; click it again: flip the direction. Names sort A→Z first.
  sortBy(stateKey, id) {
    const cur = this[stateKey] || {};
    this[stateKey] = cur.id === id ? { id, dir: cur.dir === "asc" ? "desc" : "asc" } : { id, dir: id === "name" ? "asc" : "desc" };
    this.render();
  }

  memCell(text, frac) {
    return el("span", { class: "dt-bar-cell" }, [
      el("span", { class: "status" }, [text]),
      el("span", { class: "dt-bar" }, [el("i", { style: `width:${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%` })]),
    ]);
  }

  sidebarIds() {
    const ids = [];
    for (const group of NAV) {
      for (const id of group.items) {
        if (id !== "settings" && COPY[id] && !ids.includes(id)) ids.push(id);
      }
    }
    return ids;
  }

  sidebarOn(id) {
    if (id === "settings") return true;
    const shown = this.settings && this.settings.sidebarShown;
    return Array.isArray(shown) && shown.includes(id);
  }

  toggleSidebar(id, on) {
    const cur = Array.isArray(this.settings.sidebarShown) ? this.settings.sidebarShown : [];
    const next = on ? [...cur.filter((item) => item !== id), id] : cur.filter((item) => item !== id);
    if (!on && this.tab === id) this.tab = "blank";
    this.patch({ sidebarShown: next });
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
// Desk itself can open a page: "settings" when a recording needs a permission, "tv" from the menu bar.
if (window.desk && window.desk.onGo) {
  window.desk.onGo((id) => {
    if (id !== "settings" && !COPY[id]) return; // other files' pages handle their own ids
    app.tab = id;
    app.render();
    app.pollStatus();
  });
}
app.boot();
