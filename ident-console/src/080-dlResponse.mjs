async function dlResponse(path, request, env) {
  const q = new URL(request.url).search || "";
  if (path !== "/dl" && !path.startsWith("/dl/") && path !== "/sentrix.apk")
    return null;
  const fallback = new Response(null, { status: 302, headers: { location: "/get" } });
  if (path === "/dl/versions") {
    // The version a visitor reads is the one claim on this page that must never be older than the file they
    // get, so it comes from the same place the download routes resolve: the hub's payload, read from the
    // route that is regenerated on a short TTL and only while it is inside its own staleAfter, and otherwise
    // the releases themselves. The response is cached for a minute, not five: a minute is long enough to
    // absorb a burst and short enough that a release cannot hide behind this map.
    const headers = { "content-type": "application/json", "cache-control": "public, max-age=60" };
    try {
      const hub = await hubPlatforms();
      if (hub && !hub.stale)
        return new Response(JSON.stringify({ desk: hubVersion(hub.platforms.windows), mac: hubVersion(hub.platforms.mac), android: hubVersion(hub.platforms.android) }), { headers });
      const r = await latestReleases(env);
      const v = /* @__PURE__ */ __name2222222222((x) => x ? String(x.tag).replace(/^.*-v/, "") : null, "v");
      const _rv = await routerVersion();
      return new Response(JSON.stringify({ desk: v(r.desk), mac: v(r.mac), android: _rv || v(r.android) }), { headers });
    } catch (e) {
      return new Response("{}", { headers: { "content-type": "application/json" } });
    }
  }
  let os = path === "/sentrix.apk" ? "android" : path === "/dl" ? "" : path.slice(4).toLowerCase();
  if (!os)
    os = detectOs(request.headers.get("user-agent"));
  if (!os || os === "ios" || os === "mac")
    return fallback;
  try {
    const hub = await hubPlatforms();
    const hubPlat = HUB_PLATFORM[os];
    if (hub && !hub.stale && hubPlat && hub.platforms[hubPlat])
      return new Response(null, { status: 302, headers: { location: "https://datum-dl.pages.dev/latest/ident/" + hubPlat + q, "cache-control": "public, max-age=300" } });
    const rel = await latestReleases(env);
    let asset = null, release = null;
    if (os === "android") {
      release = rel.android;
      asset = release && release.assets.find((a) => /\.apk$/i.test(a.name));
      if (!asset)
        return path === "/sentrix.apk" ? null : new Response(null, { status: 302, headers: { location: "/sentrix.apk" } });
    } else {
      release = os.startsWith("mac-") ? rel.mac : rel.desk;
      const want = { windows: /^(?:IDENT|Sentrix)-Setup.*\.exe$/i, linux: /(?:IDENT|Sentrix)-Linux.*\.AppImage$/i, "linux-deb": /\.deb$/i, "mac-arm64": /arm64\.dmg$/i, "mac-x64": /x64\.dmg$/i }[os];
      if (!want)
        return fallback;
      asset = release && release.assets.find((a) => want.test(a.name));
      if (!asset && release && os !== "mac")
        return new Response(null, { status: 302, headers: { location: release.url + q } });
    }
    if (!asset)
      return fallback;
    return new Response(null, { status: 302, headers: { location: asset.url + q, "cache-control": "public, max-age=300" } });
  } catch (e) {
    return path === "/sentrix.apk" ? null : fallback;
  }
}
__name(dlResponse, "dlResponse");
__name2(dlResponse, "dlResponse");
__name22(dlResponse, "dlResponse");
__name222(dlResponse, "dlResponse");
__name2222(dlResponse, "dlResponse");
__name22222(dlResponse, "dlResponse");
__name222222(dlResponse, "dlResponse");
__name2222222(dlResponse, "dlResponse");
__name22222222(dlResponse, "dlResponse");
__name222222222(dlResponse, "dlResponse");
__name2222222222(dlResponse, "dlResponse");
__name22222222222(dlResponse, "dlResponse");