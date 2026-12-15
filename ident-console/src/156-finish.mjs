async function finish(env, id, query, cookieHeader, base, orgLookup = null) {
  const m = new RegExp("(?:^|; )" + COOKIE + "=([^;]+)").exec(cookieHeader || "");
  const [body, sig] = m ? m[1].split(".") : [];
  if (!body || !sig || sig !== await mac(env, "oauth:" + body))
    throw fail(400, "this login attempt is invalid or expired, please try again");
  const p = JSON.parse(new TextDecoder().decode(fromB64u(body)));
  const isOrg = String(p.id).startsWith("org:");
  if ((isOrg ? "org" : p.id) !== id || p.state !== query.get("state") || !(p.exp > Date.now()))
    throw fail(400, "this login attempt is invalid or expired, please try again");
  const c = isOrg ? orgLookup && await orgLookup(p.id.slice(4)) : providers(env)[id];
  if (!c)
    throw fail(404, "unknown provider");
  if (query.get("error"))
    throw fail(400, "login was cancelled: " + query.get("error"));
  const code = query.get("code");
  if (!code)
    throw fail(400, "the provider did not return a code");
  const redirect_uri = base + "/auth/" + id + "/callback";
  if (c.kind === "github") {
    const t2 = await postForm("https://github.com/login/oauth/access_token", { client_id: c.id, client_secret: c.secret, code, redirect_uri });
    const h = { authorization: "Bearer " + t2.access_token, accept: "application/vnd.github+json" };
    const [user, emails] = await Promise.all([getJson("https://api.github.com/user", h), getJson("https://api.github.com/user/emails", h)]);
    const e = (emails || []).find((x) => x.primary && x.verified) || (emails || []).find((x) => x.verified);
    if (!e)
      throw fail(403, "your GitHub account has no verified email");
    return { email: e.email, verified: true, name: user.name || user.login, app: p.app ? 1 : 0 };
  }
  const d = await discover(c);
  const t = await postForm(d.token_endpoint, { grant_type: "authorization_code", code, redirect_uri, client_id: c.id, client_secret: c.secret, code_verifier: p.verifier });
  let cl;
  try {
    cl = JSON.parse(new TextDecoder().decode(fromB64u(String(t.id_token).split(".")[1])));
  } catch {
    throw fail(502, "the provider returned no valid ID token");
  }
  const aud = [].concat(cl.aud || []);
  if (trim(cl.iss || "") !== trim(c.issuer) || !aud.includes(c.id) || !(cl.exp * 1e3 > Date.now()) || cl.nonce !== p.nonce)
    throw fail(403, "the ID token failed validation");
  return { email: cl.email, verified: cl.email_verified === true || cl.email_verified === "true", name: cl.name, wid: isOrg ? p.id.slice(4) : void 0, app: p.app ? 1 : 0 };
}
__name(finish, "finish");
__name2(finish, "finish");
__name22(finish, "finish");
__name222(finish, "finish");
__name2222(finish, "finish");
__name22222(finish, "finish");
__name222222(finish, "finish");
__name2222222(finish, "finish");
__name22222222(finish, "finish");
__name222222222(finish, "finish");
__name2222222222(finish, "finish");
__name22222222222(finish, "finish");