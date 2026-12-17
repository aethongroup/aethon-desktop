#!/usr/bin/env node
/* Every route the page asks for must answer.
 *
 * 2.2.45 injected `<script src="/catalog.js">` into the page and answered 404 for it, so the catalogue never
 * loaded and the first screen stayed blank. Nothing compared the tags in the page with the routes the server
 * actually serves: the tag was added in two places and the route in one.
 *
 * This asks the running app, which is the only witness that counts: fetch the page, take every same-origin
 * script/link/image URL it references, request each one, and fail naming the route and the status. It works
 * against a packaged app, a dev server, or anything else that answers HTTP.
 *
 * Usage:
 *   node tools/release/page-routes.mjs --base http://127.0.0.1:3737
 *   node tools/release/page-routes.mjs --base http://127.0.0.1:3737 --page /console
 * Exit: 0 every referenced route answers, 1 one did not, 3 the page could not be read.
 */
const base = (() => { const i = process.argv.indexOf('--base'); return i >= 0 ? process.argv[i + 1] : null; })();
const pagePath = (() => { const i = process.argv.indexOf('--page'); return i >= 0 ? process.argv[i + 1] : '/'; })();

if (!base) { console.log('COULD-NOT-MEASURE: --base <url> is required, so there is nothing to ask'); process.exit(3); }

const url = new URL(pagePath, base).href;
let html;
try {
  const r = await fetch(url, { headers: { 'cache-control': 'no-store' } });
  if (!r.ok) { console.log(`COULD-NOT-MEASURE: ${url} answered ${r.status}, so the page itself could not be read`); process.exit(3); }
  html = await r.text();
} catch (e) {
  console.log(`COULD-NOT-MEASURE: ${url} could not be reached (${e.message})`); process.exit(3);
}

/* Every URL the page asks the same origin for. Attributes rather than a parser: the page is one document and
   these are the four ways it references a file. */
const wanted = new Set();
for (const m of html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)) wanted.add(m[1]);
for (const m of html.matchAll(/<link[^>]*\bhref="([^"]+)"/g)) wanted.add(m[1]);
for (const m of html.matchAll(/<img[^>]*\bsrc="([^"]+)"/g)) wanted.add(m[1]);
for (const m of html.matchAll(/<source[^>]*\bsrc="([^"]+)"/g)) wanted.add(m[1]);

const origin = new URL(base).origin;
const routes = [...wanted]
  .filter((u) => !/^(data:|blob:|mailto:|javascript:|#)/i.test(u))
  .map((u) => { try { return new URL(u, base); } catch { return null; } })
  .filter((u) => u && u.origin === origin)
  .map((u) => u.pathname + (u.search || ''));

if (!routes.length) {
  console.log(`COULD-NOT-MEASURE: the page at ${url} references no same-origin file, which cannot be right for this app`);
  process.exit(3);
}

let bad = 0;
for (const r of routes.sort()) {
  let status = 0;
  try { const res = await fetch(new URL(r, base).href, { headers: { 'cache-control': 'no-store' } }); status = res.status; }
  catch (e) { status = `error: ${e.message}`; }
  const ok = status === 200;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${r} -> ${status}`);
}
console.log(`page routes: ${routes.length} referenced, ${bad} not served`);
if (bad) console.log(`FAIL: the page asks for a file this app does not serve. The person sees a blank screen, not an error.`);
process.exit(bad ? 1 : 0);
