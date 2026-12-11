async function consumeToken(env, token2) {
  if (!token2)
    return false;
  const row = await env.DB.prepare("SELECT expires_at FROM tokens WHERE token = ?").bind(token2).first();
  if (!row)
    return false;
  await env.DB.prepare("DELETE FROM tokens WHERE token = ?").bind(token2).run();
  return Number(row.expires_at) > Date.now();
}
__name(consumeToken, "consumeToken");
__name2(consumeToken, "consumeToken");
__name22(consumeToken, "consumeToken");
__name222(consumeToken, "consumeToken");
__name2222(consumeToken, "consumeToken");
__name22222(consumeToken, "consumeToken");
__name222222(consumeToken, "consumeToken");
__name2222222(consumeToken, "consumeToken");
__name22222222(consumeToken, "consumeToken");
__name222222222(consumeToken, "consumeToken");
__name2222222222(consumeToken, "consumeToken");
__name22222222222(consumeToken, "consumeToken");