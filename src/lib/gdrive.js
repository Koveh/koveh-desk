const { execFile, spawn } = require("child_process");
const crypto = require("crypto");
const http = require("http");
const https = require("https");
const { shell } = require("electron");

// Google Drive through the web: the user signs in to Google in the browser (OAuth for desktop
// apps: PKCE plus a one-off loopback port), and Koveh Drop uploads every file with the Drive API.
//
// Scope is drive.file: Desk sees only the files and folders it created itself, never the rest
// of the Drive. The refresh token sits in the macOS Keychain (service KEYCHAIN_SERVICE), written
// and read only through /usr/bin/security, so ~/.koveh-drop/koveh-drop.py can use it too.
//
// The OAuth client is the user's own (Google Cloud > Credentials > "Desktop app", Drive API on)
// unless DEFAULT_CLIENT is filled in. For desktop clients Google does not treat the secret as
// confidential; it is kept in ~/.koveh-drop/config (0600) next to the client id.
const KEYCHAIN_SERVICE = "Koveh Drop Google Drive";
const KEYCHAIN_ACCOUNT = "refresh_token";
const SCOPES = ["https://www.googleapis.com/auth/drive.file", "openid", "email"];
const DEFAULT_CLIENT = { id: "", secret: "" }; // a published Koveh client goes here, if there is one
const TIMEOUT_MS = 5 * 60 * 1000;

function post(url, form) {
  const body = new URLSearchParams(form).toString();
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "content-length": Buffer.byteLength(body) },
    }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        let data = {};
        try { data = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch (_error) { data = {}; }
        resolve({ status: res.statusCode, data });
      });
    });
    req.on("error", reject);
    req.end(body);
  });
}

// The token goes to `security` on stdin, never on a command line other processes can read.
function keychainSet(value) {
  return new Promise((resolve, reject) => {
    const child = spawn("/usr/bin/security", ["-i"], { stdio: ["pipe", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (c) => { err += c; });
    child.on("exit", (code) => (code === 0 && !err.trim() ? resolve() : reject(new Error(err.trim() || "Keychain refused the token."))));
    const quote = (s) => `"${String(s).replace(/(["\\])/g, "\\$1")}"`;
    child.stdin.end(`add-generic-password -U -s ${quote(KEYCHAIN_SERVICE)} -a ${quote(KEYCHAIN_ACCOUNT)} -w ${quote(value)}\n`);
  });
}

function keychainGet() {
  return new Promise((resolve) => {
    execFile("/usr/bin/security", ["find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", KEYCHAIN_ACCOUNT, "-w"], (error, stdout) =>
      resolve(error ? "" : String(stdout).trim())
    );
  });
}

function keychainDelete() {
  return new Promise((resolve) => {
    execFile("/usr/bin/security", ["delete-generic-password", "-s", KEYCHAIN_SERVICE, "-a", KEYCHAIN_ACCOUNT], () => resolve());
  });
}

function emailOf(idToken) {
  try {
    return JSON.parse(Buffer.from(String(idToken).split(".")[1], "base64url").toString("utf8")).email || "";
  } catch (_error) {
    return "";
  }
}

class GoogleDrive {
  // drop: the DropManager, whose config file holds GDRIVE / GDRIVE_EMAIL / client id + secret.
  constructor(drop) {
    this.drop = drop;
    this.pending = null;
  }

  client() {
    const cfg = this.drop.readConfig();
    return {
      id: cfg.GDRIVE_CLIENT_ID || DEFAULT_CLIENT.id,
      secret: cfg.GDRIVE_CLIENT_SECRET || DEFAULT_CLIENT.secret,
      own: Boolean(cfg.GDRIVE_CLIENT_ID),
    };
  }

  async status() {
    const cfg = this.drop.readConfig();
    const client = this.client();
    const token = cfg.GDRIVE === "1" ? await keychainGet() : "";
    return {
      connected: cfg.GDRIVE === "1" && Boolean(token),
      email: cfg.GDRIVE_EMAIL || "",
      hasClient: Boolean(client.id),
      ownClient: client.own,
      connecting: Boolean(this.pending),
    };
  }

  setClient({ id, secret }) {
    this.drop.writeConfig({ GDRIVE_CLIENT_ID: String(id || "").trim(), GDRIVE_CLIENT_SECRET: String(secret || "").trim() });
    return this.status();
  }

  // Opens Google's sign-in in the browser; resolves once the browser comes back (or times out).
  async connect() {
    if (this.pending) return this.pending;
    const client = this.client();
    if (!client.id) return { ok: false, error: "Add a Google OAuth client first." };
    this.pending = this.flow(client).finally(() => { this.pending = null; });
    return this.pending;
  }

  flow(client) {
    const verifier = crypto.randomBytes(48).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    const state = crypto.randomBytes(16).toString("hex");
    return new Promise((resolve) => {
      let done = false;
      const finish = (result, server) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        server.close();
        resolve(result);
      };
      const server = http.createServer(async (req, res) => {
        const url = new URL(req.url, "http://127.0.0.1");
        if (url.pathname !== "/") {
          res.writeHead(404).end();
          return;
        }
        const page = (title, text) => {
          res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
          res.end(`<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:15px -apple-system,sans-serif;display:grid;place-items:center;height:90vh;margin:0"><div style="text-align:center"><h2>${title}</h2><p>${text}</p></div>`);
        };
        if (url.searchParams.get("state") !== state) {
          page("Koveh Desk", "This sign-in link is not the one Desk opened.");
          return;
        }
        const code = url.searchParams.get("code");
        if (!code) {
          page("Not connected", "Google sign-in was cancelled. You can close this tab.");
          finish({ ok: false, error: url.searchParams.get("error") === "access_denied" ? "" : "Google did not sign in." }, server);
          return;
        }
        try {
          const { port } = server.address();
          const tok = await post("https://oauth2.googleapis.com/token", {
            code,
            client_id: client.id,
            client_secret: client.secret,
            code_verifier: verifier,
            redirect_uri: `http://127.0.0.1:${port}`,
            grant_type: "authorization_code",
          });
          if (tok.status !== 200 || !tok.data.refresh_token) throw new Error(tok.data.error_description || tok.data.error || "No refresh token.");
          await keychainSet(tok.data.refresh_token);
          const email = emailOf(tok.data.id_token);
          this.drop.writeConfig({ GDRIVE: "1", GDRIVE_EMAIL: email });
          page("Google Drive connected", "Koveh Drop now uploads to My Drive › Koveh Drop. You can close this tab.");
          finish({ ok: true, email }, server);
        } catch (error) {
          page("Not connected", "Google sign-in did not finish. Go back to Desk and try again.");
          finish({ ok: false, error: String(error.message || error) }, server);
        }
      });
      const timer = setTimeout(() => finish({ ok: false, error: "Sign-in timed out." }, server), TIMEOUT_MS);
      server.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        auth.search = new URLSearchParams({
          client_id: client.id,
          redirect_uri: `http://127.0.0.1:${port}`,
          response_type: "code",
          scope: SCOPES.join(" "),
          code_challenge: challenge,
          code_challenge_method: "S256",
          access_type: "offline",
          prompt: "consent",
          state,
        }).toString();
        shell.openExternal(auth.toString());
      });
    });
  }

  async disconnect() {
    const token = await keychainGet();
    if (token) await post("https://oauth2.googleapis.com/revoke", { token }).catch(() => {});
    await keychainDelete();
    this.drop.writeConfig({ GDRIVE: "0", GDRIVE_EMAIL: "" });
    return this.status();
  }
}

module.exports = { GoogleDrive, KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT };
