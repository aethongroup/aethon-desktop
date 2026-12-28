/* The tree's own origin: same-origin API, static files from the tree.
 *
 * Why this file exists. The IDENT console is not a static app that happens to have a server beside it: its
 * sign-in, its session cookie and every request it makes are answered by the Cloudflare Worker at
 * sentrix.aethongroup.workers.dev, and the page addresses them with root-relative paths. Served as a plain
 * static tree, "/api/auth-status" would be asked of whatever is hosting the tree and answer 404 - a console
 * that loads and cannot sign in, which is the exact failure this tree was built to avoid.
 *
 * So the tree carries the half of the origin it is missing. This is a Cloudflare Pages advanced-mode worker:
 * every request for the console's API paths is forwarded to the Worker unchanged and the answer comes back
 * as this origin's answer, so the browser sees one origin, the Set-Cookie the Worker sends is a first-party
 * cookie, and a redirect to /auth/<provider>/callback comes back to this origin instead of leaving it.
 * Everything else is the static file the tree carries (env.ASSETS).
 *
 * API_BASE is the knob: the Worker this tree talks to. env.IDENT_API_UPSTREAM overrides it at deploy time,
 * so one tree can be deployed against staging and production without a rebuild, and config.js carries the
 * client-side override for a tree served where the API really is same-origin.
 *
 * This is the same shape LUCID's lucid-web/_worker.js uses and EON's functions directory uses: a web build
 * in this repository is a tree plus the small piece of origin it needs, never a tree alone.
 */
const DEFAULT_API_BASE = 'https://sentrix.aethongroup.workers.dev';

/* The paths the console app asks its own origin for. Kept as a list of what the app actually calls rather
 * than "everything except files", because a proxy that forwards anything is a proxy that will one day
 * forward something nobody meant to expose. */
const API_PATHS = /^\/(?:api\/|logout$|connect$|auth\/|c\/[A-Za-z0-9_-]+\/?$|hooks\/)/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const base = String((env && env.IDENT_API_UPSTREAM) || DEFAULT_API_BASE).replace(/\/+$/, '');
    if (API_PATHS.test(url.pathname)) return await proxy(request, url, base);
    const res = await env.ASSETS.fetch(request);
    return dataPathMiss(url, res);
  },
};

/* A path that looks like a file, answered with the page, is a miss wearing a 200.
 *
 * Measured 2026-12-28 12:08 EET on the deployed site: /nope.json, /nope-xyz.js and /missing/app.js each
 * answered 200 with index.html. The status said the file was there, the body was the page, and a program that
 * asked for data read success and got something it cannot parse. That is the same defect as a blank line in a
 * report, moved into HTTP: the reader cannot tell "no such route" from "the site is up".
 *
 * The page routes are untouched. This fires only for a path whose last segment carries a file extension and
 * is not .html, and only when the answer came back as HTML - so a real document (/version.json) and a real
 * page (/pricing, /, /app/settings) pass through exactly as they did before.
 *
 * The rule is written in docs/RULE-a-blank-is-not-an-answer.md, "The third case: a catch-all is not a route",
 * and the same shape is live on CORTEX and in datum-tv/functions/. tools/release/catchall-data-path.test.mjs
 * drives this file against a local host that answers the shell at 200 and one that answers a JSON 404. */
const FILE_LIKE = /\.[a-z0-9]{1,8}$/i;
function dataPathMiss(url, res) {
  const last = url.pathname.split('/').pop() || '';
  if (!FILE_LIKE.test(last) || /\.html?$/i.test(last)) return res;
  const type = (res.headers.get('content-type') || '').toLowerCase();
  if (res.status !== 404 && !type.startsWith('text/html')) return res;
  return new Response(JSON.stringify({ error: 'not found', path: url.pathname }), {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function proxy(request, url, base) {
  const upstream = new URL(url.pathname + url.search, base);
  const headers = new Headers(request.headers);
  headers.delete('host');
  /* The browser's accept-encoding is dropped, and this is not cosmetic: forwarded, the Worker answers a
   * gzipped or brotli body, and the proxy then passes bytes through with content-encoding stripped - so the
   * page receives compressed data labelled as plain JSON and every response it reads is garbage. Measured
   * 2026-12-14 in the browser test: /api/auth-status answered 200 with binary where the JSON should be, and
   * the console fell back to "Open mode: no login" because it could not parse what it got. curl never saw
   * it, because curl sends no accept-encoding. Asking for identity bytes is the fix that works everywhere
   * the tree runs; re-compressing on the way out would only move the problem. */
  headers.delete('accept-encoding');
  headers.set('origin', base);

  const hasBody = !(request.method === 'GET' || request.method === 'HEAD');
  /* The body is read into memory rather than streamed on, because a streamed body needs a `duplex` option
   * that Cloudflare's runtime does not require and Node's does - and this file runs in both: on Pages, and
   * under the local harness the browser test uses. Measured 2026-12-14: sign-up failed in the harness with
   * "RequestInit: duplex option is required when sending a body", which is a runtime difference, not a
   * fault in the tree. The console's request bodies are small JSON; buffering them costs nothing and makes
   * the proxy behave the same wherever it runs. */
  const body = hasBody ? await request.arrayBuffer() : undefined;
  let res;
  try {
    res = await fetch(upstream.toString(), {
      method: request.method,
      headers,
      body,
      redirect: 'manual',
    });
  } catch (e) {
    /* "Could not ask" is not "the API said no": say which, so a person debugging a sign-in is not sent
     * looking at their password. */
    return new Response(JSON.stringify({ error: 'the IDENT API could not be reached from this origin: ' + (e && e.message || e) }), {
      status: 502,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  }

  const out = new Headers();
  for (const [k, v] of res.headers) {
    /* Content-Length and Content-Encoding describe the upstream body as it was framed for it; the runtime
     * has already decoded it, and passing them on makes the browser wait for bytes that never come.
     * Set-Cookie is handled separately because it is a list, not a value. */
    if (k === 'set-cookie' || k === 'content-encoding' || k === 'content-length' || k === 'transfer-encoding') continue;
    out.set(k, v);
  }
  const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const c of cookies) out.append('set-cookie', c);
  const location = out.get('location');
  if (location && location.startsWith(base)) out.set('location', url.origin + location.slice(base.length));
  if (API_PATHS.test(new URL(url.pathname, 'https://x').pathname)) out.set('cache-control', out.get('cache-control') || 'no-store');
  return new Response(res.body, { status: res.status, headers: out });
}
