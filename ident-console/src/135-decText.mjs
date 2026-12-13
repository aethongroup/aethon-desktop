async function decText(env, packed) {
  const [iv, ct] = String(packed).split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv) }, await aesKey(env), unb64u(ct)));
}
__name(decText, "decText");
__name2(decText, "decText");
__name22(decText, "decText");
__name222(decText, "decText");
__name2222(decText, "decText");
__name22222(decText, "decText");
__name222222(decText, "decText");
__name2222222(decText, "decText");
__name22222222(decText, "decText");
__name222222222(decText, "decText");
__name2222222222(decText, "decText");
__name22222222222(decText, "decText");