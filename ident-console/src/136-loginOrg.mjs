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
__name22222222222(loginOrg, "loginOrg");