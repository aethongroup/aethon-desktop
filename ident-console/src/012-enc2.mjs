var enc2 = new TextEncoder();
var b64u2 = /* @__PURE__ */ __name2222222222((u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64u2");
var rnd = /* @__PURE__ */ __name2222222222((n) => b64u2(crypto.getRandomValues(new Uint8Array(n))), "rnd");
var fromB64u = /* @__PURE__ */ __name2222222222((s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), "fromB64u");
var fail = /* @__PURE__ */ __name2222222222((status, message) => Object.assign(new Error(message), { status }), "fail");
var trim = /* @__PURE__ */ __name2222222222((s) => String(s).replace(/\/+$/, ""), "trim");
var COOKIE = "sx_oauth";
function providers(env) {
  const p = {};
  if (env.SENTRIX_GOOGLE_CLIENT_ID && env.SENTRIX_GOOGLE_CLIENT_SECRET)
    p.google = { label: "Google", issuer: "https://accounts.google.com", id: env.SENTRIX_GOOGLE_CLIENT_ID, secret: env.SENTRIX_GOOGLE_CLIENT_SECRET };
  if (env.SENTRIX_GITHUB_CLIENT_ID && env.SENTRIX_GITHUB_CLIENT_SECRET)
    p.github = { label: "GitHub", kind: "github", id: env.SENTRIX_GITHUB_CLIENT_ID, secret: env.SENTRIX_GITHUB_CLIENT_SECRET };
  if (env.SENTRIX_OIDC_ISSUER && env.SENTRIX_OIDC_CLIENT_ID && env.SENTRIX_OIDC_CLIENT_SECRET)
    p.sso = { label: env.SENTRIX_OIDC_NAME || "Company SSO", issuer: env.SENTRIX_OIDC_ISSUER, id: env.SENTRIX_OIDC_CLIENT_ID, secret: env.SENTRIX_OIDC_CLIENT_SECRET };
  return p;
}
__name(providers, "providers");
__name2(providers, "providers");
__name22(providers, "providers");
__name222(providers, "providers");
__name2222(providers, "providers");
__name22222(providers, "providers");
__name222222(providers, "providers");
__name2222222(providers, "providers");
__name22222222(providers, "providers");
__name222222222(providers, "providers");
__name2222222222(providers, "providers");
var listProviders = /* @__PURE__ */ __name2222222222((env) => Object.entries(providers(env)).map(([id, c]) => ({ id, label: c.label })), "listProviders");
async function postForm(url, params) {
  const r = await fetch(url, { redirect: "manual", method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: new URLSearchParams(params).toString() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error)
    throw fail(502, "provider error: " + (j.error_description || j.error || r.status));
  return j;
}
__name(postForm, "postForm");
__name2(postForm, "postForm");
__name22(postForm, "postForm");
__name222(postForm, "postForm");
__name2222(postForm, "postForm");
__name22222(postForm, "postForm");
__name222222(postForm, "postForm");
__name2222222(postForm, "postForm");
__name22222222(postForm, "postForm");
__name222222222(postForm, "postForm");
__name2222222222(postForm, "postForm");
async function getJson(url, headers) {
  const r = await fetch(url, { redirect: "manual", headers: { accept: "application/json", "user-agent": "sentrix", ...headers } });
  if (!r.ok)
    throw fail(502, "provider error: " + r.status);
  return r.json();
}
__name(getJson, "getJson");
__name2(getJson, "getJson");
__name22(getJson, "getJson");
__name222(getJson, "getJson");
__name2222(getJson, "getJson");
__name22222(getJson, "getJson");
__name222222(getJson, "getJson");
__name2222222(getJson, "getJson");
__name22222222(getJson, "getJson");
__name222222222(getJson, "getJson");
__name2222222222(getJson, "getJson");
async function discover(c) {
  const d = await getJson(trim(c.issuer) + "/.well-known/openid-configuration");
  if (trim(d.issuer) !== trim(c.issuer))
    throw fail(502, "the OpenID issuer does not match its own configuration");
  for (const k of ["authorization_endpoint", "token_endpoint"])
    if (!/^https:\/\//.test(d[k] || ""))
      throw fail(502, "the provider endpoints must use https");
  return d;
}
__name(discover, "discover");
__name2(discover, "discover");
__name22(discover, "discover");
__name222(discover, "discover");
__name2222(discover, "discover");
__name22222(discover, "discover");
__name222222(discover, "discover");
__name2222222(discover, "discover");
__name22222222(discover, "discover");
__name222222222(discover, "discover");
__name2222222222(discover, "discover");
var sha256b64u = /* @__PURE__ */ __name2222222222(async (s) => b64u2(new Uint8Array(await crypto.subtle.digest("SHA-256", enc2.encode(s)))), "sha256b64u");
async function start(env, id, base, org = null) {
  const c = org || providers(env)[id];
  if (!c)
    throw fail(404, "unknown provider");
  const cid = org ? "org:" + org.wid : id, path = org ? "org" : id;
  const state = rnd(16), nonce = rnd(16), verifier = rnd(32);
  const redirect_uri = base + "/auth/" + path + "/callback";
  let u;
  if (c.kind === "github") {
    u = new URL("https://github.com/login/oauth/authorize");
    u.search = new URLSearchParams({ client_id: c.id, redirect_uri, scope: "read:user user:email", state }).toString();
  } else {
    u = new URL((await discover(c)).authorization_endpoint);
    u.search = new URLSearchParams({ response_type: "code", client_id: c.id, redirect_uri, scope: "openid email profile", state, nonce, code_challenge: await sha256b64u(verifier), code_challenge_method: "S256" }).toString();
  }
  const body = b64u2(enc2.encode(JSON.stringify({ id: cid, state, nonce, verifier, exp: Date.now() + 6e5 })));
  const cookie = COOKIE + "=" + body + "." + await mac(env, "oauth:" + body) + "; Path=/auth; Max-Age=600; HttpOnly; Secure; SameSite=Lax";
  return { location: u.toString(), cookie };
}
__name(start, "start");
__name2(start, "start");
__name22(start, "start");
__name222(start, "start");
__name2222(start, "start");
__name22222(start, "start");
__name222222(start, "start");
__name2222222(start, "start");
__name22222222(start, "start");
__name222222222(start, "start");
__name2222222222(start, "start");
async function finish(env, id, query, cookieHeader, base, orgLookup = null) {
  const m = new RegExp("(?:^|; )" + COOKIE + "=([^;]+)").exec(cookieHeader || "");
  const [body, sig] = m ? m[1].split(".") : [];
  if (!body || !sig || sig !== await mac(env, "oauth:" + body))
    throw fail(400, "this login attempt is invalid or expired, please try again");
  const p = JSON.parse(new TextDecoder().decode(fromB64u(body)));
  const isOrg = String(p.id).startsWith("org:");
  if ((isOrg ? "org" : p.id) !== id || p.state !== query.get("state") || !(p.exp > Date.now()))
    throw fail(400, "this login attempt is invalid or expired, please try again");
  const c = isOrg ? orgLookup && await orgLookup(p.id.slice(4)) : providers(env)[id];
  if (!c)
    throw fail(404, "unknown provider");
  if (query.get("error"))
    throw fail(400, "login was cancelled: " + query.get("error"));
  const code = query.get("code");
  if (!code)
    throw fail(400, "the provider did not return a code");
  const redirect_uri = base + "/auth/" + id + "/callback";
  if (c.kind === "github") {
    const t2 = await postForm("https://github.com/login/oauth/access_token", { client_id: c.id, client_secret: c.secret, code, redirect_uri });
    const h = { authorization: "Bearer " + t2.access_token, accept: "application/vnd.github+json" };
    const [user, emails] = await Promise.all([getJson("https://api.github.com/user", h), getJson("https://api.github.com/user/emails", h)]);
    const e = (emails || []).find((x) => x.primary && x.verified) || (emails || []).find((x) => x.verified);
    if (!e)
      throw fail(403, "your GitHub account has no verified email");
    return { email: e.email, verified: true, name: user.name || user.login };
  }
  const d = await discover(c);
  const t = await postForm(d.token_endpoint, { grant_type: "authorization_code", code, redirect_uri, client_id: c.id, client_secret: c.secret, code_verifier: p.verifier });
  let cl;
  try {
    cl = JSON.parse(new TextDecoder().decode(fromB64u(String(t.id_token).split(".")[1])));
  } catch {
    throw fail(502, "the provider returned no valid ID token");
  }
  const aud = [].concat(cl.aud || []);
  if (trim(cl.iss || "") !== trim(c.issuer) || !aud.includes(c.id) || !(cl.exp * 1e3 > Date.now()) || cl.nonce !== p.nonce)
    throw fail(403, "the ID token failed validation");
  return { email: cl.email, verified: cl.email_verified === true || cl.email_verified === "true", name: cl.name, wid: isOrg ? p.id.slice(4) : void 0 };
}
__name(finish, "finish");
__name2(finish, "finish");
__name22(finish, "finish");
__name222(finish, "finish");
__name2222(finish, "finish");
__name22222(finish, "finish");
__name222222(finish, "finish");
__name2222222(finish, "finish");
__name22222222(finish, "finish");
__name222222222(finish, "finish");
__name2222222222(finish, "finish");
var fail2 = /* @__PURE__ */ __name2222222222((status, message) => Object.assign(new Error(message), { status }), "fail2");
var DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
var ROLES2 = ["viewer", "editor", "admin"];
var token = /* @__PURE__ */ __name2222222222(() => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""), "token");
async function view(env, ws) {
  const c = await env.DB.prepare("SELECT issuer, client_id AS clientId, role FROM sso_configs WHERE ws_id = ?").bind(ws).first();
  if (!c)
    return null;
  const rows = (await env.DB.prepare("SELECT domain, token, verified_at AS v FROM sso_domains WHERE ws_id = ? ORDER BY domain").bind(ws).all()).results || [];
  return { ...c, hasSecret: true, domains: rows.map((d) => ({ domain: d.domain, verified: !!d.v, txtName: "_sentrix-verify." + d.domain, txtValue: "sentrix-verify=" + d.token })) };
}
__name(view, "view");
__name2(view, "view");
__name22(view, "view");
__name222(view, "view");
__name2222(view, "view");
__name22222(view, "view");
__name222222(view, "view");
__name2222222(view, "view");
__name22222222(view, "view");
__name222222222(view, "view");
__name2222222222(view, "view");
async function set(env, ws, b) {
  let issuer;
  try {
    issuer = new URL(String(b.issuer));
  } catch {
    throw fail2(400, "issuer must be a URL like https://login.example.com");
  }
  if (issuer.protocol !== "https:")
    throw fail2(400, "issuer must start with https://");
  const clientId = String(b.clientId || "").trim();
  if (!clientId || clientId.length > 300)
    throw fail2(400, "clientId is required");
  const role = b.role || "editor";
  if (!ROLES2.includes(role))
    throw fail2(400, "role must be one of " + ROLES2.join(", "));
  const old = await env.DB.prepare("SELECT secret FROM sso_configs WHERE ws_id = ?").bind(ws).first();
  const secret = b.clientSecret ? await encText(env, String(b.clientSecret)) : old && old.secret;
  if (!secret)
    throw fail2(400, "clientSecret is required");
  const domains = [...new Set((Array.isArray(b.domains) ? b.domains : String(b.domains || "").split(",")).map((d) => String(d).trim().toLowerCase()).filter(Boolean))];
  if (!domains.length || domains.length > 5 || domains.some((d) => !DOMAIN.test(d)))
    throw fail2(400, "give 1 to 5 valid domains, like acme.com");
  const issuerStr = String(b.issuer).replace(/\/+$/, "");
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sso_configs (ws_id, issuer, client_id, secret, role) VALUES (?, ?, ?, ?, ?) ON CONFLICT(ws_id) DO UPDATE SET issuer = excluded.issuer, client_id = excluded.client_id, secret = excluded.secret, role = excluded.role").bind(ws, issuerStr, clientId, secret, role),
    env.DB.prepare("DELETE FROM sso_domains WHERE ws_id = ? AND domain NOT IN (" + domains.map(() => "?").join(",") + ")").bind(ws, ...domains),
    ...domains.map((d) => env.DB.prepare("INSERT OR IGNORE INTO sso_domains (ws_id, domain, token) VALUES (?, ?, ?)").bind(ws, d, token()))
  ]);
  return view(env, ws);
}
__name(set, "set");
__name2(set, "set");
__name22(set, "set");
__name222(set, "set");
__name2222(set, "set");
__name22222(set, "set");
__name222222(set, "set");
__name2222222(set, "set");
__name22222222(set, "set");
__name222222222(set, "set");
__name2222222222(set, "set");
async function txtRecords(name) {
  const r = await fetch("https://cloudflare-dns.com/dns-query?type=TXT&name=" + encodeURIComponent(name), { headers: { accept: "application/dns-json" } });
  if (!r.ok)
    return [];
  const j = await r.json().catch(() => ({}));
  return (j.Answer || []).filter((a) => a.type === 16).map((a) => String(a.data).replace(/^"|"$/g, "").replace(/"\s*"/g, ""));
}
__name(txtRecords, "txtRecords");
__name2(txtRecords, "txtRecords");
__name22(txtRecords, "txtRecords");
__name222(txtRecords, "txtRecords");
__name2222(txtRecords, "txtRecords");
__name22222(txtRecords, "txtRecords");
__name222222(txtRecords, "txtRecords");
__name2222222(txtRecords, "txtRecords");
__name22222222(txtRecords, "txtRecords");
__name222222222(txtRecords, "txtRecords");
__name2222222222(txtRecords, "txtRecords");
async function verify(env, ws, domain, lookup = txtRecords) {
  domain = String(domain || "").toLowerCase();
  const row = await env.DB.prepare("SELECT token, verified_at AS v FROM sso_domains WHERE ws_id = ? AND domain = ?").bind(ws, domain).first();
  if (!row)
    throw fail2(404, "this domain is not on the list");
  if (row.v)
    return view(env, ws);
  let txt = [];
  try {
    txt = await lookup("_sentrix-verify." + domain);
  } catch {
  }
  if (!txt.includes("sentrix-verify=" + row.token))
    throw fail2(400, "TXT record not found. Add a TXT record named _sentrix-verify." + domain + " with the value sentrix-verify=" + row.token + ", wait for DNS, then try again.");
  try {
    await env.DB.prepare("UPDATE sso_domains SET verified_at = ? WHERE ws_id = ? AND domain = ?").bind((/* @__PURE__ */ new Date()).toISOString(), ws, domain).run();
  } catch {
    throw fail2(409, "another workspace already verified this domain");
  }
  return view(env, ws);
}
__name(verify, "verify");
__name2(verify, "verify");
__name22(verify, "verify");
__name222(verify, "verify");
__name2222(verify, "verify");
__name22222(verify, "verify");
__name222222(verify, "verify");
__name2222222(verify, "verify");
__name22222222(verify, "verify");
__name222222222(verify, "verify");
__name2222222222(verify, "verify");
async function remove(env, ws) {
  await env.DB.batch([env.DB.prepare("DELETE FROM sso_configs WHERE ws_id = ?").bind(ws), env.DB.prepare("DELETE FROM sso_domains WHERE ws_id = ?").bind(ws)]);
}
__name(remove, "remove");
__name2(remove, "remove");
__name22(remove, "remove");
__name222(remove, "remove");
__name2222(remove, "remove");
__name22222(remove, "remove");
__name222222(remove, "remove");
__name2222222(remove, "remove");
__name22222222(remove, "remove");
__name222222222(remove, "remove");
__name2222222222(remove, "remove");
async function any(env) {
  return !!await env.DB.prepare("SELECT 1 AS x FROM sso_configs LIMIT 1").first();
}
__name(any, "any");
__name2(any, "any");
__name22(any, "any");
__name222(any, "any");
__name2222(any, "any");
__name22222(any, "any");
__name222222(any, "any");
__name2222222(any, "any");
__name22222222(any, "any");
__name222222222(any, "any");
__name2222222222(any, "any");
async function config(env, ws) {
  const c = await env.DB.prepare("SELECT issuer, client_id AS id, secret, role FROM sso_configs WHERE ws_id = ?").bind(ws).first();
  if (!c)
    return null;
  const doms = ((await env.DB.prepare("SELECT domain FROM sso_domains WHERE ws_id = ? AND verified_at IS NOT NULL").bind(ws).all()).results || []).map((x) => x.domain);
  return { wid: ws, issuer: c.issuer, id: c.id, secret: await decText(env, c.secret), role: c.role, label: "Company login", domains: doms };
}
__name(config, "config");
__name2(config, "config");
__name22(config, "config");
__name222(config, "config");
__name2222(config, "config");
__name22222(config, "config");
__name222222(config, "config");
__name2222222(config, "config");
__name22222222(config, "config");
__name222222222(config, "config");
__name2222222222(config, "config");
async function byEmail2(env, email) {
  const d = String(email || "").toLowerCase().split("@")[1];
  if (!d)
    return null;
  const r = await env.DB.prepare("SELECT ws_id FROM sso_domains WHERE domain = ? AND verified_at IS NOT NULL").bind(d).first();
  return r ? config(env, r.ws_id) : null;
}
__name(byEmail2, "byEmail2");
__name2(byEmail2, "byEmail2");
__name22(byEmail2, "byEmail2");
__name222(byEmail2, "byEmail2");
__name2222(byEmail2, "byEmail2");
__name22222(byEmail2, "byEmail2");
__name222222(byEmail2, "byEmail2");
__name2222222(byEmail2, "byEmail2");
__name22222222(byEmail2, "byEmail2");
__name222222222(byEmail2, "byEmail2");
__name2222222222(byEmail2, "byEmail2");
async function alert(env, msg) {
  const url = env.SENTRIX_ALERT_WEBHOOK || "";
  if (!url)
    return false;
  const m = `[${env.SENTRIX_INSTANCE_NAME || "sentrix"}] ${msg}`.slice(0, 1800);
  try {
    return (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: m, content: m }), signal: AbortSignal.timeout(5e3) })).ok;
  } catch {
    return false;
  }
}
__name(alert, "alert");
__name2(alert, "alert");
__name22(alert, "alert");
__name222(alert, "alert");
__name2222(alert, "alert");
__name22222(alert, "alert");
__name222222(alert, "alert");
__name2222222(alert, "alert");
__name22222222(alert, "alert");
__name222222222(alert, "alert");
__name2222222222(alert, "alert");
var VERSION = "2.1.4";
var CHANGELOG_TEXT = `## 2.1.3 - 2026-12-05
- The email-not-verified badge no longer sits next to an admin, and it now says what it really does: sending nodes stay off in that workspace until the email is verified // \u0634\u0627\u0631\u0629 \xAB\u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u063A\u064A\u0631 \u0645\u0624\u0643\u062F\xBB \u0645\u0627\u0628\u0642\u062A\u0634 \u062C\u0646\u0628 \u0627\u0644\u0623\u062F\u0645\u0646\u060C \u0648\u0628\u0642\u062A \u0628\u062A\u0642\u0648\u0644 \u0627\u0644\u0644\u064A \u0628\u064A\u0639\u0645\u0644\u0647 \u0641\u0639\u0644\u0627\u064B: \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0631\u0633\u0627\u0626\u0644 \u0628\u064A\u062A\u0648\u0642\u0641 \u0641\u064A \u0627\u0644\u0648\u0631\u0643 \u0633\u0628\u064A\u0633 \u062F\u0647 \u0644\u062D\u062F \u0645\u0627 \u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u064A\u062A\u0623\u0643\u062F
## 2.1.2 - 2026-12-05
- A normal sign-up is always a plain member, never an admin; admin comes only from the owner code // \u0627\u0644\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0639\u0627\u062F\u064A \u0628\u064A\u0628\u0642\u0649 \u0639\u0636\u0648 \u0639\u0627\u062F\u064A \u0645\u0634 \u0623\u062F\u0645\u0646\u061B \u0627\u0644\u0623\u062F\u0645\u0646 \u0628\u064A\u064A\u062C\u064A \u0645\u0646 \u0643\u0648\u062F \u0627\u0644\u0645\u0627\u0644\u0643 \u0628\u0633
## 2.1.1 - 2026-12-03
- Download button on the welcome page and a rebuilt Get-the-app page: one tap downloads the latest published build for your device (98 languages) // \u0632\u0631 \u062A\u062D\u0645\u064A\u0644 \u0641\u064A \u0635\u0641\u062D\u0629 \u0627\u0644\u062A\u0631\u062D\u064A\u0628 \u0648\u0635\u0641\u062D\u0629 \xAB\u062D\u0645\u0651\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642\xBB \u062C\u062F\u064A\u062F\u0629: \u0636\u063A\u0637\u0629 \u0648\u0627\u062D\u062F\u0629 \u0628\u062A\u0646\u0632\u0651\u0644 \u0623\u062D\u062F\u062B \u0646\u0633\u062E\u0629 \u0645\u0646\u0634\u0648\u0631\u0629 \u0644\u062C\u0647\u0627\u0632\u0643 (\u0669\u0668 \u0644\u063A\u0629)
## 2.1.0 - 2026-12-02
- Safe updates: the database is upgraded in numbered migrations, and an older program refuses a newer database // \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0622\u0645\u0646\u0629: \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0628\u062A\u062A\u0631\u0642\u0651\u0649 \u0639\u0644\u0649 \u062E\u0637\u0648\u0627\u062A \u0645\u0631\u0642\u0651\u0645\u0629\u060C \u0648\u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0642\u062F\u064A\u0645\u0629 \u0628\u062A\u0631\u0641\u0636 \u0642\u0627\u0639\u062F\u0629 \u0623\u062D\u062F\u062B \u0645\u0646\u0647\u0627
- "What's new" inside the app, and the platform admin can check for a newer release // "\u0627\u0644\u062C\u062F\u064A\u062F" \u062C\u0648\u0647 \u0627\u0644\u062A\u0637\u0628\u064A\u0642\u060C \u0648\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u064A\u0642\u062F\u0631 \u064A\u0634\u0648\u0641 \u0644\u0648 \u0641\u064A \u0625\u0635\u062F\u0627\u0631 \u0623\u062D\u062F\u062B
- Send feedback from Settings; the platform admin reads it in the console // \u0625\u0631\u0633\u0627\u0644 \u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0645\u0646 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A\u060C \u0648\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u0628\u064A\u0642\u0631\u0627\u0647\u0627 \u0641\u064A \u0627\u0644\u0643\u0648\u0646\u0633\u0648\u0644
- Alerts to the operator (Slack, Discord...) on feedback and failures // \u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0644\u0644\u0645\u0634\u063A\u0651\u0644 (Slack \u0648Discord...) \u0639\u0646\u062F \u0627\u0644\u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0648\u0627\u0644\u0623\u0639\u0637\u0627\u0644
- Switch AI features off server-wide with SENTRIX_FEATURES_OFF // \u0625\u064A\u0642\u0627\u0641 \u0645\u064A\u0632\u0627\u062A \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0643\u0644\u0647 \u0628\u0640 SENTRIX_FEATURES_OFF
## 2.0.0 - 2026-11-30
- Two-factor sign-in with an authenticator app and recovery codes // \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0628\u062E\u0637\u0648\u062A\u064A\u0646 \u0628\u062A\u0637\u0628\u064A\u0642 \u0645\u0635\u0627\u062F\u0642\u0629 \u0648\u0623\u0643\u0648\u0627\u062F \u0627\u0633\u062A\u0631\u062C\u0627\u0639
- API tokens per workspace for scripts and integrations // \u062A\u0648\u0643\u0646\u0627\u062A API \u0644\u0643\u0644 \u0645\u0633\u0627\u062D\u0629 \u0639\u0645\u0644 \u0644\u0644\u0633\u0643\u0631\u064A\u0628\u062A\u0627\u062A \u0648\u0627\u0644\u0631\u0628\u0637
- "Require company login" for company SSO domains // \u0625\u062C\u0628\u0627\u0631 \u0627\u0644\u062F\u062E\u0648\u0644 \u0628\u062D\u0633\u0627\u0628 \u0627\u0644\u0634\u0631\u0643\u0629 \u0644\u062F\u0648\u0645\u064A\u0646\u0627\u062A \u0627\u0644\u0640 SSO
- Sign out everywhere // \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062E\u0631\u0648\u062C \u0645\u0646 \u0643\u0644 \u0627\u0644\u0623\u062C\u0647\u0632\u0629
## 1.9.0 - 2026-11
- Create workflows with AI from a plain description, checked by the same validator as the editor // \u0625\u0646\u0634\u0627\u0621 \u0623\u062A\u0645\u062A\u0629 \u0628\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0645\u0646 \u0648\u0635\u0641 \u0628\u0633\u064A\u0637\u060C \u0648\u0645\u062A\u0641\u062D\u0651\u0635\u0629 \u0628\u0646\u0641\u0633 \u0627\u0644\u0640 validator
- Platform overview for the operator, webhook flood protection, strict Content-Security-Policy // \u0644\u0648\u062D\u0629 \u0627\u0644\u0645\u0646\u0635\u0629 \u0644\u0644\u0645\u0634\u063A\u0651\u0644\u060C \u0648\u062D\u0645\u0627\u064A\u0629 \u0627\u0644\u0640 webhooks \u0645\u0646 \u0627\u0644\u0625\u063A\u0631\u0627\u0642\u060C \u0648CSP \u0635\u0627\u0631\u0645
## 1.7.0 - 2026-11
- Password reset and email confirmation, with invites claimed only after the address is confirmed // \u0627\u0633\u062A\u0631\u062C\u0627\u0639 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0648\u062A\u0623\u0643\u064A\u062F \u0627\u0644\u0625\u064A\u0645\u064A\u0644\u060C \u0648\u0627\u0644\u062F\u0639\u0648\u0627\u062A \u0628\u062A\u062A\u0641\u0639\u0651\u0644 \u0628\u0639\u062F \u0627\u0644\u062A\u0623\u0643\u064A\u062F \u0628\u0633
- Export and delete a workspace, delete your account, audit log of admin actions // \u062A\u0635\u062F\u064A\u0631 \u0648\u062D\u0630\u0641 \u0645\u0633\u0627\u062D\u0629 \u0627\u0644\u0639\u0645\u0644\u060C \u062D\u0630\u0641 \u0627\u0644\u062D\u0633\u0627\u0628\u060C \u0648\u0633\u062C\u0644 \u062A\u062F\u0642\u064A\u0642 \u0644\u0644\u0625\u062C\u0631\u0627\u0621\u0627\u062A \u0627\u0644\u0625\u062F\u0627\u0631\u064A\u0629`;
function changelog(limit = 20) {
  const out = [];
  let cur = null;
  for (const line of CHANGELOG_TEXT.split("\n")) {
    const h = /^##\s+(\d+\.\d+\.\d+)\s*(?:-\s*(.+))?$/.exec(line.trim());
    if (h) {
      cur = { version: h[1], date: (h[2] || "").trim(), items: [] };
      out.push(cur);
      continue;
    }
    const b = /^-\s+(.+)$/.exec(line.trim());
    if (b && cur) {
      const [en, ar] = b[1].split(" // ");
      cur.items.push({ en: en.trim(), ar: (ar || en).trim() });
    }
  }
  return out.slice(0, limit);
}
__name(changelog, "changelog");
__name2(changelog, "changelog");
__name22(changelog, "changelog");
__name222(changelog, "changelog");
__name2222(changelog, "changelog");
__name22222(changelog, "changelog");
__name222222(changelog, "changelog");
__name2222222(changelog, "changelog");
__name22222222(changelog, "changelog");
__name222222222(changelog, "changelog");
__name2222222222(changelog, "changelog");
var cmp = /* @__PURE__ */ __name2222222222((a, b) => {
  const x = String(a).replace(/^v/, "").split(".").map(Number), y = String(b).replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) !== (y[i] || 0))
      return (x[i] || 0) - (y[i] || 0);
  }
  return 0;
}, "cmp");
async function checkUpdate(env, { force } = {}) {
  const repo = env.SENTRIX_REPO || "";
  const explicit = env.SENTRIX_UPDATE_URL || "";
  const listUrl = repo ? `https://api.github.com/repos/${repo}/releases?per_page=30` : "";
  if (!explicit && !listUrl)
    return { configured: false, current: VERSION };
  // /releases/latest is whatever landed last, not the newest SENTRIX release. An audio pack, a docs bundle
  // or a test artifact published into the same repository takes that slot, and the check then either
  // offers its tag as a version or refuses with "no version" and hides the real one - which reads as a
  // broken update check, not as a bad tag. So the list is read and the product's own tag prefix is picked
  // out of it, and a list with no such release is an error naming the prefix rather than a quiet "you are
  // on the latest". The comparison and the version test below are untouched.
  const PREFIX = "sentrix-v";
  const pick = (r) => {
    let t = String(r.tag_name || r.version || "");
    if (t.startsWith(PREFIX)) t = t.slice(PREFIX.length);
    return t.replace(/^v/, "");
  };
  try {
    const res = await fetch(explicit || listUrl, { headers: { accept: "application/json", "user-agent": "sentrix-update-check" }, signal: AbortSignal.timeout(8e3) });
    if (!res.ok)
      throw new Error(`the update feed answered ${res.status}`);
    const body = await res.json();
    let j;
    if (explicit) {
      j = body;
    } else {
      if (!Array.isArray(body))
        throw new Error("the update feed did not return a release list");
      j = body.find((r) => !r.draft && String(r.tag_name || "").startsWith(PREFIX));
      if (!j)
        throw new Error(`no release in ${repo} carries the ${PREFIX} prefix, so which version is newest was not measured`);
    }
    const latest = pick(j);
    if (!/^\d+\.\d+\.\d+/.test(latest))
      throw new Error("the update feed has no version");
    return { configured: true, current: VERSION, latest, updateAvailable: cmp(latest, VERSION) > 0, url: j.html_url || j.url || "", notes: String(j.body || j.notes || "").slice(0, 2e3), checkedAt: (/* @__PURE__ */ new Date()).toISOString() };
  } catch (e) {
    return { configured: true, current: VERSION, error: e.message, checkedAt: (/* @__PURE__ */ new Date()).toISOString() };
  }
}
__name(checkUpdate, "checkUpdate");
__name2(checkUpdate, "checkUpdate");
__name22(checkUpdate, "checkUpdate");
__name222(checkUpdate, "checkUpdate");
__name2222(checkUpdate, "checkUpdate");
__name22222(checkUpdate, "checkUpdate");
__name222222(checkUpdate, "checkUpdate");
__name2222222(checkUpdate, "checkUpdate");
__name22222222(checkUpdate, "checkUpdate");
__name222222222(checkUpdate, "checkUpdate");
__name2222222222(checkUpdate, "checkUpdate");
var VERSION2 = VERSION;
var MAX_RUNS = 80;
var MAX_RUNS_BYTES = 800 * 1024;
var MAX_AUDIT = 500;
var DROP_HEADERS = /* @__PURE__ */ new Set(["authorization", "cookie", "x-api-key", "proxy-authorization"]);
var KEEP = "sx_key";
function jsonResponse(status, body, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra }
  });
}
__name(jsonResponse, "jsonResponse");
__name2(jsonResponse, "jsonResponse");
__name22(jsonResponse, "jsonResponse");
__name222(jsonResponse, "jsonResponse");
__name2222(jsonResponse, "jsonResponse");
__name22222(jsonResponse, "jsonResponse");
__name222222(jsonResponse, "jsonResponse");
__name2222222(jsonResponse, "jsonResponse");
__name22222222(jsonResponse, "jsonResponse");
__name222222222(jsonResponse, "jsonResponse");
__name2222222222(jsonResponse, "jsonResponse");
var __cspCache = /* @__PURE__ */ new Map();
async function __cspFor(body) {
  const hit = __cspCache.get(body);
  if (hit)
    return hit;
  const parts = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while (m = re.exec(body)) {
    const attrs = m[1] || "";
    if (/\btype\s*=\s*["']?application\/(ld\+)?json/i.test(attrs))
      continue;
    if (/\bsrc\s*=/i.test(attrs))
      continue;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m[2]));
    const bytes2 = new Uint8Array(digest);
    let bin = "";
    for (let i = 0; i < bytes2.length; i++)
      bin += String.fromCharCode(bytes2[i]);
    parts.push("'sha256-" + btoa(bin) + "'");
  }
  const out = parts.join(" ");
  __cspCache.set(body, out);
  return out;
}
__name(__cspFor, "__cspFor");
__name2(__cspFor, "__cspFor");
__name22(__cspFor, "__cspFor");
__name222(__cspFor, "__cspFor");
__name2222(__cspFor, "__cspFor");
__name22222(__cspFor, "__cspFor");
__name222222(__cspFor, "__cspFor");
__name2222222(__cspFor, "__cspFor");
__name22222222(__cspFor, "__cspFor");
__name222222222(__cspFor, "__cspFor");
__name2222222222(__cspFor, "__cspFor");
async function htmlResponse(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'self'; img-src data: 'self'; style-src 'unsafe-inline'; script-src 'self' " + await __cspFor(body) + "; connect-src 'self'; font-src data: 'self'; frame-ancestors https://orion-2t5.pages.dev https://*.orion-2t5.pages.dev"
    }
  });
}
__name(htmlResponse, "htmlResponse");
__name2(htmlResponse, "htmlResponse");
__name22(htmlResponse, "htmlResponse");
__name222(htmlResponse, "htmlResponse");
__name2222(htmlResponse, "htmlResponse");
__name22222(htmlResponse, "htmlResponse");
__name222222(htmlResponse, "htmlResponse");
__name2222222(htmlResponse, "htmlResponse");
__name22222222(htmlResponse, "htmlResponse");
__name222222222(htmlResponse, "htmlResponse");
__name2222222222(htmlResponse, "htmlResponse");
function safeEqual(a, b) {
  a = String(a || "");
  b = String(b || "");
  if (!a || a.length !== b.length)
    return false;
  let r = 0;
  for (let i = 0; i < a.length; i++)
    r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
__name(safeEqual, "safeEqual");
__name2(safeEqual, "safeEqual");
__name22(safeEqual, "safeEqual");
__name222(safeEqual, "safeEqual");
__name2222(safeEqual, "safeEqual");
__name22222(safeEqual, "safeEqual");
__name222222(safeEqual, "safeEqual");
__name2222222(safeEqual, "safeEqual");
__name22222222(safeEqual, "safeEqual");
__name222222222(safeEqual, "safeEqual");
__name2222222222(safeEqual, "safeEqual");
function keyOf(request) {
  const auth = request.headers.get("authorization") || "";
  const bearer = auth.replace(/^Bearer\s+/i, "");
  if (bearer)
    return bearer;
  const header = request.headers.get("x-api-key");
  if (header)
    return header;
  const cookie = request.headers.get("cookie") || "";
  const m = new RegExp("(?:^|;\\s*)" + KEEP + "=([^;]+)").exec(cookie);
  return m ? decodeURIComponent(m[1]) : "";
}
__name(keyOf, "keyOf");
__name2(keyOf, "keyOf");
__name22(keyOf, "keyOf");
__name222(keyOf, "keyOf");
__name2222(keyOf, "keyOf");
__name22222(keyOf, "keyOf");
__name222222(keyOf, "keyOf");
__name2222222(keyOf, "keyOf");
__name22222222(keyOf, "keyOf");
__name222222222(keyOf, "keyOf");
__name2222222222(keyOf, "keyOf");
function connectPage(ok, token2, msg) {
  const title = ok ? "Sign in to IDENT" : "Link not valid";
  const text = ok ? "Tap the button to sign in on this device." : msg || "This link does not match the engine key. Ask for a fresh link.";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070b16;color:#e8ecf7;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
.card{max-width:340px;padding:28px;border-radius:16px;background:#0f1526;border:1px solid #1e2740;text-align:center}
h1{font-size:18px;margin:0 0 8px}p{color:#94a0bd;font-size:14px;line-height:1.6;margin:0 0 18px}
a{display:inline-block;padding:12px 18px;border-radius:10px;background:linear-gradient(90deg,#7c5cff,#00c9b7);color:#fff;text-decoration:none;font-weight:600}</style></head>
<body><div class="card"><h1>${title}</h1><p>${text}</p>${ok ? `<form method="POST" action="/c/${token2}"><button style="padding:12px 18px;border:0;border-radius:10px;background:linear-gradient(90deg,#7c5cff,#00c9b7);color:#fff;font-weight:600;font-size:15px">Sign in</button></form>` : `<a href="/">Open IDENT</a>`}</div></body></html>`;
}
__name(connectPage, "connectPage");
__name2(connectPage, "connectPage");
__name22(connectPage, "connectPage");
__name222(connectPage, "connectPage");
__name2222(connectPage, "connectPage");
__name22222(connectPage, "connectPage");
__name222222(connectPage, "connectPage");
__name2222222(connectPage, "connectPage");
__name22222222(connectPage, "connectPage");
__name222222222(connectPage, "connectPage");
__name2222222222(connectPage, "connectPage");
async function readDoc(env, key) {
  const row = await env.DB.prepare("SELECT json, rev FROM docs WHERE key = ?").bind(key).first();
  if (!row)
    return { value: null, rev: 0 };
  try {
    return { value: JSON.parse(row.json), rev: row.rev || 0 };
  } catch {
    return { value: null, rev: row.rev || 0 };
  }
}
__name(readDoc, "readDoc");
__name2(readDoc, "readDoc");
__name22(readDoc, "readDoc");
__name222(readDoc, "readDoc");
__name2222(readDoc, "readDoc");
__name22222(readDoc, "readDoc");
__name222222(readDoc, "readDoc");
__name2222222(readDoc, "readDoc");
__name22222222(readDoc, "readDoc");
__name222222222(readDoc, "readDoc");
__name2222222222(readDoc, "readDoc");
async function writeDoc(env, key, value, rev) {
  const text = JSON.stringify(value);
  if (!rev) {
    await env.DB.prepare("INSERT INTO docs (key, json, rev) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET json = excluded.json, rev = docs.rev + 1").bind(key, text).run();
    return true;
  }
  const r = await env.DB.prepare("UPDATE docs SET json = ?, rev = rev + 1 WHERE key = ? AND rev = ?").bind(text, key, rev).run();
  return !!(r && r.meta && r.meta.changes);
}
__name(writeDoc, "writeDoc");
__name2(writeDoc, "writeDoc");
__name22(writeDoc, "writeDoc");
__name222(writeDoc, "writeDoc");
__name2222(writeDoc, "writeDoc");
__name22222(writeDoc, "writeDoc");
__name222222(writeDoc, "writeDoc");
__name2222222(writeDoc, "writeDoc");
__name22222222(writeDoc, "writeDoc");
__name222222222(writeDoc, "writeDoc");
__name2222222222(writeDoc, "writeDoc");
var dk = /* @__PURE__ */ __name2222222222((ws, name) => ws === "main" ? name : "ws:" + ws + ":" + name, "dk");
async function loadState(env, ws = "main") {
  const [wf, runs] = await Promise.all([readDoc(env, dk(ws, "workflows")), readDoc(env, dk(ws, "runs"))]);
  const rv = runs.value || {};
  const workflows = wf.value || {};
  return { baseIds: Object.keys(workflows), workflows, runs: Array.isArray(rv.runs) ? rv.runs : [], audit: Array.isArray(rv.audit) ? rv.audit : [] };
}
__name(loadState, "loadState");
__name2(loadState, "loadState");
__name22(loadState, "loadState");
__name222(loadState, "loadState");
__name2222(loadState, "loadState");
__name22222(loadState, "loadState");
__name222222(loadState, "loadState");
__name2222222(loadState, "loadState");
__name22222222(loadState, "loadState");
__name222222222(loadState, "loadState");
__name2222222222(loadState, "loadState");
async function mintToken(env, ttlMs) {
  const al = "abcdefghjkmnpqrstuvwxyz23456789";
  const rb = crypto.getRandomValues(new Uint8Array(10));
  let token2 = "";
  for (const b of rb)
    token2 += al[b % al.length];
  const expiresAt = Date.now() + (Number(ttlMs) > 0 ? Number(ttlMs) : 24 * 60 * 60 * 1e3);
  await env.DB.prepare("INSERT INTO tokens (token, expires_at) VALUES (?, ?)").bind(token2, expiresAt).run();
  return { token: token2, expiresAt };
}
__name(mintToken, "mintToken");
__name2(mintToken, "mintToken");
__name22(mintToken, "mintToken");
__name222(mintToken, "mintToken");
__name2222(mintToken, "mintToken");
__name22222(mintToken, "mintToken");
__name222222(mintToken, "mintToken");
__name2222222(mintToken, "mintToken");
__name22222222(mintToken, "mintToken");
__name222222222(mintToken, "mintToken");
__name2222222222(mintToken, "mintToken");
async function consumeToken(env, token2) {
  if (!token2)
    return false;
  const row = await env.DB.prepare("SELECT expires_at FROM tokens WHERE token = ?").bind(token2).first();
  if (!row)
    return false;
  await env.DB.prepare("DELETE FROM tokens WHERE token = ?").bind(token2).run();
  return Number(row.expires_at) > Date.now();
}
__name(consumeToken, "consumeToken");
__name2(consumeToken, "consumeToken");
__name22(consumeToken, "consumeToken");
__name222(consumeToken, "consumeToken");
__name2222(consumeToken, "consumeToken");
__name22222(consumeToken, "consumeToken");
__name222222(consumeToken, "consumeToken");
__name2222222(consumeToken, "consumeToken");
__name22222222(consumeToken, "consumeToken");
__name222222222(consumeToken, "consumeToken");
__name2222222222(consumeToken, "consumeToken");
function mergeWorkflows(local, remote, baseIds) {
  const out = { ...remote || {} };
  for (const id of baseIds || [])
    if (!(local || {})[id])
      delete out[id];
  for (const [id, wf] of Object.entries(local || {})) {
    const theirs = out[id];
    if (!theirs || (wf.version || 0) >= (theirs.version || 0))
      out[id] = wf;
  }
  return out;
}
__name(mergeWorkflows, "mergeWorkflows");
__name2(mergeWorkflows, "mergeWorkflows");
__name22(mergeWorkflows, "mergeWorkflows");
__name222(mergeWorkflows, "mergeWorkflows");
__name2222(mergeWorkflows, "mergeWorkflows");
__name22222(mergeWorkflows, "mergeWorkflows");
__name222222(mergeWorkflows, "mergeWorkflows");
__name2222222(mergeWorkflows, "mergeWorkflows");
__name22222222(mergeWorkflows, "mergeWorkflows");
__name222222222(mergeWorkflows, "mergeWorkflows");
__name2222222222(mergeWorkflows, "mergeWorkflows");
function mergeRuns(local, remote) {
  const seen = /* @__PURE__ */ new Map();
  for (const r of [...local || [], ...remote || []])
    if (r && r.id && !seen.has(r.id))
      seen.set(r.id, r);
  return [...seen.values()].sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
}
__name(mergeRuns, "mergeRuns");
__name2(mergeRuns, "mergeRuns");
__name22(mergeRuns, "mergeRuns");
__name222(mergeRuns, "mergeRuns");
__name2222(mergeRuns, "mergeRuns");
__name22222(mergeRuns, "mergeRuns");
__name222222(mergeRuns, "mergeRuns");
__name2222222(mergeRuns, "mergeRuns");
__name22222222(mergeRuns, "mergeRuns");
__name222222222(mergeRuns, "mergeRuns");
__name2222222222(mergeRuns, "mergeRuns");
function trimRuns(runs) {
  let out = runs.slice(0, MAX_RUNS);
  while (out.length > 1 && JSON.stringify(out).length > MAX_RUNS_BYTES)
    out = out.slice(0, out.length - 1);
  return out;
}
__name(trimRuns, "trimRuns");
__name2(trimRuns, "trimRuns");
__name22(trimRuns, "trimRuns");
__name222(trimRuns, "trimRuns");
__name2222(trimRuns, "trimRuns");
__name22222(trimRuns, "trimRuns");
__name222222(trimRuns, "trimRuns");
__name2222222(trimRuns, "trimRuns");
__name22222222(trimRuns, "trimRuns");
__name222222222(trimRuns, "trimRuns");
__name2222222222(trimRuns, "trimRuns");
var USAGE = /* @__PURE__ */ new WeakMap();
var monthKey = /* @__PURE__ */ __name2222222222((ws) => "usage:" + ws + ":" + (/* @__PURE__ */ new Date()).toISOString().slice(0, 7), "monthKey");
async function saveUsage(env, state) {
  const u = USAGE.get(state);
  if (!u || !u.added)
    return;
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc(env, u.key);
    const n = (cur.value && cur.value.runs || 0) + u.added;
    if (await writeDoc(env, u.key, { runs: n }, cur.rev)) {
      u.added = 0;
      return;
    }
  }
}
__name(saveUsage, "saveUsage");
__name2(saveUsage, "saveUsage");
__name22(saveUsage, "saveUsage");
__name222(saveUsage, "saveUsage");
__name2222(saveUsage, "saveUsage");
__name22222(saveUsage, "saveUsage");
__name222222(saveUsage, "saveUsage");
__name2222222(saveUsage, "saveUsage");
__name22222222(saveUsage, "saveUsage");
__name222222222(saveUsage, "saveUsage");
__name2222222222(saveUsage, "saveUsage");
async function persistState(env, state, ws = "main") {
  await saveUsage(env, state);
  state.runs = trimRuns(state.runs);
  if (state.audit.length > MAX_AUDIT)
    state.audit.length = MAX_AUDIT;
  const docs = [
    [dk(ws, "workflows"), state.workflows, (local, remote) => mergeWorkflows(local, remote, state.baseIds)],
    [dk(ws, "runs"), { runs: state.runs, audit: state.audit }, (local, remote) => {
      const r = remote || {};
      return { runs: trimRuns(mergeRuns(local.runs, r.runs)), audit: local.audit.length >= (r.audit || []).length ? local.audit : r.audit };
    }]
  ];
  for (const [key, value, merge] of docs) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const cur = await readDoc(env, key);
      const next = merge(value, cur.value);
      if (cur.rev && JSON.stringify(next) === JSON.stringify(cur.value))
        break;
      if (await writeDoc(env, key, next, cur.rev))
        break;
    }
  }
}
__name(persistState, "persistState");
__name2(persistState, "persistState");
__name22(persistState, "persistState");
__name222(persistState, "persistState");
__name2222(persistState, "persistState");
__name22222(persistState, "persistState");
__name222222(persistState, "persistState");
__name2222222(persistState, "persistState");
__name22222222(persistState, "persistState");
__name222222222(persistState, "persistState");
__name2222222222(persistState, "persistState");
function secretsOf(env, ws, stored) {
  const s = {};
  if (ws === "main") {
    for (const [k, v] of Object.entries(env))
      if (k.startsWith("SENTRIX_SECRET_") && typeof v === "string")
        s[k.slice("SENTRIX_SECRET_".length)] = v;
  }
  return { ...s, ...stored || {} };
}
__name(secretsOf, "secretsOf");
__name2(secretsOf, "secretsOf");
__name22(secretsOf, "secretsOf");
__name222(secretsOf, "secretsOf");
__name2222(secretsOf, "secretsOf");
__name22222(secretsOf, "secretsOf");
__name222222(secretsOf, "secretsOf");
__name2222222(secretsOf, "secretsOf");
__name22222222(secretsOf, "secretsOf");
__name222222222(secretsOf, "secretsOf");
__name2222222222(secretsOf, "secretsOf");
function makeEngine(env, state, ws = "main", stored = {}, restricted2 = false) {
  const store = { data: state, save() {
  } };
  const engine = new import_engine.Engine({
    store,
    secrets: secretsOf(env, ws, stored),
    allowPrivate: false,
    keepInFlight: true,
    sleep: /* @__PURE__ */ __name222222222((ms) => new Promise((r) => setTimeout(r, Math.min(Number(ms) || 0, 5e3))), "sleep")
  });
  engine.records = new D1Records(env.DB, ws);
  const OFF = new Set(String(env.SENTRIX_FEATURES_OFF || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
  engine.featureOff = (n) => OFF.has(String(n).toLowerCase());
  const smtp = engine.registry.get("email.smtp");
  if (smtp)
    engine.registry.set("email.smtp", {
      ...smtp,
      run: /* @__PURE__ */ __name222222222(async () => {
        throw Object.assign(new Error("email.smtp needs the Node build: Cloudflare Workers cannot open SMTP. Use resend.email, sendgrid.email or gmail.send here."), { retryable: false });
      }, "run")
    });
  if (restricted2)
    for (const type of SENDING) {
      const node = engine.registry.get(type);
      if (node)
        engine.registry.set(type, { ...node, run: /* @__PURE__ */ __name222222222(async () => {
          throw Object.assign(new Error(type + " is off on new accounts until your email is verified (verification is coming soon)."), { retryable: false });
        }, "run") });
    }
  return engine;
}
__name(makeEngine, "makeEngine");
__name2(makeEngine, "makeEngine");
__name22(makeEngine, "makeEngine");
__name222(makeEngine, "makeEngine");
__name2222(makeEngine, "makeEngine");
__name22222(makeEngine, "makeEngine");
__name222222(makeEngine, "makeEngine");
__name2222222(makeEngine, "makeEngine");
__name22222222(makeEngine, "makeEngine");
__name222222222(makeEngine, "makeEngine");
__name2222222222(makeEngine, "makeEngine");
async function engineFor(env, state, wsId, list) {
  const w = (list || await listWorkspaces(env, readDoc)).find((x) => x.id === wsId);
  const engine = makeEngine(env, state, wsId, await loadSecrets(env, readDoc, wsId), await restricted(env, w));
  if (w && w.public) {
    const key = monthKey(wsId), u = { key, base: ((await readDoc(env, key)).value || {}).runs || 0, added: 0 };
    USAGE.set(state, u);
    engine.quota = { run() {
      if (u.base + u.added >= LIMITS.runsPerMonth)
        throw Object.assign(new Error("free account limit: " + LIMITS.runsPerMonth + " runs per month reached. It resets next month."), { status: 402 });
      u.added++;
    }, workflow() {
    }, agent() {
    } };
  }
  return engine;
}
__name(engineFor, "engineFor");
__name2(engineFor, "engineFor");
__name22(engineFor, "engineFor");
__name222(engineFor, "engineFor");
__name2222(engineFor, "engineFor");
__name22222(engineFor, "engineFor");
__name222222(engineFor, "engineFor");
__name2222222(engineFor, "engineFor");
__name22222222(engineFor, "engineFor");
__name222222222(engineFor, "engineFor");
__name2222222222(engineFor, "engineFor");
async function hmacHex(secret, text) {
  const enc3 = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc3.encode(String(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc3.encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(hmacHex, "hmacHex");
__name2(hmacHex, "hmacHex");
__name22(hmacHex, "hmacHex");
__name222(hmacHex, "hmacHex");
__name2222(hmacHex, "hmacHex");
__name22222(hmacHex, "hmacHex");
__name222222(hmacHex, "hmacHex");
__name2222222(hmacHex, "hmacHex");
__name22222222(hmacHex, "hmacHex");
__name222222222(hmacHex, "hmacHex");
__name2222222222(hmacHex, "hmacHex");
async function handleHook({ request, url, path, engine }) {
  const rest = path.slice("/hooks/".length);
  const method = request.method.toUpperCase();
  if (rest.startsWith("resume/")) {
    if (method !== "POST")
      return jsonResponse(405, { error: "use POST" });
    const raw2 = await request.text();
    let body2 = raw2;
    if ((request.headers.get("content-type") || "").includes("json")) {
      try {
        body2 = raw2 ? JSON.parse(raw2) : null;
      } catch {
        return jsonResponse(400, { error: "invalid JSON" });
      }
    }
    const { run: run2, done: done2 } = engine.resumeEvent(rest.slice("resume/".length), { body: body2, query: Object.fromEntries(url.searchParams), method });
    await done2;
    return jsonResponse(run2.status === "succeeded" || run2.status === "waiting" ? 200 : 500, { runId: run2.id, status: run2.status, output: run2.output, error: run2.error });
  }
  const i = rest.indexOf("/");
  const wid = i === -1 ? rest : rest.slice(0, i);
  const hpath = i === -1 ? "/" : rest.slice(i);
  const wf = engine.store.data.workflows[wid];
  const graph = wf && wf.active ? wf.versions[wf.versions.length - 1].graph : null;
  const node = graph && graph.nodes.find((n) => n.type === "trigger.webhook" && (n.params.path.replace(/\/+$/, "") || "/") === hpath);
  if (!node)
    return jsonResponse(404, { error: "no active webhook here" });
  const want = (node.params.method || "POST").toUpperCase();
  if (method !== want)
    return jsonResponse(405, { error: "use " + want });
  const raw = await request.text();
  if (node.params.secret) {
    const secret = (0, import_template.render)(node.params.secret, { secrets: engine.secrets });
    const sig = String(request.headers.get("x-sentrix-signature") || request.headers.get("x-hub-signature-256") || "").replace(/^sha256=/, "");
    const expect = await hmacHex(secret, raw);
    if (!secret || !safeEqual(sig, expect))
      return jsonResponse(401, { error: "bad signature" });
  }
  let body = raw;
  if ((request.headers.get("content-type") || "").includes("json")) {
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      return jsonResponse(400, { error: "invalid JSON" });
    }
  }
  const headers = {};
  for (const [k, v] of request.headers.entries())
    if (!DROP_HEADERS.has(k))
      headers[k] = v;
  const { run, done } = engine.startRun(wid, { triggerNodeId: node.id, source: "webhook", payload: { body, query: Object.fromEntries(url.searchParams), headers, method } });
  await done;
  return jsonResponse(run.status === "succeeded" ? 200 : 500, { runId: run.id, status: run.status, output: run.output, error: run.error });
}
__name(handleHook, "handleHook");
__name2(handleHook, "handleHook");
__name22(handleHook, "handleHook");
__name222(handleHook, "handleHook");
__name2222(handleHook, "handleHook");
__name22222(handleHook, "handleHook");
__name222222(handleHook, "handleHook");
__name2222222(handleHook, "handleHook");
__name22222222(handleHook, "handleHook");
__name222222222(handleHook, "handleHook");
__name2222222222(handleHook, "handleHook");