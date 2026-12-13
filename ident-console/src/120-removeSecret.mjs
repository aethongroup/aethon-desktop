async function removeSecret(env, readDoc2, writeDoc2, ws, name) {
  const dkey = ws === "main" ? "secrets" : "ws:" + ws + ":secrets";
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, dkey);
    if (!cur.value || !(name in cur.value))
      throw err(404, "no such secret");
    const next = { ...cur.value };
    delete next[name];
    if (await writeDoc2(env, dkey, next, cur.rev))
      return;
  }
  throw err(409, "try again");
}
__name(removeSecret, "removeSecret");
__name2(removeSecret, "removeSecret");
__name22(removeSecret, "removeSecret");
__name222(removeSecret, "removeSecret");
__name2222(removeSecret, "removeSecret");
__name22222(removeSecret, "removeSecret");
__name222222(removeSecret, "removeSecret");
__name2222222(removeSecret, "removeSecret");
__name22222222(removeSecret, "removeSecret");
__name222222222(removeSecret, "removeSecret");
__name2222222222(removeSecret, "removeSecret");
__name22222222222(removeSecret, "removeSecret");