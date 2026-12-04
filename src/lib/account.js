const fs = require("fs");
const https = require("https");
const os = require("os");
const path = require("path");

// koveh.com signs in through NextAuth. The session cookie stays in ~/.koveh-drop.
// The password is not written down.
const FILE = path.join(os.homedir(), ".koveh-drop", "account.json");
const SITE = "https://koveh.com";

function mergeCookies(existing, setCookie) {
  const jar = new Map();
  for (const part of String(existing || "").split(";")) {
    const trimmed = part.trim();
    const at = trimmed.indexOf("=");
    if (at > 0) jar.set(trimmed.slice(0, at), trimmed.slice(at + 1));
  }
  for (const raw of [].concat(setCookie || [])) {
    const pair = String(raw).split(";")[0];
    const at = pair.indexOf("=");
    if (at > 0) jar.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
  }
  return [...jar.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
}

function request(url, headers, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: body ? "POST" : "GET", headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      }));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

function seal(cookie) {
  try {
    const { safeStorage } = require("electron");
    if (safeStorage.isEncryptionAvailable()) return safeStorage.encryptString(cookie).toString("base64");
  } catch (_error) {
    return "";
  }
  return "";
}

function open(data) {
  if (data && data.sealed) {
    try {
      const { safeStorage } = require("electron");
      return safeStorage.decryptString(Buffer.from(data.sealed, "base64"));
    } catch (_error) {
      return "";
    }
  }
  return (data && data.cookie) || "";
}

function read() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
    if (!data || typeof data !== "object") return { cookie: "", email: "", name: "" };
    return { cookie: open(data), email: data.email || "", name: data.name || "", legacy: Boolean(data.cookie) };
  } catch (_error) {
    return { cookie: "", email: "", name: "" };
  }
}

function write(data) {
  const sealed = seal(data.cookie);
  if (!sealed) throw new Error("lock");
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify({ sealed, email: data.email || "", name: data.name || "" }), { mode: 0o600 });
}

function publicStatus(data, stale) {
  return {
    signedIn: Boolean(data.cookie && data.email),
    email: data.email || "",
    name: data.name || "",
    stale: Boolean(stale),
  };
}

async function session(cookie) {
  const res = await request(`${SITE}/api/auth/session`, { cookie });
  if (res.status !== 200) return null;
  try {
    return JSON.parse(res.body);
  } catch (_error) {
    return null;
  }
}

async function status() {
  const data = read();
  if (!data.cookie) return publicStatus({});
  try {
    const current = await session(data.cookie);
    if (current && current.user && current.user.email) {
      data.email = current.user.email;
      data.name = current.user.name || "";
      if (data.legacy) {
        try { write(data); } catch (_error) { /* keep the old file until the Mac can lock it */ }
      }
      return publicStatus(data);
    }
    if (current && !current.user) {
      fs.rmSync(FILE, { force: true });
      return publicStatus({});
    }
  } catch (_error) {
    return publicStatus(data, true);
  }
  return publicStatus(data, true);
}

async function login(email, password) {
  const mail = String(email || "").trim();
  const pass = String(password || "");
  if (!mail || !pass) return { ok: false, error: "Email and password are both needed." };
  const csrf = await request(`${SITE}/api/auth/csrf`);
  let token = "";
  try {
    token = JSON.parse(csrf.body).csrfToken || "";
  } catch (_error) {
    token = "";
  }
  if (!token) return { ok: false, error: "koveh.com did not start a sign-in." };
  let cookie = mergeCookies("", csrf.headers["set-cookie"]);
  const body = new URLSearchParams({
    csrfToken: token,
    email: mail,
    password: pass,
    callbackUrl: `${SITE}/`,
    json: "true",
  }).toString();
  const res = await request(`${SITE}/api/auth/callback/credentials`, {
    cookie,
    "content-type": "application/x-www-form-urlencoded",
    "content-length": Buffer.byteLength(body),
  }, body);
  cookie = mergeCookies(cookie, res.headers["set-cookie"]);
  if (res.status !== 200) return { ok: false, error: "Email or password was not accepted." };
  const current = await session(cookie);
  if (!current || !current.user || !current.user.email) return { ok: false, error: "Signed in, but koveh.com sent no account." };
  try {
    write({ cookie, email: current.user.email, name: current.user.name || "" });
  } catch (_error) {
    return { ok: false, error: "This Mac could not lock the session, so it was not saved." };
  }
  return { ok: true, ...publicStatus({ cookie, email: current.user.email, name: current.user.name || "" }) };
}

function logout() {
  fs.rmSync(FILE, { force: true });
  return publicStatus({});
}

module.exports = { login, logout, mergeCookies, status };

if (require.main === module) {
  const got = mergeCookies("a=1", ["b=2; Path=/", "a=3; Secure"]);
  if (got !== "a=3; b=2") throw new Error(got);
  const view = publicStatus({ cookie: "secret-cookie", email: "a@b.c", name: "A" });
  if (JSON.stringify(view).includes("secret-cookie")) throw new Error("cookie leaked");
  if (Object.keys(view).some((key) => !["signedIn", "email", "name", "stale"].includes(key))) throw new Error("extra field");
  console.log("account ok");
}
