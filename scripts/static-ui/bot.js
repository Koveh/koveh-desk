import { BotEngine, DEMI_VIEWBOX as VB, NOTIF_BLUE, POSES, RAYON as R, STATE_BY_ID, defaultCycle } from "./bot-engine.js";

// Animated Desk avatar: the bloub engine (github.com/Dkrillex/grok-icon, MIT) drawn as SVG.
// A plain-JS port of the repo's BloubBot.vue template. The engine is a pure function of
// time; this file owns the clock. One requestAnimationFrame loop drives every live avatar,
// and avatars that are not in the page are skipped, so off-screen ones cost nothing.
let seq = 0;
const live = new Set();
// Only avatars on screen are drawn (a long chat has one per answer).
const seen = new IntersectionObserver((entries) => {
  for (const entry of entries) entry.target.__bot && (entry.target.__bot.visible = entry.isIntersecting);
});
const LOOK_YAW = 32; // degrees the head turns at the screen edge
const LOOK_PITCH = 24;
const REST_AFTER = 2.5; // seconds without mouse movement before going back to the montage
// Smooth while Desk is the front window, gentle behind other windows: a background animation
// does not need 24 frames a second, and the Mac has other apps to run.
const FPS_FRONT = 24;
const FPS_BACK = 8;
let fps = document.hasFocus() ? FPS_FRONT : FPS_BACK;
window.addEventListener("focus", () => (fps = FPS_FRONT));
window.addEventListener("blur", () => (fps = FPS_BACK));
let raf = 0;
let last = 0;
let steadyCount = 0;

function loop(ms) {
  raf = live.size ? requestAnimationFrame(loop) : 0;
  // The Dock icon is an offscreen window, so the document stays hidden and unfocused.
  // A steady bot still has to move, at the same rate the Dock captures frames.
  if (document.hidden && !steadyCount) return;
  const cap = steadyCount ? 12 : fps;
  if (last && ms - last < 1000 / cap - 2) return;
  // Bounded delta: a hidden window resumes without jumping ahead.
  const dt = last ? Math.min((ms - last) / 1000, 0.1) : 0;
  last = ms;
  for (const bot of live) bot.tick(dt);
}

const NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

// Write an attribute only when it changed: most frames move a few numbers, not the structure.
function set(node, name, value) {
  const v = String(value);
  if (node.__attrs === undefined) node.__attrs = {};
  if (node.__attrs[name] === v) return;
  node.__attrs[name] = v;
  node.setAttribute(name, v);
}

export class Bot {
  /**
   * size: px. ink: body colour. paper: what shows through the eyes (any CSS colour, so CSS
   * variables work). state: engine state id. cycle: play the full montage from the repo.
   * frozen: draw one still frame. follow: turn to look at the mouse cursor (see lookAt).
   */
  constructor({ size = 32, ink = "#0a0a0c", paper = "transparent", state = "idle", cycle = true, blocks = null, frozen = false, follow = true, steady = false } = {}) {
    seq += 1;
    this.uid = `bot${seq}`;
    this.ink = ink;
    this.paper = paper;
    this.clock = 0;
    this.base = state;
    this.follow = follow;
    this.steady = steady;
    if (steady) steadyCount += 1;
    this.hold = null; // a state Desk asked for (thinking, wink…); pauses the montage
    this.watching = false; // looking at the cursor; pauses the montage
    this.lookedAt = -10;
    this.visible = true;
    this.engine = new BotEngine(R, state);
    // Start the montage at a random block so several avatars on screen aren't in lockstep.
    // A caller can pass its own blocks (the Dock icon does: only the resting face and a wink).
    this.blocks = blocks || (cycle ? defaultCycle().blocks : null);
    this.block = this.blocks && !blocks && seq > 1 ? Math.floor(Math.random() * this.blocks.length) : 0;
    this.nextAt = this.blocks ? this.blocks[this.block].duration : Infinity;
    if (this.blocks) this.engine.setState(this.blocks[this.block].state, 0);
    this.el = document.createElement("span");
    this.el.className = "bot";
    this.el.style.width = `${size}px`;
    this.el.style.height = `${size}px`;
    this.draw(this.engine.sample(frozen ? POSES[state] || 1 : 0));
    this.el.__bot = this;
    seen.observe(this.el);
    if (!frozen) {
      live.add(this);
      if (!raf) raf = requestAnimationFrame(loop);
    }
  }

  /** Hold an animation Desk wants to show (thinking, wink, alert…) until release(). */
  setState(id) {
    this.hold = id;
    if (this.engine.state !== id) this.engine.setState(id, this.clock);
  }

  /** Back to the montage (or the base state for avatars that don't cycle). */
  release() {
    this.hold = null;
    this.resume();
  }

  /** Play a one-shot state, then release. */
  pulse(id, seconds) {
    this.setState(id);
    clearTimeout(this.pulseTimer);
    this.pulseTimer = setTimeout(() => this.release(), seconds * 1000);
  }

  resume() {
    if (this.hold || this.watching) return;
    if (!this.blocks) {
      this.engine.setState(this.base, this.clock);
      return;
    }
    const b = this.blocks[this.block];
    this.engine.setState(b.state, this.clock);
    this.nextAt = this.clock + b.duration;
  }

  /**
   * The mouse is at (x, y) in screen points. Turn to it: only resting faces can follow a
   * look (elsewhere the gaze *is* the animation), so the montage pauses on `idle` meanwhile.
   */
  lookAt(x, y) {
    if (!this.follow || this.hold || !this.el.isConnected || !this.visible) return;
    const box = this.el.getBoundingClientRect();
    if (!box.width) return;
    const cx = window.screenX + box.left + box.width / 2;
    const cy = window.screenY + box.top + box.height / 2;
    const nx = Math.max(-1, Math.min(1, (x - cx) / (window.screen.width / 2)));
    const ny = Math.max(-1, Math.min(1, (y - cy) / (window.screen.height / 2)));
    if (!this.watching) {
      this.watching = true;
      if (!STATE_BY_ID.get(this.engine.state)?.baseFace) this.engine.setState("idle", this.clock);
    }
    this.engine.setLook({ yaw: nx * LOOK_YAW, pitch: 4 - ny * LOOK_PITCH, mix: 1, spin: 0, wander: 0 }, this.clock);
    this.lookedAt = this.clock;
  }

  destroy() {
    if (this.steady) steadyCount -= 1;
    live.delete(this);
    seen.unobserve(this.el);
  }

  tick(dt) {
    this.clock += dt;
    if (this.watching && this.clock - this.lookedAt > REST_AFTER) {
      this.watching = false;
      this.engine.setLook(null, this.clock, 0.8);
      setTimeout(() => this.resume(), 800);
    }
    if (this.blocks && !this.hold && !this.watching && this.clock >= this.nextAt) {
      this.block = (this.block + 1) % this.blocks.length;
      const b = this.blocks[this.block];
      this.engine.setState(b.state, this.clock);
      this.nextAt = this.clock + b.duration;
    }
    // A steady bot is the Dock icon: nothing is on screen, but it still has to draw.
    if (!this.el.isConnected || (!this.visible && !this.steady)) return;
    this.draw(this.engine.sample(this.clock));
  }

  dot(d) {
    // The repo fades burst particles into the paper colour by depth; opacity does the same here.
    const opacity = d.opacity * (d.depth === undefined ? 1 : d.depth);
    const fill = d.color || this.ink; // via style, so CSS variables work as ink
    return d.d
      ? `<path d="${d.d}" style="fill:${fill}" opacity="${opacity}" transform="translate(${d.x} ${d.y}) rotate(${d.rot || 0}) scale(${R})"/>`
      : `<circle cx="${d.x}" cy="${d.y}" r="${d.r}" style="fill:${fill}" opacity="${opacity}"/>`;
  }

  // The SVG skeleton of BloubBot.vue, built once; draw() then only updates attributes.
  build() {
    const box = { x: -VB, y: -VB, width: VB * 2, height: VB * 2 };
    const svg = svgEl("svg", { viewBox: `${-VB} ${-VB} ${VB * 2} ${VB * 2}`, "aria-hidden": "true" });
    const defs = svgEl("defs", {}, svg);
    const mask = svgEl("mask", { id: `${this.uid}-mask`, maskUnits: "userSpaceOnUse", ...box }, defs);
    this.nMaskBody = svgEl("path", { fill: "#fff" }, mask);
    this.nEyes = svgEl("g", { fill: "#000" }, mask);
    this.nNotch = svgEl("circle", { fill: "#000", r: 0 }, mask);
    this.nGrads = svgEl("g", {}, defs);
    this.nArcsBack = svgEl("g", { fill: "none", "stroke-linecap": "round" }, svg);
    this.nDotsBehind = svgEl("g", {}, svg);
    this.nBody = svgEl("g", {}, svg);
    this.nPaper = svgEl("path", { style: `fill:${this.paper}` }, this.nBody);
    const inked = svgEl("g", { mask: `url(#${this.uid}-mask)` }, this.nBody);
    svgEl("rect", { ...box, style: `fill:${this.ink}` }, inked);
    this.nDotsFront = svgEl("g", {}, svg);
    this.nNotif = svgEl("circle", { fill: NOTIF_BLUE, r: 0 }, svg);
    this.nArcsFront = svgEl("g", { fill: "none", "stroke-linecap": "round" }, svg);
    this.el.replaceChildren(svg);
    this.eyeNodes = [];
  }

  draw(f) {
    if (!this.nBody) this.build();
    set(this.nMaskBody, "d", f.bodyPath);
    set(this.nPaper, "d", f.bodyPath);
    set(this.nBody, "opacity", f.bodyAlpha);
    while (this.eyeNodes.length < f.eyes.length) this.eyeNodes.push(svgEl("path", {}, this.nEyes));
    this.eyeNodes.forEach((node, i) => {
      const e = f.eyes[i];
      set(node, "opacity", e ? e.alpha : 0);
      if (!e) return;
      set(node, "d", e.d);
      set(node, "transform", e.matrix);
    });
    set(this.nNotch, "r", f.notch ? f.notch.r : 0);
    if (f.notch) {
      set(this.nNotch, "cx", f.notch.x);
      set(this.nNotch, "cy", f.notch.y);
    }
    set(this.nNotif, "r", f.notif ? f.notif.r : 0);
    if (f.notif) {
      set(this.nNotif, "cx", f.notif.x);
      set(this.nNotif, "cy", f.notif.y);
    }
    // Rings and particles exist in a few states only; rebuild those small groups when present.
    const dots = f.dots.map((d) => this.dot(d)).join("");
    const front = f.dotsBehind ? "" : dots;
    const behind = f.dotsBehind ? dots : "";
    if (this.lastFront !== front) this.nDotsFront.innerHTML = this.lastFront = front;
    if (this.lastBehind !== behind) this.nDotsBehind.innerHTML = this.lastBehind = behind;
    const grads = f.arcs
      .map(
        (a) =>
          `<linearGradient id="${this.uid}-${a.id}" gradientUnits="userSpaceOnUse" x1="${a.grad.x1}" y1="${a.grad.y1}" x2="${a.grad.x2}" y2="${a.grad.y2}">${a.grad.stops
            .map((c, i) => `<stop offset="${i / (a.grad.stops.length - 1)}" stop-color="${c}"/>`)
            .join("")}</linearGradient>`
      )
      .join("");
    const arcs = (side) =>
      f.arcs.map((a) => `<path d="${a[side]}" stroke="url(#${this.uid}-${a.id})" stroke-width="${a.width}" opacity="${a.opacity}"/>`).join("");
    if (this.lastGrads !== grads) this.nGrads.innerHTML = this.lastGrads = grads;
    const back = arcs("back");
    const fr = arcs("front");
    if (this.lastArcsBack !== back) this.nArcsBack.innerHTML = this.lastArcsBack = back;
    if (this.lastArcsFront !== fr) this.nArcsFront.innerHTML = this.lastArcsFront = fr;
  }
}

/** Mouse position from Desk's main process (screen points), so avatars watch it everywhere. */
export function lookAt(x, y) {
  for (const bot of live) bot.lookAt(x, y);
}

window.DeskBot = { Bot, lookAt };
window.dispatchEvent(new Event("deskbot-ready"));
