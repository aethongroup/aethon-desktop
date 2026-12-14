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

function hubVersion(entry) {
  if (!entry)
    return null;
  // The number a visitor reads has to be the number of the file the button serves, so it is read out of
  // that file's own path first: .../ident-v2.2.32/IDENT-Setup.exe names the release the download resolves
  // to. A separate version field is a second place the number lives, and on 2026-12-12 it was one to two
  // builds behind the path beside it.
  const fromUrl = String(entry.url || "").match(/-v(\d+\.\d+\.\d+)\//);
  const v = String(fromUrl && fromUrl[1] || entry.version || String(entry.tag || "").replace(/^.*-v/, ""));
  return /^\d+\.\d+\.\d+$/.test(v) ? v : null;
}
__name(hubVersion, "hubVersion");
__name2(hubVersion, "hubVersion");

var HUB_PLATFORM = { windows: "windows", linux: "linux", "linux-deb": "linux-deb", "mac-arm64": "mac", "mac-x64": "mac-intel", android: "android" };