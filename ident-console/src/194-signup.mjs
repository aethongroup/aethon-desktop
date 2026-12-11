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
__name22222222222(signup, "signup");