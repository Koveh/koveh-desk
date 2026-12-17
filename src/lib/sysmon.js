const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { Meters } = require("./meters");
const { snapshot } = require("./snapshot");

// System pane: apps -> processes with memory and energy. ~/.koveh-drop/sysmon.py takes the
// snapshot (same script AI assistants run directly); Desk shows the cached one at once and
// refreshes it in the background, never more often than every REFRESH ms.
const SCRIPT = path.join(os.homedir(), ".koveh-drop", "sysmon.py");
const USAGE = path.join(os.homedir(), ".koveh-drop", "usage.json");
const REFRESH = 8000;
const STEP_MS = 30000;
const KEEP_MS = 24 * 60 * 60 * 1000;

function execOut(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 8000 }, (error, stdout) => resolve(error ? "" : String(stdout)));
  });
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function parseUsage(top, swap, df, memsize) {
  const used = /PhysMem:\s+([\d.]+)([MGK]) used/.exec(String(top));
  const sw = /used = ([\d.]+)M/.exec(String(swap));
  const row = String(df).trim().split("\n").pop().trim().split(/\s+/);
  const totalBlocks = Number(row[1]);
  const avail = Number(row[3]);
  const usedBlocks = totalBlocks - avail;
  const unit = { K: 1 / 1048576, M: 1 / 1024, G: 1 };
  return {
    ram: used ? round2(Number(used[1]) * unit[used[2]]) : null,
    swap: sw ? round2(Number(sw[1]) / 1024) : 0,
    disk: Number.isFinite(usedBlocks) ? round2(usedBlocks / 1048576) : null,
    disk_total: Number.isFinite(totalBlocks) ? round2(totalBlocks / 1048576) : null,
    ram_total: round2(Number(memsize) / 1073741824),
  };
}

class UsageLog {
  constructor() {
    this.points = this.load();
    this.timer = null;
    this.memsize = 0;
  }

  load() {
    try {
      const data = JSON.parse(fs.readFileSync(USAGE, "utf8"));
      return Array.isArray(data.points) ? data.points : [];
    } catch (_error) {
      return [];
    }
  }

  note(partial) {
    const last = this.points[this.points.length - 1];
    const t = Date.now();
    if (last && t - last.t < STEP_MS - 5000) return this.points;
    const point = {
      t,
      ram: partial.ram != null ? partial.ram : last && last.ram,
      swap: partial.swap != null ? partial.swap : (last && last.swap) || 0,
      disk: partial.disk != null ? partial.disk : last && last.disk,
      disk_total: partial.disk_total || (last && last.disk_total) || null,
      ram_total: partial.ram_total || (last && last.ram_total) || null,
    };
    if (point.ram == null) return this.points;
    this.points.push(point);
    const cutoff = t - KEEP_MS;
    if (this.points.length > 3000 || this.points[0].t < cutoff) {
      this.points = this.points.filter((row) => row.t >= cutoff).slice(-3000);
    }
    this.save();
    return this.points;
  }

  async sample() {
    const mem = this.memsize ? String(this.memsize) : await execOut("/usr/sbin/sysctl", ["-n", "hw.memsize"]);
    this.memsize = Number(mem) || this.memsize;
    const [top, swap, df] = await Promise.all([
      execOut("/usr/bin/top", ["-l", "1", "-n", "0", "-s", "0"]),
      execOut("/usr/sbin/sysctl", ["-n", "vm.swapusage"]),
      execOut("/bin/df", ["-k", "/"]),
    ]);
    const point = parseUsage(top, swap, df, this.memsize);
    if (point.ram == null) return this.points;
    return this.note(point);
  }

  save() {
    const dir = path.dirname(USAGE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${USAGE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ points: this.points }));
    fs.renameSync(tmp, USAGE);
  }

  start() {
    if (this.timer) return;
    this.sample();
    this.timer = setInterval(() => this.sample(), STEP_MS);
    if (this.timer.unref) this.timer.unref();
  }
}

function run(args) {
  if (!fs.existsSync(SCRIPT)) return args[0] === "--json" ? snapshot() : Promise.resolve(null);
  return new Promise((resolve) => {
    execFile("/usr/bin/python3", ["-I", SCRIPT, ...args], { timeout: 30000, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => {
      try {
        resolve(error ? null : JSON.parse(stdout));
      } catch (_error) {
        resolve(null);
      }
    });
  });
}

class SystemMonitor {
  constructor() {
    this.snap = null;
    this.pending = null;
    this.log = new UsageLog();
    this.meters = new Meters();
  }

  start() {
    this.log.start();
  }

  refresh() {
    if (!this.pending) {
      this.pending = run(["--json"]).then((snap) => {
        if (snap) this.snap = snap;
        this.pending = null;
        return this.snap;
      });
    }
    return this.pending;
  }

  // Cached first: the pane opens instantly, the next poll brings the fresh numbers.
  async status() {
    if (!this.snap) this.snap = await run(["--cached"]);
    if (!this.snap) await this.refresh(); // nothing cached: the first answer is a fresh one
    if (!this.snap || Date.now() / 1000 - this.snap.at > REFRESH / 1000) this.refresh();
    if (this.snap && this.snap.memory && this.snap.memory.used_gb != null) {
      this.log.note({
        ram: this.snap.memory.used_gb,
        swap: this.snap.memory.swap_used_gb || 0,
        ram_total: this.snap.memory.total_gb,
      });
    }
    const meters = await this.meters.read();
    return this.snap ? { ...this.snap, usage: this.log.points, meters } : null;
  }

  usage() {
    return this.log.points;
  }

  // Compact text for the Assistant.
  async summary() {
    const snap = await this.status();
    if (!snap) return "";
    const m = snap.memory;
    const lines = [
      `RAM ${m.total_gb} GB: ${m.used_gb} GB used, ${m.compressed_gb} GB compressed, ${m.free_pct}% free; swap ${m.swap_used_gb}/${m.swap_total_gb} GB.`,
      "Apps by memory (MB, CPU %, energy now/avg, processes):",
      ...snap.apps.slice(0, 15).map((a) => `- ${a.name}: ${Math.round(a.mem_mb)} MB, ${a.cpu}%, ${a.energy}/${a.energy_avg}, ${a.processes.length}`),
    ];
    const disk = await new Promise((resolve) =>
      execFile("/usr/bin/python3", ["-I", path.join(os.homedir(), ".koveh-drop", "diskscan.py"), "summary"], { timeout: 10000 }, (error, stdout) =>
        resolve(error ? "" : stdout.trim())
      )
    );
    return disk ? `${lines.join("\n")}\n\n${disk}` : lines.join("\n");
  }
}

// Ask an app to quit the normal way (it can still ask to save documents). Never force-kills.
function quitApp(name) {
  return new Promise((resolve) => {
    execFile("/usr/bin/osascript", ["-e", `tell application ${JSON.stringify(String(name))} to quit`], { timeout: 15000 }, (error) =>
      resolve(!error)
    );
  });
}

function demo() {
  const row = parseUsage(
    "PhysMem: 7517M used (1778M wired, 3390M compressor), 117M unused.",
    "total = 2048.00M  used = 512.00M  free = 1536.00M",
    "Filesystem 1024-blocks Used Available Capacity\n/dev/disk 1000000000 100000000 400000000 60% /\n",
    8 * 1073741824
  );
  if (row.ram !== 7.34 || row.swap !== 0.5 || row.ram_total !== 8 || row.disk !== 572.2) {
    throw new Error(JSON.stringify(row));
  }
  if (parseUsage("nope", "", "", 0).ram !== null) throw new Error("empty");
  console.log("usage ok");
}

if (require.main === module) demo();

module.exports = { SystemMonitor, quitApp, parseUsage };
