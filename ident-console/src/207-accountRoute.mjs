async function accountRoute({ env, request, url, method, seg, ws, principal, workspaces, visible }) {
  const body = /* @__PURE__ */ __name22222222222(async () => {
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
  if (seg[0] === "me" && method === "PUT") {
    if (!user)
      return jsonResponse(400, { error: "only signed-in users can change their name" });
    const b = await body(), name = String(b.name || "").trim();
    if (name.length < 1 || name.length > 80)
      return jsonResponse(400, { error: "write 1 to 80 characters" });
    await env.DB.prepare("UPDATE users SET name = ? WHERE id = ?").bind(name, user.id).run();
    return jsonResponse(200, { id: user.id, name });
  }
  /* A PERSON CAN LEAVE. The privacy page promises it ("You can delete your whole account from Settings"), the
     Settings tab offers it (063-console_default.mjs: "Delete my account", which asks for the password and calls
     DELETE /api/me), and until 2026-12-29 there was no route behind either: this file answered /api/me with GET
     and PUT only, so the button got "method not allowed" and the only exit the policy offered was an email to a
     Gmail address. A product that advertises a deletion in two places and cannot perform it is a product nobody
     should trust with anything.
     The rules, in the order a person meets them:
       - only the member themselves, and only with the password (or the email, for a company-login account that
         has no password of its own) typed at the moment of deletion;
       - refused while they are the only active admin of a workspace, with the sentence the button already
         carries, because deleting them would leave that workspace with nobody who can administer it;
       - every membership row goes, the workspace goes if they were its last member, and then the user row. */
  if (seg[0] === "me" && method === "DELETE") {
    if (!user)
      return jsonResponse(400, { error: "only signed-in users can delete their account" });
    const b = await body();
    const given = String(b.password || b.confirm || "");
    if (!given)
      return jsonResponse(400, { error: "type your password (or your email if you use company login) to confirm" });
    const ok = user.hash ? same(await pbkdf2(given, user.salt), user.hash) : given.trim().toLowerCase() === String(user.email || "").toLowerCase();
    if (!ok)
      return jsonResponse(403, { error: "that is not your password, so nothing was deleted" });
    const ms = await membershipsOf(env, user.id);
    const lastAdmin = [];
    for (const m of ms) {
      if (m.role !== "admin") continue;
      const admins = (await usersIn(env, m.ws_id)).filter((x) => x.role === "admin" && !x.disabled);
      if (admins.length <= 1) lastAdmin.push(m.ws_id);
    }
    if (lastAdmin.length)
      return jsonResponse(409, { error: "you are the only owner of a workspace: delete it or hand it over first" });
    const removed = [];
    for (const m of ms) {
      await env.DB.prepare("DELETE FROM members WHERE user_id = ? AND ws_id = ?").bind(user.id, m.ws_id).run();
      const left = await env.DB.prepare("SELECT COUNT(*) AS c FROM members WHERE ws_id = ?").bind(m.ws_id).first();
      if (!left || Number(left.c) === 0) {
        await deleteWorkspace(env, readDoc, writeDoc, m.ws_id);
        removed.push(m.ws_id);
      }
    }
    await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id).run();
    return jsonResponse(200, { deleted: user.id, workspaces: removed });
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
    const body2 = /* @__PURE__ */ __name22222222222(async () => {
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
__name22222222222(accountRoute, "accountRoute");