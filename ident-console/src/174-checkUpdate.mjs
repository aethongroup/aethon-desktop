async function checkUpdate(env, { force } = {}) {
  const repo = env.SENTRIX_REPO || "";
  const explicit = env.SENTRIX_UPDATE_URL || "";
  const listUrl = repo ? `https://api.github.com/repos/${repo}/releases?per_page=30` : "";
  if (!explicit && !listUrl)
    return { configured: false, current: VERSION };
  const PREFIX = "sentrix-v";
  const pick = /* @__PURE__ */ __name((r) => {
    let t = String(r.tag_name || r.version || "");
    if (t.startsWith(PREFIX))
      t = t.slice(PREFIX.length);
    return t.replace(/^v/, "");
  }, "pick");
  try {
    const res = await fetch(explicit || listUrl, { headers: { accept: "application/json", "user-agent": "sentrix-update-check" }, signal: AbortSignal.timeout(8e3) });
    if (!res.ok)
      throw new Error(`the update feed answered ${res.status}`);
    const body = await res.json();
    let j;
    if (explicit) {
      j = body;
    } else {
      if (!Array.isArray(body))
        throw new Error("the update feed did not return a release list");
      j = body.find((r) => !r.draft && String(r.tag_name || "").startsWith(PREFIX));
      if (!j)
        throw new Error(`no release in ${repo} carries the ${PREFIX} prefix, so which version is newest was not measured`);
    }
    const latest = pick(j);
    if (!/^\d+\.\d+\.\d+/.test(latest))
      throw new Error("the update feed has no version");
    return { configured: true, current: VERSION, latest, updateAvailable: cmp(latest, VERSION) > 0, url: j.html_url || j.url || "", notes: String(j.body || j.notes || "").slice(0, 2e3), checkedAt: (/* @__PURE__ */ new Date()).toISOString() };
  } catch (e) {
    return { configured: true, current: VERSION, error: e.message, checkedAt: (/* @__PURE__ */ new Date()).toISOString() };
  }
}
__name(checkUpdate, "checkUpdate");
__name2(checkUpdate, "checkUpdate");
__name22(checkUpdate, "checkUpdate");
__name222(checkUpdate, "checkUpdate");
__name2222(checkUpdate, "checkUpdate");
__name22222(checkUpdate, "checkUpdate");
__name222222(checkUpdate, "checkUpdate");
__name2222222(checkUpdate, "checkUpdate");
__name22222222(checkUpdate, "checkUpdate");
__name222222222(checkUpdate, "checkUpdate");
__name2222222222(checkUpdate, "checkUpdate");
__name22222222222(checkUpdate, "checkUpdate");