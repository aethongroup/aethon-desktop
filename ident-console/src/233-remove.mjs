async function remove(env, ws) {
  await env.DB.batch([env.DB.prepare("DELETE FROM sso_configs WHERE ws_id = ?").bind(ws), env.DB.prepare("DELETE FROM sso_domains WHERE ws_id = ?").bind(ws)]);
}
__name(remove, "remove");
__name2(remove, "remove");
__name22(remove, "remove");
__name222(remove, "remove");
__name2222(remove, "remove");
__name22222(remove, "remove");
__name222222(remove, "remove");
__name2222222(remove, "remove");
__name22222222(remove, "remove");
__name222222222(remove, "remove");
__name2222222222(remove, "remove");
__name22222222222(remove, "remove");