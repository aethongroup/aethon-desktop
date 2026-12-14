async function listWorkspaces(env, readDoc2) {
  const { value } = await readDoc2(env, "workspaces");
  const extra = value && Array.isArray(value.list) ? value.list : [];
  return [{ id: "main", name: "Main", createdAt: null }, ...extra];
}
__name(listWorkspaces, "listWorkspaces");
__name2(listWorkspaces, "listWorkspaces");
__name22(listWorkspaces, "listWorkspaces");
__name222(listWorkspaces, "listWorkspaces");
__name2222(listWorkspaces, "listWorkspaces");
__name22222(listWorkspaces, "listWorkspaces");
__name222222(listWorkspaces, "listWorkspaces");
__name2222222(listWorkspaces, "listWorkspaces");
__name22222222(listWorkspaces, "listWorkspaces");
__name222222222(listWorkspaces, "listWorkspaces");
__name2222222222(listWorkspaces, "listWorkspaces");
__name22222222222(listWorkspaces, "listWorkspaces");