async function mintToken(env, ttlMs) {
  const al = "abcdefghjkmnpqrstuvwxyz23456789";
  const rb = crypto.getRandomValues(new Uint8Array(10));
  let token2 = "";
  for (const b of rb)
    token2 += al[b % al.length];
  const expiresAt = Date.now() + (Number(ttlMs) > 0 ? Number(ttlMs) : 24 * 60 * 60 * 1e3);
  await env.DB.prepare("INSERT INTO tokens (token, expires_at) VALUES (?, ?)").bind(token2, expiresAt).run();
  return { token: token2, expiresAt };
}
__name(mintToken, "mintToken");
__name2(mintToken, "mintToken");
__name22(mintToken, "mintToken");
__name222(mintToken, "mintToken");
__name2222(mintToken, "mintToken");
__name22222(mintToken, "mintToken");
__name222222(mintToken, "mintToken");
__name2222222(mintToken, "mintToken");
__name22222222(mintToken, "mintToken");
__name222222222(mintToken, "mintToken");
__name2222222222(mintToken, "mintToken");
__name22222222222(mintToken, "mintToken");