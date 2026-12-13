function trimRuns(runs) {
  let out = runs.slice(0, MAX_RUNS);
  while (out.length > 1 && JSON.stringify(out).length > MAX_RUNS_BYTES)
    out = out.slice(0, out.length - 1);
  return out;
}
__name(trimRuns, "trimRuns");
__name2(trimRuns, "trimRuns");
__name22(trimRuns, "trimRuns");
__name222(trimRuns, "trimRuns");
__name2222(trimRuns, "trimRuns");
__name22222(trimRuns, "trimRuns");
__name222222(trimRuns, "trimRuns");
__name2222222(trimRuns, "trimRuns");
__name22222222(trimRuns, "trimRuns");
__name222222222(trimRuns, "trimRuns");
__name2222222222(trimRuns, "trimRuns");
__name22222222222(trimRuns, "trimRuns");