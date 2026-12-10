#!/usr/bin/env node
/* The 404 contract, checked on a live host rather than read off the source.
 *
 * A site that answers a missing file with its own HTML page has a right status and a wrong document:
 * anything that checks the content type or parses the body throws, or treats a page as data. This
 * asserts the document, not the status, on paths that cannot exist, and asserts that the real pages and
 * assets around them still work.
 *
 *   node tools/check-not-found-contract.mjs --base https://cortex-datum.pages.dev
 *   node tools/check-not-found-contract.mjs --base <url> --expect-html     # must FAIL, and says so
 *
 * --expect-html is the proof that the check can fail: point it at a host that still answers with the
 * shell and it exits 1 with the same lines it would print for a real regression. A check that has never
 * gone red is a check that has never read anything.
 */
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const base = (arg('--base', 'https://cortex-datum.pages.dev') || '').replace(/\/+$/, '');
const expectHtml = args.includes('--expect-html');

const MISSING = ['/nope-xyz.js', '/api/nope', '/nope.json', '/missing/app.js'];
const REAL = [
  ['/', 200, 'text/html'],
  ['/app.css', 200, 'text/css'],
  ['/api/health', 200, 'application/json'],
];

let bad = 0;
const line = (ok, path, detail) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${path.padEnd(18)} ${detail}`); };

for (const path of MISSING) {
  let res, body;
  try {
    res = await fetch(base + path, { headers: { 'cache-control': 'no-cache' } });
    body = await res.text();
  } catch (e) {
    line(false, path, `could not fetch: ${e.message}`);
    continue;
  }
  const type = (res.headers.get('content-type') || '').toLowerCase();
  let parsed = null;
  try { parsed = JSON.parse(body); } catch { /* reported below */ }
  const okType = type.startsWith('application/json');
  const okBody = !!parsed && parsed.error === 'not found' && parsed.path === path;
  const detail = `${res.status} ${type || 'no type'} ${Buffer.byteLength(body)}B ${okBody ? 'json{error,path}' : (parsed ? 'json but wrong fields' : 'not json: ' + body.slice(0, 40).replace(/\s+/g, ' '))}`;
  line(res.status === 404 && okType && okBody, path, detail);
}

for (const [path, wantStatus, wantType] of REAL) {
  let res, body = '';
  try { res = await fetch(base + path); body = await res.text(); } catch (e) { line(false, path, `could not fetch: ${e.message}`); continue; }
  const type = (res.headers.get('content-type') || '').toLowerCase();
  line(res.status === wantStatus && type.startsWith(wantType), path, `${res.status} ${type} ${Buffer.byteLength(body)}B (real path, must stay ${wantStatus} ${wantType})`);
}

if (expectHtml) {
  // This run is the proof, so its verdict is inverted and stated plainly.
  if (bad === MISSING.length) { console.log(`PROVEN: the check reads the contract and fails on it (${bad} paths wrong, which is what --expect-html asked for)`); process.exit(0); }
  console.log(`NOT PROVEN: expected all ${MISSING.length} missing paths to fail against a host that answers HTML, and only ${bad} did. The check is not reading what it claims.`);
  process.exit(1);
}
console.log(bad ? `${bad} path(s) do not meet the 404 contract` : `all ${MISSING.length} missing paths answer JSON and all ${REAL.length} real paths are unchanged`);
process.exit(bad ? 1 : 0);
