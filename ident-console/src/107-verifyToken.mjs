async function verifyToken(env, token2) {
  const [p, sig] = String(token2 || "").split(".");
  if (!p || !sig || !secretKey(env))
    return null;
  if (!same(sig, await hmac(env, p)))
    return null;
  let d;
  try {
    d = JSON.parse(new TextDecoder().decode(unb64u(p)));
  } catch {
    return null;
  }
  if (!d || d.exp < Date.now())
    return null;
  const u = await byId(env, d.u);
  return u && !u.disabled && u.tv === d.tv ? u : null;
}
__name(verifyToken, "verifyToken");
__name2(verifyToken, "verifyToken");
__name22(verifyToken, "verifyToken");
__name222(verifyToken, "verifyToken");
__name2222(verifyToken, "verifyToken");
__name22222(verifyToken, "verifyToken");
__name222222(verifyToken, "verifyToken");
__name2222222(verifyToken, "verifyToken");
__name22222222(verifyToken, "verifyToken");
__name222222222(verifyToken, "verifyToken");
__name2222222222(verifyToken, "verifyToken");
__name22222222222(verifyToken, "verifyToken");