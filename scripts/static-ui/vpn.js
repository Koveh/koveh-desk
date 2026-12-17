"use strict";

// VPN: system VPNs (Happ and friends) in one click, and your own tunnel the way Happ or Hiddify
// do it: paste a subscription or links, pick a server by ping, connect. Work is in src/lib/vpn.js.
(function () {
  const MODES = [
    { id: "proxy", title: "Apps", note: "System proxy: browsers and most apps. No password. Terminals use the line below." },
    { id: "tun", title: "Whole Mac", note: "Every app and DNS through the tunnel (TUN). macOS asks for your password to connect and to stop." },
  ];

  function h(tag, attrs, kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "value") n.value = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2).toLowerCase(), v);
      else n.setAttribute(k, v === true ? "" : String(v));
    }
    (kids || []).forEach((k) => k != null && n.appendChild(typeof k === "string" ? document.createTextNode(k) : k));
    return n;
  }

  const flag = (cc) =>
    /^[A-Z]{2}$/.test(cc || "") ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "";
  const ago = (t) => {
    if (!t) return "";
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
  };
  const since = (t) => {
    if (!t) return "";
    const s = Math.round((Date.now() - t) / 1000);
    return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  };
  const bytes = (n) => {
    const v = Number(n) || 0;
    if (v < 1024) return `${Math.round(v)} B`;
    if (v < 1048576) return `${(v / 1024).toFixed(v < 10240 ? 1 : 0)} KB`;
    if (v < 1073741824) return `${(v / 1048576).toFixed(v < 10485760 ? 1 : 0)} MB`;
    return `${(v / 1073741824).toFixed(1)} GB`;
  };
  const ROUTES = [
    { id: "all", title: "Everything", note: "Every site goes through the VPN." },
    { id: "ru", title: "Russia direct", note: "Russian sites and IPs (.ru, .su, .рф, Yandex, VK, banks, Gosuslugi…) skip the VPN, the rest goes through it. Like Hiddify's Region: Russia." },
  ];
  const PROTO = { vless: "VLESS", vmess: "VMess", trojan: "Trojan", ss: "Shadowsocks", hysteria2: "Hysteria2", tuic: "TUIC", ssh: "SSH", auto: "Auto" };

  class Vpn {
    constructor(api) {
      this.api = api;
      this.s = null;
      this.paste = "";
      this.note = "";
      this.busy = "";
      this.el = h("div", { class: "vpn stack" });
      if (api.onVpn) api.onVpn((s) => { this.s = s; if (this.el.isConnected) this.draw(); });
      this.draw();
    }

    async show() {
      this.s = await this.api.vpnStatus(!this.s || !this.s.ip);
      this.draw();
      clearInterval(this.timer);
      // the uptime ticks; system VPNs can change from their own apps
      let tick = 0;
      this.timer = setInterval(async () => {
        if (!this.el.isConnected) return clearInterval(this.timer);
        tick += 1;
        const on = this.s && this.s.state === "on";
        if (!on && tick % 5) return; // 1 s while connected (live speed), 5 s otherwise
        this.s = await this.api.vpnStatus(false);
        if (!this.el.contains(document.activeElement)) this.draw();
        else if (this.trafficEl) this.trafficEl.textContent = this.trafficText();
      }, 1000);
    }

    leave() {
      clearInterval(this.timer);
    }

    async act(label, fn) {
      this.busy = label;
      this.draw();
      try {
        const r = await fn();
        if (r && r.groups) this.s = r;
        this.note = (r && r.error) || "";
        return r;
      } finally {
        this.busy = "";
        this.draw();
      }
    }

    trafficText() {
      const s = this.s;
      const t = s && s.traffic;
      if (!(s && s.state === "on" && t)) return "";
      const bits = [`↓ ${bytes(t.downRate)}/s`, `↑ ${bytes(t.upRate)}/s`, `${bytes(t.down + t.up)} this session`];
      if (t.via) bits.push(`fastest now: ${t.via}`);
      return bits.join(" · ");
    }
    header() {
      const s = this.s;
      const on = s.state === "on" && s.active;
      const sysOn = s.system.filter((x) => x.on);
      const ip = s.ip;
      const where = ip && ip.ip ? `${flag(ip.country)} ${ip.country} · ${ip.ip}${ip.via === "tunnel" ? " · through the tunnel" : ""}` : ip && ip.error ? `No internet answer: ${ip.error}` : "Checking…";
      const title = on
        ? `${s.active.name}`
        : s.state === "connecting"
          ? s.message
          : sysOn.length
            ? `${sysOn.map((x) => x.name).join(", ")} is on`
            : "Not connected";
      const last = s.prefs.last && this.findServer(s.prefs.last);
      const button = on || s.state === "connecting"
        ? h("button", { class: "btn btn-primary", type: "button", disabled: Boolean(this.busy) || undefined, onClick: () => this.act("disconnect", () => this.api.vpnDisconnect()) }, [this.busy === "disconnect" ? "Stopping…" : "Disconnect"])
        : last
          ? h("button", { class: "btn btn-primary", type: "button", disabled: Boolean(this.busy) || undefined, onClick: () => this.connect(last.id) }, [`Connect · ${last.name}`])
          : null;
      return h("section", { class: "card" }, [h("div", { class: "card-body row" }, [
        h("div", { class: "row-main" }, [
          h("p", { class: "status-label" }, [on ? `${PROTO[s.active.proto] || s.active.proto} · ${s.active.mode === "tun" ? "whole Mac" : "apps"}${s.active.route === "ru" ? " · Russia direct" : ""} · ${since(s.active.since)}` : "VPN"]),
          h("p", { class: "status-title" }, [title]),
          h("p", { class: `hint${s.state === "error" ? " tv-error" : ""}` }, [s.state === "error" ? s.message : where]),
          s.state === "error" ? h("p", { class: "hint" }, [where]) : null,
          on ? (this.trafficEl = h("p", { class: "hint mono" }, [this.trafficText()])) : null,
        ]),
        h("div", { class: "row-actions" }, [
          h("button", { class: "btn", type: "button", title: "Ask the internet where you are", onClick: () => this.act("ip", async () => { await this.api.vpnIp(); return this.api.vpnStatus(false); }) }, [this.busy === "ip" ? "…" : "Check IP"]),
          button,
        ]),
      ])]);
    }

    findServer(id) {
      for (const g of (this.s && this.s.groups) || []) {
        const x = g.servers.find((sv) => sv.id === id);
        if (x) return x;
      }
      return null;
    }

    async connect(id) {
      const r = await this.act(`c:${id}`, () => this.api.vpnConnect(id, {}));
      if (r && r.error) this.note = r.error;
      this.draw();
    }

    systemCard() {
      const s = this.s;
      const rows = s.system.map((v) =>
        h("div", { class: "group-row" }, [
          h("span", { class: `dot${v.on ? " dot-on" : v.busy ? " dot-warn" : ""}` }),
          h("div", { class: "row-main" }, [h("p", { class: "row-title" }, [v.name]), h("p", { class: "hint" }, [v.status])]),
          h("button", {
            class: `btn btn-sm${v.on ? " btn-primary" : ""}`,
            type: "button",
            disabled: Boolean(this.busy) || undefined,
            onClick: () => this.act(`s:${v.name}`, () => this.api.vpnSystem(v.name, !v.on)),
          }, [this.busy === `s:${v.name}` ? "…" : v.on ? "Disconnect" : "Connect"]),
        ])
      );
      return h("section", { class: "card" }, [h("div", { class: "card-body stack-tight" }, [
        h("div", { class: "row" }, [
          h("p", { class: "status-label" }, ["System VPNs"]),
          h("button", { class: "btn btn-sm", type: "button", onClick: () => this.api.sysPane("vpn") }, ["VPN settings"]),
        ]),
        ...(rows.length ? rows : [h("p", { class: "hint" }, ["None. Apps like Happ, WireGuard or Outline add theirs to System Settings › VPN."])]),
        h("p", { class: "hint" }, ["They keep their own servers: Desk only switches them. Happ's server is the one picked in Happ."]),
      ])]);
    }

    ownCard() {
      const s = this.s;
      const mode = MODES.find((m) => m.id === s.prefs.mode) || MODES[0];
      const box = h("textarea", {
        class: "field mono",
        rows: "3",
        placeholder: "Subscription URL (https://…), vless:// vmess:// trojan:// ss:// hysteria2:// tuic:// links, or ssh user@host",
        onInput: (e) => { this.paste = e.target.value; },
      });
      box.value = this.paste;
      const add = h("button", {
        class: "btn btn-primary",
        type: "button",
        disabled: Boolean(this.busy) || undefined,
        onClick: async () => {
          const r = await this.act("add", () => this.api.vpnImport(this.paste));
          if (r && !r.error) this.paste = "";
          if (r && r.added != null && !r.error) this.note = `Added ${r.added}.`;
          this.draw();
        },
      }, [this.busy === "add" ? "Adding…" : "Add"]);

      const groups = s.groups.map((g) => {
        const head = h("div", { class: "row" }, [
          h("div", { class: "row-main" }, [
            h("p", { class: "row-title" }, [g.name]),
            g.kind === "sub" ? h("p", { class: "hint" }, [[
              `${g.servers.length} servers`,
              g.usage && g.usage.total ? `${bytes(g.usage.used)} of ${bytes(g.usage.total)} used` : g.usage && g.usage.used ? `${bytes(g.usage.used)} used` : "",
              g.usage && g.usage.expire ? `${g.usage.expire < Date.now() ? "expired" : "until"} ${new Date(g.usage.expire).toLocaleDateString()}` : "",
              `updated ${ago(g.updated)}`,
            ].filter(Boolean).join(" · ")]) : g.kind === "ssh" ? h("p", { class: "hint" }, ["Your own server as the way out: ssh -D, nothing to install there. Hosts from ~/.ssh/config, key login."]) : null,
          ]),
          h("div", { class: "row-actions" }, [
            g.kind === "sub" ? h("button", { class: "btn btn-sm", type: "button", onClick: () => this.act(`r:${g.id}`, () => this.api.vpnRefresh(g.id)) }, [this.busy === `r:${g.id}` ? "…" : "Update"]) : null,
            g.kind !== "ssh" ? h("button", { class: "btn btn-sm", type: "button", onClick: () => this.act("rm", () => this.api.vpnRemove(g.id)) }, ["Remove"]) : null,
          ]),
        ]);
        const rows = g.servers.map((sv) => {
          const active = s.active && s.active.id === sv.id;
          const ping = sv.ping == null ? "" : sv.ping < 0 ? "no answer" : `${sv.ping} ms`;
          const needsCore = sv.proto !== "ssh" && !s.core;
          return h("div", { class: `group-row${active ? " vpn-active" : ""}` }, [
            h("span", { class: `dot${active && s.state === "on" ? " dot-on" : sv.ping < 0 ? " dot-bad" : ""}` }),
            h("div", { class: "row-main" }, [
              h("p", { class: "row-title" }, [sv.name]),
              h("p", { class: "hint" }, [[PROTO[sv.proto] || sv.proto, ping].filter(Boolean).join(" · ")]),
            ]),
            h("button", {
              class: `btn btn-sm${active ? " btn-primary" : ""}`,
              type: "button",
              disabled: Boolean(this.busy) || needsCore || undefined,
              title: needsCore ? "Install sing-box first" : undefined,
              onClick: () => (active ? this.act("disconnect", () => this.api.vpnDisconnect()) : this.connect(sv.id)),
            }, [this.busy === `c:${sv.id}` ? "Connecting…" : active ? "Disconnect" : "Connect"]),
          ]);
        });
        if (g.auto) {
          const active = s.active && s.active.id === g.auto;
          rows.unshift(h("div", { class: `group-row${active ? " vpn-active" : ""}` }, [
            h("span", { class: `dot${active && s.state === "on" ? " dot-on" : ""}` }),
            h("div", { class: "row-main" }, [
              h("p", { class: "row-title" }, ["Auto · fastest"]),
              h("p", { class: "hint" }, [active && s.traffic && s.traffic.via ? `Now: ${s.traffic.via}` : "Checks every server every 3 min and switches to the fastest one that answers."]),
            ]),
            h("button", {
              class: `btn btn-sm${active ? " btn-primary" : ""}`,
              type: "button",
              disabled: Boolean(this.busy) || !s.core || undefined,
              onClick: () => (active ? this.act("disconnect", () => this.api.vpnDisconnect()) : this.connect(g.auto)),
            }, [this.busy === `c:${g.auto}` ? "Connecting…" : active ? "Disconnect" : "Connect"]),
          ]));
        }
        return h("div", { class: "stack-tight vpn-group" }, [head, ...(rows.length ? rows : [h("p", { class: "hint" }, ["No hosts in ~/.ssh/config. Paste ssh user@host above."])])]);
      });

      return h("section", { class: "card" }, [h("div", { class: "card-body stack-tight" }, [
        h("div", { class: "row" }, [
          h("p", { class: "status-label" }, ["Own servers"]),
          h("div", { class: "row-actions" }, [
            h("div", { class: "segmented" }, MODES.map((m) =>
              h("button", { type: "button", class: `seg${m.id === mode.id ? " seg-on" : ""}`, title: m.note, onClick: async () => { this.s = await this.api.vpnSet({ mode: m.id }); this.draw(); } }, [m.title])
            )),
            h("button", { class: "btn btn-sm", type: "button", disabled: Boolean(this.busy) || undefined, onClick: () => this.act("ping", () => this.api.vpnPing()) }, [this.busy === "ping" ? "Pinging…" : "Ping all"]),
          ]),
        ]),
        h("p", { class: "hint" }, [mode.note]),
        box,
        h("div", { class: "row" }, [h("p", { class: `hint${this.note && !/^Added/.test(this.note) ? " tv-error" : ""}` }, [this.note || "From Happ: Share › Copy subscription link. happ://add/… works too; happ://crypt… only opens in Happ."]), add]),
        ...groups,
      ])]);
    }

    routeCard() {
      const s = this.s;
      const p = s.prefs;
      const route = ROUTES.find((r) => r.id === p.route) || ROUTES[0];
      const save = (patch) => this.act("route", () => this.api.vpnSet(patch));
      const list = (key, label, placeholder) => {
        const box = h("input", {
          class: "field mono",
          type: "text",
          placeholder,
          onChange: (e) => save({ [key]: e.target.value }),
        });
        box.value = (p[key] || []).join(", ");
        return h("div", { class: "stack-tight" }, [h("p", { class: "hint" }, [label]), box]);
      };
      const tunOn = s.state === "on" && s.active && s.active.mode === "tun";
      const pending = s.state === "on" && /reconnect to apply/i.test(s.message || "");
      return h("section", { class: "card" }, [h("div", { class: "card-body stack-tight" }, [
        h("div", { class: "row" }, [
          h("p", { class: "status-label" }, ["Split tunneling"]),
          h("div", { class: "segmented" }, ROUTES.map((r) =>
            h("button", { type: "button", class: `seg${r.id === route.id ? " seg-on" : ""}`, title: r.note, onClick: () => save({ route: r.id }) }, [r.title])
          )),
        ]),
        h("p", { class: "hint" }, [route.note]),
        list("direct", "Always direct (skip the VPN): domains, subdomains included", "sberbank.ru, my-company.com"),
        list("proxied", "Always through the VPN, even in Russia direct", "youtube.com, instagram.com, habr.ru"),
        list("apps", "Apps that skip the VPN (Whole Mac mode): process names as in Activity Monitor", "Telegram, zoom.us, Microsoft Teams"),
        pending
          ? h("div", { class: "row" }, [
              h("p", { class: "hint" }, ["Routing changed. Whole Mac mode needs a reconnect (and your password) to apply it."]),
              h("button", { class: "btn btn-sm btn-primary", type: "button", onClick: () => this.connect(s.active.id) }, ["Reconnect"]),
            ])
          : h("p", { class: "hint" }, [tunOn || p.mode === "tun" ? "Works for sing-box servers. SSH tunnels always send everything." : "In Apps mode changes apply at once. App rules need Whole Mac mode."]),
      ])]);
    }
    coreCard() {
      const s = this.s;
      if (s.core) return null;
      const any = s.groups.some((g) => g.kind !== "ssh" && g.servers.length);
      return h("section", { class: "card" }, [h("div", { class: "card-body row" }, [
        h("div", { class: "row-main" }, [
          h("p", { class: "status-label" }, ["sing-box is not installed"]),
          h("p", {}, [any ? "Your servers need it: it is the open-source engine Hiddify uses, run on this Mac." : "Needed for vless, vmess, trojan, ss, hysteria2 and tuic. SSH tunnels work without it."]),
        ]),
        h("button", { class: "btn btn-primary", type: "button", disabled: s.installing || undefined, onClick: () => this.act("install", () => this.api.vpnInstallCore()) }, [s.installing ? "Installing…" : "Install sing-box"]),
      ])]);
    }

    terminalCard() {
      const s = this.s;
      if (!(s.state === "on" && s.active && s.active.mode === "proxy")) return null;
      const p = s.active.port;
      const line = s.active.proto === "ssh"
        ? `export all_proxy=socks5h://127.0.0.1:${p}`
        : `export https_proxy=http://127.0.0.1:${p} http_proxy=http://127.0.0.1:${p} all_proxy=socks5h://127.0.0.1:${p}`;
      return h("section", { class: "card" }, [h("div", { class: "card-body row" }, [
        h("div", { class: "row-main" }, [
          h("p", { class: "status-label" }, ["Terminal and scripts"]),
          h("p", { class: "mono" }, [line]),
        ]),
        h("button", { class: "btn btn-sm", type: "button", onClick: () => { navigator.clipboard.writeText(line); this.note = "Copied."; this.draw(); } }, ["Copy"]),
      ])]);
    }

    draw() {
      const s = this.s;
      this.el.replaceChildren();
      if (!s) {
        this.el.appendChild(h("p", { class: "muted" }, ["Loading…"]));
        return;
      }
      [this.header(), this.systemCard(), this.coreCard(), this.ownCard(), this.routeCard(), this.terminalCard()].forEach((n) => n && this.el.appendChild(n));
      if (s.log && s.log.length) {
        this.el.appendChild(h("details", { class: "tv-log" }, [h("summary", { class: "muted" }, ["Log"]), h("pre", {}, [s.log.join("\n")])]));
      }
    }
  }

  window.DeskPages.register({
    id: "vpn",
    section: "Share",
    title: "VPN",
    subtitle: "Happ and other VPNs in one click, or your own servers: subscriptions, vless links, SSH.",
    icon: {
      color: "linear-gradient(180deg,#4fd1a5,#1f9d74)",
      path: "M12 2 4 5v6c0 5 3.4 9.6 8 11 4.6-1.4 8-6 8-11V5l-8-3zm0 2.2 6 2.25V11c0 3.9-2.5 7.5-6 8.8-3.5-1.3-6-4.9-6-8.8V6.45l6-2.25z",
    },
    full: false,
    create: (api) => new Vpn(api),
  });
})();
