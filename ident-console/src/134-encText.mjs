async function encText(env, plain) {
  const key = await aesKey(env), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain)));
  return b64u(iv) + "." + b64u(ct);
}
__name(encText, "encText");
__name2(encText, "encText");
__name22(encText, "encText");
__name222(encText, "encText");
__name2222(encText, "encText");
__name22222(encText, "encText");
__name222222(encText, "encText");
__name2222222(encText, "encText");
__name22222222(encText, "encText");
__name222222222(encText, "encText");
__name2222222222(encText, "encText");
__name22222222222(encText, "encText");