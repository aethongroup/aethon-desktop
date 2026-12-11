async function writeDoc(env, key, value, rev) {
  const text = JSON.stringify(value);
  if (!rev) {
    await env.DB.prepare("INSERT INTO docs (key, json, rev) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET json = excluded.json, rev = docs.rev + 1").bind(key, text).run();
    return true;
  }
  const r = await env.DB.prepare("UPDATE docs SET json = ?, rev = rev + 1 WHERE key = ? AND rev = ?").bind(text, key, rev).run();
  return !!(r && r.meta && r.meta.changes);
}
__name(writeDoc, "writeDoc");
__name2(writeDoc, "writeDoc");
__name22(writeDoc, "writeDoc");
__name222(writeDoc, "writeDoc");
__name2222(writeDoc, "writeDoc");
__name22222(writeDoc, "writeDoc");
__name222222(writeDoc, "writeDoc");
__name2222222(writeDoc, "writeDoc");
__name22222222(writeDoc, "writeDoc");
__name222222222(writeDoc, "writeDoc");
__name2222222222(writeDoc, "writeDoc");
__name22222222222(writeDoc, "writeDoc");