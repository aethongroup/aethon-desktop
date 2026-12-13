async function buildGetPage() {
  const FEED_URL = "https://datum-dl.pages.dev/versions";
  let feed = null;
  try {
    const r = await fetch(FEED_URL, { signal: AbortSignal.timeout(4e3) });
    if (r.ok)
      feed = await r.json();
  } catch (e) {
  }
  const out = {};
  try {
    const p = feed && feed.products && feed.products.ident && feed.products.ident.platforms && feed.products.ident.platforms.android;
    if (p && p.size && p.url) {
      out.android = { version: p.version, size: p.size, sha256: p.sha256, file: p.file, url: p.url };
      const h = await fetch(p.url, { method: "HEAD", signal: AbortSignal.timeout(6e3) });
      const len = h.ok ? Number(h.headers.get("content-length") || 0) : 0;
      out.served = len;
      out.androidOk = len > 0 && len === Number(p.size);
      if (!out.androidOk)
        out.androidMismatch = { feed: Number(p.size), served: len };
    }
  } catch (e) {
  }
  const feedScript = '<script id="feed" type="application/json">' + JSON.stringify(out).replace(/</g, "\\u003c") + "<\/script>";
  return new Response(GET_PAGE.replace("<!--FEED-->", feedScript), { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
__name(buildGetPage, "buildGetPage");
__name2(buildGetPage, "buildGetPage");