/* datum-dl.pages.dev: the mirror, and the download a person clicks.
 *
 * Two jobs, in this order.
 *
 * 1. /dl/<product>/<os> answers the file itself. It used to be a rule in _redirects that sent the
 *    browser to the release asset, so the address bar and the download manager both named github.com.
 *    A person asked for a download link on our own name and noticed both hops, so this route now
 *    fetches the asset server-side and streams it back: the URL stays datum-dl.pages.dev, the browser
 *    saves a file because the response says attachment, and nothing the person sees names GitHub.
 *
 *    The bytes cost one request against the Workers free allowance and no egress charge - Cloudflare
 *    bills no data transfer or bandwidth on any plan - so a 100 MB download is 1 request of the
 *    100,000 a day and zero metered bytes. The row lookup is a subrequest to our own Worker, which is
 *    not billed, and the asset fetch is one more.
 *
 *    Range requests are passed through unchanged and the answer keeps its 206 and Content-Range, so a
 *    resumable download resumes instead of starting again.
 *
 * 2. Everything else keeps the behaviour the site already had. /version, /sha256 and /latest answer
 *    from the Worker, which is the only thing that knows what is current; everything else is the
 *    static site. Those three are written here as well as in _redirects on purpose: this file assumes
 *    full control of every request in advanced mode, and a rule file that stopped being applied
 *    would otherwise turn the mirror back into a second opinion without anything failing.
 */
const WORKER = 'https://aethon-dl.aethongroup.workers.dev';

/* Where a metadata read goes. /version is a static file on the site - the generation writes one per
   product and platform - so asking the Worker for it spends an invocation on a file that already exists.
   Measured 2026-12-15: the two answers carry the same value for every field a client reads (version, tag,
   file, url, size, sha256, published); the static one carries more (state, door, generated, checkedAt,
   checkedSha256, disagreement, notes) and lacks only the Worker's own `source` diagnostic.
   /latest stays on the Worker on purpose: it is the redirect, the ABI pick and the pointer, which is the
   one thing here that must be computed. */
const STATIC = 'https://datum-dl.pages.dev';

/* Only these shapes are downloads. Anything else under /dl is a metadata shape the Worker owns. */
const DOWNLOAD = /^\/dl\/([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)\/?$/;
const ROLLUP = /^\/dl\/([a-z0-9][a-z0-9-]*)\/?$/;
const METADATA = /^\/(version|sha256|latest)\//;

/* The ORION ISO is not a product build the Worker knows: it is one release with two parts, each
   under the 2 GiB a release asset may be. Both are served from here so a person's address bar, their
   download manager and their resume all stay on our own name - the reason this route exists at all is
   that a github.com link is not one he accepts. The bytes still come from GitHub's asset host behind
   this Worker; only the address he sees is ours, and that is stated on the page that links here. */
const ISO_TAG = 'orion-v0.9.0-b158';
const ISO_PARTS = {
  'part-1': 'orion-os-0.9-amd64.iso.7z.001',
  'part-2': 'orion-os-0.9-amd64.iso.7z.002',
};
const ISO_PART = /^\/dl\/orion-iso\/(part-[12])\/?$/;

async function serveIsoPart(request, part) {
  const name = ISO_PARTS[part];
  const target = `https://github.com/aethongroup/orion-os/releases/download/${ISO_TAG}/${name}`;
  const range = request.headers.get('range');
  const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
  const asset = await fetch(target, { method, redirect: 'follow', headers: range ? { range } : {} });
  if (!asset.ok && asset.status !== 206) {
    return new Response(`orion part ${part}: the asset answered ${asset.status}\n`, {
      status: 502, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  const h = new Headers();
  h.set('content-type', 'application/octet-stream');
  const len = asset.headers.get('content-length');
  if (len) h.set('content-length', len);
  const cr = asset.headers.get('content-range');
  if (cr) h.set('content-range', cr);
  h.set('accept-ranges', 'bytes');
  h.set('content-disposition', `attachment; filename="${name}"`);
  h.set('cache-control', 'no-store');
  return new Response(method === 'HEAD' ? null : asset.body, { status: asset.status, headers: h });
}


/* A redirect that carries no lifetime is a redirect every client pays for again on the next check.
   The rules this replaced answered with `public, max-age=60`, and the deploy proof reads that header
   back - losing it in the move to a worker would have been a silent cost, not a visible break. */
/* A browser checks CORS on the redirect itself, not on the answer it points at: a 302 that carries no
   allowance fails the fetch before the JSON at the other end is read. Measured 2026-12-12 from a page
   on another origin - /version and /sha256 here both threw "Failed to fetch" while the Worker's own
   /version answered 200 with `access-control-allow-origin: *`. curl followed the hop, read the final
   header and called the route healthy, which is how this survived the deploy that added the redirect. */
const REDIRECT_HEADERS = { 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' };
/* Answer the metadata routes here instead of sending the browser to the router.
 *
 * These were 302s to aethon-dl.aethongroup.workers.dev, and a redirect is not a neutral hop: the address
 * bar ends on the old company name, and every desktop app reads its version from this route. EON's release
 * gate requires a 200 here and three platform jobs died at that proof step on 2026-12-12 - the gate was
 * only the first reader to say it out loud.
 *
 * So the router's answer is fetched and returned as this host's own 200: body, status and content type
 * kept, cache headers ours. A redirect is still answered as a redirect for the caller that follows it -
 * /latest is a 302 by design - but the Location is rewritten to this host, so following it stays on the
 * DATUM name.
 */
const HOP = new Set([301, 302, 303, 307, 308]);
/* The caller's own user agent, carried after ours rather than replaced.
   Until 2026-12-12 both upstream fetches built a fresh headers object carrying only
   'datum-dl-mirror' or 'datum-dl-download', so the download worker's dl_requests dataset - the one
   place that records who calls it - saw the mirror and never the client. That is why a burst of
   ~4,000 requests an hour on 9 Dec could not be attributed to anybody: the identity was deleted in
   transit, one hop downstream of the only log. Ours stays first so the mirror is still recognisable
   in its own records; the client follows, capped, because the dataset stores 120 characters. */
function uaWith(request, tag) {
  const client = String((request && request.headers && request.headers.get('user-agent')) || '').slice(0, 100);
  return client ? tag + ' ' + client : tag;
}

async function proxyMetadata(path, url, request) {
  const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
  const upstream = /^\/version\//.test(path) ? STATIC : WORKER;
  const res = await fetch(upstream + path + url.search, { method, redirect: 'manual', headers: { 'user-agent': uaWith(request, 'datum-dl-mirror') } });
  const h = new Headers(REDIRECT_HEADERS);
  const loc = res.headers.get('location');
  const type = res.headers.get('content-type');
  if (type) h.set('content-type', type);
  if (HOP.has(res.status) && loc) {
    /* Keep the hop, move its address onto this host. A relative /gh path is already ours once resolved
       here, so only an absolute router address needs rewriting. */
    const target = loc.startsWith(WORKER) ? loc.slice(WORKER.length) : loc;
    h.set('location', target.startsWith('http') ? target : new URL(target, url.origin).toString());
    return new Response(method === 'HEAD' ? null : res.body, { status: res.status, headers: h });
  }
  if (!res.ok) {
    return new Response(method === 'HEAD' ? null : res.body, { status: res.status, headers: h });
  }
  return new Response(method === 'HEAD' ? null : res.body, { status: 200, headers: h });
}

/* /versions and /build are aliases for the documents they name, and they are answered here rather
   than from the static tree because of two things measured on 2026-12-12.

   The static copy could not be corrected: /versions answered a body generated 08:35:40Z with
   cf-cache-status HIT and age 12964 seconds while /versions.json was current, because its edge entry
   was stored under the week-long lifetime that preceded the sixty-second one. A header in the tree
   cannot reach an entry that already exists, and a purge is off-limits, so every app reading the alias
   was told EON desktop was 1.12.20 and that there was no update. And a Pages Worker bypasses
   _redirects entirely - env.ASSETS.fetch serves the asset and applies no rules - so the rules that
   named these aliases had never fired: /build answered 404 on a fresh deployment while its cached
   alias answered something older.

   This handler reads the CURRENT document on every request and stores nothing, so the "two copies can
   drift" objection does not apply here: there is one document and two addresses, and the second is
   read at request time. A 302 would be smaller, and a 302 is only safe when every client follows it -
   the one client we cannot inspect is an older installed build doing a raw GET, and for that client a
   redirect is the exact failure this fixes: it reads nothing, concludes there is no update, and says
   so. So the body is served, with the same sixty-second lifetime the document carries. */
async function serveDocumentAlias(request, env, document) {
  const assetUrl = new URL(request.url);
  assetUrl.pathname = document;
  assetUrl.search = '';
  const res = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: 'GET' }));
  if (!res.ok) {
    return new Response(JSON.stringify({ error: `the document ${document} could not be read`, status: res.status }), {
      status: 502,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' },
    });
  }
  const h = new Headers();
  h.set('content-type', 'application/json; charset=utf-8');
  /* An alias may not outlive the document it names, or an update check reads a day-old answer and tells
     a phone there is nothing to install. */
  h.set('cache-control', 'public, max-age=60');
  h.set('access-control-allow-origin', '*');
  h.set('x-alias-of', document);
  return new Response(request.method === 'HEAD' ? null : res.body, { status: 200, headers: h });
}

async function rowFor(product, os, request) {
  const r = await fetch(`${STATIC}/version/${product}/${os}`, { headers: { 'user-agent': uaWith(request, 'datum-dl-download') } });
  let body = null;
  try { body = await r.json(); } catch (e) { body = null; }
  return { status: r.status, ok: r.ok, body };
}

/* The name the saved file carries. The row names the file the release publishes, which is the name a
   person expects to see on their disk; anything that could break the header is stripped. */
function attachmentName(name, product, os) {
  const clean = String(name || '').replace(/[^A-Za-z0-9._+-]/g, '');
  return clean || `${product}-${os}`;
}

async function serveDownload(request, product, os, url) {
  const { status, ok, body } = await rowFor(product, os, request);
  if (!ok || !body || body.error) {
    /* A product with no build is not a broken link: say which it is, in the same words the route
       used. 404 for "nothing published", 502 for "we could not read the feed" - a person who sees
       502 knows to try again, and one who sees 404 knows there is nothing there. */
    const nothing = status === 404 || (body && (body.error === 'not_available' || body.available === false));
    const why = (body && (body.message || body.error)) || `the feed answered ${status}`;
    return new Response(`no download for ${product} ${os}: ${why}\n`, {
      status: nothing ? 404 : 502,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  const target = String(body.url || '');
  if (!/^https:\/\//.test(target)) {
    return new Response(`no download for ${product} ${os}: the row names no https asset\n`, {
      status: 502, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  const range = request.headers.get('range');
  const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
  const asset = await fetch(target, { method, redirect: 'follow', headers: range ? { range } : {} });
  if (!asset.ok && asset.status !== 206) {
    return new Response(`no download for ${product} ${os}: the asset answered ${asset.status}\n`, {
      status: 502, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  const h = new Headers();
  h.set('content-type', asset.headers.get('content-type') || 'application/octet-stream');
  const len = asset.headers.get('content-length');
  if (len) h.set('content-length', len);
  const cr = asset.headers.get('content-range');
  if (cr) h.set('content-range', cr);
  h.set('accept-ranges', 'bytes');
  h.set('content-disposition', `attachment; filename="${attachmentName(body.file, product, os)}"`);
  /* A download is not a page: no cache of the bytes, but the row that produced it is already cached
     by the Worker for a minute, so a second click costs the same lookup and no extra GitHub read. */
  h.set('cache-control', 'no-store');
  h.set('x-dl-version', String(body.version || ''));
  h.set('x-dl-file', String(body.file || ''));

  return new Response(method === 'HEAD' ? null : asset.body, { status: asset.status, headers: h });
}

/* /gh/<owner>/<repo>/<tag>/<file> is the router's own asset shape, and the page this Worker serves
 * printed it as an aethon-dl.aethongroup.workers.dev address on every row. He noticed exactly that on
 * a link he was sent (2026-12-12, "دا لسة رابط aethon"): the company has been DATUM since 5 December
 * and a public download URL is the most visible place the old name can survive. So the same path is
 * served here, on datum-dl.pages.dev, by streaming the router's answer through: the bytes, the tag and
 * the file are the router's, and only the address a person sees is ours.
 *
 * It is a proxy, not an open one: only our own owner is carried, the shape is fixed to four segments,
 * and anything else falls through to the static site the way it always did.
 */
const GH = /^\/gh\/(aethongroup)\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._+-]+)$/;

async function serveGh(request, path, url) {
  const range = request.headers.get('range');
  const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
  const headers = { 'user-agent': uaWith(request, 'datum-dl-mirror') };
  if (range) headers.range = range;
  const asset = await fetch(WORKER + path + url.search, { method, redirect: 'follow', headers });
  if (!asset.ok && asset.status !== 206) {
    return new Response(`no file at ${path}: the router answered ${asset.status}\n`, {
      status: asset.status === 404 ? 404 : 502,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  const h = new Headers();
  /* The router already decided the content type, the length, the range and the saved name; a proxy
     that recomputes them is a second opinion about a file it never looked at. */
  for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified', 'content-disposition']) {
    const v = asset.headers.get(k);
    if (v) h.set(k, v);
  }
  if (!h.has('content-type')) h.set('content-type', 'application/octet-stream');
  if (!h.has('content-disposition')) {
    const name = path.split('/').pop();
    h.set('content-disposition', `attachment; filename="${String(name).replace(/[^A-Za-z0-9._+-]/g, '')}"`);
  }
  h.set('cache-control', 'no-store');
  return new Response(method === 'HEAD' ? null : asset.body, { status: asset.status, headers: h });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    const gh = path.match(GH);
    if (gh) return serveGh(request, path, url);

    const iso = path.match(ISO_PART);
    if (iso) return serveIsoPart(request, iso[1]);

    const dl = path.match(DOWNLOAD);
    if (dl) return serveDownload(request, dl[1], dl[2], url);

    /* /dl/<product> used to be a static copy of the product's rollup. It is a question about the
       releases, so it goes to the Worker that answers those - not to a file that can go stale. */
    const rollup = path.match(ROLLUP);
    if (rollup) return new Response(null, { status: 302, headers: { ...REDIRECT_HEADERS, location: `${WORKER}/version/${rollup[1]}` } });

    if (path === '/versions' || path === '/versions/') return serveDocumentAlias(request, env, '/versions.json');
    if (path === '/build' || path === '/build/') return serveDocumentAlias(request, env, '/build.json');
    if (/^\/dl\/(version|sha256)\//.test(path)) return proxyMetadata(path.replace(/^\/dl\//, '/'), url, request);
    if (METADATA.test(path)) return proxyMetadata(path, url, request);

    return env.ASSETS.fetch(request);
  },
};
