async function persistState(env, state, ws = "main") {
  await saveUsage(env, state);
  state.runs = trimRuns(state.runs);
  if (state.audit.length > MAX_AUDIT)
    state.audit.length = MAX_AUDIT;
  const docs = [
    [dk(ws, "workflows"), state.workflows, (local, remote) => mergeWorkflows(local, remote, state.baseIds)],
    [dk(ws, "runs"), { runs: state.runs, audit: state.audit }, (local, remote) => {
      const r = remote || {};
      return { runs: trimRuns(mergeRuns(local.runs, r.runs)), audit: local.audit.length >= (r.audit || []).length ? local.audit : r.audit };
    }]
  ];
  for (const [key, value, merge] of docs) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const cur = await readDoc(env, key);
      const next = merge(value, cur.value);
      if (cur.rev && JSON.stringify(next) === JSON.stringify(cur.value))
        break;
      if (await writeDoc(env, key, next, cur.rev))
        break;
    }
  }
}
__name(persistState, "persistState");
__name2(persistState, "persistState");
__name22(persistState, "persistState");
__name222(persistState, "persistState");
__name2222(persistState, "persistState");
__name22222(persistState, "persistState");
__name222222(persistState, "persistState");
__name2222222(persistState, "persistState");
__name22222222(persistState, "persistState");
__name222222222(persistState, "persistState");
__name2222222222(persistState, "persistState");
__name22222222222(persistState, "persistState");