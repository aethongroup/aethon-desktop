function mergeRuns(local, remote) {
  const seen = /* @__PURE__ */ new Map();
  for (const r of [...local || [], ...remote || []])
    if (r && r.id && !seen.has(r.id))
      seen.set(r.id, r);
  return [...seen.values()].sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
}
__name(mergeRuns, "mergeRuns");
__name2(mergeRuns, "mergeRuns");
__name22(mergeRuns, "mergeRuns");
__name222(mergeRuns, "mergeRuns");
__name2222(mergeRuns, "mergeRuns");
__name22222(mergeRuns, "mergeRuns");
__name222222(mergeRuns, "mergeRuns");
__name2222222(mergeRuns, "mergeRuns");
__name22222222(mergeRuns, "mergeRuns");
__name222222222(mergeRuns, "mergeRuns");
__name2222222222(mergeRuns, "mergeRuns");
__name22222222222(mergeRuns, "mergeRuns");