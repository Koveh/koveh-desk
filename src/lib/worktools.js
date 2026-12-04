const { safeStorage } = require("electron");
const fs = require("fs");
const https = require("https");
const path = require("path");

// Work: read-only views of Jira, Notion and Bitbucket with the user's own tokens.
//   Jira Cloud   site + Atlassian email + API token (id.atlassian.com > Security > API tokens)
//   Notion       internal integration secret (notion.so/my-integrations), pages shared with it
//   Bitbucket    Atlassian email + Bitbucket API token (scopes: read account, repository, pull request)
// Tokens are encrypted with the Keychain (safeStorage) before they touch disk; the page only
// gets "connected as …" and the items, never a token. Nothing is written to those services.
const SERVICES = {
  jira: { fields: ["site", "email", "token"], secret: "token" },
  notion: { fields: ["token"], secret: "token" },
  bitbucket: { fields: ["email", "token"], secret: "token" },
};

function call(url, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = https.request(url, {
      method,
      headers: { accept: "application/json", ...(data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {}), ...headers },
      timeout: 20000,
    }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        let json = null;
        try { json = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch (_error) { json = null; }
        resolve({ status: res.statusCode, json });
      });
    });
    req.on("timeout", () => req.destroy(new Error("timed out")));
    req.on("error", reject);
    req.end(data || undefined);
  });
}

const basic = (user, token) => `Basic ${Buffer.from(`${user}:${token}`).toString("base64")}`;

// "acme", "acme.atlassian.net" or "https://acme.atlassian.net/jira" all become acme.atlassian.net.
function jiraHost(site) {
  const s = String(site || "").trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
  const host = s.includes(".") ? s : `${s}.atlassian.net`;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) throw new Error("That does not look like a Jira site.");
  return host;
}

function fail(res, service) {
  if (res.status === 401 || res.status === 403) return new Error(`${service} did not accept the token.`);
  if (res.status === 404 && service === "Jira") return new Error("No Jira site at that address.");
  if (res.status >= 500) return new Error(`${service} is not answering right now (HTTP ${res.status}). Try again in a minute.`);
  const msg = res.json && (res.json.message || (res.json.errorMessages && res.json.errorMessages[0]) || (res.json.error && res.json.error.message));
  return new Error(`${service}: ${msg || `HTTP ${res.status}`}`);
}

class WorkTools {
  constructor(file) {
    this.file = file;
  }

  read() {
    try { return JSON.parse(fs.readFileSync(this.file, "utf8")); } catch (_error) { return {}; }
  }

  creds(id) {
    const saved = this.read()[id];
    if (!saved) return null;
    try {
      return { ...saved, token: safeStorage.decryptString(Buffer.from(saved.token, "base64")) };
    } catch (_error) {
      return null;
    }
  }

  writeAll(data) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  status() {
    const data = this.read();
    return Object.fromEntries(Object.keys(SERVICES).map((id) => {
      const s = data[id];
      return [id, s ? { connected: true, who: s.who || "", site: s.site || "", email: s.email || "" } : { connected: false }];
    }));
  }

  // Check the token against the service first; only a working one is kept.
  async connect(id, input) {
    if (!SERVICES[id]) throw new Error("Unknown service.");
    const c = Object.fromEntries(SERVICES[id].fields.map((f) => [f, String((input || {})[f] || "").trim()]));
    for (const f of SERVICES[id].fields) if (!c[f]) throw new Error(`Fill in ${f === "token" ? "the token" : f}.`);
    if (id === "jira") c.site = jiraHost(c.site);
    const who = await this.whoami(id, c);
    const data = this.read();
    data[id] = { ...c, who, token: safeStorage.encryptString(c.token).toString("base64") };
    this.writeAll(data);
    return this.status();
  }

  disconnect(id) {
    const data = this.read();
    delete data[id];
    this.writeAll(data);
    return this.status();
  }

  async whoami(id, c) {
    if (id === "jira") {
      const res = await call(`https://${c.site}/rest/api/3/myself`, { headers: { authorization: basic(c.email, c.token) } });
      if (res.status !== 200) throw fail(res, "Jira");
      return res.json.displayName || c.email;
    }
    if (id === "notion") {
      const res = await call("https://api.notion.com/v1/users/me", { headers: this.notionHeaders(c.token) });
      if (res.status !== 200) throw fail(res, "Notion");
      return (res.json.bot && res.json.bot.workspace_name) || res.json.name || "Notion";
    }
    const res = await call("https://api.bitbucket.org/2.0/user", { headers: { authorization: basic(c.email, c.token) } });
    if (res.status !== 200) throw fail(res, "Bitbucket");
    return res.json.display_name || res.json.nickname || c.email;
  }

  notionHeaders(token) {
    return { authorization: `Bearer ${token}`, "notion-version": "2022-06-28" };
  }

  async items(id) {
    const c = this.creds(id);
    if (!c) return { ok: false, error: "Not connected." };
    try {
      if (id === "jira") return { ok: true, items: await this.jira(c) };
      if (id === "notion") return { ok: true, items: await this.notion(c) };
      if (id === "bitbucket") return { ok: true, items: await this.bitbucket(c) };
      return { ok: false, error: "Unknown service." };
    } catch (error) {
      return { ok: false, error: String(error.message || error) };
    }
  }

  // Open issues assigned to me, newest change first.
  async jira(c) {
    const q = new URLSearchParams({
      jql: "assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC",
      fields: "summary,status,priority,updated,project,issuetype",
      maxResults: "50",
    });
    const res = await call(`https://${c.site}/rest/api/3/search/jql?${q}`, { headers: { authorization: basic(c.email, c.token) } });
    if (res.status !== 200) throw fail(res, "Jira");
    return (res.json.issues || []).map((i) => ({
      key: i.key,
      title: i.fields.summary || "",
      state: (i.fields.status && i.fields.status.name) || "",
      group: (i.fields.project && i.fields.project.name) || "",
      extra: (i.fields.priority && i.fields.priority.name) || "",
      updated: i.fields.updated,
      url: `https://${c.site}/browse/${i.key}`,
    }));
  }

  // Pages and databases shared with the integration, last edited first.
  async notion(c) {
    const res = await call("https://api.notion.com/v1/search", {
      method: "POST",
      headers: this.notionHeaders(c.token),
      body: { page_size: 50, sort: { direction: "descending", timestamp: "last_edited_time" } },
    });
    if (res.status !== 200) throw fail(res, "Notion");
    const title = (o) => {
      if (Array.isArray(o.title)) return o.title.map((t) => t.plain_text).join("");
      const prop = Object.values(o.properties || {}).find((p) => p.type === "title");
      return prop ? prop.title.map((t) => t.plain_text).join("") : "";
    };
    return (res.json.results || []).filter((o) => !o.archived && !o.in_trash).map((o) => ({
      key: o.object === "database" ? "Database" : "Page",
      title: title(o) || "Untitled",
      state: "",
      group: o.parent && o.parent.type === "workspace" ? "Top level" : "",
      extra: "",
      updated: o.last_edited_time,
      url: o.url,
    }));
  }

  // Open pull requests I wrote, plus the ones waiting for my review in my recent repos.
  async bitbucket(c) {
    const auth = { authorization: basic(c.email, c.token) };
    const get = async (url) => {
      const res = await call(url, { headers: auth });
      if (res.status !== 200) throw fail(res, "Bitbucket");
      return res.json;
    };
    const me = await get("https://api.bitbucket.org/2.0/user");
    const uuid = encodeURIComponent(me.uuid);
    const pr = (p, role) => ({
      key: `#${p.id}`,
      title: p.title || "",
      state: role,
      group: (p.destination && p.destination.repository && p.destination.repository.full_name) || "",
      extra: (p.author && p.author.display_name) || "",
      updated: p.updated_on,
      url: p.links && p.links.html && p.links.html.href,
    });
    const mine = await get(`https://api.bitbucket.org/2.0/pullrequests/${uuid}?state=OPEN&pagelen=50`);
    // Review requests: Bitbucket has no single "assigned to me" list, so ask the repos I touched lately.
    const repos = await get("https://api.bitbucket.org/2.0/repositories?role=member&sort=-updated_on&pagelen=15&fields=values.full_name");
    const q = encodeURIComponent(`state="OPEN" AND reviewers.uuid="${me.uuid}"`);
    const review = await Promise.all((repos.values || []).map((r) =>
      get(`https://api.bitbucket.org/2.0/repositories/${r.full_name}/pullrequests?q=${q}&pagelen=20`).then((j) => j.values || []).catch(() => [])
    ));
    const seen = new Set();
    return [...review.flat().map((p) => pr(p, "To review")), ...(mine.values || []).map((p) => pr(p, "Mine"))]
      .filter((x) => x.url && !seen.has(x.url) && seen.add(x.url))
      .sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  }
}

module.exports = { WorkTools };
