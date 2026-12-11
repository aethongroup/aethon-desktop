async function hubPlatforms() {
  try {
    const r = await fetch("https://datum-dl.pages.dev/versions", { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8e3) });
    if (!r.ok)
      return null;
    const j = await r.json();
    const p = j && j.products && j.products.ident;
    return p && p.platforms ? p.platforms : null;
  } catch (e) {
    return null;
  }
}
__name(hubPlatforms, "hubPlatforms");
__name2(hubPlatforms, "hubPlatforms");