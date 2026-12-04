const { spawn, execFile, execFileSync } = require("child_process");
const { promisify } = require("util");
const fs = require("fs");
const path = require("path");

const execFileAsync = promisify(execFile);

class AwakeManager {
  constructor({ userData, srcRoot } = {}) {
    this.userData = userData;
    this.src = srcRoot ? path.join(srcRoot, "awake", "hold.c") : "";
    this.child = null;
    this.startedAt = null;
    this.timeoutSec = null;
    this.flags = { display: true, idle: true, disk: true, system: true };
    this.error = "";
  }

  binary() {
    const pre = require("./native").prebuilt("awake-hold");
    if (pre) return pre;
    const bin = path.join(this.userData, "bin", "awake-hold");
    const stale = !this.src || !fs.existsSync(bin) || !fs.existsSync(this.src) || fs.statSync(bin).mtimeMs < fs.statSync(this.src).mtimeMs;
    if (stale) {
      fs.mkdirSync(path.dirname(bin), { recursive: true });
      execFileSync("/usr/bin/clang", ["-O2", "-framework", "IOKit", "-framework", "CoreFoundation", this.src, "-o", bin], { timeout: 60000 });
    }
    return bin;
  }

  buildArgs({ display, idle, disk, system, timeoutSec }) {
    const args = [];
    if (display) args.push("-d");
    if (idle) args.push("-i");
    if (disk) args.push("-m");
    if (system) args.push("-s");
    if (args.length === 0) args.push("-i");
    if (timeoutSec && Number(timeoutSec) > 0) args.push("-t", String(Math.floor(Number(timeoutSec))));
    return args;
  }

  start(options = {}) {
    this.stop();
    this.flags = {
      display: options.display !== false,
      idle: options.idle !== false,
      disk: options.disk !== false,
      system: options.system !== false,
    };
    this.timeoutSec = options.timeoutSec && Number(options.timeoutSec) > 0 ? Math.floor(Number(options.timeoutSec)) : null;
    const args = this.buildArgs({ ...this.flags, timeoutSec: this.timeoutSec });
    let bin;
    try {
      bin = this.binary();
    } catch (error) {
      this.error = String(error.message || error).split("\n").pop();
      return this.status();
    }
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    this.child = child;
    this.startedAt = Date.now();
    this.error = "";
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk.toString();
      if (out.includes("fail")) this.error = "The Mac refused the awake assertion.";
    });
    child.on("error", () => {
      if (this.child === child) {
        this.child = null;
        this.startedAt = null;
      }
    });
    child.on("exit", () => {
      if (this.child === child) {
        this.child = null;
        this.startedAt = null;
      }
    });
    return this.status();
  }

  status() {
    const running = Boolean(this.child && this.child.pid && !this.child.killed);
    let remainingMs = null;
    if (running && this.timeoutSec && this.startedAt) {
      remainingMs = Math.max(0, this.timeoutSec * 1000 - (Date.now() - this.startedAt));
    }
    return {
      running,
      pid: running ? this.child.pid : null,
      startedAt: this.startedAt,
      timeoutSec: this.timeoutSec,
      remainingMs,
      flags: { ...this.flags },
      error: this.error,
      command: running ? `awake-hold ${this.buildArgs({ ...this.flags, timeoutSec: this.timeoutSec }).join(" ")}` : null,
    };
  }

  stop() {
    if (this.child && this.child.pid) this.child.kill("SIGTERM");
    this.child = null;
    this.startedAt = null;
    this.timeoutSec = null;
    return this.status();
  }
}

async function listForeignCaffeinate(ownPid) {
  const { stdout } = await execFileAsync("/bin/ps", ["-axo", "pid=,command="], { encoding: "utf8" });
  return stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const space = line.indexOf(" ");
      const pid = Number(space === -1 ? line : line.slice(0, space));
      const command = space === -1 ? "" : line.slice(space + 1).trim();
      return { pid, command };
    })
    .filter((row) => row.command.includes("caffeinate") && !row.command.includes("grep") && row.pid !== ownPid);
}

async function listKeepAwakeApps() {
  const { stdout } = await execFileAsync("/bin/ps", ["-axo", "pid=,comm="], { encoding: "utf8" });
  const needles = ["Caffeine", "Amphetamine", "KeepingYouAwake", "Theine", "ZZZ"];
  return stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const space = line.indexOf(" ");
      const pid = Number(space === -1 ? line : line.slice(0, space));
      const comm = space === -1 ? line : line.slice(space + 1).trim();
      return { pid, comm };
    })
    .filter((row) => needles.some((name) => row.comm.includes(name)));
}

module.exports = { AwakeManager, listForeignCaffeinate, listKeepAwakeApps };
