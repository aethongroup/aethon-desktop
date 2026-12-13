async function putSecret(env, readDoc2, writeDoc2, ws, name, plain) {
  if (!/^[A-Z][A-Z0-9_]{0,63}$/.test(name))
    throw err(400, "secret names are UPPER_CASE letters, digits and underscores");
  if (typeof plain !== "string" || !plain || plain.length > 8e3)
    throw err(400, "the secret value is required (max 8000 characters)");
  const key = await aesKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain)));
  const dkey = ws === "main" ? "secrets" : "ws:" + ws + ":secrets";
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, dkey);
    if (await writeDoc2(env, dkey, { ...cur.value || {}, [name]: { iv: b64u(iv), ct: b64u(ct) } }, cur.rev))
      return;
  }
  throw err(409, "try again");
}
__name(putSecret, "putSecret");
__name2(putSecret, "putSecret");
__name22(putSecret, "putSecret");
__name222(putSecret, "putSecret");
__name2222(putSecret, "putSecret");
__name22222(putSecret, "putSecret");
__name222222(putSecret, "putSecret");
__name2222222(putSecret, "putSecret");
__name22222222(putSecret, "putSecret");
__name222222222(putSecret, "putSecret");
__name2222222222(putSecret, "putSecret");
__name22222222222(putSecret, "putSecret");