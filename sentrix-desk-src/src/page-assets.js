'use strict';
/* The files the page asks for, in one table, because two copies of this list is what shipped 2.2.45.
 *
 * 2.2.45 injected `<script src="/catalog.js">` into the page and answered 404 for it: the tag was added to
 * both servers and the route to one, and the one it was missing from is the server the packaged app runs.
 * The person saw the login form again, which is the exact sentence this lane exists to stop.
 *
 * So the assets the page references are declared here once. Both servers - server.js, the single-tenant
 * one, and server-multi.js, the one the packaged app runs - call serve() before their own routing, and both
 * build the injected tags from SCRIPTS. A page asset cannot be added to one host and forgotten in the other
 * because there is no second list to add it to.
 *
 * Adding one: put the file in ui/, add a row here, and the tag is injected on both hosts. The route check
 * (tools/release/page-routes.mjs) then asks every route the page names and fails by name on a 404.
 */
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, 'ui');

const ASSETS = [
  { route: '/catalog.js', file: 'catalog.js', type: 'application/javascript; charset=utf-8', maxAge: 300 },
];

/* What the page has to load to be the page: script assets become tags, the rest are requested by the page. */
const SCRIPTS = ASSETS.filter((a) => a.type.indexOf('javascript') >= 0).map((a) => a.route);

/* Returns true when it answered the request, so a caller can `if (serve(...)) return;`. */
function serve(req, res, pathname, send) {
  if (req.method !== 'GET') return false;
  const a = ASSETS.find((x) => x.route === pathname);
  if (!a) return false;
  let b;
  try { b = fs.readFileSync(path.join(UI, a.file)); }
  catch (e) {
    if (typeof send === 'function') { send(res, 404, { error: `no ${a.file} beside the page` }); return true; }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'not found' }));
    return true;
  }
  res.writeHead(200, { 'content-type': a.type, 'content-length': b.length, 'cache-control': `public, max-age=${a.maxAge || 300}` });
  res.end(b);
  return true;
}

/* The tags the page needs, with a nonce when the host's policy wants one. */
function tags(nonce) {
  const attr = nonce ? ` nonce="${nonce}"` : '';
  return SCRIPTS.map((r) => `<script${attr} src="${r}"></script>`).join('');
}

module.exports = { ASSETS, SCRIPTS, serve, tags };

/* The desktop app is not a web app installed to a home screen: it has no manifest and no touch icon to
 * serve, and the page's two PWA links answered 404 in the packaged build (measured 2026-12-14 by
 * tools/release/page-routes.mjs against the released AppImage). Claiming a file the host does not have is
 * the same defect as the missing catalogue route in a smaller costume, so the desk hosts drop those links
 * instead of promising them. */
const PWA_LINKS = [/<link[^>]+rel="manifest"[^>]*>/gi, /<link[^>]+rel="apple-touch-icon"[^>]*>/gi];

/* The page as this host sends it: the assets it really serves, and no promise it cannot keep. */
function page(html, nonce) {
  let out = html;
  for (const re of PWA_LINKS) out = out.replace(re, '');
  return out.replace('</head>', tags(nonce) + '</head>');
}

module.exports = { ASSETS, SCRIPTS, PWA_LINKS, serve, tags, page };
