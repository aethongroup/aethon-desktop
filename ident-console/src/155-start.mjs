async function start(env, id, base, org = null, app = false) {
  const c = org || providers(env)[id];
  if (!c)
    throw fail(404, "unknown provider");
  const cid = org ? "org:" + org.wid : id, path = org ? "org" : id;
  const state = rnd(16), nonce = rnd(16), verifier = rnd(32);
  const redirect_uri = base + "/auth/" + path + "/callback";
  let u;
  if (c.kind === "github") {
    u = new URL("https://github.com/login/oauth/authorize");
    u.search = new URLSearchParams({ client_id: c.id, redirect_uri, scope: "read:user user:email", state }).toString();
  } else {
    u = new URL((await discover(c)).authorization_endpoint);
    u.search = new URLSearchParams({ response_type: "code", client_id: c.id, redirect_uri, scope: "openid email profile", state, nonce, code_challenge: await sha256b64u(verifier), code_challenge_method: "S256" }).toString();
  }
  const body = b64u2(enc2.encode(JSON.stringify({ id: cid, state, nonce, verifier, exp: Date.now() + 6e5, app: app ? 1 : 0 })));
  const cookie = COOKIE + "=" + body + "." + await mac(env, "oauth:" + body) + "; Path=/auth; Max-Age=600; HttpOnly; Secure; SameSite=Lax";
  return { location: u.toString(), cookie };
}
__name(start, "start");
__name2(start, "start");
__name22(start, "start");
__name222(start, "start");
__name2222(start, "start");
__name22222(start, "start");
__name222222(start, "start");
__name2222222(start, "start");
__name22222222(start, "start");
__name222222222(start, "start");
__name2222222222(start, "start");
__name22222222222(start, "start");