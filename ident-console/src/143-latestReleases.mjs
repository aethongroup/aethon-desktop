async function latestReleases(env) {
  const cache = caches.default;
  const hit = await cache.match(CACHE_KEY);
  if (hit)
    return hit.json();
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=40`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "sentrix-dl-redirect", ...env && env.GH_TOKEN ? { authorization: "Bearer " + env.GH_TOKEN } : {} },
    signal: AbortSignal.timeout(8e3)
  });
  if (!res.ok)
    throw new Error("release feed answered " + res.status);
  const list = (await res.json()).filter((r) => !r.draft && !r.prerelease);
  const pick = /* @__PURE__ */ __name22222222222((prefix) => list.find((r) => String(r.tag_name || "").startsWith(prefix)) || null, "pick");
  const slim = /* @__PURE__ */ __name22222222222((r) => r && { tag: r.tag_name, url: r.html_url, assets: r.assets.map((a) => ({ name: a.name, url: "https://aethon-dl.aethongroup.workers.dev/gh/" + REPO + "/" + encodeURIComponent(r.tag_name) + "/" + a.name.split("/").map(encodeURIComponent).join("/") })) }, "slim");
  const gh = { accept: "application/vnd.github+json", "user-agent": "sentrix-dl-redirect", ...env && env.GH_TOKEN ? { authorization: "Bearer " + env.GH_TOKEN } : {} };
  const byPrefix = /* @__PURE__ */ __name22222222222(async (prefix) => {
    try {
      const rr = await fetch(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/${prefix}`, { headers: gh, signal: AbortSignal.timeout(8e3) });
      if (!rr.ok)
        return pick(prefix);
      const num = /* @__PURE__ */ __name22222222222((t) => (String(t).slice(prefix.length).match(/\d+/g) || []).map(Number), "num");
      const tags = (await rr.json()).map((x) => String(x.ref).replace("refs/tags/", "")).filter((t) => /^\d+\.\d+\.\d+$/.test(t.slice(prefix.length)));
      tags.sort((a, b) => {
        const x = num(a), y = num(b);
        for (let i = 0; i < 3; i++) {
          if (x[i] !== y[i])
            return y[i] - x[i];
        }
        return 0;
      });
      for (const t of tags) {
        const r1 = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${t}`, { headers: gh, signal: AbortSignal.timeout(8e3) });
        if (!r1.ok)
          continue;
        const rel = await r1.json();
        if (!rel.draft && !rel.prerelease)
          return rel;
      }
      return pick(prefix);
    } catch (e) {
      return pick(prefix);
    }
  }, "byPrefix");
  const out = { desk: slim(await byPrefix("sentrix-v")), android: slim(await byPrefix("ident-android-v")) || slim(await byPrefix("sentrix-android-v")), mac: slim(await byPrefix("sentrix-mac-v")) };
  await cache.put(CACHE_KEY, new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "cache-control": "public, max-age=600" } }));
  return out;
}
__name(latestReleases, "latestReleases");
__name2(latestReleases, "latestReleases");
__name22(latestReleases, "latestReleases");
__name222(latestReleases, "latestReleases");
__name2222(latestReleases, "latestReleases");
__name22222(latestReleases, "latestReleases");
__name222222(latestReleases, "latestReleases");
__name2222222(latestReleases, "latestReleases");
__name22222222(latestReleases, "latestReleases");
__name222222222(latestReleases, "latestReleases");
__name2222222222(latestReleases, "latestReleases");
__name22222222222(latestReleases, "latestReleases");