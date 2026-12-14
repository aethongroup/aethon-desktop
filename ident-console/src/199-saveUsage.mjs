async function saveUsage(env, state) {
  const u = USAGE.get(state);
  if (!u || !u.added)
    return;
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc(env, u.key);
    const n = (cur.value && cur.value.runs || 0) + u.added;
    if (await writeDoc(env, u.key, { runs: n }, cur.rev)) {
      u.added = 0;
      return;
    }
  }
}
__name(saveUsage, "saveUsage");
__name2(saveUsage, "saveUsage");
__name22(saveUsage, "saveUsage");
__name222(saveUsage, "saveUsage");
__name2222(saveUsage, "saveUsage");
__name22222(saveUsage, "saveUsage");
__name222222(saveUsage, "saveUsage");
__name2222222(saveUsage, "saveUsage");
__name22222222(saveUsage, "saveUsage");
__name222222222(saveUsage, "saveUsage");
__name2222222222(saveUsage, "saveUsage");
__name22222222222(saveUsage, "saveUsage");