async function secretNames(env, readDoc2, ws) {
  const { value } = await readDoc2(env, ws === "main" ? "secrets" : "ws:" + ws + ":secrets");
  return Object.keys(value || {}).sort();
}
__name(secretNames, "secretNames");
__name2(secretNames, "secretNames");
__name22(secretNames, "secretNames");
__name222(secretNames, "secretNames");
__name2222(secretNames, "secretNames");
__name22222(secretNames, "secretNames");
__name222222(secretNames, "secretNames");
__name2222222(secretNames, "secretNames");
__name22222222(secretNames, "secretNames");
__name222222222(secretNames, "secretNames");
__name2222222222(secretNames, "secretNames");
__name22222222222(secretNames, "secretNames");