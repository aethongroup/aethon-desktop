async function loadState(env, ws = "main") {
  const [wf, runs] = await Promise.all([readDoc(env, dk(ws, "workflows")), readDoc(env, dk(ws, "runs"))]);
  const rv = runs.value || {};
  const workflows = wf.value || {};
  return { baseIds: Object.keys(workflows), workflows, runs: Array.isArray(rv.runs) ? rv.runs : [], audit: Array.isArray(rv.audit) ? rv.audit : [] };
}
__name(loadState, "loadState");
__name2(loadState, "loadState");
__name22(loadState, "loadState");
__name222(loadState, "loadState");
__name2222(loadState, "loadState");
__name22222(loadState, "loadState");
__name222222(loadState, "loadState");
__name2222222(loadState, "loadState");
__name22222222(loadState, "loadState");
__name222222222(loadState, "loadState");
__name2222222222(loadState, "loadState");
__name22222222222(loadState, "loadState");