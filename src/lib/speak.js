const { execFile: execFileCb, spawn } = require("child_process");
const { promisify } = require("util");

const execFile = promisify(execFileCb);
const OSASCRIPT = "/usr/bin/osascript";
const MAX_CHARS = 4000;

const LIST_SCRIPT = `
ObjC.import("AVFoundation");
function s(v) { return ObjC.unwrap(v); }
const voices = $.AVSpeechSynthesisVoice.speechVoices;
const n = Number(voices.count);
const rows = [];
for (let i = 0; i < n; i++) {
  const v = voices.objectAtIndex(i);
  rows.push([s(v.name), s(v.language), s(v.identifier)].join("\\t"));
}
rows.join("\\n");
`;

const SPEAK_SCRIPT = `
ObjC.import("AVFoundation");
ObjC.import("Foundation");
const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
const raw = ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding));
const job = JSON.parse(raw);
const voice = $.AVSpeechSynthesisVoice.voiceWithIdentifier(job.id);
if (!voice) throw new Error("unknown voice");
const utter = $.AVSpeechUtterance.alloc.initWithString(job.text);
utter.voice = voice;
utter.rate = job.rate;
const synth = $.AVSpeechSynthesizer.alloc.init;
synth.speakUtterance(utter);
$.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.25));
const started = Date.now();
while (Number(synth.isSpeaking) === 1) {
  $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.12));
  if (Date.now() - started > 180000) break;
}
`;

function clampRate(rate) {
  const n = Number(rate);
  if (!Number.isFinite(n)) return 0.5;
  return Math.min(0.65, Math.max(0.35, Math.round(n * 100) / 100));
}

function labelOf(name, id) {
  const neural = String(id || "").match(/gryphon-neural_([^_]+)_/);
  if (neural) return neural[1];
  return String(name || "").trim();
}

function modelOf(id) {
  const value = String(id || "");
  if (value.includes("gryphon-neural")) return "neural";
  if (value.includes(".eloquence.")) return "eloquence";
  if (value.includes("speech.synthesis")) return "classic";
  if (value.includes(".voice.compact.")) return "compact";
  if (value.includes(".voice.super-compact.") || value.startsWith("com.apple.voice.")) return "system";
  return "other";
}

class Speaker {
  constructor() {
    this.child = null;
    this.voice = "";
    this.voices = [];
  }

  async list() {
    if (this.voices.length) return this.voices;
    const { stdout } = await execFile(OSASCRIPT, ["-l", "JavaScript", "-e", LIST_SCRIPT], {
      encoding: "utf8",
      maxBuffer: 2e6,
    });
    this.voices = stdout
      .split("\n")
      .map((line) => line.split("\t"))
      .filter((cols) => cols.length === 3 && cols[2])
      .map(([name, lang, id]) => ({
        id,
        name: labelOf(name, id),
        lang,
        model: modelOf(id),
      }));
    return this.voices;
  }

  speak({ voice, rate, text }) {
    const clean = String(text || "").replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
    if (!clean) return Promise.resolve({ ...this.status(), error: "Nothing to read." });
    const known = this.voices.find((row) => row.id === voice);
    if (!known) return Promise.resolve({ ...this.status(), error: "Pick a voice." });
    this.stop();
    // ponytail: one osascript per phrase. A resident synth if the half-second start is too slow.
    const child = spawn(OSASCRIPT, ["-l", "JavaScript", "-e", SPEAK_SCRIPT], {
      stdio: ["pipe", "ignore", "pipe"],
    });
    this.child = child;
    this.voice = known.id;
    let err = "";
    child.stderr.on("data", (buf) => {
      err += buf.toString();
    });
    child.stdin.end(JSON.stringify({ id: known.id, text: clean, rate: clampRate(rate) }));
    return new Promise((resolve) => {
      child.on("exit", (code) => {
        if (this.child === child) this.child = null;
        resolve({ ...this.status(), code, error: code ? err.trim() : "" });
      });
    });
  }

  status() {
    const running = Boolean(this.child && this.child.pid && !this.child.killed);
    return { running, voice: this.voice, pid: running ? this.child.pid : null };
  }

  stop() {
    if (this.child && this.child.pid) this.child.kill("SIGTERM");
    this.child = null;
    return this.status();
  }
}

function demo() {
  if (modelOf("com.apple.ttsbundle.gryphon-neural_Yelena_ru-RU_premium") !== "neural") {
    throw new Error("neural");
  }
  if (modelOf("com.apple.voice.compact.ru-RU.Milena") !== "compact") throw new Error("compact");
  if (modelOf("com.apple.voice.super-compact.en-US.Samantha") !== "system") throw new Error("system");
  if (modelOf("com.apple.eloquence.en-US.Eddy") !== "eloquence") throw new Error("eloquence");
  if (modelOf("com.apple.speech.synthesis.voice.Alex") !== "classic") throw new Error("classic");
  if (modelOf("com.apple.voice.Aman") !== "system") throw new Error("standalone");
  if (labelOf("Voice 2", "com.apple.ttsbundle.gryphon-neural_Yelena_ru-RU_premium") !== "Yelena") {
    throw new Error("label");
  }
  if (labelOf("Milena", "com.apple.voice.compact.ru-RU.Milena") !== "Milena") throw new Error("plain");
  if (clampRate("x") !== 0.5 || clampRate(0.1) !== 0.35 || clampRate(2) !== 0.65) throw new Error("rate");
  console.log("speak ok");
}

if (require.main === module) demo();

module.exports = { Speaker, clampRate, labelOf, modelOf };
