"use strict";
// Self-check: GazeModel recovers a nonlinear gaze map from noisy synthetic features.
const assert = require("assert");
global.window = {};
global.document = { querySelector: () => null };
require("../src/gaze/engines.js");
const { GazeModel } = window.GazeEngines;

const rows = [];
for (let i = 0; i < 3000; i += 1) {
  const x = Math.random();
  const y = Math.random();
  const yaw = (Math.random() - 0.5) * 0.4;
  const pitch = (Math.random() - 0.5) * 0.3;
  const n = () => (Math.random() - 0.5) * 0.004;
  const ex = (0.5 - x) * 0.08 - yaw * 0.12 + n();
  const ey = (y - 0.5) * 0.05 + pitch * 0.1 + 0.01 * (x - 0.5) ** 2 + n();
  rows.push({ f: [ex, ey, yaw, pitch, 0, 0.5 + yaw * 0.3, 0.5, 0.1, 0.3 - y * 0.05], x, y });
}
const model = new GazeModel();
assert(model.fit(rows.slice(0, 2500)), "fit failed");
let err = 0;
rows.slice(2500).forEach((r) => {
  const p = model.predict(r.f);
  err += Math.hypot(p.x - r.x, p.y - r.y) / 500;
});
console.log(`holdout error ${(err * 100).toFixed(1)}% of screen, lambda ${model.lambda.toFixed(3)}`);
assert(err < 0.06, `error too high: ${err}`);
assert.strictEqual(new GazeModel().fit(rows.slice(0, 10)), false);
console.log("ok");
