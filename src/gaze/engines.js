"use strict";

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-gaze-src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.dataset.gazeSrc = src;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(el);
  });
}

async function loadScriptAny(urls) {
  let last = new Error("no urls");
  for (const src of urls) {
    try {
      await loadScript(src);
      return src;
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

function localUrl(rel) {
  return new URL(rel, window.location.href).href;
}

function vendorRoot() {
  const cache = new URLSearchParams(window.location.search).get("cache");
  if (cache) return cache.endsWith("/") ? cache : `${cache}/`;
  return localUrl("./vendor/");
}

async function loadVision() {
  const root = vendorRoot();
  const vision = await import(`${root}tasks-vision/vision_bundle.mjs`);
  const files = await vision.FilesetResolver.forVisionTasks(`${root}tasks-vision/wasm`);
  return { files, vision };
}

function localModel(name) {
  return `${vendorRoot()}models/${name}`;
}

function blendScore(categories, name) {
  if (!categories || !categories.length) return null;
  const hit = categories.find((row) => row.categoryName === name);
  return hit ? hit.score : null;
}

class GazeMath {
  static clamp01(value) {
    return Math.min(1, Math.max(0, value));
  }

  static dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  static ears(px) {
    const left = GazeMath.dist(px[159], px[145]) / (GazeMath.dist(px[33], px[133]) || 1e-6);
    const right = GazeMath.dist(px[386], px[374]) / (GazeMath.dist(px[263], px[362]) || 1e-6);
    return { left, mean: (left + right) / 2, right };
  }

  // Iris position in the eye's own frame: origin between the corners, x along the
  // corner axis, y perpendicular to it, both in eye widths. Head roll cancels out.
  static irisInEye(iris, c1, c2) {
    const ox = (c1.x + c2.x) / 2;
    const oy = (c1.y + c2.y) / 2;
    const w = Math.hypot(c2.x - c1.x, c2.y - c1.y) || 1e-6;
    const ux = (c2.x - c1.x) / w;
    const uy = (c2.y - c1.y) / w;
    const dx = iris.x - ox;
    const dy = iris.y - oy;
    return { x: (dx * ux + dy * uy) / w, y: (dy * ux - dx * uy) / w };
  }

  static headPose(px) {
    const a = px[33];
    const b = px[263];
    const top = px[10];
    const chin = px[152];
    const r = { x: b.x - a.x, y: b.y - a.y, z: (b.z || 0) - (a.z || 0) };
    const d = { x: chin.x - top.x, y: chin.y - top.y, z: (chin.z || 0) - (top.z || 0) };
    const n = {
      x: r.y * d.z - r.z * d.y,
      y: r.z * d.x - r.x * d.z,
      z: r.x * d.y - r.y * d.x,
    };
    const len = Math.hypot(n.x, n.y, n.z) || 1;
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    return {
      pitch: Math.asin(clamp(n.y / len)),
      roll: Math.atan2(r.y, r.x),
      yaw: Math.asin(clamp(n.x / len)),
    };
  }

  static distanceCm(px, frameW) {
    const iod = GazeMath.dist(px[33], px[263]);
    if (!iod || !frameW) return null;
    const hfov = (62 * Math.PI) / 180;
    const focal = frameW / 2 / Math.tan(hfov / 2);
    return Math.max(22, Math.min(180, (6.3 * focal) / iod));
  }

  // Where the iris sits between the lids, 0 = touching the upper lid, 1 = the lower one.
  // Looking down lowers the upper lid with the iris, so this carries vertical gaze far better
  // than the iris-to-corner offset alone, which is tiny on a webcam.
  static lidRatio(iris, c1, c2, top, bottom) {
    const i = GazeMath.irisInEye(iris, c1, c2).y;
    const t = GazeMath.irisInEye(top, c1, c2).y;
    const b = GazeMath.irisInEye(bottom, c1, c2).y;
    const span = b - t;
    return Math.abs(span) > 1e-4 ? (i - t) / span : 0.5;
  }

  // px: 478 landmarks in pixel units ({x, y, z}). Returns the frame point the
  // overlay consumes: features for the regression plus blink inputs.
  static fromMesh(px, frameW, frameH) {
    if (!px || !px[473]) return { face: false };
    const left = GazeMath.irisInEye(px[468], px[33], px[133]);
    const right = GazeMath.irisInEye(px[473], px[362], px[263]);
    const pose = GazeMath.headPose(px);
    const ears = GazeMath.ears(px);
    const ex = (left.x + right.x) / 2;
    const ey = (left.y + right.y) / 2;
    const nose = px[1];
    // The first 9 are the original feature set (old samples have only these); the rest were added
    // later and the model uses them once enough new samples exist. See GazeModel.fit.
    const features = [
      ex,
      ey,
      pose.yaw,
      pose.pitch,
      pose.roll,
      nose.x / frameW,
      nose.y / frameH,
      GazeMath.dist(px[33], px[263]) / frameW,
      ears.mean,
      left.x,
      left.y,
      right.x,
      right.y,
      GazeMath.lidRatio(px[468], px[33], px[133], px[159], px[145]),
      GazeMath.lidRatio(px[473], px[362], px[263], px[386], px[374]),
    ];
    return {
      distanceCm: GazeMath.distanceCm(px, frameW),
      ear: ears.mean,
      earLeft: ears.left,
      earRight: ears.right,
      face: true,
      features,
      // Rough uncalibrated guess: mirrored eye + head direction.
      x: GazeMath.clamp01(0.5 - ex * 9 - pose.yaw * 1.6),
      y: GazeMath.clamp01(0.5 + ey * 14 + pose.pitch * 1.6),
    };
  }
}

// Ridge regression from frame features to normalized screen x/y.
// Features are z-scored, then expanded with pairwise products of the
// eye / head / position terms, so the fit can bend with head pose.
class GazeModel {
  constructor() {
    this.mean = null;
    this.std = null;
    this.wx = null;
    this.wy = null;
    this.lambda = 1;
    this.dim = GazeModel.LEGACY_DIM;
    this.cross = GazeModel.CROSS;
    this.n = 0;
    this.rmse = null;
  }

  static gauss(matrix) {
    const n = matrix.length;
    for (let i = 0; i < n; i += 1) {
      let pivot = i;
      for (let r = i + 1; r < n; r += 1) {
        if (Math.abs(matrix[r][i]) > Math.abs(matrix[pivot][i])) pivot = r;
      }
      const swap = matrix[i];
      matrix[i] = matrix[pivot];
      matrix[pivot] = swap;
      const diag = matrix[i][i] || 1e-12;
      for (let c = i; c <= n + 1; c += 1) matrix[i][c] /= diag;
      for (let r = 0; r < n; r += 1) {
        if (r === i) continue;
        const f = matrix[r][i];
        if (!f) continue;
        for (let c = i; c <= n + 1; c += 1) matrix[r][c] -= f * matrix[i][c];
      }
    }
    return {
      wx: matrix.map((row) => row[n]),
      wy: matrix.map((row) => row[n + 1]),
    };
  }

  static valid(f, dim) {
    if (!Array.isArray(f) || f.length < (dim || GazeModel.LEGACY_DIM)) return false;
    for (let i = 0; i < (dim || GazeModel.LEGACY_DIM); i += 1) if (!Number.isFinite(f[i])) return false;
    return true;
  }

  expand(f) {
    const z = [];
    for (let i = 0; i < this.dim; i += 1) z.push((f[i] - this.mean[i]) / this.std[i]);
    const out = [1, ...z];
    const S = this.cross;
    for (let a = 0; a < S.length; a += 1) {
      for (let b = a; b < S.length; b += 1) out.push(z[S[a]] * z[S[b]]);
    }
    return out;
  }

  solve(rows, lambda) {
    const k = rows[0].v.length;
    const aug = Array.from({ length: k }, () => Array(k + 2).fill(0));
    rows.forEach(({ v, x, y, w }) => {
      for (let a = 0; a < k; a += 1) {
        const va = v[a] * w;
        aug[a][k] += va * x;
        aug[a][k + 1] += va * y;
        for (let b = a; b < k; b += 1) aug[a][b] += va * v[b];
      }
    });
    for (let a = 0; a < k; a += 1) {
      for (let b = 0; b < a; b += 1) aug[a][b] = aug[b][a];
      if (a > 0) aug[a][a] += lambda;
    }
    return GazeModel.gauss(aug);
  }

  static dot(w, v) {
    let s = 0;
    for (let i = 0; i < v.length; i += 1) s += w[i] * v[i];
    return s;
  }

  static err(fit, rows) {
    let sum = 0;
    let wsum = 0;
    rows.forEach(({ v, x, y, w }) => {
      const dx = GazeModel.dot(fit.wx, v) - x;
      const dy = GazeModel.dot(fit.wy, v) - y;
      sum += w * (dx * dx + dy * dy);
      wsum += w;
    });
    return Math.sqrt(sum / (wsum || 1));
  }

  // samples: [{ f, x, y, w }]. Picks lambda on a holdout, drops the worst 5%, refits.
  // Uses the full feature set once FULL_MIN samples carry it, otherwise the original 9 features
  // on every sample, so training from before the feature upgrade is never thrown away.
  fit(samples) {
    const full = samples.filter((s) => GazeModel.valid(s.f, GazeModel.DIM));
    const dim = full.length >= GazeModel.FULL_MIN ? GazeModel.DIM : GazeModel.LEGACY_DIM;
    const good = dim === GazeModel.DIM ? full : samples.filter((s) => GazeModel.valid(s.f, dim));
    if (good.length < 30) return false;
    this.dim = dim;
    this.cross = dim === GazeModel.DIM ? GazeModel.CROSS_FULL : GazeModel.CROSS;
    this.mean = Array(dim).fill(0);
    this.std = Array(dim).fill(0);
    good.forEach((s) => {
      for (let i = 0; i < dim; i += 1) this.mean[i] += s.f[i] / good.length;
    });
    good.forEach((s) => {
      for (let i = 0; i < dim; i += 1) this.std[i] += (s.f[i] - this.mean[i]) ** 2 / good.length;
    });
    this.std = this.std.map((v) => Math.sqrt(v) || 1);
    let rows = good.map((s) => ({ v: this.expand(s.f), w: s.w || 1, x: s.x, y: s.y }));
    const train = rows.filter((_r, i) => i % 5 !== 0);
    const hold = rows.filter((_r, i) => i % 5 === 0);
    let best = { e: Infinity, lambda: 1 };
    [0.01, 0.1, 1, 10, 100, 1000].forEach((lambda) => {
      const e = GazeModel.err(this.solve(train, lambda * (train.length / 1000)), hold);
      if (e < best.e) best = { e, lambda };
    });
    this.lambda = best.lambda * (rows.length / 1000);
    let fit = this.solve(rows, this.lambda);
    const resid = rows.map((r) =>
      Math.hypot(GazeModel.dot(fit.wx, r.v) - r.x, GazeModel.dot(fit.wy, r.v) - r.y)
    );
    const cut = [...resid].sort((a, b) => a - b)[Math.floor(resid.length * 0.95)];
    rows = rows.filter((_r, i) => resid[i] <= cut);
    fit = this.solve(rows, this.lambda);
    this.wx = fit.wx;
    this.wy = fit.wy;
    this.n = rows.length;
    this.rmse = GazeModel.err(fit, rows);
    return true;
  }

  ready() {
    return Boolean(this.wx && this.wy);
  }

  predict(f) {
    if (!this.ready() || !GazeModel.valid(f, this.dim)) return null;
    const v = this.expand(f);
    return { x: GazeModel.dot(this.wx, v), y: GazeModel.dot(this.wy, v) };
  }
}

// Feature order from GazeMath.fromMesh:
// 0 ex, 1 ey, 2 yaw, 3 pitch, 4 roll, 5 noseX, 6 noseY, 7 scale, 8 ear,
// 9 leftX, 10 leftY, 11 rightX, 12 rightY, 13 lidLeft, 14 lidRight
GazeModel.LEGACY_DIM = 9;
GazeModel.DIM = 15;
GazeModel.FULL_MIN = 400;
GazeModel.CROSS = [0, 1, 2, 3, 5, 6, 8];
GazeModel.CROSS_FULL = [0, 1, 2, 3, 5, 6, 13, 14];

class OneEuro {
  constructor(minCutoff, beta) {
    this.beta = beta;
    this.dCutoff = 1;
    this.dx = 0;
    this.minCutoff = minCutoff;
    this.t = null;
    this.x = null;
  }

  filter(value, time) {
    if (this.x == null) {
      this.t = time;
      this.x = value;
      return value;
    }
    const dt = Math.max(0.001, (time - this.t) / 1000);
    this.t = time;
    const speed = (value - this.x) / dt;
    this.dx = this.smooth(speed, this.dx, dt, this.dCutoff);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x = this.smooth(value, this.x, dt, cutoff);
    return this.x;
  }

  reset() {
    this.t = null;
    this.x = null;
    this.dx = 0;
  }

  smooth(sample, prev, dt, cutoff) {
    const tau = 1 / (2 * Math.PI * cutoff);
    const a = 1 / (1 + tau / dt);
    return a * sample + (1 - a) * prev;
  }
}

// Low-light helper: measures how dark the camera picture is and, when it is dim, hands the models
// a brightened, slightly contrast-boosted copy (GPU canvas filter, ~1 ms). Landmark models lose the
// iris and the fingertips first in a dark frame; a lifted frame keeps them findable.
class LowLight {
  constructor(video) {
    this.video = video;
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d", { alpha: false, desynchronized: true });
    this.probe = document.createElement("canvas");
    this.probe.width = 32;
    this.probe.height = 18;
    this.pctx = this.probe.getContext("2d", { willReadFrequently: true });
    this.gain = 1;
    this.mean = 0.5;
    this.measuredAt = 0;
    this.on = true;
  }

  // Mean luminance 0…1 of a 32×18 thumbnail, every 400 ms.
  measure(now) {
    if (now - this.measuredAt < 400) return;
    this.measuredAt = now;
    this.pctx.drawImage(this.video, 0, 0, 32, 18);
    const d = this.pctx.getImageData(0, 0, 32, 18).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    this.mean = sum / (d.length / 4) / 255;
    // Aim for a mid-grey picture; never darken, at most ×2.6. Smoothed so it doesn't pump.
    const want = Math.max(1, Math.min(2.6, 0.42 / Math.max(0.05, this.mean)));
    this.gain = this.gain * 0.6 + want * 0.4;
  }

  // The image the models should read this frame.
  image(now) {
    try {
      return this.lift(now);
    } catch (error) {
      console.warn(`lowlight off: ${error.message}`);
      this.on = false; // never let the helper stop tracking
      return this.video;
    }
  }

  lift(now) {
    const v = this.video;
    if (!this.on || !v.videoWidth) return v;
    this.measure(now);
    if (this.gain < 1.12) return v;
    if (this.canvas.width !== v.videoWidth) {
      this.canvas.width = v.videoWidth;
      this.canvas.height = v.videoHeight;
    }
    this.ctx.filter = `brightness(${this.gain.toFixed(2)}) contrast(${(1 + (this.gain - 1) * 0.12).toFixed(2)})`;
    this.ctx.drawImage(v, 0, 0);
    return this.canvas;
  }
}

class MediaPipeEngine {
  constructor(video) {
    this.landmarker = null;
    this.lastVideoTime = -1;
    this.video = video;
  }

  sample() {
    if (this.video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = this.video.currentTime;
    const result = this.landmarker.detectForVideo(this.input || this.video, performance.now());
    const face = result.faceLandmarks && result.faceLandmarks[0];
    if (!face) return { face: false };
    const w = this.video.videoWidth || 640;
    const h = this.video.videoHeight || 480;
    const px = face.map((p) => ({ x: p.x * w, y: p.y * h, z: p.z * w }));
    const point = GazeMath.fromMesh(px, w, h);
    const cats =
      result.faceBlendshapes && result.faceBlendshapes[0] && result.faceBlendshapes[0].categories;
    point.blinkLeft = blendScore(cats, "eyeBlinkLeft");
    point.blinkRight = blendScore(cats, "eyeBlinkRight");
    return point;
  }

  async start() {
    const { files, vision } = await loadVision();
    const model = localModel("face_landmarker.task");
    const options = {
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
    };
    try {
      this.landmarker = await vision.FaceLandmarker.createFromOptions(files, {
        ...options,
        baseOptions: { modelAssetPath: model, delegate: "GPU" },
      });
    } catch (_error) {
      this.landmarker = await vision.FaceLandmarker.createFromOptions(files, {
        ...options,
        baseOptions: { modelAssetPath: model, delegate: "CPU" },
      });
    }
  }
}

// TF.js MediaPipe Face Mesh with refined iris. Everything loads from the local
// vendor cache (mp-cache in userData); the CDN is only a fallback.
class TfMeshEngine {
  constructor(video) {
    this.detector = null;
    this.lastVideoTime = -1;
    this.video = video;
  }

  async sample() {
    if (this.video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = this.video.currentTime;
    // TF.js sizes a <video> by its width/height attributes (0 by default), not videoWidth.
    if (this.video.width !== this.video.videoWidth) {
      this.video.width = this.video.videoWidth;
      this.video.height = this.video.videoHeight;
    }
    const faces = await this.detector.estimateFaces(this.input || this.video, { flipHorizontal: false });
    const face = faces && faces[0];
    if (!face || !face.keypoints || face.keypoints.length < 478) return { face: false };
    return GazeMath.fromMesh(
      face.keypoints,
      this.video.videoWidth || 640,
      this.video.videoHeight || 480
    );
  }

  async start() {
    const root = vendorRoot();
    await loadScriptAny([
      `${root}tfjs/tf.min.js`,
      "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js",
    ]);
    await loadScriptAny([
      `${root}tfjs/face-landmarks-detection.min.js`,
      "https://cdn.jsdelivr.net/npm/@tensorflow-models/face-landmarks-detection@1.0.6/dist/face-landmarks-detection.min.js",
    ]);
    const tf = window.tf;
    const fl = window.faceLandmarksDetection;
    await tf.setBackend("webgl");
    await tf.ready();
    const base = { maxFaces: 1, refineLandmarks: true, runtime: "tfjs" };
    try {
      this.detector = await fl.createDetector(fl.SupportedModels.MediaPipeFaceMesh, {
        ...base,
        detectorModelUrl: tf.io.http(`${root}models/tfjs/face_detection_short/model.json`),
        landmarkModelUrl: tf.io.http(`${root}models/tfjs/attention_mesh/model.json`),
      });
    } catch (error) {
      console.warn(`tfmesh local models failed (${error.message}), trying tfhub`);
      this.detector = await fl.createDetector(fl.SupportedModels.MediaPipeFaceMesh, base);
    }
  }
}

const ENGINES = {
  mediapipe: MediaPipeEngine,
  tfmesh: TfMeshEngine,
};

window.GazeEngines = {
  ENGINES,
  GazeMath,
  GazeModel,
  LowLight,
  OneEuro,
  loadScript,
  loadScriptAny,
  loadVision,
  localModel,
};
