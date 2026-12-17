"use strict";

// VPN: one place for every way this Mac leaves the house.
//
//   System VPNs   whatever is in System Settings › VPN (Happ, WireGuard, GlobalProtect…), switched
//                 with scutil --nc. Happ keeps its own servers; Desk only turns it on and off.
//   Own tunnel    links and subscriptions the way Happ or Hiddify take them (vless, vmess,
//                 trojan, ss, hysteria2, tuic), run by sing-box on this Mac.
//                   proxy mode: a local proxy on 127.0.0.1 and the system proxy pointed at it.
//                     No password. Browsers and most apps follow it; terminals need the line
//                     the page shows (export https_proxy=…).
//                   whole Mac (TUN): every app, DNS included. sing-box needs root for that, so
//                     macOS asks for the password on connect and on disconnect.
//   SSH tunnel    ssh -D to a host from ~/.ssh/config: your own server becomes the way out,
//                 nothing to install on it.
//
// Profiles (with their secrets) live in ~/Library/Application Support/koveh-desk/vpn.json, 0600.
const { execFile, execFileSync, spawn } = require("child_process");
const { EventEmitter } = require("events");
const crypto = require("crypto");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");

const SUPPORT = path.join(os.homedir(), "Library", "Application Support", "koveh-desk");
const FILE = path.join(SUPPORT, "vpn.json");
const CONFIG = path.join(SUPPORT, "vpn-singbox.json");
const LOG_FILE = path.join(SUPPORT, "vpn.log");
const BIN_DIRS = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
const UA = "v2rayN/7.0.0"; // subscription panels answer this with the plain list of links

function which(name) {
  for (const dir of BIN_DIRS) {
    const file = path.join(dir, name);
    try {
      fs.accessSync(file, fs.constants.X_OK);
      return file;
    } catch (_error) {
      // next
    }
  }
  return null;
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: opts.timeout || 15000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) =>
      resolve({ ok: !error, out: String(stdout || ""), err: String(stderr || ""), code: error ? error.code : 0 })
    );
  });
}

const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
const asq = (s) => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');

// ---------- links → sing-box outbounds ----------

function b64(text) {
  const clean = String(text).trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  return Buffer.from(clean + "=".repeat((4 - (clean.length % 4)) % 4), "base64").toString("utf8");
}

function looksBase64(text) {
  const t = String(text).trim();
  return t.length > 16 && /^[A-Za-z0-9+/=_\-\s]+$/.test(t);
}

function hashId(text) {
  return crypto.createHash("sha1").update(String(text)).digest("hex").slice(0, 10);
}

function tlsFrom(q, host, on) {
  const security = q.get("security") || (on ? "tls" : "none");
  if (security !== "tls" && security !== "reality" && security !== "xtls") return undefined;
  const tls = {
    enabled: true,
    server_name: q.get("sni") || q.get("peer") || q.get("host") || host,
    insecure: ["1", "true"].includes(q.get("allowInsecure") || q.get("insecure") || ""),
  };
  const alpn = q.get("alpn");
  if (alpn) tls.alpn = alpn.split(",").filter(Boolean);
  tls.utls = { enabled: true, fingerprint: q.get("fp") || "chrome" };
  if (security === "reality") {
    tls.reality = { enabled: true, public_key: q.get("pbk") || "", short_id: q.get("sid") || "" };
  }
  return tls;
}

function transportFrom(q) {
  const type = (q.get("type") || q.get("net") || "tcp").toLowerCase();
  const host = q.get("host") || "";
  const rawPath = q.get("path") || "/";
  if (type === "ws") {
    const t = { type: "ws", path: rawPath };
    const ed = /[?&]ed=(\d+)/.exec(rawPath);
    if (ed) {
      t.path = rawPath.replace(/[?&]ed=\d+/, "") || "/";
      t.max_early_data = Number(ed[1]);
      t.early_data_header_name = "Sec-WebSocket-Protocol";
    }
    if (host) t.headers = { Host: host };
    return t;
  }
  if (type === "grpc") return { type: "grpc", service_name: q.get("serviceName") || q.get("path") || "" };
  if (type === "httpupgrade") return { type: "httpupgrade", path: rawPath, host: host || undefined };
  if (type === "http" || type === "h2") return { type: "http", path: rawPath, host: host ? host.split(",") : undefined };
  if (type === "xhttp" || type === "splithttp") throw new Error("xhttp transport runs only in Xray; sing-box cannot use this server");
  if (type === "kcp" || type === "quic") throw new Error(`${type} transport is not supported by sing-box`);
  return undefined; // tcp
}

function parseUrlish(link) {
  // URL() refuses some odd hosts; swap the scheme for one it knows.
  const m = /^([a-z0-9]+):\/\/(.*)$/i.exec(link.trim());
  if (!m) throw new Error("Not a link");
  const u = new URL(`http://${m[2]}`);
  return { scheme: m[1].toLowerCase(), u, q: u.searchParams, name: decodeURIComponent(u.hash.replace(/^#/, "")) };
}

function parseLink(raw) {
  const link = String(raw).trim();
  const scheme = (/^([a-z0-9]+):\/\//i.exec(link) || [])[1];
  if (!scheme) return null;
  const s = scheme.toLowerCase();
  let out;
  let name;
  if (s === "vmess") {
    const j = JSON.parse(b64(link.slice(8).split("#")[0]));
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ type: j.net, host: j.host, path: j.path, sni: j.sni, alpn: j.alpn, fp: j.fp })) {
      if (v) q.set(k, String(v));
    }
    if (j.net === "grpc" && j.path) q.set("serviceName", j.path);
    q.set("security", j.tls === "tls" ? "tls" : "none");
    name = j.ps;
    out = {
      type: "vmess",
      server: j.add,
      server_port: Number(j.port),
      uuid: j.id,
      security: j.scy || "auto",
      alter_id: Number(j.aid || 0),
      tls: tlsFrom(q, j.add, false),
      transport: transportFrom(q),
    };
  } else if (s === "ss") {
    const rest = link.slice(5);
    const hash = rest.indexOf("#");
    name = hash >= 0 ? decodeURIComponent(rest.slice(hash + 1)) : "";
    let body = (hash >= 0 ? rest.slice(0, hash) : rest).split("?")[0].replace(/\/$/, "");
    if (!body.includes("@")) body = b64(body); // ss://base64(method:pass@host:port)
    const at = body.lastIndexOf("@");
    let user = body.slice(0, at);
    const hostport = body.slice(at + 1);
    if (!user.includes(":")) user = b64(decodeURIComponent(user));
    const colon = user.indexOf(":");
    const hp = /^\[?([^\]]+?)\]?:(\d+)$/.exec(hostport);
    if (!hp) throw new Error("ss link without host:port");
    out = {
      type: "shadowsocks",
      server: hp[1],
      server_port: Number(hp[2]),
      method: user.slice(0, colon),
      password: decodeURIComponent(user.slice(colon + 1)),
    };
  } else {
    const { u, q, name: n } = parseUrlish(link);
    name = n;
    const server = u.hostname.replace(/^\[|\]$/g, "");
    const port = Number(u.port || 443);
    const user = decodeURIComponent(u.username);
    if (s === "vless") {
      out = {
        type: "vless",
        server,
        server_port: port,
        uuid: user,
        flow: q.get("flow") || undefined,
        packet_encoding: "xudp",
        tls: tlsFrom(q, server, false),
        transport: transportFrom(q),
      };
    } else if (s === "trojan") {
      out = { type: "trojan", server, server_port: port, password: user, tls: tlsFrom(q, server, true), transport: transportFrom(q) };
    } else if (s === "hysteria2" || s === "hy2") {
      out = {
        type: "hysteria2",
        server,
        server_port: port,
        password: [user, decodeURIComponent(u.password)].filter(Boolean).join(":"),
        tls: { ...tlsFrom(q, server, true), utls: undefined, alpn: ["h3"] },
      };
      if (q.get("obfs")) out.obfs = { type: q.get("obfs"), password: q.get("obfs-password") || "" };
    } else if (s === "tuic") {
      out = {
        type: "tuic",
        server,
        server_port: port,
        uuid: user,
        password: decodeURIComponent(u.password),
        congestion_control: q.get("congestion_control") || "bbr",
        tls: { ...tlsFrom(q, server, true), utls: undefined, alpn: (q.get("alpn") || "h3").split(",") },
      };
    } else {
      return null;
    }
  }
  if (!out.server || !out.server_port) throw new Error("Link without server or port");
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  if (out.tls) for (const k of Object.keys(out.tls)) if (out.tls[k] === undefined) delete out.tls[k];
  return {
    id: hashId(link),
    name: (name || `${out.server}:${out.server_port}`).trim(),
    proto: out.type === "shadowsocks" ? "ss" : out.type,
    host: out.server,
    port: out.server_port,
    outbound: out,
  };
}

// A subscription body: base64 of links, links one per line, or a sing-box / Clash-less JSON list.
function parseList(text) {
  let body = String(text || "").trim();
  if (!/:\/\//.test(body) && looksBase64(body)) body = b64(body);
  const servers = [];
  const errors = [];
  for (const line of body.split(/\r?\n/)) {
    const l = line.trim();
    if (!/^[a-z0-9]+:\/\//i.test(l)) continue;
    try {
      const srv = parseLink(l);
      if (srv) servers.push(srv);
    } catch (error) {
      errors.push(`${l.slice(0, 40)}…: ${error.message}`);
    }
  }
  return { servers, errors };
}

// Rule sets for "Russia direct", the way Hiddify's Region: Russia works: Russian sites and IPs skip
// the tunnel. Desk downloads them itself (see VpnManager.ruleSets) so a blocked GitHub never stops
// the tunnel from starting; without them the .ru/.su/.рф suffixes still go direct.
const RULE_SETS = {
  "geoip-ru": "https://raw.githubusercontent.com/SagerNet/sing-geoip/rule-set/geoip-ru.srs",
  "geosite-category-ru": "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/geosite-category-ru.srs",
};
const RU_SUFFIX = ["ru", "su", "xn--p1ai", "xn--d1acj3b"];

const cleanList = (list) =>
  [...new Set((Array.isArray(list) ? list : String(list || "").split(/[\s,]+/)).map((x) => String(x).trim().toLowerCase().replace(/^\*?\./, "")).filter(Boolean))];

// outbound: one sing-box outbound, or an array of them for Auto (fastest, re-checked every 3 min).
// route: { mode: "all" | "ru", direct: [domains], proxied: [domains], apps: [process names], sets: { tag: file } }
function singboxConfig(outbound, { port, tun, route = {}, clash = 0, cache = "" }) {
  const list = Array.isArray(outbound) ? outbound : null;
  const outbounds = list
    ? [
        { type: "urltest", tag: "proxy", outbounds: list.map((_o, i) => `s${i}`), url: "https://www.gstatic.com/generate_204", interval: "3m", tolerance: 80 },
        ...list.map((o, i) => ({ ...o, tag: `s${i}` })),
      ]
    : [{ ...outbound, tag: "proxy" }];
  outbounds.push({ type: "direct", tag: "direct" });

  const direct = cleanList(route.direct);
  const proxied = cleanList(route.proxied);
  const apps = cleanList(route.apps).length ? (Array.isArray(route.apps) ? route.apps : String(route.apps).split(/,|\n/)).map((x) => String(x).trim()).filter(Boolean) : [];
  const ru = route.mode === "ru";
  const sets = ru ? Object.entries(route.sets || {}).map(([tag, file]) => ({ type: "local", tag, format: "binary", path: file })) : [];
  const directSuffix = [...direct, ...(ru ? RU_SUFFIX : [])];
  const siteSets = sets.filter((x) => x.tag.startsWith("geosite")).map((x) => x.tag);
  const ipSets = sets.filter((x) => x.tag.startsWith("geoip")).map((x) => x.tag);

  const rules = [{ action: "sniff" }, { protocol: "dns", action: "hijack-dns" }, { ip_is_private: true, outbound: "direct" }];
  if (tun && apps.length) rules.push({ process_name: apps, outbound: "direct" });
  if (proxied.length) rules.push({ domain_suffix: proxied, outbound: "proxy" });
  if (directSuffix.length) rules.push({ domain_suffix: directSuffix, outbound: "direct" });
  if (siteSets.length) rules.push({ rule_set: siteSets, outbound: "direct" });
  if (ipSets.length) rules.push({ rule_set: ipSets, outbound: "direct" });

  // Sites that go direct also resolve through the local DNS: a Russian CDN answers with a Russian IP.
  const dnsRules = [];
  if (proxied.length) dnsRules.push({ domain_suffix: proxied, server: "remote" });
  if (directSuffix.length) dnsRules.push({ domain_suffix: directSuffix, server: "local" });
  if (siteSets.length) dnsRules.push({ rule_set: siteSets, server: "local" });

  const cfg = {
    log: { level: "warn", timestamp: true },
    dns: {
      servers: [
        { type: "https", tag: "remote", server: "1.1.1.1", detour: "proxy" },
        { type: "local", tag: "local" },
      ],
      rules: dnsRules,
      final: "remote",
    },
    inbounds: [{ type: "mixed", tag: "mixed-in", listen: "127.0.0.1", listen_port: port }],
    outbounds,
    route: {
      rules,
      rule_set: sets,
      final: "proxy",
      auto_detect_interface: true,
      default_domain_resolver: "local",
    },
  };
  if (!dnsRules.length) delete cfg.dns.rules;
  if (!sets.length) delete cfg.route.rule_set;
  if (clash || cache) {
    cfg.experimental = {};
    // Local only, no secret needed: Desk reads traffic and the Auto choice from it.
    if (clash) cfg.experimental.clash_api = { external_controller: `127.0.0.1:${clash}` };
    if (cache) cfg.experimental.cache_file = { enabled: true, path: cache };
  }
  if (tun) {
    cfg.inbounds.unshift({
      type: "tun",
      tag: "tun-in",
      interface_name: "utun233",
      address: ["172.19.0.1/30"],
      auto_route: true,
      strict_route: true,
      stack: "system",
    });
  }
  return cfg;
}

// subscription-userinfo: upload=…; download=…; total=…; expire=… (bytes, unix seconds)
function parseUsage(info) {
  if (!info) return null;
  const get = (k) => Number((new RegExp(`${k}=(\\d+)`).exec(info) || [])[1]) || 0;
  const used = get("upload") + get("download");
  const total = get("total");
  const expire = get("expire");
  return used || total || expire ? { used, total, expire: expire ? expire * 1000 : 0 } : null;
}

// ---------- ~/.ssh/config hosts ----------

function sshHosts() {
  try {
    const text = fs.readFileSync(path.join(os.homedir(), ".ssh", "config"), "utf8");
    const hosts = [];
    for (const line of text.split("\n")) {
      const m = /^\s*Host\s+(.+)$/i.exec(line);
      if (!m) continue;
      for (const h of m[1].split(/\s+/)) if (h && !/[*?!]/.test(h)) hosts.push(h);
    }
    return [...new Set(hosts)];
  } catch (_error) {
    return [];
  }
}

// ---------- system proxy (networksetup) ----------

const KINDS = [
  { get: "-getwebproxy", set: "-setwebproxy", state: "-setwebproxystate", http: true },
  { get: "-getsecurewebproxy", set: "-setsecurewebproxy", state: "-setsecurewebproxystate", http: true },
  { get: "-getsocksfirewallproxy", set: "-setsocksfirewallproxy", state: "-setsocksfirewallproxystate", http: false },
];
const NS = "/usr/sbin/networksetup";

async function proxyServices() {
  const r = await run(NS, ["-listallnetworkservices"]);
  return r.out
    .split("\n")
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("*"));
}

function parseProxy(text) {
  const get = (k) => ((new RegExp(`^${k}:\\s*(.*)$`, "m").exec(text) || [])[1] || "").trim();
  return { on: get("Enabled") === "Yes", server: get("Server"), port: Number(get("Port")) || 0 };
}

// Run networksetup commands; when macOS wants an admin for them, ask once for the whole batch.
async function nsBatch(cmds) {
  const failed = [];
  for (const args of cmds) {
    const r = await run(NS, args);
    if (!r.ok || /requires admin|not authorized|Error/i.test(r.out + r.err)) failed.push(args);
  }
  if (!failed.length) return { ok: true };
  const script = failed.map((a) => [NS, ...a].map(shq).join(" ")).join(" ; ");
  const r = await run("/usr/bin/osascript", ["-e", `do shell script "${asq(script)}" with administrator privileges`], { timeout: 120000 });
  return r.ok ? { ok: true, admin: true } : { ok: false, error: /User canceled|-128/.test(r.err) ? "Cancelled" : r.err.trim() };
}

class VpnManager extends EventEmitter {
  constructor() {
    super();
    this.child = null; // sing-box or ssh we spawned
    this.rootPid = null; // sing-box started as root for TUN
    this.active = null; // { id, name, kind, mode, port }
    this.state = "idle"; // idle | connecting | on | error
    this.message = "";
    this.log = [];
    this.ip = null;
    this.pings = {};
    this.system = [];
    this.savedProxy = null;
    this.installing = false;
    this.data = this.load();
    this.recover();
  }

  load() {
    try {
      const d = JSON.parse(fs.readFileSync(FILE, "utf8"));
      return { subs: [], manual: [], ssh: [], prefs: {}, ...d };
    } catch (_error) {
      return { subs: [], manual: [], ssh: [], prefs: {} };
    }
  }

  save() {
    fs.mkdirSync(SUPPORT, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(this.data, null, 2), { mode: 0o600 });
    fs.chmodSync(FILE, 0o600);
  }

  prefs() {
    const p = this.data.prefs || {};
    return {
      mode: p.mode === "tun" ? "tun" : "proxy",
      port: Number(p.port) > 1024 && Number(p.port) < 65535 ? Number(p.port) : 2080,
      last: p.last || null,
      route: p.route === "ru" ? "ru" : "all", // all: everything through the tunnel · ru: Russian sites direct
      direct: cleanList(p.direct), // domains that always skip the tunnel
      proxied: cleanList(p.proxied), // domains that always go through it (beats "ru")
      apps: Array.isArray(p.apps) ? p.apps : [], // process names that skip it (Whole Mac mode)
    };
  }

  // Routing changes apply at once in Apps mode (a quiet reconnect). Whole Mac would ask for the
  // password twice, so there the page says "Reconnect to apply".
  async setPrefs(patch) {
    const next = { ...this.prefs() };
    if (patch.mode === "tun" || patch.mode === "proxy") next.mode = patch.mode;
    if (Number(patch.port) > 1024 && Number(patch.port) < 65535) next.port = Number(patch.port);
    if (patch.route === "ru" || patch.route === "all") next.route = patch.route;
    if (patch.direct != null) next.direct = cleanList(patch.direct);
    if (patch.proxied != null) next.proxied = cleanList(patch.proxied);
    if (patch.apps != null) next.apps = (Array.isArray(patch.apps) ? patch.apps : String(patch.apps).split(/,|\n/)).map((x) => String(x).trim()).filter(Boolean);
    const routing = ["route", "direct", "proxied", "apps"].some((k) => patch[k] != null);
    this.data.prefs = next;
    this.save();
    if (routing && this.state === "on" && this.active) {
      if (this.active.mode === "proxy") return this.connect(this.active.id, { mode: "proxy" });
      this.message = "Routing changed: reconnect to apply.";
      this.changed();
    }
    return this.status();
  }

  note(line) {
    const text = String(line).replace(/\s+$/, "");
    if (!text) return;
    this.log.push(text);
    if (this.log.length > 200) this.log.splice(0, this.log.length - 200);
    try {
      fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${text}\n`);
    } catch (_error) {
      // a convenience
    }
  }

  changed() {
    this.emit("change", this.snapshot());
  }

  servers() {
    const subs = this.data.subs.map((s) => ({ ...s, kind: "sub" }));
    const manual = { id: "manual", name: "Added by hand", kind: "manual", servers: this.data.manual };
    const ssh = {
      id: "ssh",
      name: "SSH tunnels",
      kind: "ssh",
      servers: [...new Set([...sshHosts(), ...this.data.ssh])].map((h) => ({ id: `ssh:${h}`, name: h, proto: "ssh", host: h, port: 22 })),
    };
    return [...subs, manual, ssh].filter((g) => g.servers.length || g.kind !== "manual");
  }

  find(id) {
    // auto:<group id> = every usable server of that group, sing-box keeps the fastest.
    if (String(id).startsWith("auto:")) {
      const g = this.servers().find((x) => `auto:${x.id}` === id);
      const list = g ? g.servers.filter((x) => x.outbound) : [];
      return list.length >= 2 ? { id, name: `Auto · ${g.name}`, proto: "auto", group: g.kind, outbounds: list.map((x) => x.outbound), names: list.map((x) => x.name) } : null;
    }
    for (const g of this.servers()) {
      const s = g.servers.find((x) => x.id === id);
      if (s) return { ...s, group: g.kind };
    }
    return null;
  }

  snapshot() {
    return {
      state: this.state,
      message: this.message,
      active: this.active,
      ip: this.ip,
      prefs: this.prefs(),
      system: this.system,
      groups: this.servers().map((g) => ({
        id: g.id,
        name: g.name,
        kind: g.kind,
        url: g.url || null,
        updated: g.updated || null,
        usage: parseUsage(g.info),
        auto: g.kind !== "ssh" && g.servers.filter((x) => x.outbound).length >= 2 ? `auto:${g.id}` : null,
        servers: g.servers.map(({ outbound, ...rest }) => ({ ...rest, ping: this.pings[rest.id] })),
      })),
      core: which("sing-box"),
      ssh: which("ssh"),
      installing: this.installing,
      traffic: this.traffic || null,
      log: this.log.slice(-40),
    };
  }

  // Live numbers from sing-box's local Clash API: speed, totals, and which server Auto picked.
  async poll() {
    const port = this.active && this.active.clash;
    if (!port || this.state !== "on") return;
    const get = (p) => run("/usr/bin/curl", ["-s", "-m", "1", `http://127.0.0.1:${port}${p}`], { timeout: 2000 }).then((r) => {
      try {
        return JSON.parse(r.out);
      } catch (_error) {
        return null;
      }
    });
    const c = await get("/connections");
    if (!c) return;
    const now = Date.now();
    const prev = this.traffic;
    const dt = prev ? Math.max(0.2, (now - prev.at) / 1000) : 1;
    const t = { at: now, up: c.uploadTotal || 0, down: c.downloadTotal || 0, conns: (c.connections || []).length };
    t.upRate = prev ? Math.max(0, (t.up - prev.up) / dt) : 0;
    t.downRate = prev ? Math.max(0, (t.down - prev.down) / dt) : 0;
    if (this.active.proto === "auto") {
      const g = await get("/proxies/proxy");
      const idx = g && /^s(\d+)$/.exec(g.now || "");
      if (idx && this.active.names) t.via = this.active.names[Number(idx[1])] || "";
    }
    this.traffic = t;
  }

  startPolling() {
    clearInterval(this.pollTimer);
    this.traffic = null;
    this.pollTimer = setInterval(() => this.poll().catch(() => {}), 1000);
  }

  stopPolling() {
    clearInterval(this.pollTimer);
    this.pollTimer = null;
    this.traffic = null;
  }

  // Rule sets for "Russia direct", downloaded once a week into Application Support. Returns
  // { tag: file } for the ones on disk; a failed download keeps the old file or skips the set.
  async ruleSets() {
    const out = {};
    for (const [tag, url] of Object.entries(RULE_SETS)) {
      const file = path.join(SUPPORT, `${tag}.srs`);
      let fresh = false;
      try {
        fresh = Date.now() - fs.statSync(file).mtimeMs < 7 * 86400000;
      } catch (_error) {
        fresh = false;
      }
      if (!fresh) {
        const tmp = `${file}.part`;
        const r = await run("/usr/bin/curl", ["-fsSL", "-m", "25", "-o", tmp, url], { timeout: 30000 });
        if (r.ok && fs.existsSync(tmp) && fs.statSync(tmp).size > 100) fs.renameSync(tmp, file);
        else {
          fs.rmSync(tmp, { force: true });
          this.note(`Rule set ${tag}: download failed${fs.existsSync(file) ? ", using the old copy" : ", .ru/.su/.рф only"}`);
        }
      }
      if (fs.existsSync(file)) out[tag] = file;
    }
    return out;
  }

  async systemList() {
    const r = await run("/usr/sbin/scutil", ["--nc", "list"]);
    const list = [];
    for (const line of r.out.split("\n")) {
      const m = /^\*?\s*\(([^)]+)\)\s+([0-9A-F-]{36})\s+(\S+)\s+\(([^)]*)\)\s+"([^"]+)"/.exec(line.trim());
      if (m) list.push({ status: m[1], on: m[1] === "Connected", busy: /ing$/.test(m[1]) && m[1] !== "Connected", uuid: m[2], type: m[3], bundle: m[4], name: m[5] });
    }
    this.system = list;
    return list;
  }

  async status(fresh) {
    await this.systemList();
    if (this.rootPid && !(await this.alive(this.rootPid))) {
      this.note("sing-box (whole Mac) is gone");
      this.rootPid = null;
      this.finish("The tunnel stopped. See the log.");
    }
    if (fresh) await this.checkIp();
    return this.snapshot();
  }

  async toggleSystem(name, on) {
    const svc = (await this.systemList()).find((s) => s.name === name);
    if (!svc) return this.snapshot();
    // Two tunnels at once fight over routes; take ours down first.
    if (on && (this.child || this.rootPid)) await this.disconnect();
    await run("/usr/sbin/scutil", ["--nc", on ? "start" : "stop", svc.uuid]);
    for (let i = 0; i < 16; i += 1) {
      await new Promise((r) => setTimeout(r, 500));
      const now = (await this.systemList()).find((s) => s.uuid === svc.uuid);
      if (now && now.on === on && !now.busy) break;
    }
    this.changed();
    this.checkIp();
    return this.snapshot();
  }

  // Text from the paste box: a subscription URL, links, a base64 blob, a happ://add/… or ssh user@host.
  async importText(text) {
    const t = String(text).trim();
    if (!t) return { ...this.snapshot(), added: 0 };
    if (/^happ:\/\/crypt/i.test(t)) {
      return { ...this.snapshot(), error: "This is a Happ encrypted link: only Happ can open it. Ask the provider for the plain subscription URL." };
    }
    const happ = /^happ:\/\/add\/(.+)$/i.exec(t);
    const url = happ ? happ[1] : /^https?:\/\/\S+$/i.test(t) ? t : null;
    if (url) return this.addSubscription(url);
    const ssh = /^ssh\s+(\S+)$/i.exec(t) || /^([\w.-]+@[\w.-]+)$/.exec(t);
    if (ssh) {
      this.data.ssh = [...new Set([...this.data.ssh, ssh[1]])];
      this.save();
      return { ...this.snapshot(), added: 1 };
    }
    const { servers, errors } = parseList(t);
    const have = new Set(this.data.manual.map((s) => s.id));
    const fresh = servers.filter((s) => !have.has(s.id));
    this.data.manual.push(...fresh);
    this.save();
    this.changed();
    return { ...this.snapshot(), added: fresh.length, error: !servers.length ? errors[0] || "No links found in that text." : errors.length ? `${errors.length} skipped: ${errors[0]}` : null };
  }

  async fetchText(url) {
    const r = await run("/usr/bin/curl", ["-fsSL", "-m", "20", "-A", UA, "-D", "-", url], { timeout: 25000 });
    if (!r.ok) throw new Error(r.err.trim() || "Could not download the subscription");
    const split = r.out.split(/\r?\n\r?\n/);
    // with redirects there are several header blocks; the body is after the last one
    let i = 0;
    while (i < split.length - 1 && /^HTTP\/[\d.]+ \d+/.test(split[i])) i += 1;
    const headers = split.slice(0, i).join("\n");
    const body = split.slice(i).join("\n\n");
    const title = /^profile-title:\s*(.+)$/im.exec(headers);
    let name = title ? title[1].trim() : "";
    if (/^base64:/.test(name)) name = b64(name.slice(7));
    const info = /^subscription-userinfo:\s*(.+)$/im.exec(headers);
    return { body, name, info: info ? info[1].trim() : null };
  }

  async addSubscription(url) {
    try {
      const { body, name, info } = await this.fetchText(url);
      const { servers, errors } = parseList(body);
      if (!servers.length) return { ...this.snapshot(), error: errors[0] || "The subscription has no servers Desk can use." };
      const id = hashId(url);
      const sub = { id, url, name: name || new URL(url).hostname, updated: Date.now(), info, servers };
      this.data.subs = [...this.data.subs.filter((s) => s.id !== id), sub];
      this.save();
      this.changed();
      return { ...this.snapshot(), added: servers.length, error: errors.length ? `${errors.length} skipped: ${errors[0]}` : null };
    } catch (error) {
      return { ...this.snapshot(), error: error.message };
    }
  }

  async refreshSubscription(id) {
    const sub = this.data.subs.find((s) => s.id === id);
    return sub ? this.addSubscription(sub.url) : this.snapshot();
  }

  remove(id) {
    this.data.subs = this.data.subs.filter((s) => s.id !== id);
    this.data.manual = this.data.manual.filter((s) => s.id !== id);
    if (String(id).startsWith("ssh:")) this.data.ssh = this.data.ssh.filter((h) => `ssh:${h}` !== id);
    if (id === "manual") this.data.manual = [];
    this.save();
    this.changed();
    return this.snapshot();
  }

  // TCP connect time: what Happ shows as ping. UDP protocols (hysteria2, tuic) get none.
  tcpPing(host, port) {
    return new Promise((resolve) => {
      const t0 = Date.now();
      const sock = net.connect({ host, port, timeout: 3000 });
      const done = (v) => {
        sock.destroy();
        resolve(v);
      };
      sock.once("connect", () => done(Date.now() - t0));
      sock.once("timeout", () => done(-1));
      sock.once("error", () => done(-1));
    });
  }

  // An ssh alias hides the real host and port; ssh -G prints what it would use.
  async sshTarget(alias) {
    const r = await run(which("ssh") || "/usr/bin/ssh", ["-G", alias], { timeout: 5000 });
    const get = (k) => ((new RegExp(`^${k} (.+)$`, "m").exec(r.out) || [])[1] || "").trim();
    return { host: get("hostname") || alias.replace(/^.*@/, ""), port: Number(get("port")) || 22 };
  }

  async pingAll() {
    const list = this.servers().flatMap((g) => g.servers);
    await Promise.all(
      list.map(async (s) => {
        if (s.proto === "hysteria2" || s.proto === "tuic") this.pings[s.id] = null;
        else if (s.proto === "ssh") {
          const t = await this.sshTarget(s.host);
          this.pings[s.id] = await this.tcpPing(t.host, t.port);
        } else this.pings[s.id] = await this.tcpPing(s.host, s.port);
      })
    );
    this.changed();
    return this.snapshot();
  }

  waitPort(port, ms) {
    const until = Date.now() + ms;
    return new Promise((resolve) => {
      const tryOnce = () => {
        const sock = net.connect({ host: "127.0.0.1", port });
        sock.once("connect", () => {
          sock.destroy();
          resolve(true);
        });
        sock.once("error", () => {
          sock.destroy();
          if (Date.now() > until) resolve(false);
          else setTimeout(tryOnce, 250);
        });
      };
      tryOnce();
    });
  }

  alive(pid) {
    return run("/bin/ps", ["-p", String(pid), "-o", "pid="]).then((r) => r.ok && r.out.trim() !== "");
  }

  async connect(id, opts) {
    const srv = this.find(id);
    if (!srv) return { ...this.snapshot(), error: "That server is gone." };
    if (this.child || this.rootPid) await this.disconnect();
    // A system VPN on at the same time sends our tunnel through it, or the other way round.
    const sys = (await this.systemList()).filter((s) => s.on);
    for (const s of sys) await run("/usr/sbin/scutil", ["--nc", "stop", s.uuid]);
    const prefs = this.prefs();
    const mode = srv.proto === "ssh" ? "proxy" : opts.mode === "tun" || opts.mode === "proxy" ? opts.mode : prefs.mode;
    const port = prefs.port;
    this.data.prefs = { ...prefs, last: id };
    this.save();
    this.log = [];
    this.ip = null;
    this.state = "connecting";
    this.message = `Connecting to ${srv.name}…`;
    this.active = { id, name: srv.name, proto: srv.proto, mode, port, since: null };
    this.changed();

    if (srv.proto === "ssh") {
      const ssh = which("ssh") || "/usr/bin/ssh";
      const args = ["-N", "-D", `127.0.0.1:${port}`, "-o", "ExitOnForwardFailure=yes", "-o", "ServerAliveInterval=20", "-o", "ServerAliveCountMax=3", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", srv.host];
      this.spawnChild(ssh, args);
    } else {
      const core = which("sing-box");
      if (!core) return this.fail("sing-box is not installed. Press Install sing-box.");
      fs.mkdirSync(SUPPORT, { recursive: true });
      const route = { mode: prefs.route, direct: prefs.direct, proxied: prefs.proxied, apps: prefs.apps, sets: prefs.route === "ru" ? await this.ruleSets() : {} };
      this.active.clash = port + 1;
      this.active.route = prefs.route;
      this.active.names = srv.names || null;
      const cfg = singboxConfig(srv.outbounds || srv.outbound, { port, tun: mode === "tun", route, clash: port + 1 });
      fs.writeFileSync(CONFIG, JSON.stringify(cfg, null, 2), { mode: 0o600 });
      const check = await run(core, ["check", "-c", CONFIG]);
      if (!check.ok) return this.fail(`The server's settings do not work in sing-box: ${(check.err || check.out).trim().split("\n").pop()}`);
      if (mode === "tun") {
        const cmd = `${shq(core)} run -c ${shq(CONFIG)} >> ${shq(LOG_FILE)} 2>&1 & echo $!`;
        const r = await run("/usr/bin/osascript", ["-e", `do shell script "${asq(cmd)}" with administrator privileges`], { timeout: 120000 });
        if (!r.ok) return this.fail(/-128|canceled/i.test(r.err) ? "Cancelled: the whole-Mac mode needs your password." : r.err.trim());
        this.rootPid = Number(r.out.trim()) || null;
      } else {
        this.spawnChild(core, ["run", "-c", CONFIG]);
      }
    }

    const up = await this.waitPort(port, srv.proto === "ssh" ? 15000 : 8000);
    if (!up || this.state !== "connecting") {
      if (this.state === "connecting") await this.stopProcesses();
      return this.fail(this.state === "error" ? this.message : `Did not come up. ${this.log.filter(Boolean).slice(-1)[0] || ""}`.trim());
    }
    if (mode === "proxy") {
      const set = await this.setSystemProxy(port, srv.proto !== "ssh");
      if (!set.ok) this.note(`System proxy: ${set.error}`);
    }
    this.state = "on";
    this.active.since = Date.now();
    if (this.active.clash) this.startPolling();
    this.message = mode === "tun" ? "Whole Mac goes through the tunnel." : "Apps that follow the system proxy go through the tunnel.";
    this.changed();
    await this.checkIp();
    if (this.ip && this.ip.error) {
      this.message = `Connected, but nothing comes back through it: ${this.ip.error}`;
      this.changed();
    }
    return this.snapshot();
  }

  spawnChild(cmd, args) {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    this.child = child;
    const onData = (chunk) => String(chunk).split("\n").forEach((l) => this.note(l));
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("error", (error) => this.note(error.message));
    child.on("exit", (code) => {
      if (this.child !== child) return;
      this.child = null;
      if (this.stopping) return;
      this.note(`exited with code ${code}`);
      this.restoreProxy().then(() => this.finish(this.lastError() || `The tunnel stopped (code ${code}).`));
    });
  }

  lastError() {
    const lines = this.log.filter((l) => /error|fatal|denied|refused|Permission|Could not|timed out/i.test(l));
    const last = lines[lines.length - 1];
    if (!last) return "";
    if (/Permission denied \(publickey/.test(last)) return "The server refused the SSH key. Desk connects with keys only (BatchMode).";
    if (/timed out|No route to host|Connection refused/i.test(last)) return `Could not reach the server from this network: ${last.replace(/^ssh:\s*/, "")}`;
    return last.slice(0, 200);
  }

  fail(message) {
    this.stopPolling();
    this.state = "error";
    this.message = message;
    this.active = null;
    this.changed();
    return { ...this.snapshot(), error: message };
  }

  finish(message) {
    this.stopPolling();
    this.active = null;
    this.state = message ? "error" : "idle";
    this.message = message || "";
    this.changed();
    this.checkIp();
  }

  async setSystemProxy(port, http) {
    const services = await proxyServices();
    const saved = {};
    for (const svc of services) {
      saved[svc] = {};
      for (const k of KINDS) saved[svc][k.get] = parseProxy((await run(NS, [k.get, svc])).out);
    }
    this.savedProxy = { port, saved };
    this.writeRecovery();
    const cmds = [];
    for (const svc of services) {
      for (const k of KINDS) {
        if (!http && k.http) continue; // ssh -D speaks SOCKS only
        cmds.push([k.set, svc, "127.0.0.1", String(port)]);
        cmds.push([k.state, svc, "on"]);
      }
    }
    return nsBatch(cmds);
  }

  async restoreProxy() {
    const sp = this.savedProxy;
    if (!sp) return { ok: true };
    const cmds = [];
    for (const [svc, kinds] of Object.entries(sp.saved)) {
      for (const k of KINDS) {
        const prev = kinds[k.get];
        if (prev && prev.on && !(prev.server === "127.0.0.1" && prev.port === sp.port)) {
          cmds.push([k.set, svc, prev.server, String(prev.port)]);
        } else {
          cmds.push([k.state, svc, "off"]);
        }
      }
    }
    const r = await nsBatch(cmds);
    if (r.ok) {
      this.savedProxy = null;
      this.writeRecovery();
    }
    return r;
  }

  // If Desk died with the proxy pointed at itself, the Mac would have no internet. Put it back.
  writeRecovery() {
    const file = path.join(SUPPORT, "vpn-proxy-restore.json");
    try {
      if (this.savedProxy) fs.writeFileSync(file, JSON.stringify(this.savedProxy));
      else fs.rmSync(file, { force: true });
    } catch (_error) {
      // best effort
    }
  }

  async recover() {
    const file = path.join(SUPPORT, "vpn-proxy-restore.json");
    let saved;
    try {
      saved = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (_error) {
      return;
    }
    if (await this.waitPort(saved.port, 300)) return; // something still serves it
    this.note("Desk stopped with the system proxy on; putting it back.");
    this.savedProxy = saved;
    await this.restoreProxy();
  }

  async stopProcesses() {
    this.stopping = true;
    const child = this.child;
    if (child) {
      await new Promise((resolve) => {
        const hard = setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch (_error) {
            // gone
          }
        }, 3000);
        child.once("exit", () => {
          clearTimeout(hard);
          resolve();
        });
        try {
          child.kill("SIGTERM");
        } catch (_error) {
          clearTimeout(hard);
          resolve();
        }
      });
      this.child = null;
    }
    if (this.rootPid) {
      const r = await run("/usr/bin/osascript", ["-e", `do shell script "kill ${Number(this.rootPid)}" with administrator privileges`], { timeout: 120000 });
      if (r.ok || !(await this.alive(this.rootPid))) this.rootPid = null;
    }
    this.stopping = false;
  }

  async disconnect() {
    if (!this.child && !this.rootPid && !this.savedProxy) {
      this.finish("");
      return this.snapshot();
    }
    this.message = "Disconnecting…";
    this.changed();
    await this.restoreProxy();
    await this.stopProcesses();
    if (this.rootPid) {
      this.message = "Still running: macOS needs your password to stop the whole-Mac tunnel.";
      this.changed();
      return this.snapshot();
    }
    this.finish("");
    return this.snapshot();
  }

  // Where the internet thinks you are. Through our proxy when it is up, since curl ignores the
  // system proxy. Cloudflare's trace: no account, no rate limit, gives the country.
  async checkIp() {
    const args = ["-s", "-m", "8", "https://1.1.1.1/cdn-cgi/trace"];
    const via = this.active && this.state === "on" && this.active.mode === "proxy" ? `socks5h://127.0.0.1:${this.active.port}` : null;
    if (via) args.unshift("-x", via);
    const t0 = Date.now();
    const r = await run("/usr/bin/curl", args, { timeout: 10000 });
    const get = (k) => ((new RegExp(`^${k}=(.*)$`, "m").exec(r.out) || [])[1] || "").trim();
    this.ip = r.ok && get("ip") ? { ip: get("ip"), country: get("loc"), colo: get("colo"), ms: Date.now() - t0, via: via ? "tunnel" : "direct", at: Date.now() } : { error: r.err.trim() || "No answer", via: via ? "tunnel" : "direct", at: Date.now() };
    this.changed();
    return this.ip;
  }

  installCore() {
    if (this.installing) return this.snapshot();
    const brew = which("brew");
    if (!brew) return { ...this.snapshot(), error: "Homebrew is not installed (brew.sh). Then press Install again." };
    this.installing = true;
    this.note("brew install sing-box");
    this.changed();
    const child = spawn(brew, ["install", "sing-box"], { env: { ...process.env, PATH: `${BIN_DIRS.join(":")}:${process.env.PATH || ""}`, HOMEBREW_NO_AUTO_UPDATE: "1" } });
    const onData = (chunk) => String(chunk).split("\n").forEach((l) => this.note(l));
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => {
      this.installing = false;
      this.message = code === 0 ? "sing-box is installed." : "Install failed, see the log.";
      this.changed();
    });
    child.on("error", (error) => {
      this.installing = false;
      this.note(error.message);
      this.changed();
    });
    return this.snapshot();
  }

  // On quit: no time to wait for an answer. Put the proxy back synchronously and stop the child.
  kill() {
    const sp = this.savedProxy;
    let failed = false;
    if (sp) {
      for (const [svc, kinds] of Object.entries(sp.saved)) {
        for (const k of KINDS) {
          const prev = kinds[k.get];
          try {
            if (prev && prev.on && !(prev.server === "127.0.0.1" && prev.port === sp.port)) execFileSync(NS, [k.set, svc, prev.server, String(prev.port)]);
            else execFileSync(NS, [k.state, svc, "off"]);
          } catch (_error) {
            failed = true; // recover() on the next start finishes the job
          }
        }
      }
      if (!failed) {
        this.savedProxy = null;
        this.writeRecovery();
      }
    }
    if (this.child) {
      this.stopping = true;
      try {
        this.child.kill("SIGTERM");
      } catch (_error) {
        // gone
      }
    }
  }
}

module.exports = { VpnManager, parseLink, parseList, parseUsage, singboxConfig };
