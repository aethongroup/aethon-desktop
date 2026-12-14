async function hmac(env, text) {
  const key = await crypto.subtle.importKey("raw", await derive(env, "session"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text))));
}
__name(hmac, "hmac");
__name2(hmac, "hmac");
__name22(hmac, "hmac");
__name222(hmac, "hmac");
__name2222(hmac, "hmac");
__name22222(hmac, "hmac");
__name222222(hmac, "hmac");
__name2222222(hmac, "hmac");
__name22222222(hmac, "hmac");
__name222222222(hmac, "hmac");
__name2222222222(hmac, "hmac");
__name22222222222(hmac, "hmac");