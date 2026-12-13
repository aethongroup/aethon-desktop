async function view(env, ws) {
  const c = await env.DB.prepare("SELECT issuer, client_id AS clientId, role FROM sso_configs WHERE ws_id = ?").bind(ws).first();
  if (!c)
    return null;
  const rows = (await env.DB.prepare("SELECT domain, token, verified_at AS v FROM sso_domains WHERE ws_id = ? ORDER BY domain").bind(ws).all()).results || [];
  return { ...c, hasSecret: true, domains: rows.map((d) => ({ domain: d.domain, verified: !!d.v, txtName: "_sentrix-verify." + d.domain, txtValue: "sentrix-verify=" + d.token })) };
}
__name(view, "view");
__name2(view, "view");
__name22(view, "view");
__name222(view, "view");
__name2222(view, "view");
__name22222(view, "view");
__name222222(view, "view");
__name2222222(view, "view");
__name22222222(view, "view");
__name222222222(view, "view");
__name2222222222(view, "view");
__name22222222222(view, "view");