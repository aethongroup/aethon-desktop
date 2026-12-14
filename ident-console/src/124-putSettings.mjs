async function putSettings(env, readDoc2, writeDoc2, patch) {
  const next = { ...await getSettings(env, readDoc2) };
  if (patch.signupOpen !== void 0)
    next.signupOpen = !!patch.signupOpen;
  if (patch.maxUsers !== void 0) {
    const n = Number(patch.maxUsers);
    if (!(n >= 1 && n <= 1e5))
      throw err(400, "maxUsers must be 1 to 100000");
    next.maxUsers = Math.floor(n);
  }
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, "settings");
    if (await writeDoc2(env, "settings", next, cur.rev))
      return next;
  }
  throw err(409, "try again");
}
__name(putSettings, "putSettings");
__name2(putSettings, "putSettings");
__name22(putSettings, "putSettings");
__name222(putSettings, "putSettings");
__name2222(putSettings, "putSettings");
__name22222(putSettings, "putSettings");
__name222222(putSettings, "putSettings");
__name2222222(putSettings, "putSettings");
__name22222222(putSettings, "putSettings");
__name222222222(putSettings, "putSettings");
__name2222222222(putSettings, "putSettings");
__name22222222222(putSettings, "putSettings");