"use strict";

const fs = require("fs");
const https = require("https");
const path = require("path");

const MODELS = [
  {
    file: "face_landmarker.task",
    url: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task",
  },
  {
    file: "hand_landmarker.task",
    url: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task",
  },
];

const TFHUB = "https://tfhub.dev/mediapipe/tfjs-model";

const TFJS_LIBS = [
  {
    file: "tf.min.js",
    url: "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js",
  },
  {
    file: "face-landmarks-detection.min.js",
    url: "https://cdn.jsdelivr.net/npm/@tensorflow-models/face-landmarks-detection@1.0.6/dist/face-landmarks-detection.min.js",
  },
];

const TFJS_MODELS = [
  { dir: "face_detection_short", url: `${TFHUB}/face_detection/short/1` },
  { dir: "attention_mesh", url: `${TFHUB}/face_landmarks_detection/attention_mesh/1` },
];

class VendorMediapipe {
  constructor() {
    this.root = path.join(__dirname, "..");
    this.pkg = path.join(this.root, "node_modules", "@mediapipe", "tasks-vision");
    this.dest = path.join(this.root, "src", "gaze", "vendor");
  }

  copyDir(from, to) {
    fs.mkdirSync(to, { recursive: true });
    fs.cpSync(from, to, { recursive: true });
  }

  fetchFile(url, dest) {
    return new Promise((resolve, reject) => {
      const tmp = `${dest}.part`;
      const out = fs.createWriteStream(tmp);
      const get = (target) => {
        https
          .get(target, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
              res.resume();
              get(res.headers.location);
              return;
            }
            if (res.statusCode !== 200) {
              reject(new Error(`${target} -> ${res.statusCode}`));
              return;
            }
            res.pipe(out);
            out.on("finish", () => {
              out.close();
              fs.renameSync(tmp, dest);
              resolve();
            });
          })
          .on("error", reject);
      };
      get(url);
    });
  }

  async run() {
    if (!fs.existsSync(path.join(this.pkg, "vision_bundle.mjs"))) {
      throw new Error("npm install @mediapipe/tasks-vision first");
    }
    const tv = path.join(this.dest, "tasks-vision");
    fs.mkdirSync(tv, { recursive: true });
    fs.copyFileSync(path.join(this.pkg, "vision_bundle.mjs"), path.join(tv, "vision_bundle.mjs"));
    this.copyDir(path.join(this.pkg, "wasm"), path.join(tv, "wasm"));
    const models = path.join(this.dest, "models");
    fs.mkdirSync(models, { recursive: true });
    for (const model of MODELS) {
      const dest = path.join(models, model.file);
      if (fs.existsSync(dest) && fs.statSync(dest).size > 100000) continue;
      process.stdout.write(`download ${model.file}\n`);
      await this.fetchFile(model.url, dest);
    }
    await this.vendorTfjs();
    process.stdout.write(`${this.dest}\n`);
  }

  async vendorTfjs() {
    const libs = path.join(this.dest, "tfjs");
    fs.mkdirSync(libs, { recursive: true });
    for (const lib of TFJS_LIBS) {
      const dest = path.join(libs, lib.file);
      if (fs.existsSync(dest) && fs.statSync(dest).size > 10000) continue;
      process.stdout.write(`download ${lib.file}\n`);
      await this.fetchFile(lib.url, dest);
    }
    for (const model of TFJS_MODELS) {
      const dir = path.join(this.dest, "models", "tfjs", model.dir);
      fs.mkdirSync(dir, { recursive: true });
      const json = path.join(dir, "model.json");
      if (!fs.existsSync(json) || fs.statSync(json).size < 1000) {
        process.stdout.write(`download ${model.dir}/model.json\n`);
        await this.fetchFile(`${model.url}/model.json?tfjs-format=file`, json);
      }
      const manifest = JSON.parse(fs.readFileSync(json, "utf8")).weightsManifest || [];
      for (const group of manifest) {
        for (const shard of group.paths) {
          const dest = path.join(dir, shard);
          if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) continue;
          process.stdout.write(`download ${model.dir}/${shard}\n`);
          await this.fetchFile(`${model.url}/${shard}?tfjs-format=file`, dest);
        }
      }
    }
  }
}

new VendorMediapipe().run();
