async function set(env, ws, b) {
  let issuer;
  try {
    issuer = new URL(String(b.issuer));
  } catch {
    throw fail2(400, "issuer must be a URL like https://login.example.com");
  }
  if (issuer.protocol !== "https:")
    throw fail2(400, "issuer must start with https://");
  const clientId = String(b.clientId || "").trim();
  if (!clientId || clientId.length > 300)
    throw fail2(400, "clientId is required");
  const role = b.role || "editor";
  if (!ROLES2.includes(role))
    throw fail2(400, "role must be one of " + ROLES2.join(", "));
  const old = await env.DB.prepare("SELECT secret FROM sso_configs WHERE ws_id = ?").bind(ws).first();
  const secret = b.clientSecret ? await encText(env, String(b.clientSecret)) : old && old.secret;
  if (!secret)
    throw fail2(400, "clientSecret is required");
  const domains = [...new Set((Array.isArray(b.domains) ? b.domains : String(b.domains || "").split(",")).map((d) => String(d).trim().toLowerCase()).filter(Boolean))];
  if (!domains.length || domains.length > 5 || domains.some((d) => !DOMAIN.test(d)))
    throw fail2(400, "give 1 to 5 valid domains, like acme.com");
  const issuerStr = String(b.issuer).replace(/\/+$/, "");
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sso_configs (ws_id, issuer, client_id, secret, role) VALUES (?, ?, ?, ?, ?) ON CONFLICT(ws_id) DO UPDATE SET issuer = excluded.issuer, client_id = excluded.client_id, secret = excluded.secret, role = excluded.role").bind(ws, issuerStr, clientId, secret, role),
    env.DB.prepare("DELETE FROM sso_domains WHERE ws_id = ? AND domain NOT IN (" + domains.map(() => "?").join(",") + ")").bind(ws, ...domains),
    ...domains.map((d) => env.DB.prepare("INSERT OR IGNORE INTO sso_domains (ws_id, domain, token) VALUES (?, ?, ?)").bind(ws, d, token()))
  ]);
  return view(env, ws);
}
__name(set, "set");
__name2(set, "set");
__name22(set, "set");
__name222(set, "set");
__name2222(set, "set");
__name22222(set, "set");
__name222222(set, "set");
__name2222222(set, "set");
__name22222222(set, "set");
__name222222222(set, "set");
__name2222222222(set, "set");
__name22222222222(set, "set");