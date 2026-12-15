async function checkUpdate(env, { force } = {}) {
  const repo = env.SENTRIX_REPO || "";
  const explicit = env.SENTRIX_UPDATE_URL || "";
  /* The list is read a page at a time until a release carrying this product's tag prefix is found.
     One page was not enough and the failure was invisible from outside: on 2026-12-15 the repository held
     55 releases and the newest 30 carried no sentrix-v tag, so a deployed client answered "no release
     carries the sentrix-v prefix" - an error, not an update. Raising per_page would have worked that day
     and broken again the next time the list outgrew the number, so the page count is a bound with a
     reason rather than a guess: thirty per page, twenty pages, and the code says what it read when it
     finds nothing. Twenty pages is six hundred releases, twice the three hundred the repository held on
     2026-12-15 - the list grew from 55 to 300 in a day, so a bound of eight pages (240) would already
     have been too small to reach a release at position 250. Thirty per page is not a leftover either: a
     hundred releases in one response is over a megabyte of JSON with their notes in it, and a client
     that guards its reads refuses a body that size. A release list is newest-first, so the first match
     on the first page that has one is the newest match. */
  const PER_PAGE = 30, MAX_PAGES = 20;
  const listUrl = repo ? `https://api.github.com/repos/${repo}/releases` : "";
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
    let j = null, pages = 0;
    if (explicit) {
      const res2 = await fetch(explicit, { headers: { accept: "application/json", "user-agent": "sentrix-update-check" }, signal: AbortSignal.timeout(8e3) });
      if (!res2.ok)
        throw new Error(`the update feed answered ${res2.status}`);
      j = await res2.json();
    } else {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const res2 = await fetch(`${listUrl}?per_page=${PER_PAGE}&page=${page}`, { headers: { accept: "application/json", "user-agent": "sentrix-update-check" }, signal: AbortSignal.timeout(8e3) });
        if (!res2.ok)
          throw new Error(`the update feed answered ${res2.status} on page ${page}`);
        const body = await res2.json();
        if (!Array.isArray(body))
          throw new Error("the update feed did not return a release list");
        pages++;
        j = body.find((r) => !r.draft && String(r.tag_name || "").startsWith(PREFIX)) || null;
        if (j || body.length < PER_PAGE) break;
      }
      if (!j)
        throw new Error(`no release in ${repo} carries the ${PREFIX} prefix in the ${pages} page(s) of ${PER_PAGE} read, so which version is newest was not measured`);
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