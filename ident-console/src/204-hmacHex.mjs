async function hmacHex(secret, text) {
  const enc3 = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc3.encode(String(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc3.encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(hmacHex, "hmacHex");
__name2(hmacHex, "hmacHex");
__name22(hmacHex, "hmacHex");
__name222(hmacHex, "hmacHex");
__name2222(hmacHex, "hmacHex");
__name22222(hmacHex, "hmacHex");
__name222222(hmacHex, "hmacHex");
__name2222222(hmacHex, "hmacHex");
__name22222222(hmacHex, "hmacHex");
__name222222222(hmacHex, "hmacHex");
__name2222222222(hmacHex, "hmacHex");
__name22222222222(hmacHex, "hmacHex");