async function buildGetPage() {
  const FEED_URL = "https://datum-dl.pages.dev/versions";
  let feed = null;
  try {
    const r = await fetch(FEED_URL, { signal: AbortSignal.timeout(4e3) });
    if (r.ok) feed = await r.json();
  } catch (e) {
  }
  const out = {};
  try {
    const p = feed && feed.products && feed.products.ident && feed.products.ident.platforms && feed.products.ident.platforms.android;
    if (p && p.size && p.url) {
      out.android = { version: p.version, size: p.size, sha256: p.sha256, file: p.file, url: p.url };
      const h = await fetch(p.url, { method: "HEAD", signal: AbortSignal.timeout(6e3) });
      const len = h.ok ? Number(h.headers.get("content-length") || 0) : 0;
      out.served = len;
      out.androidOk = len > 0 && len === Number(p.size);
      if (!out.androidOk) out.androidMismatch = { feed: Number(p.size), served: len };
    }
  } catch (e) {
  }
  const feedScript = '<script id="feed" type="application/json">' + JSON.stringify(out).replace(/</g, "\\u003c") + "</script>";
  return new Response(GET_PAGE.replace("<!--FEED-->", feedScript), { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
__name(buildGetPage, "buildGetPage");
function pwaResponse(path) {
  if (path === "/privacy")
    return new Response(null, { status: 302, headers: { location: "https://datum-legal.pages.dev/ident/privacy", "cache-control": "public, max-age=300" } });
  if (path === "/get" || path === "/app")
    return buildGetPage();
  if (path === "/sentrix.apk")
    return new Response(bytes(APK_B64), { status: 200, headers: { "content-type": "application/vnd.android.package-archive", "content-disposition": 'attachment; filename="sentrix.apk"', "cache-control": "no-cache" } });
  if (path === "/sentrix-i18n.js")
    return new Response(I18N_JS, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
  if (path === "/sentrix-open.js")
    return new Response(OPEN_JS, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
  if (path === "/sentrix-mark.png")
    return new Response(bytes(MARK_B64), { status: 200, headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
  if (path === "/manifest.webmanifest")
    return new Response(JSON.stringify(MANIFEST), { status: 200, headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } });
  if (path === "/sw.js")
    return new Response(SW, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "service-worker-allowed": "/" } });
  const key = { "/icon-192.png": "icon-192", "/icon-512.png": "icon-512", "/icon-maskable.png": "icon-maskable", "/apple-touch-icon.png": "icon-180" }[path];
  if (key)
    return new Response(bytes(ICONS[key]), { status: 200, headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
  return null;
}
__name(pwaResponse, "pwaResponse");
__name2(pwaResponse, "pwaResponse");
__name22(pwaResponse, "pwaResponse");
__name222(pwaResponse, "pwaResponse");
__name2222(pwaResponse, "pwaResponse");
__name22222(pwaResponse, "pwaResponse");
__name222222(pwaResponse, "pwaResponse");
__name2222222(pwaResponse, "pwaResponse");
__name22222222(pwaResponse, "pwaResponse");
__name222222222(pwaResponse, "pwaResponse");
__name2222222222(pwaResponse, "pwaResponse");
var REPO = "aethongroup/aethon-desktop";
var CACHE_KEY = "https://sentrix-dl.edge-cache/v3/releases";
async function routerVersion() {
  try {
    const r = await fetch("https://aethon-dl.aethongroup.workers.dev/version/sentrix/android", { signal: AbortSignal.timeout(5e3) });
    if (!r.ok)
      return null;
    const j = await r.json();
    const s = String(j && j.version || "");
    return /^\d+\.\d+\.\d+$/.test(s) ? s : null;
  } catch (e) {
    return null;
  }
}
__name(routerVersion, "routerVersion");
__name2(routerVersion, "routerVersion");
__name22(routerVersion, "routerVersion");
__name222(routerVersion, "routerVersion");
async function latestReleases(env) {
  const cache = caches.default;
  const hit = await cache.match(CACHE_KEY);
  if (hit)
    return hit.json();
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=40`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "sentrix-dl-redirect", ...env && env.GH_TOKEN ? { authorization: "Bearer " + env.GH_TOKEN } : {} },
    signal: AbortSignal.timeout(8e3)
  });
  if (!res.ok)
    throw new Error("release feed answered " + res.status);
  const list = (await res.json()).filter((r) => !r.draft && !r.prerelease);
  const pick = /* @__PURE__ */ __name2222222222((prefix) => list.find((r) => String(r.tag_name || "").startsWith(prefix)) || null, "pick");
  const slim = /* @__PURE__ */ __name2222222222((r) => r && { tag: r.tag_name, url: r.html_url, assets: r.assets.map((a) => ({ name: a.name, url: "https://aethon-dl.aethongroup.workers.dev/gh/" + REPO + "/" + encodeURIComponent(r.tag_name) + "/" + a.name.split("/").map(encodeURIComponent).join("/") })) }, "slim");
  const gh = { accept: "application/vnd.github+json", "user-agent": "sentrix-dl-redirect", ...env && env.GH_TOKEN ? { authorization: "Bearer " + env.GH_TOKEN } : {} };
  const byPrefix = /* @__PURE__ */ __name2222222222(async (prefix) => {
    try {
      const rr = await fetch(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/${prefix}`, { headers: gh, signal: AbortSignal.timeout(8e3) });
      if (!rr.ok)
        return pick(prefix);
      const num = /* @__PURE__ */ __name2222222222((t) => (String(t).slice(prefix.length).match(/\d+/g) || []).map(Number), "num");
      const tags = (await rr.json()).map((x) => String(x.ref).replace("refs/tags/", "")).filter((t) => /^\d+\.\d+\.\d+$/.test(t.slice(prefix.length)));
      tags.sort((a, b) => {
        const x = num(a), y = num(b);
        for (let i = 0; i < 3; i++) {
          if (x[i] !== y[i])
            return y[i] - x[i];
        }
        return 0;
      });
      for (const t of tags) {
        const r1 = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${t}`, { headers: gh, signal: AbortSignal.timeout(8e3) });
        if (!r1.ok)
          continue;
        const rel = await r1.json();
        if (!rel.draft && !rel.prerelease)
          return rel;
      }
      return pick(prefix);
    } catch (e) {
      return pick(prefix);
    }
  }, "byPrefix");
  const out = { desk: slim(await byPrefix("sentrix-v")), android: slim(await byPrefix("ident-android-v")) || slim(await byPrefix("sentrix-android-v")), mac: slim(await byPrefix("sentrix-mac-v")) };
  await cache.put(CACHE_KEY, new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "cache-control": "public, max-age=600" } }));
  return out;
}
__name(latestReleases, "latestReleases");
__name2(latestReleases, "latestReleases");
__name22(latestReleases, "latestReleases");
__name222(latestReleases, "latestReleases");
__name2222(latestReleases, "latestReleases");
__name22222(latestReleases, "latestReleases");
__name222222(latestReleases, "latestReleases");
__name2222222(latestReleases, "latestReleases");
__name22222222(latestReleases, "latestReleases");
__name222222222(latestReleases, "latestReleases");
__name2222222222(latestReleases, "latestReleases");
function detectOs(ua) {
  ua = String(ua || "");
  if (/android/i.test(ua))
    return "android";
  if (/iphone|ipad|ipod/i.test(ua))
    return "ios";
  if (/windows/i.test(ua))
    return "windows";
  if (/macintosh|mac os/i.test(ua))
    return "mac";
  if (/linux|cros/i.test(ua))
    return "linux";
  return "";
}
__name(detectOs, "detectOs");
__name2(detectOs, "detectOs");
__name22(detectOs, "detectOs");
__name222(detectOs, "detectOs");
__name2222(detectOs, "detectOs");
__name22222(detectOs, "detectOs");
__name222222(detectOs, "detectOs");
__name2222222(detectOs, "detectOs");
__name22222222(detectOs, "detectOs");
__name222222222(detectOs, "detectOs");
__name2222222222(detectOs, "detectOs");
/* One source of truth for what IDENT ships: the install hub's own feed. The page prints the
   numbers the hub prints and its buttons hand out the files the hub hands out, so the two surfaces
   cannot disagree. The GitHub lookup below stays as the fallback for the minutes the hub is
   unreachable, because a page with no version beats a page with the wrong one but a dead button
   beats neither. */
async function hubPlatforms() {
  try {
    const r = await fetch("https://datum-dl.pages.dev/versions", { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8e3) });
    if (!r.ok)
      return null;
    const j = await r.json();
    const p = j && j.products && j.products.ident;
    return p && p.platforms ? p.platforms : null;
  } catch (e) {
    return null;
  }
}
__name(hubPlatforms, "hubPlatforms");
function hubVersion(entry) {
  const v = entry && String(entry.version || String(entry.tag || "").replace(/^.*-v/, ""));
  return /^\d+\.\d+\.\d+$/.test(v) ? v : null;
}
__name(hubVersion, "hubVersion");
const HUB_PLATFORM = { windows: "windows", linux: "linux", "linux-deb": "linux-deb", "mac-arm64": "mac", "mac-x64": "mac-intel", android: "android" };

async function dlResponse(path, request, env) {
  const q = new URL(request.url).search || "";
  if (path !== "/dl" && !path.startsWith("/dl/") && path !== "/sentrix.apk")
    return null;
  const fallback = new Response(null, { status: 302, headers: { location: "/get" } });
  if (path === "/dl/versions") {
    try {
      const hub = await hubPlatforms();
      if (hub)
        return new Response(JSON.stringify({ desk: hubVersion(hub.windows), mac: hubVersion(hub.mac), android: hubVersion(hub.android) }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });
      const r = await latestReleases(env);
      const v = /* @__PURE__ */ __name222222222((x) => x ? String(x.tag).replace(/^.*-v/, "") : null, "v");
      const _rv = await routerVersion();
      return new Response(JSON.stringify({ desk: v(r.desk), mac: v(r.mac), android: _rv || v(r.android) }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });
    } catch (e) {
      return new Response("{}", { headers: { "content-type": "application/json" } });
    }
  }
  let os = path === "/sentrix.apk" ? "android" : path === "/dl" ? "" : path.slice(4).toLowerCase();
  if (!os)
    os = detectOs(request.headers.get("user-agent"));
  if (!os || os === "ios" || os === "mac")
    return fallback;
  try {
    const hub = await hubPlatforms();
    const hubPlat = HUB_PLATFORM[os];
    if (hub && hubPlat && hub[hubPlat])
      return new Response(null, { status: 302, headers: { location: "https://datum-dl.pages.dev/latest/ident/" + hubPlat + q, "cache-control": "public, max-age=300" } });
    const rel = await latestReleases(env);
    let asset = null, release = null;
    if (os === "android") {
      release = rel.android;
      asset = release && release.assets.find((a) => /\.apk$/i.test(a.name));
      if (!asset)
        return path === "/sentrix.apk" ? null : new Response(null, { status: 302, headers: { location: "/sentrix.apk" } });
    } else {
      release = os.startsWith("mac-") ? rel.mac : rel.desk;
      const want = { windows: /^(?:IDENT|Sentrix)-Setup.*\.exe$/i, linux: /(?:IDENT|Sentrix)-Linux.*\.AppImage$/i, "linux-deb": /\.deb$/i, "mac-arm64": /arm64\.dmg$/i, "mac-x64": /x64\.dmg$/i }[os];
      if (!want)
        return fallback;
      asset = release && release.assets.find((a) => want.test(a.name));
      if (!asset && release && os !== "mac")
        return new Response(null, { status: 302, headers: { location: release.url + q } });
    }
    if (!asset)
      return fallback;
    return new Response(null, { status: 302, headers: { location: asset.url + q, "cache-control": "public, max-age=300" } });
  } catch (e) {
    return path === "/sentrix.apk" ? null : fallback;
  }
}
__name(dlResponse, "dlResponse");
__name2(dlResponse, "dlResponse");
__name22(dlResponse, "dlResponse");
__name222(dlResponse, "dlResponse");
__name2222(dlResponse, "dlResponse");
__name22222(dlResponse, "dlResponse");
__name222222(dlResponse, "dlResponse");
__name2222222(dlResponse, "dlResponse");
__name22222222(dlResponse, "dlResponse");
__name222222222(dlResponse, "dlResponse");
__name2222222222(dlResponse, "dlResponse");
function mailReady(env) {
  return !!(env.RESEND_API_KEY && env.MAIL_FROM && String(env.MAIL_DOMAIN_VERIFIED) === "1");
}
__name(mailReady, "mailReady");
__name2(mailReady, "mailReady");
__name22(mailReady, "mailReady");
__name222(mailReady, "mailReady");
__name2222(mailReady, "mailReady");
__name22222(mailReady, "mailReady");
__name222222(mailReady, "mailReady");
__name2222222(mailReady, "mailReady");
__name22222222(mailReady, "mailReady");
__name222222222(mailReady, "mailReady");
__name2222222222(mailReady, "mailReady");
async function sendVerification(env, user, code, fetchImpl = fetch) {
  if (!mailReady(env))
    return { sent: false, reason: "email sending is not set up yet" };
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [user.email], subject: "Your IDENT verification code", text: "Your IDENT code is " + code + ". It lets you turn on sending nodes in your workspace." })
  });
  return { sent: res.ok, reason: res.ok ? void 0 : "mail service answered " + res.status };
}
__name(sendVerification, "sendVerification");
__name2(sendVerification, "sendVerification");
__name22(sendVerification, "sendVerification");
__name222(sendVerification, "sendVerification");
__name2222(sendVerification, "sendVerification");
__name22222(sendVerification, "sendVerification");
__name222222(sendVerification, "sendVerification");
__name2222222(sendVerification, "sendVerification");
__name22222222(sendVerification, "sendVerification");
__name222222222(sendVerification, "sendVerification");
__name2222222222(sendVerification, "sendVerification");
var ROLES = ["admin", "editor", "viewer"];
var TTL = 12 * 3600 * 1e3;
var MAX_FAILS = 5;
var LOCK_MS = 15 * 60 * 1e3;
var enc = new TextEncoder();
var err = /* @__PURE__ */ __name2222222222((status, message, details) => Object.assign(new Error(message), { status, ...details ? { details } : {} }), "err");
var hex = /* @__PURE__ */ __name2222222222((u8) => [...u8].map((b) => b.toString(16).padStart(2, "0")).join(""), "hex");
var unhex = /* @__PURE__ */ __name2222222222((h) => new Uint8Array((h.match(/.{2}/g) || []).map((x) => parseInt(x, 16))), "unhex");
var b64u = /* @__PURE__ */ __name2222222222((u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64u");
var unb64u = /* @__PURE__ */ __name2222222222((t) => Uint8Array.from(atob(String(t).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), "unb64u");
var rid = /* @__PURE__ */ __name2222222222((n = 6) => hex(crypto.getRandomValues(new Uint8Array(n))), "rid");
var same = /* @__PURE__ */ __name2222222222((a, b) => {
  a = String(a);
  b = String(b);
  if (a.length !== b.length)
    return false;
  let r = 0;
  for (let i = 0; i < a.length; i++)
    r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}, "same");
var secretKey = /* @__PURE__ */ __name2222222222((env) => env.SENTRIX_ENC_KEY || "", "secretKey");
async function derive(env, purpose) {
  const k = secretKey(env);
  if (!k)
    throw err(503, "accounts are not set up on this engine (no SENTRIX_ENC_KEY secret)");
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("sentrix:" + purpose + ":" + k)));
}
__name(derive, "derive");
__name2(derive, "derive");
__name22(derive, "derive");
__name222(derive, "derive");
__name2222(derive, "derive");
__name22222(derive, "derive");
__name222222(derive, "derive");
__name2222222(derive, "derive");
__name22222222(derive, "derive");
__name222222222(derive, "derive");
__name2222222222(derive, "derive");
async function pbkdf2(password, saltHex) {
  const key = await crypto.subtle.importKey("raw", enc.encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(saltHex), iterations: 1e5 }, key, 256)));
}
__name(pbkdf2, "pbkdf2");
__name2(pbkdf2, "pbkdf2");
__name22(pbkdf2, "pbkdf2");
__name222(pbkdf2, "pbkdf2");
__name2222(pbkdf2, "pbkdf2");
__name22222(pbkdf2, "pbkdf2");
__name222222(pbkdf2, "pbkdf2");
__name2222222(pbkdf2, "pbkdf2");
__name22222222(pbkdf2, "pbkdf2");
__name222222222(pbkdf2, "pbkdf2");
__name2222222222(pbkdf2, "pbkdf2");
async function hmac(env, text) {
  const key = await crypto.subtle.importKey("raw", await derive(env, "session"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text))));
}
__name(hmac, "hmac");
__name2(hmac, "hmac");
__name22(hmac, "hmac");
__name222(hmac, "hmac");
__name2222(hmac, "hmac");
__name22222(hmac, "hmac");
__name222222(hmac, "hmac");
__name2222222(hmac, "hmac");
__name22222222(hmac, "hmac");
__name222222222(hmac, "hmac");
__name2222222222(hmac, "hmac");
function validate({ name, email, password, role }, partial = false) {
  const bad2 = [];
  if (!partial || name !== void 0) {
    if (!name || !String(name).trim() || String(name).length > 80)
      bad2.push("name is required (max 80 characters)");
  }
  if (!partial || email !== void 0) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "")))
      bad2.push("a valid email is required");
  }
  if (!partial || password !== void 0) {
    if (typeof password !== "string" || password.length < 8 || password.length > 200)
      bad2.push("password must be 8 to 200 characters");
  }
  if (!partial || role !== void 0) {
    if (!ROLES.includes(role))
      bad2.push("role must be one of " + ROLES.join(", "));
  }
  if (bad2.length)
    throw err(400, "invalid user", bad2);
}
__name(validate, "validate");
__name2(validate, "validate");
__name22(validate, "validate");
__name222(validate, "validate");
__name2222(validate, "validate");
__name22222(validate, "validate");
__name222222(validate, "validate");
__name2222222(validate, "validate");
__name22222222(validate, "validate");
__name222222222(validate, "validate");
__name2222222222(validate, "validate");
var pub = /* @__PURE__ */ __name2222222222((u, role) => ({ id: u.id, name: u.name, email: u.email, role, disabled: !!u.disabled, verified: u.verified === void 0 ? true : !!u.verified, createdAt: u.created_at }), "pub");
async function userCount(env) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();
  return Number(r && r.n) || 0;
}
__name(userCount, "userCount");
__name2(userCount, "userCount");
__name22(userCount, "userCount");
__name222(userCount, "userCount");
__name2222(userCount, "userCount");
__name22222(userCount, "userCount");
__name222222(userCount, "userCount");
__name2222222(userCount, "userCount");
__name22222222(userCount, "userCount");
__name222222222(userCount, "userCount");
__name2222222222(userCount, "userCount");
async function byEmail(env, email) {
  return env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(String(email).trim().toLowerCase()).first();
}
__name(byEmail, "byEmail");
__name2(byEmail, "byEmail");
__name22(byEmail, "byEmail");
__name222(byEmail, "byEmail");
__name2222(byEmail, "byEmail");
__name22222(byEmail, "byEmail");
__name222222(byEmail, "byEmail");
__name2222222(byEmail, "byEmail");
__name22222222(byEmail, "byEmail");
__name222222222(byEmail, "byEmail");
__name2222222222(byEmail, "byEmail");
async function byId(env, id) {
  return env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
}
__name(byId, "byId");
__name2(byId, "byId");
__name22(byId, "byId");
__name222(byId, "byId");
__name2222(byId, "byId");
__name22222(byId, "byId");
__name222222(byId, "byId");
__name2222222(byId, "byId");
__name22222222(byId, "byId");
__name222222222(byId, "byId");
__name2222222222(byId, "byId");
async function membershipsOf(env, id) {
  const r = await env.DB.prepare("SELECT ws_id, role FROM members WHERE user_id = ?").bind(id).all();
  return r.results || [];
}
__name(membershipsOf, "membershipsOf");
__name2(membershipsOf, "membershipsOf");
__name22(membershipsOf, "membershipsOf");
__name222(membershipsOf, "membershipsOf");
__name2222(membershipsOf, "membershipsOf");
__name22222(membershipsOf, "membershipsOf");
__name222222(membershipsOf, "membershipsOf");
__name2222222(membershipsOf, "membershipsOf");
__name22222222(membershipsOf, "membershipsOf");
__name222222222(membershipsOf, "membershipsOf");
__name2222222222(membershipsOf, "membershipsOf");
async function login(env, email, password) {
  // An empty form is not a failed password. Say which field is missing before the fail counter is
  // read or written, so an empty submit never accuses anyone and never counts against the address.
  if (!String(email || "").trim()) throw err(400, "email is required");
  if (!String(password || "")) throw err(400, "password is required");
  const key = String(email || "").trim().toLowerCase();
  const f = await env.DB.prepare("SELECT n, at FROM fails WHERE email = ?").bind(key).first();
  const now = Date.now();
  if (f && f.n >= MAX_FAILS && now - f.at < LOCK_MS)
    throw err(429, "too many failed logins, try again in 15 minutes");
  const u = await byEmail(env, key);
  const ok = u ? same(await pbkdf2(password || "", u.salt), u.hash) : (await pbkdf2(password || "", "00".repeat(16)), false);
  if (!ok || u.disabled) {
    const n = (f && now - f.at < LOCK_MS ? f.n : 0) + 1;
    await env.DB.prepare("INSERT INTO fails (email, n, at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET n = excluded.n, at = excluded.at").bind(key, n, now).run();
    throw err(401, "wrong email or password");
  }
  await env.DB.prepare("DELETE FROM fails WHERE email = ?").bind(key).run();
  return { token: await sign(env, u), expiresAt: new Date(now + TTL).toISOString() };
}
__name(login, "login");
__name2(login, "login");
__name22(login, "login");
__name222(login, "login");
__name2222(login, "login");
__name22222(login, "login");
__name222222(login, "login");
__name2222222(login, "login");
__name22222222(login, "login");
__name222222222(login, "login");
__name2222222222(login, "login");
async function sign(env, u) {
  const p = b64u(enc.encode(JSON.stringify({ u: u.id, tv: u.tv, exp: Date.now() + TTL })));
  return p + "." + await hmac(env, p);
}
__name(sign, "sign");
__name2(sign, "sign");
__name22(sign, "sign");
__name222(sign, "sign");
__name2222(sign, "sign");
__name22222(sign, "sign");
__name222222(sign, "sign");
__name2222222(sign, "sign");
__name22222222(sign, "sign");
__name222222222(sign, "sign");
__name2222222222(sign, "sign");
async function verifyToken(env, token2) {
  const [p, sig] = String(token2 || "").split(".");
  if (!p || !sig || !secretKey(env))
    return null;
  if (!same(sig, await hmac(env, p)))
    return null;
  let d;
  try {
    d = JSON.parse(new TextDecoder().decode(unb64u(p)));
  } catch {
    return null;
  }
  if (!d || d.exp < Date.now())
    return null;
  const u = await byId(env, d.u);
  return u && !u.disabled && u.tv === d.tv ? u : null;
}
__name(verifyToken, "verifyToken");
__name2(verifyToken, "verifyToken");
__name22(verifyToken, "verifyToken");
__name222(verifyToken, "verifyToken");
__name2222(verifyToken, "verifyToken");
__name22222(verifyToken, "verifyToken");
__name222222(verifyToken, "verifyToken");
__name2222222(verifyToken, "verifyToken");
__name22222222(verifyToken, "verifyToken");
__name222222222(verifyToken, "verifyToken");
__name2222222222(verifyToken, "verifyToken");
async function listWorkspaces(env, readDoc2) {
  const { value } = await readDoc2(env, "workspaces");
  const extra = value && Array.isArray(value.list) ? value.list : [];
  return [{ id: "main", name: "Main", createdAt: null }, ...extra];
}
__name(listWorkspaces, "listWorkspaces");
__name2(listWorkspaces, "listWorkspaces");
__name22(listWorkspaces, "listWorkspaces");
__name222(listWorkspaces, "listWorkspaces");
__name2222(listWorkspaces, "listWorkspaces");
__name22222(listWorkspaces, "listWorkspaces");
__name222222(listWorkspaces, "listWorkspaces");
__name2222222(listWorkspaces, "listWorkspaces");
__name22222222(listWorkspaces, "listWorkspaces");
__name222222222(listWorkspaces, "listWorkspaces");
__name2222222222(listWorkspaces, "listWorkspaces");
async function createWorkspace(env, readDoc2, writeDoc2, name) {
  const n = String(name || "").trim();
  if (!n || n.length > 60)
    throw err(400, "workspace name is required (max 60 characters)");
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, "workspaces");
    const list = cur.value && Array.isArray(cur.value.list) ? cur.value.list : [];
    const w = { id: rid(6), name: n, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
    if (await writeDoc2(env, "workspaces", { list: [...list, w] }, cur.rev))
      return w;
  }
  throw err(409, "try again");
}
__name(createWorkspace, "createWorkspace");
__name2(createWorkspace, "createWorkspace");
__name22(createWorkspace, "createWorkspace");
__name222(createWorkspace, "createWorkspace");
__name2222(createWorkspace, "createWorkspace");
__name22222(createWorkspace, "createWorkspace");
__name222222(createWorkspace, "createWorkspace");
__name2222222(createWorkspace, "createWorkspace");
__name22222222(createWorkspace, "createWorkspace");
__name222222222(createWorkspace, "createWorkspace");
__name2222222222(createWorkspace, "createWorkspace");
async function deleteWorkspace(env, readDoc2, writeDoc2, id) {
  if (id === "main")
    throw err(400, "the main workspace cannot be deleted");
  const cur = await readDoc2(env, "workspaces");
  const list = cur.value && Array.isArray(cur.value.list) ? cur.value.list : [];
  if (!list.some((w) => w.id === id))
    throw err(404, "workspace not found");
  await writeDoc2(env, "workspaces", { list: list.filter((w) => w.id !== id) }, cur.rev);
  await env.DB.prepare("DELETE FROM docs WHERE key LIKE ?").bind("ws:" + id + ":%").run();
  await env.DB.prepare("DELETE FROM members WHERE ws_id = ?").bind(id).run();
}
__name(deleteWorkspace, "deleteWorkspace");
__name2(deleteWorkspace, "deleteWorkspace");
__name22(deleteWorkspace, "deleteWorkspace");
__name222(deleteWorkspace, "deleteWorkspace");
__name2222(deleteWorkspace, "deleteWorkspace");
__name22222(deleteWorkspace, "deleteWorkspace");
__name222222(deleteWorkspace, "deleteWorkspace");
__name2222222(deleteWorkspace, "deleteWorkspace");
__name22222222(deleteWorkspace, "deleteWorkspace");
__name222222222(deleteWorkspace, "deleteWorkspace");
__name2222222222(deleteWorkspace, "deleteWorkspace");
async function usersIn(env, ws) {
  const r = await env.DB.prepare("SELECT u.*, m.role AS role FROM users u JOIN members m ON m.user_id = u.id WHERE m.ws_id = ? ORDER BY u.created_at").bind(ws).all();
  return (r.results || []).map((u) => pub(u, u.role));
}
__name(usersIn, "usersIn");
__name2(usersIn, "usersIn");
__name22(usersIn, "usersIn");
__name222(usersIn, "usersIn");
__name2222(usersIn, "usersIn");
__name22222(usersIn, "usersIn");
__name222222(usersIn, "usersIn");
__name2222222(usersIn, "usersIn");
__name22222222(usersIn, "usersIn");
__name222222222(usersIn, "usersIn");
__name2222222222(usersIn, "usersIn");
async function addUser(env, ws, body) {
  validate({ ...body, password: body.password === void 0 ? "x".repeat(8) : body.password });
  const email = String(body.email).trim().toLowerCase();
  let u = await byEmail(env, email);
  if (!u) {
    if (!body.password)
      throw err(400, "a password is required for a new user");
    const salt = rid(16);
    u = { id: rid(6), email, name: String(body.name).trim(), salt, hash: await pbkdf2(body.password, salt), tv: 1, disabled: 0, created_at: (/* @__PURE__ */ new Date()).toISOString() };
    await env.DB.prepare("INSERT INTO users (id, email, name, salt, hash, tv, disabled, created_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?)").bind(u.id, u.email, u.name, u.salt, u.hash, u.created_at).run();
  } else if ((await membershipsOf(env, u.id)).some((m) => m.ws_id === ws))
    throw err(409, "this user is already in this workspace");
  await env.DB.prepare("INSERT INTO members (user_id, ws_id, role) VALUES (?, ?, ?)").bind(u.id, ws, body.role).run();
  return pub(u, body.role);
}
__name(addUser, "addUser");
__name2(addUser, "addUser");
__name22(addUser, "addUser");
__name222(addUser, "addUser");
__name2222(addUser, "addUser");
__name22222(addUser, "addUser");
__name222222(addUser, "addUser");
__name2222222(addUser, "addUser");
__name22222222(addUser, "addUser");
__name222222222(addUser, "addUser");
__name2222222222(addUser, "addUser");
async function updateUser(env, ws, id, body) {
  const u = await byId(env, id);
  const m = u && (await membershipsOf(env, id)).find((x) => x.ws_id === ws);
  if (!u || !m)
    throw err(404, "user not found");
  validate(body, true);
  let tvUp = false;
  const changed = [];
  if (body.role !== void 0 && body.role !== m.role) {
    if (m.role === "admin" && (await usersIn(env, ws)).filter((x) => x.role === "admin" && !x.disabled).length <= 1)
      throw err(409, "there must be at least one active admin");
    await env.DB.prepare("UPDATE members SET role = ? WHERE user_id = ? AND ws_id = ?").bind(body.role, id, ws).run();
    tvUp = true;
    changed.push("role");
  }
  if (body.disabled !== void 0 && !!body.disabled !== !!u.disabled) {
    await env.DB.prepare("UPDATE users SET disabled = ? WHERE id = ?").bind(body.disabled ? 1 : 0, id).run();
    tvUp = true;
    changed.push("disabled");
  }
  if (body.name !== void 0) {
    await env.DB.prepare("UPDATE users SET name = ? WHERE id = ?").bind(String(body.name).trim(), id).run();
    changed.push("name");
  }
  if (body.email !== void 0) {
    const e = String(body.email).trim().toLowerCase();
    const o = await byEmail(env, e);
    if (o && o.id !== id)
      throw err(409, "a user with this email already exists");
    await env.DB.prepare("UPDATE users SET email = ? WHERE id = ?").bind(e, id).run();
    changed.push("email");
  }
  if (body.password !== void 0) {
    const salt = rid(16);
    await env.DB.prepare("UPDATE users SET salt = ?, hash = ? WHERE id = ?").bind(salt, await pbkdf2(body.password, salt), id).run();
    tvUp = true;
    changed.push("password");
  }
  if (tvUp)
    await env.DB.prepare("UPDATE users SET tv = tv + 1 WHERE id = ?").bind(id).run();
  return { user: pub(await byId(env, id), body.role || m.role), changed };
}
__name(updateUser, "updateUser");
__name2(updateUser, "updateUser");
__name22(updateUser, "updateUser");
__name222(updateUser, "updateUser");
__name2222(updateUser, "updateUser");
__name22222(updateUser, "updateUser");
__name222222(updateUser, "updateUser");
__name2222222(updateUser, "updateUser");
__name22222222(updateUser, "updateUser");
__name222222222(updateUser, "updateUser");
__name2222222222(updateUser, "updateUser");
async function removeUser(env, ws, id) {
  const u = await byId(env, id);
  const ms = u ? await membershipsOf(env, id) : [];
  const m = ms.find((x) => x.ws_id === ws);
  if (!u || !m)
    throw err(404, "user not found");
  if (m.role === "admin" && (await usersIn(env, ws)).filter((x) => x.role === "admin" && !x.disabled).length <= 1)
    throw err(409, "there must be at least one active admin");
  await env.DB.prepare("DELETE FROM members WHERE user_id = ? AND ws_id = ?").bind(id, ws).run();
  if (ms.length <= 1)
    await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
  return pub(u, m.role);
}
__name(removeUser, "removeUser");
__name2(removeUser, "removeUser");
__name22(removeUser, "removeUser");
__name222(removeUser, "removeUser");
__name2222(removeUser, "removeUser");
__name22222(removeUser, "removeUser");
__name222222(removeUser, "removeUser");
__name2222222(removeUser, "removeUser");
__name22222222(removeUser, "removeUser");
__name222222222(removeUser, "removeUser");
__name2222222222(removeUser, "removeUser");
async function changeOwnPassword(env, u, current, password) {
  validate({ password }, true);
  if (!same(await pbkdf2(current || "", u.salt), u.hash))
    throw err(403, "current password is wrong");
  const salt = rid(16);
  await env.DB.prepare("UPDATE users SET salt = ?, hash = ?, tv = tv + 1 WHERE id = ?").bind(salt, await pbkdf2(password, salt), u.id).run();
  return sign(env, { ...u, tv: u.tv + 1 });
}
__name(changeOwnPassword, "changeOwnPassword");
__name2(changeOwnPassword, "changeOwnPassword");
__name22(changeOwnPassword, "changeOwnPassword");
__name222(changeOwnPassword, "changeOwnPassword");
__name2222(changeOwnPassword, "changeOwnPassword");
__name22222(changeOwnPassword, "changeOwnPassword");
__name222222(changeOwnPassword, "changeOwnPassword");
__name2222222(changeOwnPassword, "changeOwnPassword");
__name22222222(changeOwnPassword, "changeOwnPassword");
__name222222222(changeOwnPassword, "changeOwnPassword");
__name2222222222(changeOwnPassword, "changeOwnPassword");
async function aesKey(env) {
  return crypto.subtle.importKey("raw", await derive(env, "secrets"), "AES-GCM", false, ["encrypt", "decrypt"]);
}
__name(aesKey, "aesKey");
__name2(aesKey, "aesKey");
__name22(aesKey, "aesKey");
__name222(aesKey, "aesKey");
__name2222(aesKey, "aesKey");
__name22222(aesKey, "aesKey");
__name222222(aesKey, "aesKey");
__name2222222(aesKey, "aesKey");
__name22222222(aesKey, "aesKey");
__name222222222(aesKey, "aesKey");
__name2222222222(aesKey, "aesKey");
async function loadSecrets(env, readDoc2, ws) {
  const { value } = await readDoc2(env, ws === "main" ? "secrets" : "ws:" + ws + ":secrets");
  const out = {};
  if (!value || !secretKey(env))
    return out;
  const key = await aesKey(env);
  for (const [name, v] of Object.entries(value)) {
    try {
      out[name] = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(v.iv) }, key, unb64u(v.ct)));
    } catch {
    }
  }
  return out;
}
__name(loadSecrets, "loadSecrets");
__name2(loadSecrets, "loadSecrets");
__name22(loadSecrets, "loadSecrets");
__name222(loadSecrets, "loadSecrets");
__name2222(loadSecrets, "loadSecrets");
__name22222(loadSecrets, "loadSecrets");
__name222222(loadSecrets, "loadSecrets");
__name2222222(loadSecrets, "loadSecrets");
__name22222222(loadSecrets, "loadSecrets");
__name222222222(loadSecrets, "loadSecrets");
__name2222222222(loadSecrets, "loadSecrets");
async function secretNames(env, readDoc2, ws) {
  const { value } = await readDoc2(env, ws === "main" ? "secrets" : "ws:" + ws + ":secrets");
  return Object.keys(value || {}).sort();
}
__name(secretNames, "secretNames");
__name2(secretNames, "secretNames");
__name22(secretNames, "secretNames");
__name222(secretNames, "secretNames");
__name2222(secretNames, "secretNames");
__name22222(secretNames, "secretNames");
__name222222(secretNames, "secretNames");
__name2222222(secretNames, "secretNames");
__name22222222(secretNames, "secretNames");
__name222222222(secretNames, "secretNames");
__name2222222222(secretNames, "secretNames");
async function putSecret(env, readDoc2, writeDoc2, ws, name, plain) {
  if (!/^[A-Z][A-Z0-9_]{0,63}$/.test(name))
    throw err(400, "secret names are UPPER_CASE letters, digits and underscores");
  if (typeof plain !== "string" || !plain || plain.length > 8e3)
    throw err(400, "the secret value is required (max 8000 characters)");
  const key = await aesKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain)));
  const dkey = ws === "main" ? "secrets" : "ws:" + ws + ":secrets";
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, dkey);
    if (await writeDoc2(env, dkey, { ...cur.value || {}, [name]: { iv: b64u(iv), ct: b64u(ct) } }, cur.rev))
      return;
  }
  throw err(409, "try again");
}
__name(putSecret, "putSecret");
__name2(putSecret, "putSecret");
__name22(putSecret, "putSecret");
__name222(putSecret, "putSecret");
__name2222(putSecret, "putSecret");
__name22222(putSecret, "putSecret");
__name222222(putSecret, "putSecret");
__name2222222(putSecret, "putSecret");
__name22222222(putSecret, "putSecret");
__name222222222(putSecret, "putSecret");
__name2222222222(putSecret, "putSecret");
async function removeSecret(env, readDoc2, writeDoc2, ws, name) {
  const dkey = ws === "main" ? "secrets" : "ws:" + ws + ":secrets";
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, dkey);
    if (!cur.value || !(name in cur.value))
      throw err(404, "no such secret");
    const next = { ...cur.value };
    delete next[name];
    if (await writeDoc2(env, dkey, next, cur.rev))
      return;
  }
  throw err(409, "try again");
}
__name(removeSecret, "removeSecret");
__name2(removeSecret, "removeSecret");
__name22(removeSecret, "removeSecret");
__name222(removeSecret, "removeSecret");
__name2222(removeSecret, "removeSecret");
__name22222(removeSecret, "removeSecret");
__name222222(removeSecret, "removeSecret");
__name2222222(removeSecret, "removeSecret");
__name22222222(removeSecret, "removeSecret");
__name222222222(removeSecret, "removeSecret");
__name2222222222(removeSecret, "removeSecret");
var allowed = /* @__PURE__ */ __name2222222222((role, method, seg) => {
  if (seg[0] === "users" || seg[0] === "secrets")
    return role === "admin";
  if (seg[0] === "runs" && method === "DELETE")
    return role === "admin";
  if (method === "GET" || method === "HEAD")
    return true;
  return role === "admin" || role === "editor";
}, "allowed");
var SETTINGS_DEFAULT = { signupOpen: false, maxUsers: 100 };
async function getSettings(env, readDoc2) {
  const { value } = await readDoc2(env, "settings");
  return { ...SETTINGS_DEFAULT, ...value || {} };
}
__name(getSettings, "getSettings");
__name2(getSettings, "getSettings");
__name22(getSettings, "getSettings");
__name222(getSettings, "getSettings");
__name2222(getSettings, "getSettings");
__name22222(getSettings, "getSettings");
__name222222(getSettings, "getSettings");
__name2222222(getSettings, "getSettings");
__name22222222(getSettings, "getSettings");
__name222222222(getSettings, "getSettings");
__name2222222222(getSettings, "getSettings");
async function putSettings(env, readDoc2, writeDoc2, patch) {
  const next = { ...await getSettings(env, readDoc2) };
  if (patch.signupOpen !== void 0)
    next.signupOpen = !!patch.signupOpen;
  if (patch.maxUsers !== void 0) {
    const n = Number(patch.maxUsers);
    if (!(n >= 1 && n <= 1e5))
      throw err(400, "maxUsers must be 1 to 100000");
    next.maxUsers = Math.floor(n);
  }
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, "settings");
    if (await writeDoc2(env, "settings", next, cur.rev))
      return next;
  }
  throw err(409, "try again");
}
__name(putSettings, "putSettings");
__name2(putSettings, "putSettings");
__name22(putSettings, "putSettings");
__name222(putSettings, "putSettings");
__name2222(putSettings, "putSettings");
__name22222(putSettings, "putSettings");
__name222222(putSettings, "putSettings");
__name2222222(putSettings, "putSettings");
__name22222222(putSettings, "putSettings");
__name222222222(putSettings, "putSettings");
__name2222222222(putSettings, "putSettings");
var code6 = /* @__PURE__ */ __name2222222222(() => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0"), "code6");
async function signup(env, readDoc2, writeDoc2, body, ip) {
  const st = await getSettings(env, readDoc2);
  if (!st.signupOpen)
    throw err(403, "sign-up is closed");
  validate({ name: body.name, email: body.email, password: body.password, role: "admin" });
  const now = Date.now(), rk = "signup:" + String(ip || "unknown");
  const f = await env.DB.prepare("SELECT n, at FROM fails WHERE email = ?").bind(rk).first();
  if (f && f.n >= 5 && now - f.at < 36e5)
    throw err(429, "too many sign-ups from this network, try again later");
  if (await userCount(env) >= st.maxUsers)
    throw err(503, "sign-ups are full right now");
  const email = String(body.email).trim().toLowerCase();
  if (await byEmail(env, email))
    throw err(409, "an account with this email already exists, log in instead");
  await env.DB.prepare("INSERT INTO fails (email, n, at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET n = CASE WHEN ? - at < 3600000 THEN n + 1 ELSE 1 END, at = ?").bind(rk, 1, now, now, now).run();
  const salt = rid(16), id = rid(6), vc = code6();
  const u = { id, email, name: String(body.name).trim(), salt, hash: await pbkdf2(body.password, salt), tv: 1, disabled: 0, verified: 0, ver_code: vc, created_at: (/* @__PURE__ */ new Date()).toISOString() };
  await env.DB.prepare("INSERT INTO users (id, email, name, salt, hash, tv, disabled, created_at, verified, ver_code) VALUES (?, ?, ?, ?, ?, 1, 0, ?, 0, ?)").bind(u.id, u.email, u.name, u.salt, u.hash, u.created_at, vc).run();
  let w = null;
  for (let i = 0; i < 3 && !w; i++) {
    const cur = await readDoc2(env, "workspaces");
    const list = cur.value && Array.isArray(cur.value.list) ? cur.value.list : [];
    const cand = { id: rid(6), name: u.name.slice(0, 40) + " workspace", createdAt: u.created_at, public: true, owner: u.id };
    if (await writeDoc2(env, "workspaces", { list: [...list, cand] }, cur.rev))
      w = cand;
  }
  if (!w)
    throw err(409, "try again");
  await env.DB.prepare("INSERT INTO members (user_id, ws_id, role) VALUES (?, ?, ?)").bind(u.id, w.id, "editor").run();
  return { user: u, workspace: w, token: await sign(env, u), expiresAt: new Date(now + TTL).toISOString() };
}
__name(signup, "signup");
__name2(signup, "signup");
__name22(signup, "signup");
__name222(signup, "signup");
__name2222(signup, "signup");
__name22222(signup, "signup");
__name222222(signup, "signup");
__name2222222(signup, "signup");
__name22222222(signup, "signup");
__name222222222(signup, "signup");
__name2222222222(signup, "signup");
async function verifyEmail(env, u, code) {
  if (u.verified)
    return true;
  if (!u.ver_code || !same(String(code || "").trim(), u.ver_code))
    throw err(400, "wrong code");
  await env.DB.prepare("UPDATE users SET verified = 1, ver_code = NULL WHERE id = ?").bind(u.id).run();
  return true;
}
__name(verifyEmail, "verifyEmail");
__name2(verifyEmail, "verifyEmail");
__name22(verifyEmail, "verifyEmail");
__name222(verifyEmail, "verifyEmail");
__name2222(verifyEmail, "verifyEmail");
__name22222(verifyEmail, "verifyEmail");
__name222222(verifyEmail, "verifyEmail");
__name2222222(verifyEmail, "verifyEmail");
__name22222222(verifyEmail, "verifyEmail");
__name222222222(verifyEmail, "verifyEmail");
__name2222222222(verifyEmail, "verifyEmail");
async function setVerified(env, id, v) {
  await env.DB.prepare("UPDATE users SET verified = ? WHERE id = ?").bind(v ? 1 : 0, id).run();
}
__name(setVerified, "setVerified");
__name2(setVerified, "setVerified");
__name22(setVerified, "setVerified");
__name222(setVerified, "setVerified");
__name2222(setVerified, "setVerified");
__name22222(setVerified, "setVerified");
__name222222(setVerified, "setVerified");
__name2222222(setVerified, "setVerified");
__name22222222(setVerified, "setVerified");
__name222222222(setVerified, "setVerified");
__name2222222222(setVerified, "setVerified");
async function restricted(env, w) {
  if (!w || !w.public)
    return false;
  const u = w.owner ? await byId(env, w.owner) : null;
  return !(u && u.verified);
}
__name(restricted, "restricted");
__name2(restricted, "restricted");
__name22(restricted, "restricted");
__name222(restricted, "restricted");
__name2222(restricted, "restricted");
__name22222(restricted, "restricted");
__name222222(restricted, "restricted");
__name2222222(restricted, "restricted");
__name22222222(restricted, "restricted");
__name222222222(restricted, "restricted");
__name2222222222(restricted, "restricted");
var LIMITS = { workflows: 20, active: 3, runsPerMonth: 500 };
var SENDING = ["discord.webhook", "teams.webhook", "telegram.send", "whatsapp.cloud", "twilio.sms", "sendgrid.email", "resend.email", "ntfy.push", "gmail.send", "slack.webhook", "email.smtp"];
var mac = hmac;
async function loginExternal(env, readDoc2, writeDoc2, idn) {
  if (!idn.email || !idn.verified)
    throw err(403, "the provider did not confirm your email, so we cannot sign you in");
  const email = String(idn.email).trim().toLowerCase();
  let u = await byEmail(env, email);
  if (u) {
    if (u.disabled)
      throw err(403, "this account is turned off");
    if (!u.verified)
      await setVerified(env, u.id, true);
    return { token: await sign(env, u), expiresAt: new Date(Date.now() + TTL).toISOString() };
  }
  if (!(await getSettings(env, readDoc2)).signupOpen)
    throw err(403, "there is no account for " + email + " and sign-up is closed. Ask the owner to add you.");
  const r = await signup(env, readDoc2, writeDoc2, { name: idn.name || email.split("@")[0], email, password: rid(18) + "Aa1" }, "oauth");
  await setVerified(env, r.user.id, true);
  return { token: r.token, expiresAt: r.expiresAt };
}
__name(loginExternal, "loginExternal");
__name2(loginExternal, "loginExternal");
__name22(loginExternal, "loginExternal");
__name222(loginExternal, "loginExternal");
__name2222(loginExternal, "loginExternal");
__name22222(loginExternal, "loginExternal");
__name222222(loginExternal, "loginExternal");
__name2222222(loginExternal, "loginExternal");
__name22222222(loginExternal, "loginExternal");
__name222222222(loginExternal, "loginExternal");
__name2222222222(loginExternal, "loginExternal");
async function encText(env, plain) {
  const key = await aesKey(env), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain)));
  return b64u(iv) + "." + b64u(ct);
}
__name(encText, "encText");
__name2(encText, "encText");
__name22(encText, "encText");
__name222(encText, "encText");
__name2222(encText, "encText");
__name22222(encText, "encText");
__name222222(encText, "encText");
__name2222222(encText, "encText");
__name22222222(encText, "encText");
__name222222222(encText, "encText");
__name2222222222(encText, "encText");
async function decText(env, packed) {
  const [iv, ct] = String(packed).split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv) }, await aesKey(env), unb64u(ct)));
}
__name(decText, "decText");
__name2(decText, "decText");
__name22(decText, "decText");
__name222(decText, "decText");
__name2222(decText, "decText");
__name22222(decText, "decText");
__name222222(decText, "decText");
__name2222222(decText, "decText");
__name22222222(decText, "decText");
__name222222222(decText, "decText");
__name2222222222(decText, "decText");
async function loginOrg(env, idn, cfg) {
  if (!idn.email || !idn.verified)
    throw err(403, "the provider did not confirm your email");
  const email = String(idn.email).trim().toLowerCase();
  if (!cfg.domains.includes(email.split("@")[1]))
    throw err(403, "this email is not on the company domain list");
  let u = await byEmail(env, email);
  if (u && u.disabled)
    throw err(403, "this account is turned off");
  if (!u) {
    const salt = rid(16);
    u = { id: rid(6), email, name: String(idn.name || email.split("@")[0]).slice(0, 80), salt, hash: await pbkdf2(rid(18) + "Aa1", salt), tv: 1, disabled: 0, verified: 1, created_at: (/* @__PURE__ */ new Date()).toISOString() };
    await env.DB.prepare("INSERT INTO users (id, email, name, salt, hash, tv, disabled, created_at, verified) VALUES (?, ?, ?, ?, ?, 1, 0, ?, 1)").bind(u.id, u.email, u.name, u.salt, u.hash, u.created_at).run();
  } else if (!u.verified)
    await setVerified(env, u.id, true);
  const has = await env.DB.prepare("SELECT 1 AS x FROM members WHERE user_id = ? AND ws_id = ?").bind(u.id, cfg.wid).first();
  if (!has)
    await env.DB.prepare("INSERT INTO members (user_id, ws_id, role) VALUES (?, ?, ?)").bind(u.id, cfg.wid, cfg.role).run();
  return { token: await sign(env, u), expiresAt: new Date(Date.now() + TTL).toISOString() };
}
__name(loginOrg, "loginOrg");
__name2(loginOrg, "loginOrg");
__name22(loginOrg, "loginOrg");
__name222(loginOrg, "loginOrg");
__name2222(loginOrg, "loginOrg");
__name22222(loginOrg, "loginOrg");
__name222222(loginOrg, "loginOrg");
__name2222222(loginOrg, "loginOrg");
__name22222222(loginOrg, "loginOrg");
__name222222222(loginOrg, "loginOrg");
__name2222222222(loginOrg, "loginOrg");
var NAME = /^[A-Za-z0-9_-]{1,40}$/;
var MAX_RECORD = 16 * 1024;
var MAX_ROWS = 5e3;
var bad = /* @__PURE__ */ __name2222222222((m, status = 400) => Object.assign(new Error(m), { status }), "bad");
var D1Records = /* @__PURE__ */ __name2222222222(class {
  constructor(db, ws) {
    this.db = db;
    this.ws = ws;
  }
  check(c) {
    if (!NAME.test(String(c)))
      throw bad("collection must be 1-40 letters, digits, - or _");
    return String(c);
  }
  async collections() {
    return (await this.db.prepare("SELECT collection AS name, COUNT(*) AS count FROM records WHERE workspace_id = ? GROUP BY collection ORDER BY collection").bind(this.ws).all()).results;
  }
  async insert(collection, data) {
    this.check(collection);
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw bad("data must be an object");
    const json = JSON.stringify(data);
    if (json.length > MAX_RECORD)
      throw bad("record is larger than 16 KB");
    const c = await this.db.prepare("SELECT COUNT(*) AS c FROM records WHERE workspace_id = ?").bind(this.ws).first();
    if (c.c >= MAX_ROWS)
      throw bad("this workspace reached its record limit");
    const id = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await this.db.prepare("INSERT INTO records (workspace_id, collection, id, json, updated_at) VALUES (?, ?, ?, ?, ?)").bind(this.ws, collection, id, json, (/* @__PURE__ */ new Date()).toISOString()).run();
    return { id, ...data };
  }
  async find(collection, filter = {}, limit = 20) {
    this.check(collection);
    limit = Math.min(100, Math.max(1, Number(limit) || 20));
    const f = Object.entries(filter && typeof filter === "object" ? filter : {});
    const rows = (await this.db.prepare("SELECT id, json FROM records WHERE workspace_id = ? AND collection = ? ORDER BY rowid DESC LIMIT 500").bind(this.ws, collection).all()).results;
    const out = [];
    for (const r of rows) {
      const d = JSON.parse(r.json);
      if (f.every(([k, v]) => JSON.stringify(d[k]) === JSON.stringify(v))) {
        out.push({ id: r.id, ...d });
        if (out.length >= limit)
          break;
      }
    }
    return out;
  }
  async update(collection, id, patch) {
    this.check(collection);
    if (!patch || typeof patch !== "object" || Array.isArray(patch))
      throw bad("patch must be an object");
    const row = await this.db.prepare("SELECT json FROM records WHERE workspace_id = ? AND collection = ? AND id = ?").bind(this.ws, collection, String(id)).first();
    if (!row)
      throw bad("record not found", 404);
    const merged = { ...JSON.parse(row.json), ...patch };
    delete merged.id;
    const json = JSON.stringify(merged);
    if (json.length > MAX_RECORD)
      throw bad("record is larger than 16 KB");
    await this.db.prepare("UPDATE records SET json = ?, updated_at = ? WHERE workspace_id = ? AND collection = ? AND id = ?").bind(json, (/* @__PURE__ */ new Date()).toISOString(), this.ws, collection, String(id)).run();
    return { id: String(id), ...merged };
  }
  async delete(collection, id) {
    this.check(collection);
    const r = await this.db.prepare("DELETE FROM records WHERE workspace_id = ? AND collection = ? AND id = ?").bind(this.ws, collection, String(id)).run();
    if (!r.meta.changes)
      throw bad("record not found", 404);
    return { deleted: String(id) };
  }
}, "D1Records");
