const fs = require("fs");
const os = require("os");
const path = require("path");

function exists(p) {
  return Boolean(p) && fs.existsSync(p);
}

function detectLocalSpeech() {
  const home = os.homedir();
  const typeApp = "/Applications/Type.app";
  const whisperHub = path.join(
    home,
    ".cache/huggingface/hub/models--Systran--faster-whisper-base"
  );
  const gigaamHits = [
    path.join(home, "Documents/GitHub"),
  ];
  return {
    typeApp: exists(typeApp)
      ? { path: typeApp, note: "GigaType (ai.gigatype.app), не запускаем автоматически" }
      : null,
    fasterWhisperBase: exists(whisperHub)
      ? { path: whisperHub, note: "есть на диске, не грузим" }
      : null,
    gigaamWeights: gigaamHits.some((dir) => exists(dir)) ? null : null,
    parakeetWeights: null,
    loaded: "none",
  };
}

function lasTrace() {
  const home = os.homedir();
  const pidFile = path.join(home, ".las.pid");
  const activeFile = path.join(home, ".las.active");
  const backupFile = path.join(home, ".las.pmset.backup");
  return {
    present: exists(pidFile) || exists(activeFile) || exists(backupFile),
    pidFile: exists(pidFile) ? pidFile : null,
    activeFile: exists(activeFile) ? activeFile : null,
    backupFile: exists(backupFile) ? backupFile : null,
  };
}

module.exports = {
  detectLocalSpeech,
  lasTrace,
};
