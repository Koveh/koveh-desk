"use strict";

const CATALOG = {
  mediapipe: { kind: "MediaPipe Face Landmarker (fallback)" },
  tfmesh: { kind: "478 pts + iris, head pose" },
};

// ghost: show the raw gaze estimate next to the pointer · learn: keep learning from clicks ·
// more: swipes + ring / pinky taps · scroll: "grab" (the page follows the hand) or "joystick".
const OPTIONS = {
  dwell: false,
  ghost: false,
  hands: true,
  learn: true,
  more: true,
  // Who moves the pointer: "eyes" (eyes aim, an open hand fine-tunes; old value "both" means the same)
  // or "hand" (fingers only: the face model is not even loaded, eyes do nothing).
  pointer: "eyes",
  lead: "right", // fingers mode: this hand points; either hand pinches
  aim: "palm", // what moves the pointer: "palm" (whole hand, steadier) or "finger" (index fingertip)
  actions: {}, // per finger { tap, hold } overrides of FINGER_ACTIONS
  preview: true,
  scroll: "grab", // pinch-and-move: "grab", "joystick" or "off"
  sound: true,
  wink: true,
};

// What each finger does: a quick pinch (tap) and a pinch held still (hold). hold "" = no separate
// hold action (index / middle: a long still pinch is still a click, moving it scrolls / drags).
const FINGER_ACTIONS = {
  index: { hold: "", tap: "left" },
  middle: { hold: "", tap: "right" },
  ring: { hold: "dictation", tap: "switcher" },
  pinky: { hold: "live", tap: "spotlight" },
};
const ACTION_LABELS = {
  back: "Back",
  dictation: "Dictation (macOS)",
  forward: "Forward",
  live: "Dictation (Desk)",
  mission: "Mission Control",
  spotlight: "Spotlight",
  switcher: "Previous app",
  windows: "App windows",
};

// Two deliberate winks of the same eye within 2 s. A normal blink closes both eyes, so it never counts.
class WinkGate {
  constructor() {
    this.closed = false;
    this.times = [];
  }

  push(thisClosed, otherClosed) {
    if (thisClosed == null || otherClosed == null || Number.isNaN(thisClosed) || Number.isNaN(otherClosed)) {
      return false;
    }
    const wink = thisClosed > 0.42 && otherClosed < 0.22;
    const open = thisClosed < 0.18;
    if (!this.closed && wink) this.closed = true;
    if (this.closed && open) {
      this.closed = false;
      const now = performance.now();
      this.times.push(now);
      this.times = this.times.filter((t) => now - t < 2000);
      if (this.times.length >= 2) {
        this.times = [];
        return true;
      }
    }
    return false;
  }
}

// Hand landmarks → pinch state + a stable tracking point.
// Pinch distance is measured in pixels (aspect-correct, with depth) and divided by the palm length
// (wrist → middle knuckle), so it works the same near the camera and at arm's length.
// The tracking point is the palm centre, which barely moves when the fingers close: pinching no
// longer drags the cursor off the thing you were aiming at.
class HandTips {
  constructor(video) {
    this.hands = null;
    this.last = null;
    this.lastVideoTime = -1;
    this.missing = 0;
    this.pending = null;
    this.pendingN = 0;
    this.pinched = false;
    this.releaseN = 0;
    this.holding = false; // set by the cursor while a scroll / drag runs: releasing needs a clearer opening
    this.more = true; // ring / pinky pinches (Options → More gestures)
    this.frame = 0;
    this.frameMs = 66; // average time between hand frames: the gesture timings scale with it
    this.lastAt = 0;
    this.ms = 0;
    this.openAt = 0; // last time the fingers were apart: the pinch aims where the pointer was then
    this.eager = false; // fingers mode: the hand is the pointer, so no frame skipping to save time
    this.lead = "right"; // the hand that points when two are in view (the other one only pinches)
    this.video = video;
  }

  static measure(lm, W, H) {
    const P = (i) => ({ x: lm[i].x * W, y: lm[i].y * H, z: (lm[i].z || 0) * W });
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.5);
    const palm = d(P(0), P(9)) || 1;
    const thumb = P(4);
    const index = d(thumb, P(8)) / palm;
    const middle = d(thumb, P(12)) / palm;
    const ring = d(thumb, P(16)) / palm;
    const pinky = d(thumb, P(20)) / palm;
    let cx = 0;
    let cy = 0;
    [0, 5, 9, 13, 17].forEach((i) => {
      cx += lm[i].x / 5;
      cy += lm[i].y / 5;
    });
    // Ring / pinky pinches only count with the index finger clearly away from the thumb:
    // a fist or a sloppy index pinch brings every fingertip near the thumb.
    const pairs = [["index", index], ["middle", middle]];
    if (index > HandTips.OFF) pairs.push(["ring", ring], ["pinky", pinky]);
    pairs.sort((a, b) => a[1] - b[1]);
    // A sloppy index pinch often brings the middle tip close too: it only counts as a middle
    // pinch (right click / drag) when it is clearly closer than the index tip.
    if (pairs[0][0] === "middle" && index < middle / HandTips.MIDDLE_MARGIN) pairs.unshift(["index", index]);
    // Open hand: every fingertip well away from the thumb (swipes need it).
    const open = Math.min(index, middle, ring, pinky) > HandTips.ARM;
    return {
      finger: pairs[0][0],
      gaps: { index, middle, pinky, ring },
      index,
      middle,
      open,
      palm: { x: 1 - cx, y: cy },
      ratio: pairs[0][1],
      tip: { x: 1 - lm[8].x, y: lm[8].y },
    };
  }

  sample() {
    if (!this.hands || this.video.readyState < 2) return null;
    if (this.video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = this.video.currentTime;
    // No hand in view: the palm detector is the expensive part, so look only every third frame.
    // Once a hand is tracked it runs every frame.
    this.frame += 1;
    if (!this.last && this.missing >= 4 && this.frame % (this.eager ? 2 : 3) !== 0) return null;
    // A hand in view but nowhere near a pinch: every second frame is enough to follow it.
    // Fingers closing, pinched, or a gesture running: every frame, so the click is not late.
    const calm = this.last && !this.pinched && !this.holding && this.last.ratio > HandTips.ARM && this.frameMs < 80;
    if (calm && !this.eager && this.frame % 2 === 1) return null;
    const t0 = performance.now();
    const result = this.hands.detectForVideo(this.input || this.video, t0);
    this.ms = performance.now() - t0;
    if (this.lastAt && t0 - this.lastAt < 500) this.frameMs = this.frameMs * 0.9 + (t0 - this.lastAt) * 0.1;
    this.lastAt = t0;
    const W = this.video.videoWidth || 1280;
    const H = this.video.videoHeight || 720;
    const out = { left: null, open: false, palm: null, pinch: null, present: false, ratio: 9, right: null, tip: null };
    const handed = result.handednesses || result.handedness || [];
    let best = null;
    const seen = [];
    (result.landmarks || []).forEach((lm, i) => {
      if (!lm || lm.length < 21) return;
      const label = (handed[i] && (handed[i][0] || handed[i]).categoryName) || "";
      const m = HandTips.measure(lm, W, H);
      if (!this.more && (m.finger === "ring" || m.finger === "pinky")) {
        m.finger = m.index <= m.middle ? "index" : "middle";
        m.ratio = Math.min(m.index, m.middle);
      }
      // A hand low in the frame is on the keyboard or trackpad, not gesturing.
      if (m.palm.y > HandTips.TYPING_Y) return;
      if (/left/i.test(label)) out.left = m.tip;
      else out.right = m.tip;
      seen.push(m);
      if (!best || m.ratio < best.ratio) best = m;
    });
    // The pointing hand: with two in view, the one on the lead side of the (mirrored) picture.
    // By position, not by MediaPipe's handedness label, which flips with mirroring.
    // One hand in view: it points and pinches.
    let lead = seen[0] || null;
    seen.forEach((m) => {
      if (this.lead === "left" ? m.palm.x < lead.palm.x : m.palm.x > lead.palm.x) lead = m;
    });
    if (!best) {
      // A dropped frame or two must not end a drag halfway.
      this.missing += 1;
      if (this.missing < 4 && this.last) return { ...this.last, left: null, right: null };
      this.pinched = false;
      this.pendingN = 0;
      this.last = null;
      return out;
    }
    this.missing = 0;
    if (best.ratio > HandTips.ARM * 0.85) this.openAt = t0;
    if (!this.pinched) {
      // Fingertips touching: a pinch at once. Barely under the threshold: two frames in a row,
      // so a finger passing in front of the thumb doesn't click. (At 5–10 fps a second frame
      // costs 100–200 ms, which is what made quick pinches feel ignored.)
      if (best.ratio < HandTips.ON) {
        this.pendingN = this.pending === best.finger ? this.pendingN + 1 : 1;
        this.pending = best.finger;
        if (this.pendingN >= 2 || best.ratio < HandTips.ON_DEEP) {
          this.pinched = best.finger;
          this.pinchedAt = t0;
          this.minRatio = best.ratio;
        }
      } else {
        this.pendingN = 0;
      }
    } else {
      // Release: fingers wide open = at once; just past the threshold = two frames in a row.
      // While scrolling or dragging it needs a wider opening, because a moving hand blurs and
      // the fingers read as apart for a frame.
      // The release point follows how tight this pinch got: fingertips that touched (0.05) let go
      // at ~0.3, not at a fixed 0.45–0.6 that a relaxed hand never reaches (pinches then hung for
      // seconds and turned into scrolls instead of clicks).
      // Either hand may hold the pinch: follow whichever has that finger closest to its thumb.
      const gap = Math.min(...seen.map((m) => m.gaps[this.pinched]));
      this.minRatio = Math.min(this.minRatio, gap);
      const cap = this.holding ? HandTips.OFF_HOLD : HandTips.OFF;
      const off = Math.min(cap, Math.max(HandTips.ON + 0.04, this.minRatio + HandTips.OFF_REL));
      this.releaseN = gap > off ? this.releaseN + 1 : 0;
      if (this.releaseN >= 2 || gap > off + 0.12) {
        this.pinched = false;
        this.pendingN = 0;
        this.releaseN = 0;
      }
    }
    Object.assign(out, {
      // How far the fingers have closed toward a pinch, 0 (open) … 1 (pinched): drawn as a ring.
      close: this.pinched ? 1 : Math.max(0, Math.min(1, (HandTips.ARM - best.ratio) / (HandTips.ARM - HandTips.ON))),
      open: best.open && !this.pinched,
      openAt: this.openAt,
      palm: best.palm,
      pinch: this.pinched || null,
      // The pointing hand: it moves the pointer, and its motion drives scroll / drag even when
      // the other hand holds the pinch.
      point: lead.palm,
      pointOpen: lead.ratio,
      pointTip: lead.tip,
      present: true,
      ratio: best.ratio,
      tip: best.tip,
      two: seen.length > 1,
    });
    this.last = out;
    return out;
  }

  async start() {
    const { files, vision } = await window.GazeEngines.loadVision();
    const model = window.GazeEngines.localModel("hand_landmarker.task");
    const options = {
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
    };
    try {
      this.hands = await vision.HandLandmarker.createFromOptions(files, {
        ...options,
        baseOptions: { modelAssetPath: model, delegate: "GPU" },
      });
    } catch (_error) {
      this.hands = await vision.HandLandmarker.createFromOptions(files, {
        ...options,
        baseOptions: { modelAssetPath: model, delegate: "CPU" },
      });
    }
  }
}

// Thumb–fingertip distance in palm lengths. Under ON = pinched, over OFF = released, under ARM = about to.
HandTips.ON = 0.3;
HandTips.ON_DEEP = 0.2; // fingertips touching: no second frame needed
HandTips.OFF = 0.42; // release never needs more opening than this
HandTips.OFF_REL = 0.16; // …and usually only this much past the tightest point of the pinch
HandTips.MIDDLE_MARGIN = 0.7;
HandTips.ARM = 0.7;
HandTips.OFF_HOLD = 0.48;
HandTips.TYPING_Y = 0.86;

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    }),
  ]);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Smooth-pursuit training paths, in normalized screen units. Every Train run is a different
// random mix: one pattern that covers the whole screen, then a few others with random direction,
// speed and phase, so the model sees the eyes move in many ways, not one memorized route.
// `skip` marks the start of a sweep (eyes catch up there, those frames are not labeled).
const rand = (a, b) => a + Math.random() * (b - a);
const flipX = () => Math.random() < 0.5;

const PATTERNS = {
  rows: {
    label: "Follow the dot across the rows",
    cover: true,
    run(p) {
      const ys = [0.08, 0.29, 0.5, 0.71, 0.92];
      if (flipX()) ys.reverse();
      const speed = rand(0.22, 0.32);
      ys.forEach((y, i) => {
        const left = i % 2 === 0;
        p.go({ x: left ? 0.06 : 0.94, y }, 0.6, true);
        p.hold(0.25);
        p.go({ x: left ? 0.94 : 0.06, y }, speed, true);
      });
    },
  },
  columns: {
    label: "Follow the dot up and down",
    cover: true,
    run(p) {
      const xs = [0.06, 0.28, 0.5, 0.72, 0.94];
      if (flipX()) xs.reverse();
      const speed = rand(0.24, 0.34);
      xs.forEach((x, i) => {
        const top = i % 2 === 0;
        p.go({ x, y: top ? 0.08 : 0.92 }, 0.6, true);
        p.hold(0.25);
        p.go({ x, y: top ? 0.92 : 0.08 }, speed, true);
      });
    },
  },
  zigzag: {
    label: "Follow the zigzag",
    cover: true,
    run(p) {
      const n = 7;
      const down = flipX();
      p.go({ x: 0.06, y: down ? 0.08 : 0.92 }, 0.6, true);
      p.hold(0.25);
      for (let i = 1; i <= n; i += 1) {
        const x = 0.06 + (0.88 * i) / n;
        const y = (i % 2 === 1) === down ? 0.92 : 0.08;
        p.go({ x, y }, rand(0.3, 0.4), false);
      }
    },
  },
  edges: {
    label: "Follow the dot around the edges",
    cover: true,
    run(p) {
      const c = [
        { x: 0.05, y: 0.07 },
        { x: 0.95, y: 0.07 },
        { x: 0.95, y: 0.93 },
        { x: 0.05, y: 0.93 },
      ];
      if (flipX()) c.reverse();
      p.go(c[0], 0.6, true);
      p.hold(0.25);
      [1, 2, 3, 0, 1].forEach((i) => p.go(c[i], rand(0.3, 0.38), false));
    },
  },
  lissajous: {
    label: "Follow the dot",
    run(p) {
      const a = rand(0.45, 0.55);
      const b = rand(0.33, 0.41);
      const ph = rand(0, Math.PI * 2);
      const steps = 160;
      for (let i = 0; i <= steps; i += 1) {
        const t = (i / 20) * Math.PI * 2;
        p.go({ x: 0.5 + 0.43 * Math.sin(t * a + ph), y: 0.5 + 0.42 * Math.sin(t * b) }, 0.3, i === 0);
      }
    },
  },
  spiral: {
    label: "Follow the spiral",
    run(p) {
      const dir = flipX() ? 1 : -1;
      const out = flipX();
      const steps = 140;
      for (let i = 0; i <= steps; i += 1) {
        const k = out ? i / steps : 1 - i / steps;
        const a = dir * (i / steps) * Math.PI * 2 * 3.2;
        p.go({ x: 0.5 + (0.03 + 0.41 * k) * Math.cos(a), y: 0.5 + (0.03 + 0.4 * k) * Math.sin(a) }, 0.28, i === 0);
      }
    },
  },
  circles: {
    label: "Follow the circles",
    run(p) {
      const spots = shuffle([
        { x: 0.25, y: 0.28 },
        { x: 0.75, y: 0.28 },
        { x: 0.25, y: 0.72 },
        { x: 0.75, y: 0.72 },
        { x: 0.5, y: 0.5 },
      ]).slice(0, 3);
      spots.forEach((c) => {
        const r = rand(0.12, 0.2);
        const dir = flipX() ? 1 : -1;
        for (let i = 0; i <= 36; i += 1) {
          const a = dir * (i / 36) * Math.PI * 2;
          p.go({ x: c.x + r * Math.cos(a), y: c.y + r * 1.1 * Math.sin(a) }, 0.26, i === 0);
        }
      });
    },
  },
  figure8: {
    label: "Follow the figure eight",
    run(p) {
      const ph = flipX() ? 0 : Math.PI;
      for (let i = 0; i <= 120; i += 1) {
        const t = (i / 60) * Math.PI * 2 + ph;
        p.go({ x: 0.5 + 0.43 * Math.sin(t), y: 0.5 + 0.36 * Math.sin(2 * t) }, 0.3, i === 0);
      }
    },
  },
  wander: {
    label: "Follow the wandering dot",
    run(p) {
      // One random point per cell of a 4×3 grid, visited in random order: random, but still even.
      const pts = [];
      for (let gx = 0; gx < 4; gx += 1) {
        for (let gy = 0; gy < 3; gy += 1) {
          pts.push({ x: 0.06 + (gx + rand(0.1, 0.9)) * 0.22, y: 0.08 + (gy + rand(0.1, 0.9)) * 0.28 });
        }
      }
      shuffle(pts).forEach((q, i) => p.go(q, rand(0.28, 0.42), i === 0));
    },
  },
};

// mix: pattern names to run in order, or empty for a random mix (one cover + others to ~48 s).
function pursuitPath(mix) {
  const segs = [];
  const builder = {
    at: { x: 0.5, y: 0.5 },
    go(to, speed, skip) {
      const d = Math.hypot(to.x - this.at.x, to.y - this.at.y);
      segs.push({ dur: Math.max(0.03, d / speed), from: this.at, label: this.label, skip, to });
      this.at = to;
    },
    hold(sec) {
      segs.push({ dur: sec, from: this.at, label: this.label, skip: true, to: this.at });
    },
  };
  let names = mix && mix.length ? mix : null;
  if (!names) {
    const cover = shuffle(Object.keys(PATTERNS).filter((n) => PATTERNS[n].cover));
    const rest = shuffle(Object.keys(PATTERNS).filter((n) => !PATTERNS[n].cover));
    names = [cover[0], ...rest.slice(0, 2), cover[1]];
  }
  builder.label = PATTERNS[names[0]].label;
  builder.hold(1);
  const starts = [];
  names.forEach((name) => {
    const pat = PATTERNS[name];
    builder.label = pat.label;
    starts.push(segs.length);
    pat.run(builder);
  });
  let t0 = 0;
  segs.forEach((seg) => {
    seg.t0 = t0;
    t0 += seg.dur;
  });
  const total = Math.min(t0, 52);
  // The last pattern asks for slow head movement, so the fit learns head pose too.
  const lastAt = segs[starts[starts.length - 1]].t0;
  return { headAt: Math.min(lastAt, total - 10), names, segs, total };
}

function pathAt(path, t) {
  const seg = path.segs.find((s) => t < s.t0 + s.dur) || path.segs[path.segs.length - 1];
  const k = Math.min(1, Math.max(0, (t - seg.t0) / seg.dur));
  return {
    label: seg.label,
    settling: seg.skip && t - seg.t0 < 0.35,
    x: seg.from.x + (seg.to.x - seg.from.x) * k,
    y: seg.from.y + (seg.to.y - seg.from.y) * k,
  };
}

// Collects labeled frames: Calibrate (13 dots), Train (follow a moving dot, random mix of paths),
// Jumps (random dots), Feedback (live: you see where it thinks you look, it learns per target),
// Test (9 dots, measures error), Recenter (you look at the mouse cursor).
class Trainer {
  constructor(cursor) {
    this.cursor = cursor;
    this.el = document.getElementById("target");
    this.label = null;
    this.mode = "";
    this.bag = null;
    this.cancelled = false;
  }

  active() {
    return Boolean(this.mode);
  }

  cancel() {
    if (this.mode) this.cancelled = true;
  }

  show(p, small) {
    this.el.classList.toggle("small", Boolean(small));
    this.el.style.display = "block";
    this.el.style.transform = `translate3d(${p.x * window.innerWidth}px, ${p.y * window.innerHeight}px, 0)`;
  }

  hide() {
    this.el.style.display = "none";
    this.el.classList.remove("pulse");
  }

  // Called by the main loop with every face frame while a mode is running.
  push(point) {
    if (!this.label || !point.face || !point.features) return;
    if (point.ear != null && point.ear < 0.14) return;
    const label = this.label;
    if (this.bag) this.bag.push({ f: point.features, x: label.x, y: label.y });
  }

  async run(mode, opts) {
    if (this.mode) return;
    this.mode = mode;
    this.cancelled = false;
    this.cursor.onMode(mode);
    let rows = [];
    try {
      if (mode === "calibrate") rows = await this.dots(Trainer.CALIB, "Look at the dot", 650, 900);
      if (mode === "train") rows = await this.pursuit(opts && opts.mix);
      if (mode === "jumps") rows = await this.dots(Trainer.jumpPoints(), "Look at each new dot", 450, 600);
      if (mode === "feedback") rows = await this.feedback();
      if (mode === "test") rows = await this.test();
      if (mode === "recenter") rows = await this.recenter(opts);
    } finally {
      this.label = null;
      this.bag = null;
      this.hide();
      this.mode = "";
    }
    if (this.cancelled) {
      this.cursor.onMode("", "Cancelled");
      return;
    }
    // Feedback already stored its rows target by target.
    if (mode !== "feedback") this.cursor.addSamples(rows, mode);
    else this.cursor.commit();
    this.cursor.onMode("", this.summary || "");
    this.summary = "";
  }

  async collect(label, ms) {
    this.label = label;
    this.bag = [];
    await wait(ms);
    const bag = this.bag;
    this.label = null;
    this.bag = null;
    return bag;
  }

  async dots(points, text, settleMs, collectMs) {
    const rows = [];
    for (let i = 0; i < points.length && !this.cancelled; i += 1) {
      const p = points[i];
      this.show(p);
      this.el.classList.remove("pulse");
      void this.el.offsetWidth;
      this.el.classList.add("pulse");
      this.cursor.tell(`${text}  ${i + 1} of ${points.length}  ·  Esc cancels`);
      await wait(settleMs);
      rows.push(...(await this.collect(p, collectMs)));
    }
    return rows;
  }

  async pursuit(mix) {
    const path = pursuitPath(mix);
    const rows = [];
    this.bag = rows;
    const start = performance.now();
    await new Promise((resolve) => {
      const step = () => {
        const t = (performance.now() - start) / 1000;
        if (this.cancelled || t >= path.total) {
          resolve();
          return;
        }
        const now = pathAt(path, t);
        // Eyes trail a moving target by roughly 80 ms in smooth pursuit.
        const seen = pathAt(path, Math.max(0, t - 0.08));
        this.show(now, true);
        this.label = now.settling ? null : seen;
        const tip = t > path.headAt ? `${now.label}, and slowly move or tilt your head` : now.label;
        this.cursor.tell(`${tip} · ${Math.ceil(path.total - t)}s · ${rows.length} samples · Esc cancels`);
        window.requestAnimationFrame(step);
      };
      step();
    });
    return rows;
  }

  // Live feedback: a target appears, the ring shows where the model thinks you look right now.
  // Keep your eyes on the target; after each one the model refits, so the ring visibly closes in.
  async feedback() {
    const points = Trainer.jumpPoints().slice(0, 12);
    const errs = [];
    const all = [];
    this.cursor.ghostOn(true);
    for (let i = 0; i < points.length && !this.cancelled; i += 1) {
      const p = points[i];
      this.show(p);
      this.el.classList.remove("pulse");
      void this.el.offsetWidth;
      this.el.classList.add("pulse");
      this.cursor.tell(`Look at the dot, not the ring. The ring is where I think you look  ·  ${i + 1} of ${points.length}`);
      await wait(650);
      const bag = await this.collect(p, 900);
      if (this.cancelled) break;
      const err = this.medianError(bag, p);
      if (err != null) errs.push(err);
      all.push(...bag);
      this.cursor.addSamples(bag, "feedback", { save: false });
      this.cursor.tell(err != null ? `Off by ${Math.round(err)} px  ·  learning…` : "Learning…");
      await wait(350);
    }
    this.cursor.ghostOn(false);
    if (errs.length >= 4) {
      const half = Math.floor(errs.length / 2);
      const avg = (list) => Math.round(list.reduce((a, b) => a + b, 0) / list.length);
      this.summary = `Feedback: first targets off by ~${avg(errs.slice(0, half))} px, last ones ~${avg(errs.slice(half))} px`;
    } else {
      this.summary = `Feedback: ${all.length} samples added`;
    }
    return all;
  }

  medianError(bag, p) {
    const preds = bag.map((r) => this.cursor.predict(r.f)).filter(Boolean);
    if (!preds.length) return null;
    const med = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
    const mx = med(preds.map((q) => q.x));
    const my = med(preds.map((q) => q.y));
    return Math.hypot((mx - p.x) * window.innerWidth, (my - p.y) * window.innerHeight);
  }

  async test() {
    const points = shuffle(Trainer.TEST);
    const errs = [];
    const rows = [];
    for (let i = 0; i < points.length && !this.cancelled; i += 1) {
      const p = points[i];
      this.show(p);
      this.cursor.tell(`Accuracy test: look at the dot  ${i + 1} of ${points.length}`);
      await wait(800);
      const bag = await this.collect(p, 700);
      rows.push(...bag);
      const err = this.medianError(bag, p);
      if (err != null) errs.push(err);
    }
    if (errs.length) {
      const px = Math.round(errs.reduce((a, b) => a + b, 0) / errs.length);
      const pct = Math.round((px / Math.hypot(window.innerWidth, window.innerHeight)) * 1000) / 10;
      this.cursor.accuracy = { at: Date.now(), pct, px };
      this.summary = `Accuracy: about ${px} px average error (${pct}% of the diagonal)`;
    }
    return rows;
  }

  async recenter(opts) {
    const p = { x: GazeMath01(opts && opts.x), y: GazeMath01(opts && opts.y) };
    this.show(p, true);
    this.cursor.tell("Keep looking at the pointer…");
    await wait(250);
    const rows = await this.collect(p, 700);
    this.summary = `Correction added at the cursor (${rows.length} frames)`;
    return rows;
  }
}

function GazeMath01(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5;
}

Trainer.CALIB = [
  [0.5, 0.5],
  [0.06, 0.08],
  [0.5, 0.08],
  [0.94, 0.08],
  [0.94, 0.5],
  [0.94, 0.92],
  [0.5, 0.92],
  [0.06, 0.92],
  [0.06, 0.5],
  [0.28, 0.29],
  [0.72, 0.29],
  [0.72, 0.71],
  [0.28, 0.71],
].map(([x, y]) => ({ x, y }));

// Random dots, one per cell of a 6×4 grid (so they still cover the screen), in random order.
Trainer.jumpPoints = () => {
  const pts = [];
  for (let gx = 0; gx < 6; gx += 1) {
    for (let gy = 0; gy < 4; gy += 1) {
      pts.push({ x: 0.05 + (gx + rand(0.15, 0.85)) * (0.9 / 6), y: 0.07 + (gy + rand(0.15, 0.85)) * (0.86 / 4) });
    }
  }
  return shuffle(pts);
};

Trainer.TEST = [0.15, 0.5, 0.85].flatMap((y) => [0.15, 0.5, 0.85].map((x) => ({ x, y })));

class GazeCursor {
  constructor() {
    this.accuracy = null;
    this.anchor = { x: 0.5, y: 0.5 };
    this.anchorHist = []; // { t, x, y }: where the pointer was, so a pinch can aim at the moment before it
    this.audio = null;
    // Drift correction on top of the model: clicks and ⌃⌥R pull it toward where you really looked,
    // it fades back to zero over a few minutes (the next refit has absorbed it by then).
    this.bias = { at: 0, x: 0, y: 0 };
    this.blinkUntil = 0;
    this.fling = null;
    this.ghost = document.getElementById("ghost");
    this.ghostForced = false;
    this.mappedHist = [];
    this.nudgedAt = 0;
    this.palmHist = [];
    this.swipeUntil = 0;
    this.busy = false;
    this.dot = document.getElementById("dot");
    this.dotState = "";
    this.dwellDone = null;
    this.dwellState = null;
    this.engine = null;
    this.euroX = new window.GazeEngines.OneEuro(0.9, 0.8);
    this.euroY = new window.GazeEngines.OneEuro(0.9, 0.8);
    this.fixation = [];
    this.flash = "";
    this.flashUntil = 0;
    this.gesture = { state: "idle" };
    this.handPresent = false;
    this.handSince = 0;
    this.handUntil = 0;
    this.joy = document.getElementById("joy");
    this.joyKnob = document.getElementById("joyKnob");
    this.perf = { face: 0, frames: 0, hand: 0, since: performance.now() };
    this.fps = 0;
    this.view = { x: 0.5, y: 0.5 }; // where the pointer is drawn; glides toward this.anchor every display frame
    this.wantMove = false;
    this.lastSent = null;
    this.hands = null;
    this.hud = document.getElementById("hud");
    this.lastPalm = null;
    this.model = new window.GazeEngines.GazeModel();
    this.note = "";
    this.paused = false;
    this.query = new URLSearchParams(window.location.search);
    this.cursorOn = this.query.get("cursor") !== "0";
    this.engineId = this.query.get("engine") || "tfmesh";
    this.options = { ...OPTIONS, ...this.parseOptions(this.query.get("options")) };
    this.palmX = new window.GazeEngines.OneEuro(1.5, 5);
    this.palmY = new window.GazeEngines.OneEuro(1.5, 5);
    this.panel = document.getElementById("panel");
    this.recent = [];
    this.samples = [];
    this.session = Date.now();
    this.smoothX = 0.5;
    this.smoothY = 0.5;
    this.tipL = document.getElementById("tipL");
    this.tipR = document.getElementById("tipR");
    this.toast = document.getElementById("toast");
    this.trainer = new Trainer(this);
    this.video = document.getElementById("cam");
    this.winkL = new WinkGate();
    this.winkR = new WinkGate();
    const accent = this.query.get("accent");
    if (accent && /^#[0-9a-f]{6}$/i.test(accent)) document.documentElement.style.setProperty("--accent", accent);
    this.applyOptions();
  }

  parseOptions(raw) {
    try {
      const parsed = JSON.parse(raw || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_error) {
      return {};
    }
  }

  applyOptions() {
    this.panel.classList.toggle("hidden", !this.options.preview);
    if (this.hands) this.hands.more = Boolean(this.options.more);
    if (this.hands) this.hands.lead = this.options.lead === "left" ? "left" : "right";
    if (this.hands) this.hands.eager = this.fingersOnly();
    if (!this.fingersOnly() && this.booted && !this.engine) this.startFace();
    if (this.fingersOnly()) document.body.classList.remove("noface");
    this.showGhost();
    if (!this.options.hands) this.endGesture(performance.now());
    if (!this.options.dwell) this.resetDwell();
  }

  bridge() {
    return window.gazeBridge || {};
  }

  fingersOnly() {
    return this.options.pointer === "hand";
  }

  // The face model, loaded at boot in eyes mode or later when you switch from fingers to eyes.
  async startFace() {
    if (this.engine || this.faceLoading) return;
    this.faceLoading = true;
    this.hud.textContent = "Loading face model…";
    try {
      const Ctor = window.GazeEngines.ENGINES[this.engineId] || window.GazeEngines.ENGINES.tfmesh;
      const engine = new Ctor(this.video);
      try {
        await withTimeout(engine.start(), 25000, this.engineId);
        this.engine = engine;
      } catch (error) {
        const fallback = this.engineId === "mediapipe" ? "tfmesh" : "mediapipe";
        this.note = `${this.engineId} failed (${error.message}). ${fallback} fallback.`;
        this.engineId = fallback;
        const other = new window.GazeEngines.ENGINES[fallback](this.video);
        await withTimeout(other.start(), 25000, fallback);
        this.engine = other;
      }
    } finally {
      this.faceLoading = false;
    }
  }

  async boot() {
    this.hud.textContent = "Starting camera…";
    if (this.bridge().onCommand) this.bridge().onCommand((cmd) => this.onCommand(cmd));
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        // 30, not 60: at 60 fps macOS has to shorten the exposure, so a dim room comes out dark and
        // noisy. The models run at 10–30 fps anyway.
        // Fingers mode runs only the hand model (~15 ms), so it can use 60 fps when the camera has it.
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: this.fingersOnly() ? 60 : 30 } },
        audio: false,
      });
      this.video.srcObject = stream;
      const track = stream.getVideoTracks()[0];
      this.camFps = track && track.getSettings ? Math.round(track.getSettings().frameRate || 0) : 0;
      await this.video.play();
      this.light = new window.GazeEngines.LowLight(this.video);
      // Fingers only: no face model at all, so the hand model gets the whole frame budget.
      if (!this.fingersOnly()) await this.startFace();
      this.hud.textContent = "Loading hand model…";
      this.hands = new HandTips(this.video);
      this.hands.more = Boolean(this.options.more);
      this.hands.lead = this.options.lead === "left" ? "left" : "right";
      this.hands.eager = this.fingersOnly();
      try {
        await withTimeout(this.hands.start(), 18000, "hands");
      } catch (error) {
        this.note = `${this.note} Hands failed: ${error.message}`.trim();
        this.hands = null;
      }
      await this.loadSamples();
      this.booted = true;
      this.say(
        this.note ||
          (this.fingersOnly()
            ? "Finger control is on. Move your hand to point, pinch to click."
            : this.model.ready()
            ? "Eye control is on. Pinch to click, pinch and hold to scroll."
            : "Eye control is on. Press ⌃⌥T to train: follow the dot for 45 s."),
        4000
      );
      this.emit({ face: false, x: 0.5, y: 0.5 });
      console.log(`boot ${this.engineId} video ${this.video.videoWidth}x${this.video.videoHeight} ${this.note}`);
      this.diag = { faces: 0, frames: 0, nulls: 0 };
      setInterval(() => {
        const d = this.diag;
        const p = this.perf;
        const n = Math.max(1, p.frames);
        console.log(`diag fps=${this.fps.toFixed(1)} face=${(p.face / n).toFixed(1)}ms hand=${(p.hand / n).toFixed(1)}ms frames=${d.frames} faces=${d.faces} same-frame=${d.nulls} handfps=${this.hands && this.hands.lastAt && performance.now() - this.hands.lastAt < 1000 ? Math.round(1000 / this.hands.frameMs) : 0} cam=${this.camFps || "?"} light=${this.light ? this.light.mean.toFixed(2) : "-"}x${this.light ? this.light.gain.toFixed(1) : "-"} engine=${this.engineId} video=${this.video.videoWidth}x${this.video.videoHeight}`);
        this.diag = { faces: 0, frames: 0, nulls: 0 };
        this.perf = { face: 0, frames: 0, hand: 0, since: performance.now() };
      }, 5000);
      this.tick();
      this.render();
    } catch (error) {
      const message = String(error && error.message ? error.message : error);
      this.hud.textContent = message;
      this.say(message, 8000);
      this.emit({ error: message, face: false });
    }
  }

  async loadSamples() {
    try {
      const rows = this.bridge().loadSamples ? await this.bridge().loadSamples() : [];
      this.samples = Array.isArray(rows) ? rows : [];
    } catch (_error) {
      this.samples = [];
    }
    this.refit();
  }

  refit() {
    const mine = this.samples.filter((s) => s.e === this.engineId);
    const pool = mine.length >= 60 ? mine : this.samples;
    const strong = { click: 2, feedback: 2, pinch: 2, recenter: 2 };
    const weighted = pool.map((s) => ({
      ...s,
      w: (s.s === this.session ? 3 : 1) * (strong[s.k] || 1),
    }));
    if (!this.model.fit(weighted)) this.model = new window.GazeEngines.GazeModel();
  }

  // Model prediction plus the fading drift correction.
  predict(f) {
    const p = this.model.predict(f);
    if (!p) return null;
    const k = this.biasWeight();
    return { x: p.x + this.bias.x * k, y: p.y + this.bias.y * k };
  }

  biasWeight() {
    if (!this.bias.at) return 0;
    return Math.exp(-(performance.now() - this.bias.at) / GazeCursor.BIAS_FADE_MS);
  }

  // rows were looking at (x, y): move the drift correction part of the way there.
  nudgeBias(rows, gain) {
    const preds = rows.map((r) => this.predict(r.f)).filter(Boolean);
    if (preds.length < 3) return;
    const med = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
    const ex = med(rows.map((r) => r.x)) - med(preds.map((q) => q.x));
    const ey = med(rows.map((r) => r.y)) - med(preds.map((q) => q.y));
    const k = this.biasWeight();
    const cap = (v) => Math.max(-0.2, Math.min(0.2, v));
    this.bias = { at: performance.now(), x: cap(this.bias.x * k + ex * gain), y: cap(this.bias.y * k + ey * gain) };
  }

  addSamples(rows, kind, opts) {
    const round = (v) => Math.round(v * 1e5) / 1e5;
    rows.forEach((r) => {
      this.samples.push({
        e: this.engineId,
        f: r.f.map(round),
        k: kind,
        s: this.session,
        x: round(r.x),
        y: round(r.y),
      });
    });
    this.samples = this.samples.slice(-12000);
    if (opts && opts.save === false) {
      this.refit(); // feedback mode: refit per target, one disk write at the end
      return;
    }
    if (kind === "click" || kind === "pinch") {
      // Clicks trickle in: batch the refit + disk write instead of doing it per click.
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.commit(), 4000);
      return;
    }
    if (kind !== "recenter") this.bias = { at: 0, x: 0, y: 0 }; // a full training run replaces the correction
    this.commit();
    this.euroX.reset();
    this.euroY.reset();
  }

  commit() {
    if (this.bridge().saveSamples) this.bridge().saveSamples(this.samples);
    this.refit();
  }

  // A real click: frames from 450–80 ms before it were looking at the click point.
  learnClick(cmd) {
    if (!this.options.learn) return;
    this.learnAt(cmd.x, cmd.y, "click");
  }

  // Continuous learning: label the last moments of gaze with a point you were surely looking at.
  learnAt(x, y, kind) {
    if (this.trainer.active() || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const now = performance.now();
    const rows = this.recent
      .filter((r) => now - r.t > 80 && now - r.t < 450)
      .map((r) => ({ f: r.f, x, y }))
      .filter((r) => {
        // Guard: if a trained model says you were looking far away, you clicked blind.
        const p = this.predict(r.f);
        return !p || Math.hypot(p.x - r.x, p.y - r.y) < 0.25;
      });
    if (rows.length < 3) return false;
    this.nudgeBias(rows, 0.35);
    this.addSamples(rows, kind);
    this.clicksLearned = (this.clicksLearned || 0) + 1;
    return true;
  }

  onCommand(cmd) {
    if (!cmd || !cmd.type) return;
    if (this.fingersOnly() && ["calibrate", "train", "jumps", "feedback", "test", "recenter"].includes(cmd.type)) {
      this.say("Fingers mode: eyes are off. Switch Pointer to Eyes to train.", 2500);
      return;
    }
    if (cmd.type === "cancel") this.trainer.cancel();
    if (cmd.type === "calibrate") this.trainer.run("calibrate");
    if (cmd.type === "train") this.trainer.run("train", { mix: Array.isArray(cmd.mix) ? cmd.mix.filter((n) => PATTERNS[n]) : null });
    if (cmd.type === "jumps") this.trainer.run("jumps");
    if (cmd.type === "feedback") this.trainer.run("feedback");
    if (cmd.type === "test") {
      if (this.model.ready()) this.trainer.run("test");
      else this.say("Train first, then test");
    }
    if (cmd.type === "recenter") {
      // Drift fix that works at once: pull the correction toward the pointer, then learn from it.
      const rows = this.recent.slice(-8).map((r) => ({ f: r.f, x: GazeMath01(cmd.x), y: GazeMath01(cmd.y) }));
      if (this.model.ready()) this.nudgeBias(rows, 0.8);
      this.trainer.run("recenter", cmd);
    }
    if (cmd.type === "click-sample") this.learnClick(cmd);
    if (cmd.type === "pause") {
      this.paused = Boolean(cmd.on);
      if (this.paused) this.endGesture(performance.now());
      this.say(this.paused ? "Eye control paused  ·  ⌃⌥G resumes" : "Eye control resumed");
    }
    if (cmd.type === "cursor") {
      this.cursorOn = Boolean(cmd.on);
      this.lastSent = null;
      if (this.cursorOn) this.wantMove = true;
      this.say(
        !this.cursorOn
          ? "Pointer stays yours, the dot follows your eyes"
          : this.model.ready()
            ? "Your eyes move the pointer"
            : "Your eyes move the pointer once trained  ·  ⌃⌥T",
        3000
      );
    }
    if (cmd.type === "options") {
      this.options = { ...OPTIONS, ...(cmd.options || {}) };
      this.applyOptions();
    }
    if (cmd.type === "reset") {
      this.samples = [];
      this.accuracy = null;
      this.bias = { at: 0, x: 0, y: 0 };
      this.model = new window.GazeEngines.GazeModel();
      this.say("Training data cleared");
    }
  }

  onMode(mode, message) {
    document.body.classList.toggle("training", Boolean(mode));
    this.dot.style.opacity = mode ? "0" : "";
    if (mode) this.endGesture(performance.now());
    if (message) this.say(message, 5000);
    else if (!mode) this.flashUntil = 0;
    this.emit({ face: false, mode, x: this.anchor.x, y: this.anchor.y });
  }

  say(text, ms) {
    this.flash = text;
    this.flashUntil = performance.now() + (ms || 2200);
    this.toast.textContent = text;
    this.toast.classList.add("show");
  }

  // Training instructions: same capsule, kept up while the step runs.
  tell(text) {
    this.say(text, 4000);
  }

  emit(payload) {
    if (!this.bridge().report) return;
    const meta = CATALOG[this.engineId] || CATALOG.tfmesh;
    this.bridge().report({
      accuracy: this.accuracy,
      engine: this.engineId,
      error: this.note || "",
      gesture: this.gesture.state === "idle" ? "" : this.gesture.state,
      hand: this.handPresent,
      kind: meta.kind,
      mode: this.trainer.mode,
      samples: this.samples.length,
      trained: this.model.ready(),
      ...payload,
    });
  }

  click(button, at) {
    if (this.paused || this.trainer.active()) return Promise.resolve(null);
    const p = at || this.anchor;
    const done = this.bridge().click ? this.bridge().click({ button, x: p.x, y: p.y }) : Promise.resolve(null);
    this.dot.classList.remove("click");
    void this.dot.offsetWidth;
    this.dot.classList.add("click");
    this.beep(button === "right" ? 520 : 880);
    if (button === "right") this.say("Right click", 700);
    return Promise.resolve(done).catch(() => null);
  }

  showGhost() {
    if (this.ghost) this.ghost.classList.toggle("show", Boolean(this.options.ghost || this.ghostForced));
  }

  ghostOn(on) {
    this.ghostForced = Boolean(on);
    this.showGhost();
  }

  drawGhost(p) {
    if (!this.ghost || !(this.options.ghost || this.ghostForced)) return;
    this.ghost.style.transform = `translate3d(${p.x * window.innerWidth}px, ${p.y * window.innerHeight}px, 0)`;
  }

  // A short soft tick, so a click is heard as well as seen (Options → sound).
  beep(freq) {
    if (!this.options.sound) return;
    try {
      if (!this.audio) this.audio = new AudioContext();
      const ctx = this.audio;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.07);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch (_error) {
      // no audio device: the visual tap is enough
    }
  }

  // Where the pointer was at time t (the latest entry at or before it).
  anchorAt(t) {
    for (let i = this.anchorHist.length - 1; i >= 0; i -= 1) {
      if (this.anchorHist[i].t <= t) return { x: this.anchorHist[i].x, y: this.anchorHist[i].y };
    }
    return this.anchorHist.length ? { x: this.anchorHist[0].x, y: this.anchorHist[0].y } : { ...this.anchor };
  }

  rememberAnchor(now) {
    const last = this.anchorHist[this.anchorHist.length - 1];
    if (!last || last.x !== this.anchor.x || last.y !== this.anchor.y) this.anchorHist.push({ t: now, ...this.anchor });
    while (this.anchorHist.length > 2 && now - this.anchorHist[1].t > 1500) this.anchorHist.shift();
  }

  // A pinch click is a free label when something other than the eyes placed it:
  // the hand nudged the pointer onto the target, or the click snapped to a button.
  // Plain gaze clicks are not learned from: that would only teach the model its own mistakes.
  learnPinch(at, nudged, result) {
    if (!this.options.learn) return;
    if (nudged) {
      this.learnAt(at.x, at.y, "pinch");
      return;
    }
    if (result && result.snapped && Number.isFinite(result.nx) && Number.isFinite(result.ny)) {
      this.learnAt(result.nx, result.ny, "pinch");
    }
  }

  key(name, label) {
    if (this.paused || this.trainer.active() || !this.bridge().key) return;
    this.bridge().key(name);
    this.say(label, 900);
  }

  closedScore(blink, ear) {
    if (blink != null && !Number.isNaN(blink)) return blink;
    if (ear == null || Number.isNaN(ear)) return null;
    return Math.max(0, Math.min(1, (0.24 - ear) / 0.12));
  }

  distLabel(cm) {
    return cm != null && Number.isFinite(cm) ? `${Math.round(cm)} cm` : "— cm";
  }

  mapGaze(point) {
    const pred = this.predict(point.features);
    if (pred) return { x: Math.min(1.05, Math.max(-0.05, pred.x)), y: Math.min(1.05, Math.max(-0.05, pred.y)) };
    return { x: point.x, y: point.y };
  }

  // Fixation stabilizer: the anchor (cursor / click point) jumps on a saccade,
  // nudges to the fixation mean when the gaze settles, and ignores jitter.
  // The jump threshold follows the measured accuracy: a noisy model needs a wider dead zone.
  stabilize(now) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const g = { t: now, x: this.smoothX, y: this.smoothY };
    this.fixation.push(g);
    this.fixation = this.fixation.filter((p) => now - p.t < 260);
    const px = (a, b) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);
    let jump = this.accuracy ? Math.max(110, Math.min(220, this.accuracy.px * 1.4)) : 150;
    // Fingers closing toward a pinch: you are aiming, so small eye jitter must not move the pointer.
    if (this.aiming) jump *= 1.5;
    if (px(g, this.anchor) > jump) {
      this.anchor = { x: g.x, y: g.y };
      this.fixation = [g];
      return true;
    }
    if (this.fixation.length < 4) return false;
    const mean = {
      x: this.fixation.reduce((s, p) => s + p.x, 0) / this.fixation.length,
      y: this.fixation.reduce((s, p) => s + p.y, 0) / this.fixation.length,
    };
    const spread = Math.max(...this.fixation.map((p) => px(p, mean)));
    if (spread < jump / 3 && px(mean, this.anchor) > 18) {
      this.anchor = mean;
      return true;
    }
    return false;
  }

  // Gestures, one hand:
  //   quick pinch thumb + index   → click (twice quickly = double click)
  //   quick pinch thumb + middle  → right click
  //   quick pinch thumb + ring    → previous app (⌘Tab)            [More gestures]
  //   quick pinch thumb + pinky   → Spotlight (⌘Space)             [More gestures]
  //   hold ring pinch (0.55 s)     → macOS dictation; hold pinky → Desk dictation (Live)
  //   (every finger's tap / hold action can be changed: Options → actions, see FINGER_ACTIONS)
  // Fingers mode: the lead hand points (open hand = air trackpad), either hand pinches.
  //   hold / move index pinch     → scroll: grab the page, or a joystick (Scroll style)
  //   hold / move middle pinch    → drag: press, move the hand, release to drop
  //   open hand, fast swipe       → ← → back / forward, ↑ Mission Control, ↓ app windows [More gestures]
  // The click lands where the pointer was when the pinch closed, not where the hand drifted to.
  handGesture(hands, now) {
    const g = this.gesture;
    if (!this.options.hands || this.paused) {
      this.endGesture(now);
      return;
    }
    if (g.state === "idle") {
      if (hands.pinch && hands.palm) {
        this.fling = null;
        // Aim where the pointer was when the fingers started closing: the closing hand and the
        // eyes (which glance at the hand) both drag the pointer off the target in those 100–300 ms.
        const aimAt = hands.openAt && now - hands.openAt < 700 ? hands.openAt : now - 150;
        const aim = this.anchorAt(aimAt);
        this.anchor = { ...aim };
        this.wantMove = true;
        this.gesture = {
          anchor: { ...aim },
          at: now,
          finger: hands.pinch,
          nudged: now - this.nudgedAt < 2000,
          palm0: hands.point || hands.palm,
          state: "down",
          t0: now,
        };
      }
      return;
    }
    if (!hands.pinch) {
      const held = now - g.t0;
      let result = "none";
      if (g.state === "down" && held > GazeCursor.CANCEL_MS) {
        // Held still for a long time: changed your mind. Nothing happens.
        result = "cancel";
      } else if (g.state === "down") {
        result = "tap";
        this.tap(g);
      } else if (g.state === "scroll" && this.options.scroll === "grab" && g.vel) {
        this.fling = { ...g.vel, at: now };
      }
      if (result === "none") result = g.state;
      console.log(`pinch ${g.finger} ${result} ${Math.round(held)}ms min=${(this.hands && this.hands.minRatio || 0).toFixed(2)} handfps=${this.hands ? Math.round(1000 / this.hands.frameMs) : 0}`);
      this.endGesture(now);
      return;
    }
    const palm = hands.point || hands.palm || g.palm0;
    const dx = palm.x - g.palm0.x;
    const dy = palm.y - g.palm0.y;
    // Ring / pinky held still: start dictation at once, while the fingers are still together.
    // Ring = macOS dictation, pinky = Desk's own (Live transcript). Tapped quickly they stay
    // ⌘Tab / Spotlight. Pinch and hold again to stop.
    const holdAction = this.fingerAction(g.finger, "hold");
    if (holdAction && g.state === "down" && now - g.t0 > GazeCursor.HOLD_MS && Math.hypot(dx, dy) <= GazeCursor.TAP_MOVE) {
      g.state = "held";
      this.act(holdAction, g);
      return;
    }
    if (g.state === "held") return;
    const holdable = g.finger === "index" || g.finger === "middle";
    // Only moving the pinched hand starts a scroll / drag. A pinch held still is a click however
    // long it takes to let go (time-based scrolling ate every slow click).
    const scrollOn = this.options.scroll !== "off";
    if (holdable && scrollOn && g.state === "down" && Math.hypot(dx, dy) > GazeCursor.TAP_MOVE) {
      if (g.finger === "index") {
        g.state = "scroll";
        g.palm0 = palm; // joystick centre = where the hand is once scrolling starts
        g.prev = palm;
        if (this.hands) this.hands.holding = true;
        // macOS scrolls whatever is under the real cursor: park it on the dot first.
        if (this.bridge().move) this.bridge().move({ ...g.anchor, force: true });
        if (this.options.scroll !== "grab") this.joy.classList.add("show");
        else this.say("Scroll  ·  move your hand, the page follows", 1100);
      } else {
        g.state = "drag";
        this.anchor = { ...g.anchor };
        this.view = { ...g.anchor };
        this.lastSent = { ...g.anchor };
        if (this.hands) this.hands.holding = true;
        if (this.bridge().drag) this.bridge().drag("down", this.anchor);
        this.say("Drag  ·  open your fingers to drop", 1100);
      }
    }
    const dt = Math.min(0.1, Math.max(0.001, (now - g.at) / 1000));
    g.at = now;
    g.palm = palm;
    if (g.state === "scroll") {
      if (this.options.scroll === "grab") this.grabScroll(palm, g, dt);
      else this.scrollBy(palm, g, dt);
    }
    if (g.state === "drag") {
      const clamp = (v) => Math.min(1, Math.max(0, v));
      const next = { x: clamp(g.anchor.x + dx * 2.4), y: clamp(g.anchor.y + dy * 3.2) };
      this.anchor = next;
    }
  }

  fingerAction(finger, kind) {
    const own = (this.options.actions || {})[finger] || {};
    const base = FINGER_ACTIONS[finger] || {};
    return own[kind] != null ? own[kind] : base[kind] || "";
  }

  tap(g) {
    return this.act(this.fingerAction(g.finger, "tap"), g);
  }

  act(name, g) {
    if (!name || name === "none") return null;
    if (name === "left" || name === "right") {
      const at = { ...g.anchor };
      return this.click(name, at).then((result) => {
        if (name === "left") this.learnPinch(at, g.nudged, result);
      });
    }
    return this.key(name, ACTION_LABELS[name] || name);
  }

  // Grab scroll: the page moves with the hand, like dragging it with a finger on a touchscreen.
  // A faster hand moves it further (mild acceleration); letting go mid-motion keeps it coasting.
  grabScroll(palm, g, dt) {
    const mx = palm.x - g.prev.x;
    const my = palm.y - g.prev.y;
    g.prev = palm;
    if (!g.axis && Math.hypot(palm.x - g.palm0.x, palm.y - g.palm0.y) > 0.025) {
      g.axis = Math.abs(palm.x - g.palm0.x) > Math.abs(palm.y - g.palm0.y) * 1.6 ? "x" : "y";
    }
    if (!g.axis) return;
    const d = g.axis === "x" ? mx : my;
    const speed = Math.abs(d) / dt; // frame widths per second
    const gain = GazeCursor.GRAB_GAIN * (1 + Math.min(2, speed * 0.8));
    const px = d * gain;
    // Hand up → content up (scrolls down the page); hand right → content right.
    if (g.axis === "x") g.carryX = (g.carryX || 0) + px;
    else g.carryY = (g.carryY || 0) + px;
    const v = px / dt;
    g.vel = { vx: g.axis === "x" ? v : 0, vy: g.axis === "y" ? v : 0 };
    this.flushScroll(g);
  }

  flushScroll(g) {
    const sy = Math.trunc(g.carryY || 0);
    const sx = Math.trunc(g.carryX || 0);
    if (sy || sx) g.scrolled = true;
    if ((sy || sx) && this.bridge().scroll) {
      this.bridge().scroll(sy, sx);
      g.carryY = (g.carryY || 0) - sy;
      g.carryX = (g.carryX || 0) - sx;
    }
  }

  // Momentum after a grab scroll, run from the display loop.
  coast(dt) {
    const f = this.fling;
    if (!f) return;
    const decay = Math.exp(-dt / 0.3);
    f.vx *= decay;
    f.vy *= decay;
    if (Math.hypot(f.vx, f.vy) < 60) {
      this.fling = null;
      return;
    }
    f.carryX = (f.carryX || 0) + f.vx * dt;
    f.carryY = (f.carryY || 0) + f.vy * dt;
    this.flushScroll(f);
  }

  // Swipe: an open hand moving fast and far along one axis within ~0.3 s.
  // The pointer nudge that the motion caused is undone, so the pointer stays put.
  swipe(hands, now) {
    if (!this.options.more || !this.options.hands || this.paused || this.gesture.state !== "idle") {
      this.palmHist = [];
      return;
    }
    if (!hands.present || !hands.palm || !hands.open || now < this.swipeUntil) {
      this.palmHist = [];
      return;
    }
    this.palmHist.push({ anchor: { ...this.anchor }, t: now, x: hands.palm.x, y: hands.palm.y });
    while (this.palmHist.length && now - this.palmHist[0].t > 320) this.palmHist.shift();
    if (this.palmHist.length < 3) return;
    const a = this.palmHist[0];
    const dx = hands.palm.x - a.x;
    const dy = hands.palm.y - a.y;
    let name = "";
    if (Math.abs(dx) > GazeCursor.SWIPE && Math.abs(dx) > Math.abs(dy) * 2.2) name = dx > 0 ? "back" : "forward";
    else if (Math.abs(dy) > GazeCursor.SWIPE && Math.abs(dy) > Math.abs(dx) * 2.2) name = dy < 0 ? "mission" : "windows";
    if (!name) return;
    this.anchor = { ...a.anchor };
    this.fixation = [];
    this.handUntil = now + 600;
    this.swipeUntil = now + 900;
    this.palmHist = [];
    const label = { back: "Back", forward: "Forward", mission: "Mission Control", windows: "App windows" }[name];
    this.key(name, label);
  }

  // Joystick scroll: dead zone, then speed grows with the distance from where the pinch began.
  // Locks to the dominant axis so a vertical scroll doesn't wander sideways.
  scrollBy(palm, g, dt) {
    const dead = 0.02;
    const speed = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - dead) ** 1.15 * 9000;
    let vx = palm.x - g.palm0.x;
    let vy = palm.y - g.palm0.y;
    // Axis lock, decided once the hand clearly leaves the dead zone, so it doesn't flip mid-scroll.
    if (!g.axis && Math.hypot(vx, vy) > dead * 1.5) g.axis = Math.abs(vx) > Math.abs(vy) * 1.6 ? "x" : "y";
    if (g.axis === "x") vy = 0;
    else vx = 0;
    g.carryY = (g.carryY || 0) - speed(vy) * dt;
    g.carryX = (g.carryX || 0) - speed(vx) * dt;
    this.flushScroll(g);
  }

  endGesture(now) {
    const g = this.gesture;
    if (this.hands) this.hands.holding = false;
    if (this.joy) this.joy.classList.remove("show", "live");
    if (g.state === "drag" && this.bridge().drag) {
      this.bridge().drag("up");
      this.handUntil = now + 800; // let the dropped item settle before the eyes take over again
    }
    this.gesture = { state: "idle" };
    this.lastPalm = null;
  }

  // Air trackpad: moving the open hand nudges the pointer from where the eyes put it.
  // Faster hand = bigger jump. Holds still as the fingers close into a pinch.
  handNudge(hands, now) {
    if (!hands.present) this.handSince = 0;
    else if (!this.handSince) this.handSince = now;
    const settled = this.handSince && now - this.handSince > 250;
    // The pointing hand moves the pointer; it stops as its own fingers close into a pinch. With two
    // hands up, the other hand pinching freezes it too (gesture not idle), so the click lands put.
    const finger = this.options.aim === "finger";
    const point = finger ? hands.pointTip || hands.tip : hands.point || hands.palm;
    const open = hands.point ? hands.pointOpen : hands.ratio;
    if (!this.options.hands || !point || !settled || this.gesture.state !== "idle" || open < HandTips.ON * 1.3) {
      this.lastPalm = null;
      return false;
    }
    const palm = { x: this.palmX.filter(point.x, now), y: this.palmY.filter(point.y, now) };
    const last = this.lastPalm;
    this.lastPalm = palm;
    if (!last) return false;
    const dx = palm.x - last.x;
    const dy = palm.y - last.y;
    const speed = Math.hypot(dx, dy);
    if (speed < 0.0012) return false;
    const gain = (this.options.pointer === "hand" ? 2.6 : 1.8) + speed * 140;
    const clamp = (v) => Math.min(1, Math.max(0, v));
    this.anchor = { x: clamp(this.anchor.x + dx * gain), y: clamp(this.anchor.y + dy * gain * 1.4) };
    this.handUntil = now + 1200;
    this.nudgedAt = now;
    this.fixation = [];
    this.resetDwell();
    return true;
  }

  // Dwell click (opt-in): rest your eyes on one spot, a ring fills, then it clicks.
  // It re-arms only after the gaze has left that spot, so it never clicks twice in place.
  dwell(now) {
    const off = !this.options.dwell || !this.model.ready() || this.paused || this.handPresent || this.gesture.state !== "idle";
    if (off) {
      this.resetDwell();
      return;
    }
    const W = window.innerWidth;
    const H = window.innerHeight;
    const far = (a, b) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);
    const d = this.dwellState;
    if (!d || far(d.at, this.anchor) > 40) {
      if (this.dwellDone && far(this.dwellDone, this.anchor) < 70) {
        this.ring(null);
        this.dwellState = null;
        return;
      }
      this.dwellDone = null;
      this.dwellState = { at: { ...this.anchor }, t0: now };
      this.ring(null);
      return;
    }
    const p = (now - d.t0 - GazeCursor.DWELL_DELAY) / GazeCursor.DWELL_MS;
    if (p >= 1) {
      this.click("left", d.at);
      this.dwellDone = { ...d.at };
      this.dwellState = null;
      this.ring(null);
      return;
    }
    this.ring(p > 0 ? p : null);
  }

  resetDwell() {
    this.dwellState = null;
    this.ring(null);
  }

  ring(p) {
    this.dot.classList.toggle("dwell", p != null);
    if (p != null) this.dot.style.setProperty("--p", p.toFixed(3));
  }

  // The ring fills as the fingers close, so you can see how close you are to a click.
  pinchRing(p) {
    const on = p != null && p > 0.05;
    this.dot.classList.toggle("pinching", on);
    if (on) this.dot.style.setProperty("--p", p.toFixed(3));
  }

  setDot(state) {
    if (state === this.dotState) return;
    ["armed", "pressed", "drag", "scroll", "lost"].forEach((name) => this.dot.classList.toggle(name, name === state));
    this.dotState = state;
  }

  placeDot() {
    // Drawing happens in render(); kept so callers can ask for an immediate update.
    this.drawDot();
  }

  drawDot() {
    this.dot.style.transform = `translate3d(${this.view.x * window.innerWidth}px, ${this.view.y * window.innerHeight}px, 0)`;
  }

  // Runs every display frame (60/120 Hz), independent of the camera. The pointer glides toward the
  // target with an exponential ease: eye jumps become ~120 ms glides, the hand gets a tighter 35 ms.
  // The real cursor is sent the same glided position, so it moves smoothly too.
  render() {
    let last = performance.now();
    const frame = (now) => {
      window.requestAnimationFrame(frame);
      const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
      last = now;
      const g = this.gesture.state;
      const handLed = g === "drag" || this.handUntil > now;
      const tau = handLed ? 0.035 : 0.06;
      const k = 1 - Math.exp(-dt / tau);
      const dx = this.anchor.x - this.view.x;
      const dy = this.anchor.y - this.view.y;
      const W = window.innerWidth;
      const H = window.innerHeight;
      if (Math.hypot(dx * W, dy * H) < 0.4) this.view = { ...this.anchor };
      else this.view = { x: this.view.x + dx * k, y: this.view.y + dy * k };
      this.drawDot();
      if (g === "scroll") this.drawJoy();
      const sent = this.lastSent;
      const moved = !sent || Math.hypot((sent.x - this.view.x) * W, (sent.y - this.view.y) * H) >= 1;
      if (!moved) return;
      if (g === "drag") {
        if (this.bridge().drag) this.bridge().drag("move", this.view);
        this.lastSent = { ...this.view };
      } else if (this.wantMove && this.cursorOn && !this.paused && this.bridge().move) {
        this.bridge().move(this.view);
        this.lastSent = { ...this.view };
        if (this.view.x === this.anchor.x && this.view.y === this.anchor.y) this.wantMove = false;
      }
    };
    window.requestAnimationFrame(frame);
  }

  // Scroll joystick: a small track next to the pointer, the knob shows how far and which way the hand is.
  drawJoy() {
    const g = this.gesture;
    if (!this.joy || !g.palm) return;
    const vx = g.palm.x - g.palm0.x;
    const vy = g.palm.y - g.palm0.y;
    const r = 0.12; // hand travel for a full knob throw
    const nx = Math.max(-1, Math.min(1, vx / r));
    const ny = Math.max(-1, Math.min(1, vy / r));
    const horiz = g.axis === "x";
    this.joy.classList.toggle("horiz", horiz);
    this.joy.style.transform = `translate3d(${this.view.x * window.innerWidth + 34}px, ${this.view.y * window.innerHeight}px, 0)`;
    this.joyKnob.style.transform = horiz ? `translateX(${nx * 22}px)` : `translateY(${ny * 22}px)`;
    this.joy.classList.toggle("live", Math.abs(horiz ? vx : vy) > 0.02);
  }

  placeTip(el, tip) {
    if (!el) return;
    if (!tip || !this.options.hands) {
      el.style.opacity = "0";
      return;
    }
    el.style.opacity = "1";
    el.style.transform = `translate3d(${tip.x * window.innerWidth}px, ${tip.y * window.innerHeight}px, 0)`;
  }

  status(ms, point) {
    const bits = [this.distLabel(point && point.distanceCm), `${Math.round(this.fps)} fps`];
    bits.push(this.model.ready() ? `${this.model.n} samples` : "not trained · ⌃⌥T");
    if (this.accuracy) bits.push(`±${this.accuracy.px} px`);
    if (this.clicksLearned) bits.push(`+${this.clicksLearned} clicks`);
    if (this.light && this.light.gain >= 1.12) bits.push(`low light ×${this.light.gain.toFixed(1)}`);
    if (this.paused) bits.push("paused");
    return bits.join("  ·  ");
  }

  async tick() {
    const loop = async () => {
      window.requestAnimationFrame(loop);
      const now0 = performance.now();
      if (this.flashUntil && now0 > this.flashUntil) {
        this.flashUntil = 0;
        this.toast.classList.remove("show");
      }
      const faceOn = Boolean(this.engine) && !this.fingersOnly();
      if (this.video.readyState < 2 || this.busy || (!faceOn && !this.hands)) return;
      this.busy = true;
      try {
        const t0 = performance.now();
        // One enhanced frame shared by both models (the video itself when the room is bright).
        const input = this.light && this.video.currentTime !== this.lastInputTime ? this.light.image(t0) : null;
        if (input) {
          this.lastInputTime = this.video.currentTime;
          if (this.engine) this.engine.input = input;
          if (this.hands) this.hands.input = input;
        }
        const point = faceOn ? await this.engine.sample() : null;
        const t1 = performance.now();
        const hands = this.hands ? this.hands.sample() : null;
        const ms = Math.round(performance.now() - t0);
        const now = performance.now();
        if (point || (!faceOn && hands)) {
          this.perf.frames += 1;
          this.perf.face += t1 - t0;
          this.perf.hand += hands && this.hands ? this.hands.ms : 0;
          if (this.lastFrameAt) this.fps = this.fps * 0.9 + (1000 / Math.max(1, now - this.lastFrameAt)) * 0.1;
          this.lastFrameAt = now;
        }
        document.body.classList.toggle("paused", this.paused);
        if (hands) {
          this.handPresent = hands.present;
          this.placeTip(this.tipL, hands.left);
          this.placeTip(this.tipR, hands.right);
          if (!this.trainer.active()) {
            this.handGesture(hands, now);
            const g = this.gesture.state;
            const armed = this.options.hands && hands.present && hands.ratio < HandTips.ARM;
            this.setDot(g === "drag" ? "drag" : g === "scroll" ? "scroll" : g === "down" ? "pressed" : armed ? "armed" : "");
            this.aiming = armed && g === "idle" && (hands.close || 0) >= 0.4;
            this.pinchRing(this.aiming && !this.options.dwell ? hands.close || 0 : null);
            if (this.handNudge(hands, now)) this.wantMove = true;
          }
        }
        if (!faceOn) {
          // Fingers only: no gaze, no winks, no dwell. The pointer is wherever the hand put it.
          if (hands) {
            this.diag.frames += 1;
            this.dot.style.opacity = this.paused ? "0.3" : "";
            this.hud.textContent = `Fingers  ·  ${this.handPresent ? "hand" : "no hand"}  ·  ${Math.round(this.fps)} fps`;
            this.emit({ face: false, fingers: true, fps: Math.round(this.fps), ms, x: this.anchor.x, y: this.anchor.y });
          }
          return;
        }
        if (!point) {
          this.diag.nulls += 1;
          return;
        }
        this.diag.frames += 1;
        if (point.face) this.diag.faces += 1;
        if (this.trainer.active()) {
          this.trainer.push(point);
          if (this.ghostForced && point.face && point.features) {
            const g = this.mapGaze(point);
            this.drawGhost({ x: this.euroX.filter(g.x, now), y: this.euroY.filter(g.y, now) });
          }
          return;
        }
        document.body.classList.toggle("noface", !point.face);
        if (!point.face) {
          if (!this.dotState) this.setDot("lost");
          this.hud.textContent = `No face  ·  ${ms} ms`;
          this.resetDwell();
          this.emit({ distanceCm: point.distanceCm, face: false, ms, x: this.anchor.x, y: this.anchor.y });
          return;
        }
        if (this.dotState === "lost") this.setDot("");
        const leftC = this.closedScore(point.blinkLeft, point.earLeft);
        const rightC = this.closedScore(point.blinkRight, point.earRight);
        const both = leftC != null && rightC != null ? (leftC + rightC) / 2 : null;
        if (this.options.wink) {
          if (this.winkL.push(leftC, rightC)) this.click("left");
          else if (this.winkR.push(rightC, leftC)) this.click("right");
        }
        // Eyes closed or blinking: hold the pointer where it was.
        if (both != null && both > 0.45) return;
        this.recent.push({ f: point.features, t: now });
        while (this.recent.length && now - this.recent[0].t > 600) this.recent.shift();
        const mapped = this.mapGaze(point);
        this.smoothX = this.euroX.filter(mapped.x, now);
        this.smoothY = this.euroY.filter(mapped.y, now);
        this.drawGhost({ x: this.smoothX, y: this.smoothY });
        const holding = this.gesture.state !== "idle";
        // Hand just steered the pointer: gaze waits so it doesn't yank it back.
        const eyesMove = this.options.pointer !== "hand";
        const moved = eyesMove && !holding && now > this.handUntil && this.stabilize(now);
        if (moved && this.model.ready()) this.wantMove = true;
        this.dwell(now);
        this.dot.style.opacity = this.paused ? "0.3" : "";
        this.hud.textContent = this.status(ms, point);
        this.emit({ distanceCm: point.distanceCm, face: true, fps: Math.round(this.fps), ms, x: this.anchor.x, y: this.anchor.y });
      } catch (error) {
        this.hud.textContent = String(error && error.message ? error.message : error);
        console.error(`tick ${this.hud.textContent}`);
      } finally {
        this.rememberAnchor(performance.now());
        this.busy = false;
      }
    };
    window.requestAnimationFrame(loop);
  }
}

GazeCursor.TAP_MS = 500;
GazeCursor.TAP_MOVE = 0.06; // hand travel (frame widths) that turns a pinch into a scroll / drag
GazeCursor.HOLD_MS = 550; // ring / pinky pinch held this long = dictation instead of ⌘Tab / Spotlight
GazeCursor.CANCEL_MS = 2500; // a still pinch held longer than this does nothing
GazeCursor.GRAB_GAIN = 2600; // grab scroll: scroll pixels per frame width of hand travel (before acceleration)
GazeCursor.SWIPE = 0.17; // open-hand travel (frame widths) within ~0.3 s that counts as a swipe
GazeCursor.BIAS_FADE_MS = 180000; // the click-driven drift correction fades over ~3 min
GazeCursor.DWELL_DELAY = 300;
GazeCursor.DWELL_MS = 700;

new GazeCursor().boot();
