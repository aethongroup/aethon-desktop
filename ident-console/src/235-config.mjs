async function config(env, ws) {
  const c = await env.DB.prepare("SELECT issuer, client_id AS id, secret, role FROM sso_configs WHERE ws_id = ?").bind(ws).first();
  if (!c)
    return null;
  const doms = ((await env.DB.prepare("SELECT domain FROM sso_domains WHERE ws_id = ? AND verified_at IS NOT NULL").bind(ws).all()).results || []).map((x) => x.domain);
  return { wid: ws, issuer: c.issuer, id: c.id, secret: await decText(env, c.secret), role: c.role, label: "Company login", domains: doms };
}
__name(config, "config");
__name2(config, "config");
__name22(config, "config");
__name222(config, "config");
__name2222(config, "config");
__name22222(config, "config");
__name222222(config, "config");
__name2222222(config, "config");
__name22222222(config, "config");
__name222222222(config, "config");
__name2222222222(config, "config");
__name22222222222(config, "config");