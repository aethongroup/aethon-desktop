async function loadSecrets(env, readDoc2, ws) {
  const { value } = await readDoc2(env, ws === "main" ? "secrets" : "ws:" + ws + ":secrets");
  const out = {};
  if (!value || !secretKey(env))
    return out;
  const key = await aesKey(env);
  for (const [name, v] of Object.entries(value)) {
    try {
      out[name] = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(v.iv) }, key, unb64u(v.ct)));
    } catch {
    }
  }
  return out;
}
__name(loadSecrets, "loadSecrets");
__name2(loadSecrets, "loadSecrets");
__name22(loadSecrets, "loadSecrets");
__name222(loadSecrets, "loadSecrets");
__name2222(loadSecrets, "loadSecrets");
__name22222(loadSecrets, "loadSecrets");
__name222222(loadSecrets, "loadSecrets");
__name2222222(loadSecrets, "loadSecrets");
__name22222222(loadSecrets, "loadSecrets");
__name222222222(loadSecrets, "loadSecrets");
__name2222222222(loadSecrets, "loadSecrets");
__name22222222222(loadSecrets, "loadSecrets");