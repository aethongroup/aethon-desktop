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
__name22222222222(removeUser, "removeUser");