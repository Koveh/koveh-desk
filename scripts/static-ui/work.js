"use strict";

// Work: what is on your plate in Jira, Notion and Bitbucket, in one place. Read-only; a row
// opens the item in the browser. Tokens go to the main process (src/lib/worktools.js), which
// keeps them encrypted and never hands them back.
(function () {
  const SERVICES = [
    {
      id: "jira",
      title: "Jira",
      what: "Open issues assigned to you.",
      fields: [
        { id: "site", label: "Site", placeholder: "yourteam.atlassian.net" },
        { id: "email", label: "Atlassian email", placeholder: "you@company.com" },
        { id: "token", label: "API token", placeholder: "ATATT…", secret: true },
      ],
      help: "https://id.atlassian.com/manage-profile/security/api-tokens",
      helpText: "Create an API token",
      cols: ["Key", "Summary", "Status", "Project"],
    },
    {
      id: "notion",
      title: "Notion",
      what: "Pages and databases you share with the integration, last edited first.",
      fields: [{ id: "token", label: "Integration secret", placeholder: "ntn_…", secret: true }],
      help: "https://www.notion.so/profile/integrations",
      helpText: "Create an internal integration",
      note: "Then in Notion open a page › ••• › Connections › add the integration. Its subpages come too.",
      cols: ["Type", "Title", "", "Where"],
    },
    {
      id: "bitbucket",
      title: "Bitbucket",
      what: "Open pull requests you wrote, and the ones waiting for your review.",
      fields: [
        { id: "email", label: "Atlassian email", placeholder: "you@company.com" },
        { id: "token", label: "API token", placeholder: "ATATT…", secret: true },
      ],
      help: "https://id.atlassian.com/manage-profile/security/api-tokens",
      helpText: "Create an API token with scopes",
      note: "Pick Bitbucket and the read scopes: account, repository, pull request.",
      cols: ["PR", "Title", "", "Repository"],
    },
  ];
  const STALE_MS = 2 * 60 * 1000;

  function h(tag, attrs, kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2).toLowerCase(), v);
      else n.setAttribute(k, v === true ? "" : String(v));
    }
    (kids || []).forEach((k) => k != null && n.appendChild(typeof k === "string" ? document.createTextNode(k) : k));
    return n;
  }

  function ago(iso) {
    const t = Date.parse(iso);
    if (!t) return "";
    const s = (Date.now() - t) / 1000;
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min`;
    if (s < 86400) return `${Math.floor(s / 3600)} h`;
    if (s < 86400 * 7) return `${Math.floor(s / 86400)} d`;
    return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  class Work {
    constructor(api) {
      this.api = api;
      this.tab = "jira";
      try { this.tab = localStorage.getItem("koveh-work-tab") || "jira"; } catch (_e) { /* convenience only */ }
      this.status = {};
      this.data = {}; // id -> { items, error, at, loading }
      this.filter = "";
      this.form = {}; // id -> { field: value }, kept while you switch tabs
      this.el = h("div", { class: "work stack" });
    }

    async show() {
      this.status = (await this.api.workStatus()) || {};
      this.draw();
      this.load(this.tab);
    }

    leave() {}

    async load(id, force) {
      const d = this.data[id];
      if (!this.status[id] || !this.status[id].connected) return;
      if (!force && d && (d.loading || Date.now() - d.at < STALE_MS)) return;
      this.data[id] = { ...(d || {}), loading: true };
      this.draw();
      const res = await this.api.workItems(id);
      this.data[id] = res && res.ok ? { items: res.items, at: Date.now() } : { items: (d && d.items) || [], error: (res && res.error) || "Did not load.", at: Date.now() };
      this.draw();
    }

    pick(id) {
      this.tab = id;
      this.filter = "";
      try { localStorage.setItem("koveh-work-tab", id); } catch (_e) { /* convenience only */ }
      this.draw();
      this.load(id);
    }

    draw() {
      const svc = SERVICES.find((s) => s.id === this.tab) || SERVICES[0];
      const st = this.status[svc.id] || {};
      const tabs = h("div", { class: "segmented" }, SERVICES.map((s) =>
        h("button", { type: "button", class: `seg${s.id === svc.id ? " seg-on" : ""}`, onClick: () => this.pick(s.id) }, [
          (this.status[s.id] || {}).connected ? h("span", { class: "dot dot-on work-dot" }) : null,
          s.title,
        ])
      ));
      this.el.replaceChildren(tabs, st.connected ? this.listView(svc, st) : this.setupView(svc));
    }

    setupView(svc) {
      const values = (this.form[svc.id] = this.form[svc.id] || {});
      const err = h("p", { class: "work-error" });
      const connect = async (btn) => {
        btn.disabled = true;
        btn.textContent = "Checking…";
        err.textContent = "";
        const res = await this.api.workConnect(svc.id, values);
        btn.disabled = false;
        btn.textContent = "Connect";
        if (!res || !res.ok) { err.textContent = (res && res.error) || "Did not connect."; return; }
        this.status = res.status;
        this.form[svc.id] = {};
        this.draw();
        this.load(svc.id, true);
      };
      const button = h("button", { class: "btn btn-primary", type: "button", onClick: (e) => connect(e.currentTarget) }, ["Connect"]);
      return h("section", { class: "card" }, [h("div", { class: "card-body stack" }, [
        h("p", { class: "status-label" }, [`Connect ${svc.title}`]),
        h("p", { class: "muted" }, [svc.what, " Read-only: Desk never changes anything there."]),
        ...svc.fields.map((f) => h("label", { class: "work-field" }, [
          h("span", {}, [f.label]),
          h("input", {
            class: "field",
            type: f.secret ? "password" : "text",
            placeholder: f.placeholder,
            value: values[f.id] || "",
            autocomplete: "off",
            spellcheck: "false",
            onInput: (e) => { values[f.id] = e.target.value; },
            onKeydown: (e) => { if (e.key === "Enter") connect(button); },
          }),
        ])),
        h("p", { class: "muted" }, [
          h("a", { href: "#", class: "work-link", onClick: (e) => { e.preventDefault(); this.api.openUrl(svc.help); } }, [`${svc.helpText} ↗`]),
          svc.note ? ` ${svc.note}` : "",
        ]),
        h("div", { class: "row" }, [button]),
        err,
        h("p", { class: "hint" }, ["The token is encrypted with your Mac's Keychain and stays on this Mac."]),
      ])]);
    }

    listView(svc, st) {
      const d = this.data[svc.id] || {};
      const q = this.filter.toLowerCase();
      const items = (d.items || []).filter((i) => !q || `${i.key} ${i.title} ${i.state} ${i.group} ${i.extra}`.toLowerCase().includes(q));
      const search = h("input", {
        class: "field work-search",
        type: "search",
        placeholder: `Filter ${(d.items || []).length} items`,
        value: this.filter,
        onInput: (e) => {
          this.filter = e.target.value;
          const pos = e.target.selectionStart;
          this.draw();
          const next = this.el.querySelector(".work-search");
          next.focus();
          next.setSelectionRange(pos, pos);
        },
      });
      const [c1, c2, c3, c4] = svc.cols;
      const cols = [
        { label: c1, width: "92px" },
        { label: c2, width: "minmax(0,1fr)" },
        { label: c3, width: c3 ? "110px" : "0px" },
        { label: c4, width: "160px" },
        { label: "Updated", width: "72px", right: true },
      ];
      const head = h("div", { class: "dt-row dt-head" }, cols.map((c) => h("span", { class: `dt-cell${c.right ? " dt-right" : ""}` }, [c.label])));
      const rows = items.map((i) =>
        h("div", { class: "dt-row dt-click", title: i.url, onClick: () => i.url && this.api.openUrl(i.url) }, [
          h("span", { class: "dt-cell work-key" }, [i.key]),
          h("span", { class: "dt-cell" }, [h("span", { class: "dt-name" }, [i.title])]),
          h("span", { class: "dt-cell" }, [i.state ? h("span", { class: `work-state${i.state === "To review" ? " work-hot" : ""}` }, [i.state]) : ""]),
          h("span", { class: "dt-cell" }, [h("span", { class: "dt-name muted" }, [i.group])]),
          h("span", { class: "dt-cell dt-right muted" }, [ago(i.updated)]),
        ])
      );
      const empty = d.loading && !d.items ? "Loading…" : q ? "Nothing matches." : "Nothing open. Nice.";
      return h("div", { class: "stack" }, [
        h("div", { class: "row work-top" }, [
          h("p", { class: "muted", style: "flex:1" }, [`${st.who || svc.title}${st.site ? ` · ${st.site}` : ""}`]),
          search,
          h("button", { class: "btn btn-sm", type: "button", disabled: d.loading || null, onClick: () => this.load(svc.id, true) }, [d.loading ? "Loading…" : "Refresh"]),
          h("button", { class: "btn btn-sm btn-ghost", type: "button", title: `Forget the ${svc.title} token on this Mac`, onClick: async () => {
            this.status = await this.api.workDisconnect(svc.id);
            delete this.data[svc.id];
            this.draw();
          } }, ["Disconnect"]),
        ]),
        d.error ? h("p", { class: "work-error" }, [d.error]) : null,
        h("div", { class: "dtable", style: `--dt-cols:${cols.map((c) => c.width).join(" ")}` }, [
          head,
          ...(rows.length ? rows : [h("div", { class: "dt-empty" }, [empty])]),
        ]),
      ]);
    }
  }

  window.DeskPages.register({
    id: "work",
    section: "Work",
    title: "Work",
    subtitle: "Jira issues, Notion pages and Bitbucket pull requests in one list. Read-only.",
    icon: {
      color: "linear-gradient(180deg,#4c9bff,#2463eb)",
      path: "M9 4h6a2 2 0 0 1 2 2v1h2.5A1.5 1.5 0 0 1 21 8.5V12H3V8.5A1.5 1.5 0 0 1 4.5 7H7V6a2 2 0 0 1 2-2zm0 2v1h6V6H9zM3 13.5h7V15a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-1.5h7v5A1.5 1.5 0 0 1 19.5 20h-15A1.5 1.5 0 0 1 3 18.5v-5z",
    },
    full: false,
    create: (api) => new Work(api),
  });
})();
