import { bind, setTheme } from "./vendor/cuelume/index.js";

// Live transcript panel. Main sends "live:event"s: reset, segment, status.
setTheme("press");
bind();

const desk = window.desk;
const body = document.getElementById("body");
const list = document.getElementById("list");
const empty = document.getElementById("empty");
const backfillNote = document.getElementById("backfill");
const latest = document.getElementById("latest");
const dot = document.getElementById("dot");
const title = document.getElementById("title");
const statusEl = document.getElementById("status");

const ENGINES = { parakeet: "Parakeet", whisper: "Whisper", gigaam: "GigaAM" };
const rows = new Map(); // k -> { el, p }
const pending = new Map(); // k -> segment held back while it is part of a selection
let status = {};
let stick = true;
let clock = null;

function mmss(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${m}:${ss}` : `${m}:${ss}`;
}

function selectionTouches(node) {
  const sel = document.getSelection();
  if (!sel || sel.isCollapsed) return false;
  return sel.containsNode(node, true);
}

function atBottom() {
  return body.scrollHeight - body.scrollTop - body.clientHeight < 24;
}

function render(seg) {
  let row = rows.get(seg.k);
  const fresh = !row;
  if (!row) {
    const el = document.createElement("div");
    const time = document.createElement("time");
    const p = document.createElement("p");
    time.textContent = mmss(seg.start);
    el.append(time, p);
    row = { el, p };
    rows.set(seg.k, row);
    // Segments arrive out of order (latest first, then the start), so insert by position.
    const after = [...rows.keys()].filter((k) => k > seg.k).sort((a, b) => a - b)[0];
    list.insertBefore(el, after != null ? rows.get(after).el : null);
  } else if (selectionTouches(row.el)) {
    pending.set(seg.k, seg); // don't pull text out from under the user's selection
    return;
  }
  row.el.className = `seg${seg.final ? "" : " draft"}${fresh ? " new" : ""}`;
  row.el.hidden = !seg.text;
  row.p.textContent = seg.text;
  empty.hidden = [...rows.values()].some((r) => !r.el.hidden);
}

function flushPending() {
  if (!pending.size || (document.getSelection() && !document.getSelection().isCollapsed)) return;
  const held = [...pending.values()];
  pending.clear();
  held.forEach(render);
}

function apply(event) {
  const wasBottom = stick && atBottom();
  if (event.type === "reset") {
    rows.clear();
    list.replaceChildren();
    event.segments.forEach(render);
  } else if (event.type === "segment") {
    render(event);
  } else if (event.type === "status") {
    status = event;
    updateStatus();
  }
  if (wasBottom) body.scrollTop = body.scrollHeight;
}

function updateStatus() {
  clearInterval(clock);
  dot.className = `dot${status.recording ? " on" : ""}`;
  const engine = ENGINES[status.engine] || "";
  const tick = () => {
    title.textContent = !status.recording
      ? "Live · запись остановлена"
      : status.paused
        ? `Live · пауза · ${mmss(status.elapsed / 1000)}`
        : `Live · ${mmss((Date.now() - status.startedAt) / 1000)}`;
  };
  tick();
  if (status.recording && !status.paused) clock = setInterval(tick, 500);
  statusEl.textContent = status.ready === false ? `Загружаю ${engine}…` : engine;
  const b = status.backfill;
  backfillNote.hidden = !b || b.done >= b.total;
  if (b) backfillNote.textContent = `Догружаю начало встречи · ${b.done}/${b.total}`;
  document.getElementById("stop").hidden = !status.recording;
  const pause = document.getElementById("pause");
  pause.hidden = !status.recording;
  pause.textContent = status.paused ? "Продолжить" : "Пауза";
  dot.className = `dot${status.recording && !status.paused ? " on" : ""}`;
}

body.addEventListener("scroll", () => {
  stick = atBottom();
  latest.hidden = stick;
});
latest.addEventListener("click", () => {
  body.scrollTop = body.scrollHeight;
  stick = true;
  latest.hidden = true;
});
document.addEventListener("selectionchange", flushPending);
document.addEventListener("mouseup", () => setTimeout(flushPending, 0));

// The panel never activates Desk, so the app menu's ⌘C / ⌘A don't reach it: handle them here.
document.addEventListener("keydown", (e) => {
  if (!e.metaKey) return;
  const key = e.key.toLowerCase();
  if (key === "c") {
    const text = document.getSelection().toString();
    if (text) desk.liveCommand("copy", text);
    e.preventDefault();
  } else if (key === "a") {
    const range = document.createRange();
    range.selectNodeContents(list);
    document.getSelection().removeAllRanges();
    document.getSelection().addRange(range);
    e.preventDefault();
  }
});

document.getElementById("copy-all").addEventListener("click", () => desk.liveCommand("copy-all"));
document.getElementById("stop").addEventListener("click", () => desk.liveCommand("stop"));
document.getElementById("pause").addEventListener("click", () => desk.liveCommand("pause"));
document.getElementById("close").addEventListener("click", () => desk.liveCommand("close"));

desk.onLive(apply);
