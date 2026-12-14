async function userCount(env) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();
  return Number(r && r.n) || 0;
}
__name(userCount, "userCount");
__name2(userCount, "userCount");
__name22(userCount, "userCount");
__name222(userCount, "userCount");
__name2222(userCount, "userCount");
__name22222(userCount, "userCount");
__name222222(userCount, "userCount");
__name2222222(userCount, "userCount");
__name22222222(userCount, "userCount");
__name222222222(userCount, "userCount");
__name2222222222(userCount, "userCount");
__name22222222222(userCount, "userCount");