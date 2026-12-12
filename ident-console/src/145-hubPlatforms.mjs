async function hubPlatforms() {
  // /versions.json first, /versions only as a fallback. They are not the same route: /versions is a static
  // copy served with cache-control public, s-maxage=604800, and on 2026-12-12 the edge answered it with
  // age 11125 from a payload generated at 08:35 - so the page printed 2.2.24 while the button served
  // 2.2.32. /versions.json is regenerated on a short TTL. The payload also carries staleAfter, and a
  // payload past it is not an answer: the caller falls back to the releases the download routes resolve.
  for (const p of ["/versions.json", "/versions"]) {
    try {
      const r = await fetch("https://datum-dl.pages.dev" + p, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8e3) });
      if (!r.ok)
        continue;
      const j = await r.json();
      const prod = j && j.products && j.products.ident;
      if (!prod || !prod.platforms)
        continue;
      const stale = !!(j.staleAfter && Date.parse(j.staleAfter) < Date.now());
      return { platforms: prod.platforms, stale, generated: j.generated || null, source: p };
    } catch (e) {
    }
  }
  return null;
}
__name(hubPlatforms, "hubPlatforms");
__name2(hubPlatforms, "hubPlatforms");
