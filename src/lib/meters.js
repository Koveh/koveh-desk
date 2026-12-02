const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Happ, Claude, and Cursor on the System pane. Local files and scutil only.
// ponytail: Cursor's saved login is not a bearer for GetCurrentPeriodUsage (401).
// The card shows the plan name. The remaining allowance stays inside Cursor.
const CACHE_MS = 15000;

function claudeLeft(sample) {
  const used = sample && sample.u;
  if (!used || used.fh == null || used.sd == null) return null;
  const left = (n) => Math.max(0, Math.min(100, Math.round(100 - Number(n))));
  return { five_hour_left: left(used.fh), week_left: left(used.sd), at: sample.t || null };
}

function execOut(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 4000, maxBuffer: 2 * 1024 * 1024 }, (error, stdout) => {
      resolve(error ? "" : String(stdout));
    });
  });
}

function parseBytes(text) {
  const row = String(text).split("\n").find((line) => line.includes("<Link"));
  if (!row) return null;
  const nums = row.trim().split(/\s+/).slice(-7).map(Number);
  if (nums.length < 7 || nums.some((n) => !Number.isFinite(n))) return null;
  return { in: nums[2], out: nums[5] };
}

function parseHapp(list, status) {
  const line = String(list).split("\n").find((row) => /"Happ"/.test(row) && /su\.ffg\.happ/.test(row));
  if (!line) return { on: false, missing: true, iface: null, since: null };
  const iface = /InterfaceName\s*:\s*(utun\d+)/.exec(String(status));
  const when = /LastStatusChangeTime\s*:\s*(.+)/.exec(String(status));
  return {
    on: /\(Connected\)/.test(line),
    missing: false,
    iface: iface ? iface[1] : null,
    since: when ? parseScutilTime(when[1].trim()) : null,
  };
}

function parseScutilTime(text) {
  const match = /(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})/.exec(text);
  if (!match) return null;
  const date = new Date(Number(match[3]), Number(match[1]) - 1, Number(match[2]), Number(match[4]), Number(match[5]), Number(match[6]));
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

class Meters {
  constructor() {
    this.at = 0;
    this.cached = null;
    this.pending = null;
  }

  claude() {
    try {
      const file = path.join(os.homedir(), "Library/Application Support/Claude/plan-usage-history.json");
      const samples = JSON.parse(fs.readFileSync(file, "utf8")).samples;
      const row = claudeLeft(Array.isArray(samples) ? samples[samples.length - 1] : null);
      if (!row) return null;
      return {
        five_hour_left: row.five_hour_left,
        week_left: row.week_left,
        age_h: row.at ? Math.max(0, Math.round((Date.now() - row.at) / 3600000)) : null,
      };
    } catch (_error) {
      return null;
    }
  }

  async collect() {
    const [happ, cursor] = await Promise.all([this.happ(), this.cursor()]);
    return { happ, claude: this.claude(), cursor };
  }

  async cursor() {
    const db = path.join(os.homedir(), "Library/Application Support/Cursor/User/globalStorage/state.vscdb");
    const sql = "SELECT key, value FROM ItemTable WHERE key IN ('cursorAuth/stripeMembershipType','cursorAuth/stripeSubscriptionStatus')";
    const out = await execOut("/usr/bin/sqlite3", ["-separator", "\t", db, sql]);
    const map = {};
    for (const line of out.split("\n")) {
      const tab = line.indexOf("\t");
      if (tab < 1) continue;
      map[line.slice(0, tab)] = line.slice(tab + 1).trim();
    }
    const plan = map["cursorAuth/stripeMembershipType"];
    if (!plan) return null;
    return { plan: plan.charAt(0).toUpperCase() + plan.slice(1), status: map["cursorAuth/stripeSubscriptionStatus"] || "" };
  }

  async happ() {
    const list = await execOut("/usr/sbin/scutil", ["--nc", "list"]);
    const row = parseHapp(list, "");
    if (!row.on) return { on: false, missing: row.missing, since: null, bytes_in: null, bytes_out: null };
    const full = parseHapp(list, await execOut("/usr/sbin/scutil", ["--nc", "status", "Happ"]));
    const bytes = full.iface ? parseBytes(await execOut("/usr/sbin/netstat", ["-ib", "-I", full.iface])) : null;
    return { on: true, missing: false, since: full.since, bytes_in: bytes ? bytes.in : null, bytes_out: bytes ? bytes.out : null };
  }

  read() {
    if (this.cached && Date.now() - this.at < CACHE_MS) return Promise.resolve(this.cached);
    if (!this.pending) {
      this.pending = this.collect().then((row) => {
        this.cached = row;
        this.at = Date.now();
        this.pending = null;
        return row;
      });
    }
    return this.pending;
  }
}

function demo() {
  const list = '* (Connected) 135202A4-3478-4736-B7D0-2874E91F3FD9 VPN (su.ffg.happ) "Happ" [VPN:su.ffg.happ]\n';
  const status = "Connected\n  InterfaceName : en0\n  InterfaceName : utun5\n  LastStatusChangeTime : 11/25/2026 16:10:42\n";
  const happ = parseHapp(list, status);
  if (!happ.on || happ.iface !== "utun5" || !happ.since) throw new Error(JSON.stringify(happ));
  const off = parseHapp('* (Disconnected) UUID VPN (su.ffg.happ) "Happ"\n', "");
  if (off.on || off.missing) throw new Error("off");
  if (parseHapp("no happ\n", "").missing !== true) throw new Error("missing");
  const bytes = parseBytes("Name Mtu Network Address Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll\nutun5 1500 <Link#21> 1 0 1000 2 0 2000 0\n");
  if (!bytes || bytes.in !== 1000 || bytes.out !== 2000) throw new Error(JSON.stringify(bytes));
  const left = claudeLeft({ t: 1, u: { fh: 10, sd: 31 } });
  if (!left || left.five_hour_left !== 90 || left.week_left !== 69) throw new Error(JSON.stringify(left));
  console.log("meters ok");
}

if (require.main === module) demo();

module.exports = { Meters, claudeLeft, parseBytes, parseHapp };
