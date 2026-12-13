async function byEmail2(env, email) {
  const d = String(email || "").toLowerCase().split("@")[1];
  if (!d)
    return null;
  const r = await env.DB.prepare("SELECT ws_id FROM sso_domains WHERE domain = ? AND verified_at IS NOT NULL").bind(d).first();
  return r ? config(env, r.ws_id) : null;
}
__name(byEmail2, "byEmail2");
__name2(byEmail2, "byEmail2");
__name22(byEmail2, "byEmail2");
__name222(byEmail2, "byEmail2");
__name2222(byEmail2, "byEmail2");
__name22222(byEmail2, "byEmail2");
__name222222(byEmail2, "byEmail2");
__name2222222(byEmail2, "byEmail2");
__name22222222(byEmail2, "byEmail2");
__name222222222(byEmail2, "byEmail2");
__name2222222222(byEmail2, "byEmail2");
__name22222222222(byEmail2, "byEmail2");