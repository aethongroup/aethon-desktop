async function engineFor(env, state, wsId, list) {
  const w = (list || await listWorkspaces(env, readDoc)).find((x) => x.id === wsId);
  const engine = makeEngine(env, state, wsId, await loadSecrets(env, readDoc, wsId), await restricted(env, w));
  if (w && w.public) {
    const key = monthKey(wsId), u = { key, base: ((await readDoc(env, key)).value || {}).runs || 0, added: 0 };
    USAGE.set(state, u);
    engine.quota = { run() {
      if (u.base + u.added >= LIMITS.runsPerMonth)
        throw Object.assign(new Error("free account limit: " + LIMITS.runsPerMonth + " runs per month reached. It resets next month."), { status: 402 });
      u.added++;
    }, workflow() {
    }, agent() {
    } };
  }
  return engine;
}
__name(engineFor, "engineFor");
__name2(engineFor, "engineFor");
__name22(engineFor, "engineFor");
__name222(engineFor, "engineFor");
__name2222(engineFor, "engineFor");
__name22222(engineFor, "engineFor");
__name222222(engineFor, "engineFor");
__name2222222(engineFor, "engineFor");
__name22222222(engineFor, "engineFor");
__name222222222(engineFor, "engineFor");
__name2222222222(engineFor, "engineFor");
__name22222222222(engineFor, "engineFor");