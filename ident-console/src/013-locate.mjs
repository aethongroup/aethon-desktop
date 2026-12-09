async function locate(env, path) {
  const rest = path.slice("/hooks/".length);
  const list = await listWorkspaces(env, readDoc);
  if (rest.startsWith("resume/")) {
    const tok = rest.slice("resume/".length).split("/")[0];
    for (const w of list) {
      const state = await loadState(env, w.id);
      if (state.runs.some((r) => r.status === "waiting" && r.waiting && r.waiting.token === tok))
        return { ws: w.id, state };
    }
    return { ws: "main", state: await loadState(env, "main") };
  }
  const wid = rest.split("/")[0];
  for (const w of list) {
    const state = await loadState(env, w.id);
    if (state.workflows[wid])
      return { ws: w.id, state };
  }
  return { ws: "main", state: await loadState(env, "main") };
}
__name(locate, "locate");
__name2(locate, "locate");
__name22(locate, "locate");
__name222(locate, "locate");
__name2222(locate, "locate");
__name22222(locate, "locate");
__name222222(locate, "locate");
__name2222222(locate, "locate");
__name22222222(locate, "locate");
__name222222222(locate, "locate");
__name2222222222(locate, "locate");
async function accountRoute({ env, request, url, method, seg, ws, principal, workspaces, visible }) {
  const body = /* @__PURE__ */ __name2222222222(async () => {
    const t = await request.text();
    if (!t)
      return {};
    try {
      return JSON.parse(t);
    } catch {
      throw Object.assign(new Error("invalid JSON body"), { status: 400 });
    }
  }, "body");
  const { isKey, user, role, platformAdmin } = principal;
  if (seg[0] === "me" && method === "GET") {
    return jsonResponse(200, isKey ? { id: "api-key", name: "owner", role: "admin", platformAdmin: true, workspace: ws, verified: true } : { id: user.id, name: user.name, email: user.email, role, platformAdmin, workspace: ws, verified: !!user.verified });
  }
  if (seg[0] === "version" && method === "GET")
    return jsonResponse(200, { version: VERSION2, schema: 6 });
  if (seg[0] === "changelog" && method === "GET")
    return jsonResponse(200, { entries: changelog(20) });
  if (seg[0] === "feedback" && method === "POST" && !seg[1]) {
    if (!user)
      return jsonResponse(400, { error: "only signed-in users can send feedback" });
    const KINDS = ["idea", "bug", "question", "praise"];
    const b = await body(), kind = b.kind || "idea", message = String(b.message || "").trim();
    if (!KINDS.includes(kind))
      return jsonResponse(400, { error: "kind must be one of " + KINDS.join(", ") });
    if (message.length < 5 || message.length > 2e3)
      return jsonResponse(400, { error: "write 5 to 2000 characters" });
    const recent = await env.DB.prepare("SELECT COUNT(*) AS c FROM feedback WHERE user_id = ? AND created_at > datetime('now', '-1 hour')").bind(user.id).first();
    if (recent && Number(recent.c) >= 10)
      return jsonResponse(429, { error: "too much feedback in a short time: try again in an hour" });
    await env.DB.prepare("INSERT INTO feedback (workspace_id, user_id, email, kind, message, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(ws || null, user.id || null, user.email || null, kind, message, (/* @__PURE__ */ new Date()).toISOString()).run();
    await alert(env, "feedback (" + kind + ") from " + (user.email || user.id) + ": " + message.slice(0, 400));
    return jsonResponse(201, { ok: true });
  }
  if (seg[0] === "feedback") {
    if (!platformAdmin)
      return jsonResponse(403, { error: "platform admins only" });
    if (method === "GET" && !seg[1]) {
      const r = await env.DB.prepare("SELECT id, workspace_id AS workspaceId, email, kind, message, status, created_at AS createdAt FROM feedback ORDER BY id DESC LIMIT 200").all();
      return jsonResponse(200, { feedback: r.results || [] });
    }
    if (method === "POST" && seg[1]) {
      const STATUS = ["new", "seen", "done"], st = String((await body()).status || "");
      if (!STATUS.includes(st))
        return jsonResponse(400, { error: "status must be one of " + STATUS.join(", ") });
      const r = await env.DB.prepare("UPDATE feedback SET status = ? WHERE id = ?").bind(st, Number(seg[1])).run();
      return r.meta && r.meta.changes ? jsonResponse(200, { ok: true }) : jsonResponse(404, { error: "no such feedback" });
    }
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "update" && method === "GET") {
    if (!platformAdmin)
      return jsonResponse(403, { error: "platform admins only" });
    return jsonResponse(200, await checkUpdate(env, { force: url.searchParams.get("refresh") === "1" }));
  }
  if (seg[0] === "settings") {
    if (!isKey)
      return jsonResponse(403, { error: "only the owner key can change settings" });
    if (method === "GET")
      return jsonResponse(200, { ...await getSettings(env, readDoc), mailReady: mailReady(env), users: await userCount(env) });
    if (method === "PUT")
      return jsonResponse(200, await putSettings(env, readDoc, writeDoc, await body()));
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "verify" && method === "POST") {
    if (!user)
      return jsonResponse(400, { error: "only signed-in users verify an email" });
    if (seg[1] === "resend") {
      if (user.verified)
        return jsonResponse(200, { verified: true });
      return jsonResponse(200, { verified: false, mail: await sendVerification(env, user, user.ver_code) });
    }
    await verifyEmail(env, user, (await body()).code);
    return jsonResponse(200, { verified: true });
  }
  if (seg[0] === "verify-user" && method === "POST") {
    if (!isKey)
      return jsonResponse(403, { error: "only the owner key can verify a user by hand" });
    const b = await body();
    await setVerified(env, String(b.userId || ""), b.verified !== false);
    return jsonResponse(200, { ok: true });
  }
  if (seg[0] === "setup")
    return jsonResponse(403, { error: "sign-up is closed. The owner adds people from the Users tab." });
  if (seg[0] === "signup")
    return jsonResponse(403, { error: "sign-up is closed" });
  if (seg[0] === "logout" && method === "POST")
    return jsonResponse(200, { ok: true });
  if (seg[0] === "password" && method === "POST") {
    if (!user)
      return jsonResponse(400, { error: "only signed-in users have a password" });
    const b = await body();
    return jsonResponse(200, { token: await changeOwnPassword(env, user, b.current, b.password) });
  }
  if (seg[0] === "workspaces") {
    if (method === "GET" && !seg[1])
      return jsonResponse(200, { workspaces: visible, current: ws });
    if (!platformAdmin)
      return jsonResponse(403, { error: "only a platform admin can change workspaces" });
    if (method === "POST" && !seg[1])
      return jsonResponse(201, await createWorkspace(env, readDoc, writeDoc, (await body()).name));
    if (method === "DELETE" && seg[1]) {
      await deleteWorkspace(env, readDoc, writeDoc, seg[1]);
      return jsonResponse(200, { deleted: seg[1] });
    }
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "users") {
    if (role !== "admin")
      return jsonResponse(403, { error: "only admins manage users" });
    if (method === "GET" && !seg[1])
      return jsonResponse(200, { users: await usersIn(env, ws) });
    if (method === "POST" && !seg[1])
      return jsonResponse(201, await addUser(env, ws, await body()));
    if (method === "PUT" && seg[1])
      return jsonResponse(200, await updateUser(env, ws, seg[1], await body()));
    if (method === "DELETE" && seg[1])
      return jsonResponse(200, await removeUser(env, ws, seg[1]));
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "sso") {
    if (role !== "admin")
      return jsonResponse(403, { error: "only admins manage company login" });
    if (method === "GET")
      return jsonResponse(200, { sso: await view(env, ws), callbackUrl: url.origin + "/auth/org/callback" });
    const body2 = /* @__PURE__ */ __name2222222222(async () => {
      try {
        return JSON.parse(await request.text() || "{}");
      } catch {
        throw Object.assign(new Error("invalid JSON body"), { status: 400 });
      }
    }, "body2");
    if (method === "PUT")
      return jsonResponse(200, { sso: await set(env, ws, await body2()) });
    if (method === "POST" && seg[1] === "verify")
      return jsonResponse(200, { sso: await verify(env, ws, (await body2()).domain) });
    if (method === "DELETE") {
      await remove(env, ws);
      return jsonResponse(200, { ok: true });
    }
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "secrets") {
    if (role !== "admin")
      return jsonResponse(403, { error: "only admins manage secrets" });
    if (method === "GET" && !seg[1])
      return jsonResponse(200, { secrets: await secretNames(env, readDoc, ws) });
    if (method === "PUT" && seg[1]) {
      await putSecret(env, readDoc, writeDoc, ws, seg[1], (await body()).value);
      return jsonResponse(200, { saved: seg[1] });
    }
    if (method === "DELETE" && seg[1]) {
      await removeSecret(env, readDoc, writeDoc, ws, seg[1]);
      return jsonResponse(200, { deleted: seg[1] });
    }
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "session-link" && method === "POST") {
    if (!isKey)
      return jsonResponse(403, { error: "only the owner key can mint a sign-in link" });
    let b = {};
    try {
      b = await request.clone().json();
    } catch {
    }
    const { token: token2, expiresAt } = await mintToken(env, b && b.minutes ? Number(b.minutes) * 6e4 : void 0);
    return jsonResponse(201, { url: url.origin + "/c/" + token2, expiresAt });
  }
  return null;
}
__name(accountRoute, "accountRoute");
__name2(accountRoute, "accountRoute");
__name22(accountRoute, "accountRoute");
__name222(accountRoute, "accountRoute");
__name2222(accountRoute, "accountRoute");
__name22222(accountRoute, "accountRoute");
__name222222(accountRoute, "accountRoute");
__name2222222(accountRoute, "accountRoute");
__name22222222(accountRoute, "accountRoute");
__name222222222(accountRoute, "accountRoute");
__name2222222222(accountRoute, "accountRoute");
async function handleApiRoute({ request, url, path, env, engine, principal }) {
  const seg = path.split("/").filter(Boolean).slice(1);
  const method = request.method.toUpperCase();
  const readJson = /* @__PURE__ */ __name2222222222(async () => {
    const text = await request.text();
    if (!text)
      return {};
    try {
      return JSON.parse(text);
    } catch {
      throw Object.assign(new Error("invalid JSON body"), { status: 400 });
    }
  }, "readJson");
  const waitQuery = new URLSearchParams(url.searchParams);
  waitQuery.set("wait", "1");
  const r = await (0, import_api.handleApi)(engine, method, seg, waitQuery, readJson, principal.isKey ? "api-key" : principal.user.email);
  if (!r)
    return jsonResponse(404, { error: "not found" });
  return jsonResponse(r.status, r.body);
}
__name(handleApiRoute, "handleApiRoute");
__name2(handleApiRoute, "handleApiRoute");
__name22(handleApiRoute, "handleApiRoute");
__name222(handleApiRoute, "handleApiRoute");
__name2222(handleApiRoute, "handleApiRoute");
__name22222(handleApiRoute, "handleApiRoute");
__name222222(handleApiRoute, "handleApiRoute");
__name2222222(handleApiRoute, "handleApiRoute");
__name22222222(handleApiRoute, "handleApiRoute");
__name222222222(handleApiRoute, "handleApiRoute");
__name2222222222(handleApiRoute, "handleApiRoute");
var FRAME_ANCESTORS = "frame-ancestors https://orion-2t5.pages.dev https://*.orion-2t5.pages.dev";
var SECURITY_HEADERS = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "content-security-policy": FRAME_ANCESTORS, "strict-transport-security": "max-age=31536000" };
function secured(res) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS))
    if (!h.has(k))
      h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
__name(secured, "secured");
__name2(secured, "secured");
__name22(secured, "secured");
__name222(secured, "secured");
__name2222(secured, "secured");
__name22222(secured, "secured");
__name222222(secured, "secured");
__name2222222(secured, "secured");
__name22222222(secured, "secured");
__name222222222(secured, "secured");
__name2222222222(secured, "secured");
var handler = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();
    try {
      if ((method === "GET" || method === "HEAD") && (path === "/" || path === "/console" || path === "/index.html")) {
        const page = await htmlResponse(console_default);
        return method === "HEAD" ? new Response(null, { status: 200, headers: page.headers }) : page;
      }
      if (method === "GET") {
        const dl = await dlResponse(path, request, env);
        if (dl)
          return dl;
      }
      if (method === "GET") {
        const pw = await pwaResponse(path);
        if (pw)
          return pw;
      }
      if (method === "GET" && path === "/health")
        return jsonResponse(200, { ok: true, engine: "sentrix-worker", version: VERSION2, apiKeyRequired: !!env.SENTRIX_API_KEY });
      if ((method === "GET" || method === "HEAD") && path === "/version")
        return jsonResponse(200, { version: VERSION2 });
      if (path === "/logout") {
        return new Response(null, { status: 302, headers: { location: "/", "set-cookie": KEEP + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" } });
      }
      if (method === "POST" && path === "/api/redeem") {
        const b = await request.json().catch(() => ({}));
        const m = /([a-z2-9]{10})\s*$/i.exec(String(b.code || "").trim().replace(/\/+$/, ""));
        const ok = !!env.SENTRIX_API_KEY && !!m && await consumeToken(env, m[1].toLowerCase());
        if (!ok)
          return jsonResponse(401, { error: "This code is not valid, expired or already used. Ask for a fresh one." });
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json", "set-cookie": KEEP + "=" + encodeURIComponent(env.SENTRIX_API_KEY) + "; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax" } });
      }
      if ((method === "GET" || method === "POST") && (path === "/connect" || path.startsWith("/c/"))) {
        const given = url.searchParams.get("k") || "";
        const token3 = url.searchParams.get("t") || (path.startsWith("/c/") ? decodeURIComponent(path.slice(3)) : "");
        let ok = !!env.SENTRIX_API_KEY && safeEqual(given, env.SENTRIX_API_KEY);
        if (!ok && token3 && method === "GET" && !given) {
          const row = await env.DB.prepare("SELECT expires_at FROM tokens WHERE token = ?").bind(token3).first();
          if (row && Number(row.expires_at) > Date.now())
            return await htmlResponse(connectPage(true, token3));
          return await htmlResponse(connectPage(false, "", row ? "This link has expired. Ask for a fresh link." : "This link was already used or is not valid. Ask for a fresh link."), 401);
        }
        if (!ok && token3)
          ok = await consumeToken(env, token3);
        if (!ok)
          return await htmlResponse(connectPage(false), 401);
        return new Response(null, { status: 302, headers: { location: "/", "set-cookie": KEEP + "=" + encodeURIComponent(env.SENTRIX_API_KEY) + "; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax" } });
      }
      if (!env.SENTRIX_API_KEY)
        return jsonResponse(503, { error: "no API key on this engine: run wrangler secret put SENTRIX_API_KEY" });
      const token2 = keyOf(request);
      const isKey = safeEqual(token2, env.SENTRIX_API_KEY);
      const isApi = path.startsWith("/api/");
      if (method === "GET" && /^\/auth\/[a-z]+(\/callback)?$/.test(path)) {
        const id = path.split("/")[2], back = /* @__PURE__ */ __name2222222222((frag) => new Response(null, { status: 302, headers: { location: "/#" + frag, "set-cookie": "sx_oauth=; Path=/auth; Max-Age=0; HttpOnly; Secure", "cache-control": "no-store" } }), "back");
        try {
          if (id === "org") {
            if (!path.endsWith("/callback")) {
              const email = url.searchParams.get("email") || "", c = await byEmail2(env, email);
              if (!c)
                throw Object.assign(new Error("there is no company login for this email domain"), { status: 404 });
              const r3 = await start(env, "org", url.origin, c);
              return new Response(null, { status: 302, headers: { location: r3.location + "&login_hint=" + encodeURIComponent(email), "set-cookie": r3.cookie, "cache-control": "no-store" } });
            }
            const idn2 = await finish(env, "org", url.searchParams, request.headers.get("cookie"), url.origin, (w) => config(env, w));
            const r2 = await loginOrg(env, idn2, await config(env, idn2.wid));
            return back("sso=" + encodeURIComponent(r2.token));
          }
          if (!path.endsWith("/callback")) {
            const r2 = await start(env, id, url.origin);
            return new Response(null, { status: 302, headers: { location: r2.location, "set-cookie": r2.cookie, "cache-control": "no-store" } });
          }
          const idn = await finish(env, id, url.searchParams, request.headers.get("cookie"), url.origin);
          const r = await loginExternal(env, readDoc, writeDoc, idn);
          return back("sso=" + encodeURIComponent(r.token));
        } catch (e) {
          return back("sso-error=" + encodeURIComponent(e.message || "login failed"));
        }
      }
      if (isApi && method === "POST" && path === "/api/login") {
        const body = await request.json().catch(() => ({}));
        return jsonResponse(200, await login(env, body.email, body.password));
      }
      if (isApi && method === "POST" && path === "/api/signup") {
        const body = await request.json().catch(() => ({}));
        const r = await signup(env, readDoc, writeDoc, body, request.headers.get("cf-connecting-ip"));
        const mail = await sendVerification(env, r.user, r.user.ver_code).catch(() => ({ sent: false, reason: "mail failed" }));
        return jsonResponse(201, { token: r.token, expiresAt: r.expiresAt, user: { id: r.user.id, name: r.user.name, email: r.user.email, verified: false }, workspace: r.workspace.id, mail });
      }
      let user = null;
      if (isApi && !isKey && token2.includes("."))
        user = await verifyToken(env, token2);
      if (isApi) {
        if (path === "/api/auth-status")
          return jsonResponse(200, { usersEnabled: await userCount(env) > 0 || (await getSettings(env, readDoc)).signupOpen, apiKeyRequired: true, authed: isKey || !!user, signupEnabled: (await getSettings(env, readDoc)).signupOpen, providers: listProviders(env), orgSso: await any(env), secretsApi: true, workspaces: true });
        if (!isKey && !user)
          return jsonResponse(401, { error: "missing or wrong API key or session: open your sign-in link, or log in" });
      }
      if (!isApi && !path.startsWith("/hooks/"))
        return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
      if (path.startsWith("/hooks/")) {
        const hit = await locate(env, path);
        const ws2 = hit.ws;
        const state2 = hit.state;
        const engine2 = await engineFor(env, state2, ws2);
        try {
          return await handleHook({ request, url, path, engine: engine2 });
        } finally {
          await persistState(env, state2, ws2);
        }
      }
      const workspaces = await listWorkspaces(env, readDoc);
      const mine = user ? await membershipsOf(env, user.id) : [];
      const platformAdmin = isKey || mine.some((m) => m.ws_id === "main" && m.role === "admin");
      const roleIn = /* @__PURE__ */ __name2222222222((id) => platformAdmin ? "admin" : (mine.find((m) => m.ws_id === id) || {}).role || null, "roleIn");
      const visible = workspaces.filter((w) => roleIn(w.id)).map((w) => ({ ...w, role: roleIn(w.id) }));
      const asked = request.headers.get("x-workspace") || url.searchParams.get("workspace") || "";
      const ws = asked || (roleIn("main") ? "main" : visible[0] && visible[0].id || "main");
      if (!workspaces.some((w) => w.id === ws) || !roleIn(ws))
        return jsonResponse(403, { error: "no access to this workspace" });
      const role = roleIn(ws);
      const principal = { isKey, user, role, platformAdmin };
      const seg = path.split("/").filter(Boolean).slice(1);
      const early = await accountRoute({ env, request, url, method, seg, ws, principal, workspaces, visible });
      if (early)
        return early;
      if (!allowed(role, method, seg))
        return jsonResponse(403, { error: "your role (" + role + ") cannot do this" });
      const state = await loadState(env, ws);
      const wsEntry = workspaces.find((x) => x.id === ws);
      if (wsEntry && wsEntry.public && !platformAdmin) {
        const flows = Object.values(state.workflows);
        if (method === "POST" && seg[0] === "workflows" && (!seg[1] || seg[1] === "import") && flows.length >= LIMITS.workflows)
          return jsonResponse(403, { error: "free accounts can have up to " + LIMITS.workflows + " workflows" });
        if (method === "POST" && seg[0] === "workflows" && seg[2] === "activate" && flows.filter((x) => x.active).length >= LIMITS.active)
          return jsonResponse(403, { error: "free accounts can have up to " + LIMITS.active + " active workflows" });
      }
      const engine = await engineFor(env, state, ws, workspaces);
      try {
        return await handleApiRoute({ request, url, path, env, engine, principal });
      } finally {
        await persistState(env, state, ws);
      }
    } catch (e) {
      const status = e && e.status ? e.status : 500;
      return jsonResponse(status, { error: e && e.message || String(e), ...e && e.details ? { details: e.details } : {} });
    }
  },
  async scheduled(event, env, ctx) {
    if (!env.SENTRIX_API_KEY)
      return;
    const at = new Date(event && event.scheduledTime || Date.now());
    const list = await listWorkspaces(env, readDoc);
    for (const w of list) {
      const state = await loadState(env, w.id);
      if (!Object.values(state.workflows).some((x) => x.active))
        continue;
      const engine = await engineFor(env, state, w.id, list);
      new import_scheduler.Scheduler(engine).tick(at);
      if (engine.pending && engine.pending.size) {
        let timer = null;
        const cap = new Promise((r) => {
          timer = setTimeout(r, 2e4);
        });
        await Promise.race([Promise.all([...engine.pending]), cap]);
        if (timer)
          clearTimeout(timer);
      }
      await persistState(env, state, w.id);
    }
  }
};
var entry_default = {
  async fetch(request, env, ctx) {
    return secured(await handler.fetch(request, env, ctx));
  },
  scheduled: /* @__PURE__ */ __name222222222((event, env, ctx) => handler.scheduled(event, env, ctx), "scheduled")
};
export {
  entry_default as default
};
//# sourceMappingURL=patched.js.map
