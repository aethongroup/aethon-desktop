/* The handler's own cases, including the two hosts it has to behave the same way on.
 *
 * The rule this function carries is about a PATH, not about a host: a data path must never come back as an HTML
 * shell, whoever's shell it is. So every case runs twice - once against this project's landing page and once
 * against another host's page (the hub's index, 4,563 bytes, which is where the defect was first measured). A
 * handler that passed only on its own host would be a handler tuned to one fallback.
 *
 * Usage: node alhayat-room-landing/functions/path-fallback.test.mjs   (exit 0 all cases pass, 1 a case failed)
 */
import { onRequest } from './[[path]].js';

const LANDING = '<!doctype html><html lang="en"><head><title>Al-Hayat Room - download</title></head><body>page</body></html>';
const OTHER_HOST = '<!doctype html><html><head><title>DATUM</title></head><body>hub page</body></html>';

let failures = 0, cases = 0;
const ok = (cond, what) => { cases++; if (!cond) { failures++; console.error('FAIL: ' + what); } };

/* A context is what Pages hands the function: the request, and next() for whatever the static layer would have
   answered. Building it here is what lets these cases run with no network and no deploy. */
function contextFor(pathname, { status = 200, type = 'text/html; charset=utf-8', body = LANDING } = {}) {
  return {
    request: new Request('https://alhayat-room.pages.dev' + pathname),
    next: async () => new Response(body, { status, headers: { 'content-type': type } }),
  };
}

for (const [label, body] of [['this host', LANDING], ['another host', OTHER_HOST]]) {
  const at = (p, o) => contextFor(p, { body, ...(o || {}) });

  // 1. the two documents that made this necessary: both are data paths and both must be a real 404.
  for (const p of ['/version.json', '/build.json']) {
    const res = await onRequest(at(p));
    ok(res.status === 404, `${label}: ${p} answered ${res.status}, not 404`);
    ok((res.headers.get('content-type') || '').includes('json'), `${label}: ${p} answered ${res.headers.get('content-type')}, not JSON`);
  }

  // 2. any path whose last segment carries an extension is a file, not a page.
  const js = await onRequest(at('/nope-xyz.js'));
  ok(js.status === 404 && (js.headers.get('content-type') || '').includes('json'), `${label}: /nope-xyz.js was not turned into a JSON 404`);

  // 3. a page route with no extension keeps the shell: this site is a page, and the rule is not "404 everything".
  const page = await onRequest(at('/download'));
  ok(page.status === 200, `${label}: a page route answered ${page.status}, so the shell was taken away`);
  ok((page.headers.get('content-type') || '').includes('text/html'), `${label}: a page route lost its HTML type`);

  // 4. a real JSON answer passes untouched, wherever it comes from.
  const api = await onRequest(at('/api/nope', { type: 'application/json', body: '{"ok":true}' }));
  ok(api.status === 200, `${label}: a JSON route answered ${api.status}, so a real answer was rewritten`);
  const doc = await onRequest(at('/version.json', { type: 'application/json', body: '{"build":"abc"}' }));
  ok(doc.status === 200, `${label}: a shipped JSON document answered ${doc.status}`);

  // 5. a real asset keeps its own type rather than becoming a 404.
  const css = await onRequest(at('/style.css', { type: 'text/css', body: 'body{}' }));
  ok(css.status === 200 && (css.headers.get('content-type') || '').includes('css'), `${label}: a stylesheet was rewritten`);

  // 6. a definite refusal is a decision, not a swallow.
  const forbidden = await onRequest(at('/nope.json', { status: 403 }));
  ok(forbidden.status === 403, `${label}: a 403 was rewritten to ${forbidden.status}`);

  // 7. a 404 that is already JSON is left alone: it is the answer the contract wants.
  const missingJson = await onRequest(at('/nope.json', { status: 404, type: 'application/json', body: '{"error":"not found"}' }));
  ok(missingJson.status === 404 && (missingJson.headers.get('content-type') || '').includes('json'), `${label}: a JSON 404 was rewritten`);
}

if (failures) { console.error(`path-fallback: ${failures} of ${cases} case(s) failed`); process.exit(1); }
console.log(`path-fallback: ${cases} case(s) passed, on this host and on another host's page`);
