async function login(env, email, password) {
  if (!String(email || "").trim())
    throw err(400, "email is required");
  if (!String(password || ""))
    throw err(400, "password is required");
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
__name22222222222(login, "login");