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
__name22222222222(updateUser, "updateUser");