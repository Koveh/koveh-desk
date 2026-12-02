const { spawn } = require("child_process");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const CAFFEINATE = "/usr/bin/caffeinate";

class AwakeManager {
  constructor() {
    this.child = null;
    this.startedAt = null;
    this.timeoutSec = null;
    this.flags = { display: true, idle: true, disk: true, system: true };
  }

  buildArgs({ display, idle, disk, system, timeoutSec }) {
    const args = [];
    if (display) args.push("-d");
    if (idle) args.push("-i");
    if (disk) args.push("-m");
    if (system) args.push("-s");
    if (args.length === 0) args.push("-i");
    if (timeoutSec && Number(timeoutSec) > 0) {
      args.push("-t", String(Math.floor(Number(timeoutSec))));
    }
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
    this.timeoutSec =
      options.timeoutSec && Number(options.timeoutSec) > 0
        ? Math.floor(Number(options.timeoutSec))
        : null;
    const args = this.buildArgs({ ...this.flags, timeoutSec: this.timeoutSec });
    this.child = spawn(CAFFEINATE, args, {
      stdio: "ignore",
      detached: false,
    });
    this.startedAt = Date.now();
    this.child.on("exit", () => {
      this.child = null;
      this.startedAt = null;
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
      command: running
        ? `caffeinate ${this.buildArgs({ ...this.flags, timeoutSec: this.timeoutSec }).join(" ")}`
        : null,
    };
  }

  stop() {
    if (this.child && this.child.pid) {
      this.child.kill("SIGTERM");
    }
    this.child = null;
    this.startedAt = null;
    this.timeoutSec = null;
    return this.status();
  }
}

async function listForeignCaffeinate(ownPid) {
  const { stdout } = await execFileAsync("/bin/ps", ["-axo", "pid=,command="], {
    encoding: "utf8",
  });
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
    .filter(
      (row) =>
        row.command.includes("caffeinate") &&
        !row.command.includes("grep") &&
        row.pid !== ownPid
    );
}

async function listKeepAwakeApps() {
  const { stdout } = await execFileAsync("/bin/ps", ["-axo", "pid=,comm="], {
    encoding: "utf8",
  });
  const needles = [
    "Caffeine",
    "Amphetamine",
    "KeepingYouAwake",
    "Theine",
    "KeepingYouAwake",
    "ZZZ",
  ];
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

module.exports = {
  AwakeManager,
  listForeignCaffeinate,
  listKeepAwakeApps,
};
