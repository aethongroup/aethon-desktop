#!/usr/bin/env node
// An /api/ path must never answer with the site.
//
// Measured 2026-12-09 on aethonforge.pages.dev: GET /api/<anything with no handler> answered the site's own
// 404 page, 2,382 bytes of text/html. A client that asked for JSON got a web page, and a fetch() handed the
// shell fails as a parse error inside the product instead of as a missing route - the same defect
// cortex/site-src/functions/[[path]].js was fixed for on 2026-12-08, when a <script src> got the shell back.
//
// This holds the corrected contract for forge's catch-all under /api/: a real asset still passes through
// untouched (a .json file under /api/ is a real thing), and an HTML answer for an /api/ path becomes JSON the
// caller can act on. It is 404 not_found - "no such route" - and never a claim that the API is down.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = path.resolve('forge-functions/functions/api/[[path]].js');
const { onRequest } = await import(pathToFileURL(SRC).href);

let failures = 0;
const ok = (cond, what, detail) => {
  if (cond) { console.log('PASS: ' + what); return; }
  failures++;
  console.log('FAIL: ' + what + (detail === undefined ? '' : ' -- ' + detail));
};

const SHELL = '<!doctype html><html><body>not found</body></html>';
const ctx = (method, url, nextResponse) => ({
  request: new Request(url, { method }),
  next: async () => nextResponse,
});

// 1. An /api/ path with no handler answers JSON, not the site.
const shell = new Response(SHELL, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
const miss = await onRequest(ctx('GET', 'https://aethonforge.pages.dev/api/nope', shell));
const missBody = await miss.text();
ok(miss.status === 404, 'a path with no handler answers 404', String(miss.status));
ok(/application\/json/.test(String(miss.headers.get('content-type'))), 'in JSON, not HTML', String(miss.headers.get('content-type')));
ok(!/<html/i.test(missBody), 'and the body is not the site', missBody.slice(0, 60));
let parsed = null;
try { parsed = JSON.parse(missBody); } catch { /* handled below */ }
ok(parsed && parsed.error === 'not_found', 'and parses as not_found', missBody.slice(0, 80));
ok(parsed && parsed.path === '/api/nope', 'and names the path that was asked for', String(parsed && parsed.path));
ok(miss.headers.get('vary') === 'Origin', 'and keeps vary: Origin', String(miss.headers.get('vary')));

// 2. A 200 HTML answer is the same defect: /api/ never answers the shell, whatever the status.
const shell200 = new Response(SHELL, { status: 200, headers: { 'content-type': 'text/html' } });
const html200 = await onRequest(ctx('GET', 'https://aethonforge.pages.dev/api/app', shell200));
ok(html200.status === 404 && /application\/json/.test(String(html200.headers.get('content-type'))),
  'a 200 HTML answer is turned into JSON 404 too', html200.status + ' ' + html200.headers.get('content-type'));

// 3. A real asset under /api/ passes through untouched.
const real = new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
const asset = await onRequest(ctx('GET', 'https://aethonforge.pages.dev/api/data.json', real));
const assetBody = await asset.text();
ok(asset.status === 200, 'a real .json asset still answers 200', String(asset.status));
ok(assetBody === '{"ok":true}', 'with its own bytes', assetBody.slice(0, 40));
ok(asset.headers.get('vary') === 'Origin', 'and vary: Origin added', String(asset.headers.get('vary')));

// 4. HEAD says the same thing without a body.
const head = await onRequest(ctx('HEAD', 'https://aethonforge.pages.dev/api/nope', shell));
ok(head.status === 404 && /application\/json/.test(String(head.headers.get('content-type'))),
  'a HEAD answers the same status and type', head.status + ' ' + head.headers.get('content-type'));
ok((await head.text()) === '', 'with no body', 'body was not empty');

// 5. The other methods are unchanged.
const options = await onRequest(ctx('OPTIONS', 'https://aethonforge.pages.dev/api/nope', shell));
ok(options.status === 204, 'OPTIONS is still 204', String(options.status));
const post = await onRequest(ctx('POST', 'https://aethonforge.pages.dev/api/nope', shell));
ok(post.status === 405, 'POST is still 405', String(post.status));
ok(post.headers.get('access-control-allow-origin') === '*', 'with the CORS header it had', String(post.headers.get('access-control-allow-origin')));

console.log(failures === 0 ? '\nall /api/ JSON-answer checks passed' : '\n' + failures + ' FAILED');
process.exit(failures === 0 ? 0 : 1);
