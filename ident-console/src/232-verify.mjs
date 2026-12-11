async function verify(env, ws, domain, lookup = txtRecords) {
  domain = String(domain || "").toLowerCase();
  const row = await env.DB.prepare("SELECT token, verified_at AS v FROM sso_domains WHERE ws_id = ? AND domain = ?").bind(ws, domain).first();
  if (!row)
    throw fail2(404, "this domain is not on the list");
  if (row.v)
    return view(env, ws);
  let txt = [];
  try {
    txt = await lookup("_sentrix-verify." + domain);
  } catch {
  }
  if (!txt.includes("sentrix-verify=" + row.token))
    throw fail2(400, "TXT record not found. Add a TXT record named _sentrix-verify." + domain + " with the value sentrix-verify=" + row.token + ", wait for DNS, then try again.");
  try {
    await env.DB.prepare("UPDATE sso_domains SET verified_at = ? WHERE ws_id = ? AND domain = ?").bind((/* @__PURE__ */ new Date()).toISOString(), ws, domain).run();
  } catch {
    throw fail2(409, "another workspace already verified this domain");
  }
  return view(env, ws);
}
__name(verify, "verify");
__name2(verify, "verify");
__name22(verify, "verify");
__name222(verify, "verify");
__name2222(verify, "verify");
__name22222(verify, "verify");
__name222222(verify, "verify");
__name2222222(verify, "verify");
__name22222222(verify, "verify");
__name222222222(verify, "verify");
__name2222222222(verify, "verify");
__name22222222222(verify, "verify");