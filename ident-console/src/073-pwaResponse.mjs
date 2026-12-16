function pwaResponse(path) {
  if (path.startsWith('/i18n/')) {
    const body = Object.hasOwn(identLanguageAssets, path) ? identLanguageAssets[path] : null;
    return new Response(body, { status: body === null ? 404 : 200, headers: {
      'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache'
    } });
  }
  if (path === "/privacy")
    return new Response(null, { status: 302, headers: { location: "https://datum-legal.pages.dev/ident/privacy", "cache-control": "public, max-age=300" } });
  if (path === "/get" || path === "/app")
    return buildGetPage();
  if (path === "/sentrix.apk")
    return new Response(bytes(APK_B64), { status: 200, headers: { "content-type": "application/vnd.android.package-archive", "content-disposition": 'attachment; filename="sentrix.apk"', "cache-control": "no-cache" } });
  if (path === "/sentrix-i18n.js")
    return new Response(I18N_JS, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
  if (path === "/sentrix-open.js")
    return new Response(OPEN_JS, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
  if (path === "/sentrix-mark.png")
    return new Response(bytes(MARK_B64), { status: 200, headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
  if (path === "/manifest.webmanifest")
    return new Response(JSON.stringify(MANIFEST), { status: 200, headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } });
  if (path === "/sw.js")
    return new Response(SW, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "service-worker-allowed": "/" } });
  const key = { "/icon-192.png": "icon-192", "/icon-512.png": "icon-512", "/icon-maskable.png": "icon-maskable", "/apple-touch-icon.png": "icon-180" }[path];
  if (key)
    return new Response(bytes(ICONS[key]), { status: 200, headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
  return null;
}
__name(pwaResponse, "pwaResponse");
__name2(pwaResponse, "pwaResponse");
__name22(pwaResponse, "pwaResponse");
__name222(pwaResponse, "pwaResponse");
__name2222(pwaResponse, "pwaResponse");
__name22222(pwaResponse, "pwaResponse");
__name222222(pwaResponse, "pwaResponse");
__name2222222(pwaResponse, "pwaResponse");
__name22222222(pwaResponse, "pwaResponse");
__name222222222(pwaResponse, "pwaResponse");
__name2222222222(pwaResponse, "pwaResponse");
__name22222222222(pwaResponse, "pwaResponse");