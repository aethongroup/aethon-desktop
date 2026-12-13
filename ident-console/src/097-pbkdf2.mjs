async function pbkdf2(password, saltHex) {
  const key = await crypto.subtle.importKey("raw", enc.encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(saltHex), iterations: 1e5 }, key, 256)));
}
__name(pbkdf2, "pbkdf2");
__name2(pbkdf2, "pbkdf2");
__name22(pbkdf2, "pbkdf2");
__name222(pbkdf2, "pbkdf2");
__name2222(pbkdf2, "pbkdf2");
__name22222(pbkdf2, "pbkdf2");
__name222222(pbkdf2, "pbkdf2");
__name2222222(pbkdf2, "pbkdf2");
__name22222222(pbkdf2, "pbkdf2");
__name222222222(pbkdf2, "pbkdf2");
__name2222222222(pbkdf2, "pbkdf2");
__name22222222222(pbkdf2, "pbkdf2");