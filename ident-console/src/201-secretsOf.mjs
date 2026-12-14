function secretsOf(env, ws, stored) {
  const s = {};
  if (ws === "main") {
    for (const [k, v] of Object.entries(env))
      if (k.startsWith("SENTRIX_SECRET_") && typeof v === "string")
        s[k.slice("SENTRIX_SECRET_".length)] = v;
  }
  return { ...s, ...stored || {} };
}
__name(secretsOf, "secretsOf");
__name2(secretsOf, "secretsOf");
__name22(secretsOf, "secretsOf");
__name222(secretsOf, "secretsOf");
__name2222(secretsOf, "secretsOf");
__name22222(secretsOf, "secretsOf");
__name222222(secretsOf, "secretsOf");
__name2222222(secretsOf, "secretsOf");
__name22222222(secretsOf, "secretsOf");
__name222222222(secretsOf, "secretsOf");
__name2222222222(secretsOf, "secretsOf");
__name22222222222(secretsOf, "secretsOf");