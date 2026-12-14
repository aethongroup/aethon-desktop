function mergeWorkflows(local, remote, baseIds) {
  const out = { ...remote || {} };
  for (const id of baseIds || [])
    if (!(local || {})[id])
      delete out[id];
  for (const [id, wf] of Object.entries(local || {})) {
    const theirs = out[id];
    if (!theirs || (wf.version || 0) >= (theirs.version || 0))
      out[id] = wf;
  }
  return out;
}
__name(mergeWorkflows, "mergeWorkflows");
__name2(mergeWorkflows, "mergeWorkflows");
__name22(mergeWorkflows, "mergeWorkflows");
__name222(mergeWorkflows, "mergeWorkflows");
__name2222(mergeWorkflows, "mergeWorkflows");
__name22222(mergeWorkflows, "mergeWorkflows");
__name222222(mergeWorkflows, "mergeWorkflows");
__name2222222(mergeWorkflows, "mergeWorkflows");
__name22222222(mergeWorkflows, "mergeWorkflows");
__name222222222(mergeWorkflows, "mergeWorkflows");
__name2222222222(mergeWorkflows, "mergeWorkflows");
__name22222222222(mergeWorkflows, "mergeWorkflows");