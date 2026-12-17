const { execFile } = require("child_process");
const os = require("os");
const path = require("path");

// Memory and energy per app from macOS's own `top` and `ps`: what the System page shows when
// ~/.koveh-drop/sysmon.py is not on this Mac. Same shape as that script's --json.
const UNIT = { B: 1 / 1048576, K: 1 / 1024, M: 1, G: 1024, T: 1048576 };
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const averages = new Map(); // app -> { sum, n } of its energy while Desk runs

function out(cmd, args) {
  return new Promise((resolve) => execFile(cmd, args, { timeout: 12000, maxBuffer: 8e6, env: { ...process.env, LC_ALL: "C" } }, (error, stdout) => resolve(error ? "" : String(stdout))));
}

const mb = (text) => {
  const m = /([\d.]+)([BKMGT])/.exec(text || "");
  return m ? Number(m[1]) * UNIT[m[2]] : 0;
};

/** "/Applications/Foo.app/Contents/…/Foo Helper.app/…" belongs to Foo; system tools are one row. */
function appOf(file) {
  const bundle = /\/([^/]+)\.app\//.exec(file);
  if (bundle) return bundle[1];
  if (/^\/(System|usr|sbin|bin|Library)\//.test(file) || !file.startsWith("/")) return "macOS";
  return path.basename(file);
}

function parse(top, ps, swap, free, totalBytes, now) {
  const text = String(top);
  const last = text.slice(text.lastIndexOf("Processes:")); // the second sample: CPU and power are real there
  const files = new Map();
  for (const line of String(ps).split("\n")) {
    const m = /^\s*(\d+)\s+(.+)$/.exec(line);
    if (m) files.set(Number(m[1]), m[2].trim());
  }
  const apps = new Map();
  for (const line of last.split("\n")) {
    const m = /^\s*(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+[BKMGT])/.exec(line);
    if (!m || !files.has(Number(m[1]))) continue;
    const file = files.get(Number(m[1]));
    const name = appOf(file);
    const app = apps.get(name) || { name, mem_mb: 0, cpu: 0, energy: 0, processes: [] };
    const p = { pid: Number(m[1]), name: path.basename(file), path: file, cpu: Number(m[2]), energy: Number(m[3]), mem_mb: round(mb(m[4])) };
    app.processes.push(p);
    app.mem_mb += p.mem_mb;
    app.cpu += p.cpu;
    app.energy += p.energy;
    apps.set(name, app);
  }
  for (const app of apps.values()) {
    const avg = averages.get(app.name) || { sum: 0, n: 0 };
    avg.sum += app.energy;
    avg.n += 1;
    averages.set(app.name, avg);
    Object.assign(app, { mem_mb: round(app.mem_mb), cpu: round(app.cpu), energy: round(app.energy), energy_avg: round(avg.sum / avg.n) });
    app.processes.sort((a, b) => b.mem_mb - a.mem_mb);
  }
  const phys = /PhysMem:\s+([\d.]+[BKMGT]) used(?:.*?([\d.]+[BKMGT]) compressor)?/.exec(last) || [];
  const sw = (key) => mb((new RegExp(`${key} = ([\\d.]+[BKMGT])`).exec(String(swap)) || [])[1]) / 1024;
  const pressure = /percentage:\s*(\d+)%/.exec(String(free));
  return {
    at: Math.round(now / 1000),
    memory: {
      total_gb: round(totalBytes / 1073741824), used_gb: round(mb(phys[1]) / 1024, 2), wired_gb: round(mb((/([\d.]+[BKMGT]) wired/.exec(last) || [])[1]) / 1024, 2), compressed_gb: round(mb(phys[2]) / 1024, 2),
      free_pct: pressure ? Number(pressure[1]) : null, swap_used_gb: round(sw("used"), 2), swap_total_gb: round(sw("total"), 2),
    },
    apps: [...apps.values()].sort((a, b) => b.mem_mb - a.mem_mb),
  };
}

async function snapshot() {
  const [top, ps, swap, free] = await Promise.all([
    out("/usr/bin/top", ["-l", "2", "-s", "1", "-stats", "pid,cpu,power,mem"]),
    out("/bin/ps", ["-axo", "pid=,comm="]),
    out("/usr/sbin/sysctl", ["-n", "vm.swapusage"]),
    out("/usr/bin/memory_pressure", ["-Q"]),
  ]);
  const snap = parse(top, ps, swap, free, os.totalmem(), Date.now());
  return snap.apps.length ? snap : null;
}

module.exports = { appOf, parse, snapshot };

if (require.main === module) {
  const snap = parse(
    "Processes: 1\nPID %CPU POWER MEM\n7 0.0 0.0 1M\nProcesses: 2\nPhysMem: 15G used (2G wired, 3G compressor), 1G unused.\nPID %CPU POWER MEM\n7 2.5 3.0 100M+\n8 1.0 1.0 1G\n",
    "  7 /Applications/Foo Bar.app/Contents/MacOS/Foo\n  8 /Applications/Foo Bar.app/Contents/Frameworks/H.app/Contents/MacOS/H\n",
    "total = 2048.00M  used = 1024.00M  free = 1M", "System-wide memory free percentage: 40%", 16 * 1073741824, 1000,
  );
  const a = snap.apps[0];
  if (snap.apps.length !== 1 || a.name !== "Foo Bar" || a.mem_mb !== 1124 || a.cpu !== 3.5 || snap.memory.used_gb !== 15 || snap.memory.wired_gb !== 2 || snap.memory.compressed_gb !== 3 || snap.memory.swap_used_gb !== 1 || snap.memory.free_pct !== 40) throw new Error(JSON.stringify(snap));
  console.log("snapshot ok");
}
