async function aesKey(env) {
  return crypto.subtle.importKey("raw", await derive(env, "secrets"), "AES-GCM", false, ["encrypt", "decrypt"]);
}
__name(aesKey, "aesKey");
__name2(aesKey, "aesKey");
__name22(aesKey, "aesKey");
__name222(aesKey, "aesKey");
__name2222(aesKey, "aesKey");
__name22222(aesKey, "aesKey");
__name222222(aesKey, "aesKey");
__name2222222(aesKey, "aesKey");
__name22222222(aesKey, "aesKey");
__name222222222(aesKey, "aesKey");
__name2222222222(aesKey, "aesKey");
__name22222222222(aesKey, "aesKey");