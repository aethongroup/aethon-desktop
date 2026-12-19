var handler = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();
    try {
      /* The payload the SENTRIX APK packages, served here so the gate compares the phone against the thing
       * the site actually offers. /payload/version.json and /payload/build.json describe this page, not the
       * console: two documents, two surfaces, and the path says which is which. */
      if ((method === "GET" || method === "HEAD") && (path === "/payload" || path.startsWith("/payload/"))) {
        return await payloadResponse(path.replace(/^\/payload\/?/, ""), method);
      }
      /* The payload document, on the same host as the page it describes. The fleet gate pairs a download
       * against the site's own account of itself; a 404 here is why the pairing had nothing to read. */
      if ((method === "GET" || method === "HEAD") && (path === "/version.json" || path === "/build.json")) {
        const doc = await buildDocument(console_default);
        return new Response(method === "HEAD" ? null : doc, {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
            "referrer-policy": "no-referrer",
            "access-control-allow-origin": "*"
          }
        });
      }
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
      /* The same answer at the path a monitor is pointed at. /api/health used to fall through to the key
         gate and answer 401, so a monitor could not tell "down" from "not allowed". Nothing private is
         added here: exactly the three fields /health already publishes. */
      if (method === "GET" && path === "/api/health")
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
        const id = path.split("/")[2], back = /* @__PURE__ */ __name22222222222((frag) => new Response(null, { status: 302, headers: { location: "/#" + frag, "set-cookie": "sx_oauth=; Path=/auth; Max-Age=0; HttpOnly; Secure", "cache-control": "no-store" } }), "back");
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
          /* ?app=1 means the Android app started this, so the answer has to go back to the app and not to
             a browser tab. The flag rides in the sealed state, so a callback cannot claim it: only start()
             writes that state and it is signed. */
          const wantsApp = url.searchParams.get("app") === "1";
          if (!path.endsWith("/callback")) {
            const r2 = await start(env, id, url.origin, null, wantsApp);
            return new Response(null, { status: 302, headers: { location: r2.location, "set-cookie": r2.cookie, "cache-control": "no-store" } });
          }
          const idn = await finish(env, id, url.searchParams, request.headers.get("cookie"), url.origin);
          const r = await loginExternal(env, readDoc, writeDoc, idn);
          if (idn.app) return new Response(null, { status: 302, headers: { location: "aethon-ident://auth?token=" + encodeURIComponent(r.token), "cache-control": "no-store" } });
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
      const roleIn = /* @__PURE__ */ __name22222222222((id) => platformAdmin ? "admin" : (mine.find((m) => m.ws_id === id) || {}).role || null, "roleIn");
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