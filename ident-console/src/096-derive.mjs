async function derive(env, purpose) {
  const k = secretKey(env);
  if (!k)
    throw err(503, "accounts are not set up on this engine (no SENTRIX_ENC_KEY secret)");
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("sentrix:" + purpose + ":" + k)));
}
__name(derive, "derive");
__name2(derive, "derive");
__name22(derive, "derive");
__name222(derive, "derive");
__name2222(derive, "derive");
__name22222(derive, "derive");
__name222222(derive, "derive");
__name2222222(derive, "derive");
__name22222222(derive, "derive");
__name222222222(derive, "derive");
__name2222222222(derive, "derive");
__name22222222222(derive, "derive");