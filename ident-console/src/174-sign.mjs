async function sign(env, u) {
  const p = b64u(enc.encode(JSON.stringify({ u: u.id, tv: u.tv, exp: Date.now() + TTL })));
  return p + "." + await hmac(env, p);
}
__name(sign, "sign");
__name2(sign, "sign");
__name22(sign, "sign");
__name222(sign, "sign");
__name2222(sign, "sign");
__name22222(sign, "sign");
__name222222(sign, "sign");
__name2222222(sign, "sign");
__name22222222(sign, "sign");
__name222222222(sign, "sign");
__name2222222222(sign, "sign");
__name22222222222(sign, "sign");