async function locate(env, path) {
  const rest = path.slice("/hooks/".length);
  const list = await listWorkspaces(env, readDoc);
  if (rest.startsWith("resume/")) {
    const tok = rest.slice("resume/".length).split("/")[0];
    for (const w of list) {
      const state = await loadState(env, w.id);
      if (state.runs.some((r) => r.status === "waiting" && r.waiting && r.waiting.token === tok))
        return { ws: w.id, state };
    }
    return { ws: "main", state: await loadState(env, "main") };
  }
  const wid = rest.split("/")[0];
  for (const w of list) {
    const state = await loadState(env, w.id);
    if (state.workflows[wid])
      return { ws: w.id, state };
  }
  return { ws: "main", state: await loadState(env, "main") };
}
__name(locate, "locate");
__name2(locate, "locate");
__name22(locate, "locate");
__name222(locate, "locate");
__name2222(locate, "locate");
__name22222(locate, "locate");
__name222222(locate, "locate");
__name2222222(locate, "locate");
__name22222222(locate, "locate");
__name222222222(locate, "locate");
__name2222222222(locate, "locate");
__name22222222222(locate, "locate");