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
__name22222222222(usersIn, "usersIn");