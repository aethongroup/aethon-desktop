async function readDoc(env, key) {
  const row = await env.DB.prepare("SELECT json, rev FROM docs WHERE key = ?").bind(key).first();
  if (!row)
    return { value: null, rev: 0 };
  try {
    return { value: JSON.parse(row.json), rev: row.rev || 0 };
  } catch {
    return { value: null, rev: row.rev || 0 };
  }
}
__name(readDoc, "readDoc");
__name2(readDoc, "readDoc");
__name22(readDoc, "readDoc");
__name222(readDoc, "readDoc");
__name2222(readDoc, "readDoc");
__name22222(readDoc, "readDoc");
__name222222(readDoc, "readDoc");
__name2222222(readDoc, "readDoc");
__name22222222(readDoc, "readDoc");
__name222222222(readDoc, "readDoc");
__name2222222222(readDoc, "readDoc");
__name22222222222(readDoc, "readDoc");