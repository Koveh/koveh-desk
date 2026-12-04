const https = require("https");

// A connector is connected only when its own service accepts the key.
function request(url, headers, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: body ? "POST" : "GET", headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

async function check(id, key) {
  const token = String(key || "").trim();
  if (!token) return { ok: false, error: "Add a key first." };
  if (id === "fireflies") {
    const res = await request("https://api.fireflies.ai/graphql", {
      Authorization: `Bearer ${token}`,
      "content-type": "application/json",
    }, JSON.stringify({ query: "{ user { email } }" }));
    let payload = {};
    try { payload = JSON.parse(res.body); } catch (_error) { payload = {}; }
    const email = payload.data && payload.data.user && payload.data.user.email;
    if (res.status === 200 && email && !String(email).includes(token)) return { ok: true, detail: email };
    return { ok: false, error: "Fireflies did not accept that key." };
  }
  if (id === "tldv") {
    const res = await request("https://pasta.tldv.io/v1alpha1/meetings?pageSize=1", { Authorization: `Bearer ${token}` });
    if (res.status === 200) return { ok: true, detail: "Meetings reachable" };
    return { ok: false, error: "tl;dv did not accept that key." };
  }
  return { ok: false, error: "Unknown connector." };
}

module.exports = { check };
