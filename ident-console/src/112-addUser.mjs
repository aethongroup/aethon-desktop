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
__name22222222222(addUser, "addUser");