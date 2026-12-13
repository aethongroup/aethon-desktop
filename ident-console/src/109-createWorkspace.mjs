async function createWorkspace(env, readDoc2, writeDoc2, name) {
  const n = String(name || "").trim();
  if (!n || n.length > 60)
    throw err(400, "workspace name is required (max 60 characters)");
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, "workspaces");
    const list = cur.value && Array.isArray(cur.value.list) ? cur.value.list : [];
    const w = { id: rid(6), name: n, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
    if (await writeDoc2(env, "workspaces", { list: [...list, w] }, cur.rev))
      return w;
  }
  throw err(409, "try again");
}
__name(createWorkspace, "createWorkspace");
__name2(createWorkspace, "createWorkspace");
__name22(createWorkspace, "createWorkspace");
__name222(createWorkspace, "createWorkspace");
__name2222(createWorkspace, "createWorkspace");
__name22222(createWorkspace, "createWorkspace");
__name222222(createWorkspace, "createWorkspace");
__name2222222(createWorkspace, "createWorkspace");
__name22222222(createWorkspace, "createWorkspace");
__name222222222(createWorkspace, "createWorkspace");
__name2222222222(createWorkspace, "createWorkspace");
__name22222222222(createWorkspace, "createWorkspace");