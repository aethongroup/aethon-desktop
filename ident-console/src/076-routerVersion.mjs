async function routerVersion() {
  try {
    const r = await fetch("https://aethon-dl.aethongroup.workers.dev/version/sentrix/android", { signal: AbortSignal.timeout(5e3) });
    if (!r.ok)
      return null;
    const j = await r.json();
    const s = String(j && j.version || "");
    return /^\d+\.\d+\.\d+$/.test(s) ? s : null;
  } catch (e) {
    return null;
  }
}
__name(routerVersion, "routerVersion");
__name2(routerVersion, "routerVersion");
__name22(routerVersion, "routerVersion");
__name222(routerVersion, "routerVersion");
__name2222(routerVersion, "routerVersion");