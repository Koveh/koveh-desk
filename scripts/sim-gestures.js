"use strict";
// Usage: node scripts/sim-gestures.js [overlay.js]. Feeds synthetic hand frames at 5–30 fps through
// HandTips + GazeCursor.handGesture and prints what each pinch did (left / right / scroll / nothing).
const fs = require("fs");
const src = process.argv[2] || require("path").join(__dirname, "..", "src", "gaze", "overlay.js");
const el = () => ({ style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {} }, offsetWidth: 0 });
let clock = 0;
global.performance = { now: () => clock };
global.window = { location: { search: "" }, innerWidth: 1920, innerHeight: 1200, requestAnimationFrame() {},
  GazeEngines: { OneEuro: class { filter(v) { return v; } reset() {} }, GazeModel: class { ready() { return false; } predict() { return null; } } } };
global.document = { getElementById: el, documentElement: { style: { setProperty() {} } }, body: { classList: { toggle() {} } } };
global.URLSearchParams = URLSearchParams;
const code = fs.readFileSync(src, "utf8").replace("new GazeCursor().boot();", "module.exports = { GazeCursor, HandTips };");
const m = { exports: {} };
new Function("module", "console", code)(m, { log() {} });
const { GazeCursor, HandTips } = m.exports;

// 21 landmarks; gap = thumb–index distance in palm lengths, mgap for middle.
function hand(gap, mgap, px = 0.5, rgap = 1.2) {
  const lm = Array.from({ length: 21 }, () => ({ x: px, y: 0.5, z: 0 }));
  const palm = 0.15; // wrist → middle knuckle, frame-height units (H=720, W=1280 → aspect)
  lm[0] = { x: px, y: 0.6, z: 0 };
  lm[9] = { x: px, y: 0.6 - palm, z: 0 };
  [5, 13, 17].forEach((i, k) => (lm[i] = { x: px + (k - 1) * 0.02, y: 0.48, z: 0 }));
  const pal = palm * 720 / 1280; // palm length in x-normalized units
  lm[4] = { x: px + 0.05, y: 0.4, z: 0 };
  lm[8] = { x: lm[4].x + gap * pal, y: 0.4, z: 0 };
  lm[12] = { x: lm[4].x + mgap * pal, y: 0.4, z: 0 };
  lm[16] = { x: lm[4].x + rgap * pal, y: 0.4, z: 0 };
  lm[20] = { x: lm[4].x + 1.3 * pal, y: 0.4, z: 0 };
  return lm;
}

function run(name, fps, seq) {
  clock = 1000;
  const c = new GazeCursor();
  const fired = [];
  c.click = (b) => { fired.push(b); return Promise.resolve(null); };
  c.key = (k) => fired.push(k);
  c.options.pointer = "hand";
  c.bridge = () => ({ scroll: () => fired.includes("scroll") || fired.push("scroll"), move() {}, drag: (p) => p === "down" && fired.push("drag") });
  const ht = new HandTips({ readyState: 4, currentTime: 0, videoWidth: 1280, videoHeight: 720 });
  let frame = null;
  let frames = [];
  ht.hands = { detectForVideo: () => ({ landmarks: frames, handednesses: frames.map(() => [{ categoryName: "Right" }]) }) };
  c.hands = ht;
  const dt = 1000 / fps;
  for (let t = 0; t < 3000; t += dt) {
    clock = 1000 + t;
    ht.video.currentTime = t;
    const s = seq(t);
    frame = hand(s.gap, s.mgap ?? 1.0, s.x ?? 0.5, s.rgap ?? 1.2);
    // Two hands: the open pointing hand on the right of the mirrored picture (raw x small).
    frames = s.lead ? [hand(1.0, 1.0, s.lead.x), frame] : [frame];
    const h = ht.sample();
    if (h) c.handGesture(h, clock);
  }
  console.log(`${name.padEnd(42)} ${String(fps).padStart(2)} fps → ${fired.join(",") || "nothing"}`);
}

const pinch = (from, len, depth, extra = {}) => (t) => (t >= from && t < from + len ? { gap: depth, ...extra } : { gap: 1.0 });
for (const fps of [5, 8, 15, 30]) {
  run("quick deep pinch 200 ms", fps, pinch(500, 200, 0.12));
  run("normal pinch 350 ms", fps, pinch(500, 350, 0.15));
  run("slow still pinch 800 ms", fps, pinch(500, 800, 0.15));
  run("shallow pinch 300 ms (0.27)", fps, pinch(500, 300, 0.27));
  run("sloppy index pinch, middle near (0.2/0.24)", fps, (t) => (t >= 500 && t < 850 ? { gap: 0.2, mgap: 0.24 } : { gap: 1.0 }));
  run("middle pinch (index 0.8)", fps, (t) => (t >= 500 && t < 850 ? { gap: 0.8, mgap: 0.12 } : { gap: 1.0 }));
  run("finger passes thumb 1 frame-ish (0.28, 60ms)", fps, pinch(500, 60, 0.28));
  // Relaxed hand: fingers rest ~0.4 apart, not 1.0 (the real case: release never registered).
  const relaxed = (from, len, depth) => (t) => ({ gap: t >= 500 && t < from + len && t >= from ? depth : 0.4 });
  run("relaxed hand: pinch 0.08, open to 0.4", fps, relaxed(500, 300, 0.08));
  run("relaxed hand: slow pinch 1.5 s, open to 0.4", fps, relaxed(500, 1500, 0.08));
  run("relaxed hand: shallow 0.18, open to 0.4", fps, relaxed(500, 350, 0.18));
  run("pinch wobbles to 0.26 mid-pinch", fps, (t) => (t >= 500 && t < 900 ? { gap: t > 650 && t < 720 ? 0.26 : 0.08 } : { gap: 0.4 }));
  run("still pinch 2.8 s = cancel", fps, (t) => (t >= 100 && t < 2900 ? { gap: 0.08 } : { gap: 0.4 }));
  run("ring tap 300 ms = ⌘Tab", fps, (t) => (t >= 500 && t < 800 ? { gap: 1.0, rgap: 0.1 } : { gap: 1.0 }));
  run("ring hold 1.2 s = macOS dictation", fps, (t) => (t >= 500 && t < 1700 ? { gap: 1.0, rgap: 0.1 } : { gap: 1.0 }));
  run("ring hold 0.65 s = macOS dictation", fps, (t) => (t >= 500 && t < 1150 ? { gap: 1.0, rgap: 0.1 } : { gap: 1.0 }));
  run("two hands: off hand index pinch = click", fps, (t) => ({ gap: t >= 500 && t < 850 ? 0.12 : 1.0, x: 0.8, lead: { x: 0.3 } }));
  run("two hands: off hand pinch + lead moves = scroll", fps, (t) => ({ gap: t >= 500 && t < 2000 ? 0.12 : 1.0, x: 0.8, lead: { x: 0.3 + Math.max(0, t - 900) / 4000 } }));
  run("hold + move hand = scroll", fps, (t) => (t >= 500 && t < 2000 ? { gap: 0.12, x: 0.5 + Math.max(0, t - 900) / 4000 } : { gap: 1.0 }));
  console.log("");
}
