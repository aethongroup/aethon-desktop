async function deleteWorkspace(env, readDoc2, writeDoc2, id) {
  if (id === "main")
    throw err(400, "the main workspace cannot be deleted");
  const cur = await readDoc2(env, "workspaces");
  const list = cur.value && Array.isArray(cur.value.list) ? cur.value.list : [];
  if (!list.some((w) => w.id === id))
    throw err(404, "workspace not found");
  await writeDoc2(env, "workspaces", { list: list.filter((w) => w.id !== id) }, cur.rev);
  await env.DB.prepare("DELETE FROM docs WHERE key LIKE ?").bind("ws:" + id + ":%").run();
  await env.DB.prepare("DELETE FROM members WHERE ws_id = ?").bind(id).run();
}
__name(deleteWorkspace, "deleteWorkspace");
__name2(deleteWorkspace, "deleteWorkspace");
__name22(deleteWorkspace, "deleteWorkspace");
__name222(deleteWorkspace, "deleteWorkspace");
__name2222(deleteWorkspace, "deleteWorkspace");
__name22222(deleteWorkspace, "deleteWorkspace");
__name222222(deleteWorkspace, "deleteWorkspace");
__name2222222(deleteWorkspace, "deleteWorkspace");
__name22222222(deleteWorkspace, "deleteWorkspace");
__name222222222(deleteWorkspace, "deleteWorkspace");
__name2222222222(deleteWorkspace, "deleteWorkspace");
__name22222222222(deleteWorkspace, "deleteWorkspace");