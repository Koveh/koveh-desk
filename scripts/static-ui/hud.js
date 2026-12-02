import { play, setTheme } from "./vendor/cuelume/index.js";

// Main process drives this window with window.hud(state), one pill per lane:
//   { lane: "rec" | "drop" | "asr", mode: "rec" | "busy" | "done" | "error" | "hidden",
//     label, detail, startedAt, progress, sound, sounds }
setTheme("press");

const LANES = ["rec", "drop", "asr"];
const stack = document.getElementById("stack");
const pills = new Map();

const CHEVRON = Array.from({ length: 9 }, (_, i) => ((i % 3) + Math.abs(Math.floor(i / 3) - 1)) * 90);
const CHECK = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.3 5 8.6l4.5-5.2"/></svg>';
const CROSS = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3.5 3.5l5 5m0-5-5 5"/></svg>';
const BANG = '<svg viewBox="0 0 12 12" fill="currentColor"><rect x="5" y="2" width="2" height="5.5" rx="1"/><circle cx="6" cy="9.4" r="1.1"/></svg>';

function elapsed(startedAt) {
  const total = Math.max(0, (Date.now() - startedAt) / 1000);
  if (total < 60) return `${total.toFixed(1)}s`;
  return `${Math.floor(total / 60)}m ${(total % 60).toFixed(1)}s`;
}

function clock(startedAt) {
  const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const h = Math.floor(total / 3600);
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function node(tag, cls) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  return n;
}

function loader() {
  const grid = node("span", "grid");
  grid.setAttribute("aria-hidden", "true");
  for (const delay of CHEVRON) {
    const cell = node("span");
    cell.style.animationDelay = `${delay}ms`;
    grid.appendChild(cell);
  }
  return grid;
}

function badge(kind, svg) {
  const span = node("span", `badge badge-${kind}`);
  span.innerHTML = svg;
  return span;
}

function leadFor(state) {
  if (state.mode === "busy") return loader();
  if (state.mode === "rec") return node("span", "rec-dot");
  if (state.mode === "done") return badge("ok", CHECK);
  return state.sound === "warning" ? badge("warn", BANG) : badge("bad", CROSS);
}

// Pills keep a fixed order (recording on top), whatever order they appear in.
function pillFor(lane) {
  if (pills.has(lane)) return pills.get(lane);
  const el = node("div", "pill");
  const p = { el, lead: node("span", "lead"), label: node("span", "label"), detail: node("span", "detail"), mode: "hidden", timer: null, entered: false };
  el.append(p.lead, p.label, p.detail);
  const after = LANES.slice(LANES.indexOf(lane) + 1).map((l) => pills.get(l)).find(Boolean);
  stack.insertBefore(el, after ? after.el : null);
  pills.set(lane, p);
  // Two frames so the hidden state is painted first and the drop-in animates.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      p.entered = true;
      el.classList.add("show");
    })
  );
  return p;
}

window.hud = (state) => {
  const lane = state.lane || "drop";
  if (state.mode === "hidden") {
    const p = pills.get(lane);
    if (!p) return;
    clearInterval(p.timer);
    p.el.classList.remove("show");
    pills.delete(lane);
    setTimeout(() => p.el.remove(), 420);
    return;
  }
  const p = pillFor(lane);
  clearInterval(p.timer);
  // Keep a running loader (and its phase) when only the label changes.
  if (state.mode !== p.mode || state.mode !== "busy") p.lead.replaceChildren(leadFor(state));
  p.mode = state.mode;
  p.el.className = `pill ${state.mode}${p.entered ? " show" : ""}`;
  p.label.textContent = state.label || "";
  const tick = () => {
    if (state.mode === "rec") {
      p.label.textContent = `${state.label || "Запись"} · ${clock(state.startedAt)}`;
      p.detail.textContent = state.detail || "";
      return;
    }
    const pct = state.progress != null ? `${Math.round(state.progress * 100)}%` : "";
    p.detail.textContent = [state.detail, pct, elapsed(state.startedAt)].filter(Boolean).join(" · ");
  };
  if ((state.mode === "busy" || state.mode === "rec") && state.startedAt) {
    tick();
    if (!state.still) p.timer = setInterval(tick, state.mode === "rec" ? 500 : 100); // still = paused
  } else {
    p.detail.textContent = state.detail || "";
  }
  if (state.sound && state.sounds) play(state.sound, { emphasis: state.sound === "loading" ? "normal" : "subtle" });
};
