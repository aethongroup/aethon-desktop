#!/usr/bin/env node
/* The update check, proved over a socket rather than by reading it.
 *
 * Every desktop app now asks for its version document through tools/desktop/shared/update-check.cjs, and the
 * policy it carries is the one thing standing between a quota outage and the fleet spending the rest of the
 * allowance asking to be refused. So this drives the real module against a local HTTP server that answers the
 * four ways the host actually answers: 200 with an ETag, 304 for a matching If-None-Match, 429 for the quota,
 * and 503 for a real fault - and counts the requests, because the count is the point.
 *
 *   node tests/update-check-wire.cjs
 *
 * It also fails when a vendored copy has drifted from the source of truth, so "vendored byte-identically"
 * stays a fact rather than a claim.
 */
const fs0 = require('fs'), path0 = require('path'), crypto0 = require('crypto');
const ROOT = path0.resolve(__dirname, '..');
const SOURCE = path0.join(ROOT, 'tools/desktop/shared/update-check.cjs');
const http = require('http');
const fs = require('fs'), path = require('path');
const uc = require(SOURCE);
const dir = '/tmp/uc-wire-userdata';
try { fs.rmSync(dir, {recursive:true, force:true}); } catch(e){}
const app = { getPath: () => dir };
let n200 = 0, n304 = 0, n429 = 0, n503 = 0;
const srv = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p === '/version/lucid/windows') {
    if (req.headers['if-none-match'] === '"abc"') { n304++; res.writeHead(304, {etag:'"abc"'}); return res.end(); }
    n200++; res.writeHead(200, {'content-type':'application/json', etag:'"abc"'}); return res.end('{"version":"1.10.121"}');
  }
  if (p === '/refused') { n429++; res.writeHead(429, {'content-type':'text/plain'}); return res.end('error code: 1027'); }
  if (p === '/flaky') { n503++; res.writeHead(503); return res.end('no'); }
  if (p === '/moved') { res.writeHead(302, {location:'/version/lucid/windows'}); return res.end(); }
  /* The two documents this reader must refuse rather than answer: one that says it has gone stale, and one
     whose rows are per platform so there is no top-level version to read. */
  if (p === '/stale') { res.writeHead(200, {'content-type':'application/json'}); return res.end(JSON.stringify({ version:'1.10.121', generated:'2026-12-24T14:15:56.763Z', staleAfter:'2026-12-24T15:45:56.763Z' })); }
  if (p === '/platforms') { res.writeHead(200, {'content-type':'application/json'}); return res.end(JSON.stringify({ product:'lucid', generated:'2026-12-24T16:10:10.667Z', staleAfter:'2099-01-01T00:00:00.000Z', platforms:{ windows:{ version:'1.10.157' } } })); }
  res.writeHead(404); res.end('nope');
});
/* The vendored copies first: a copy that has drifted is a second policy nobody reviewed. */
const copies = [];
for (const d of fs.readdirSync(ROOT)) {
  for (const p of [path0.join(ROOT, d, 'update-check.cjs'), path0.join(ROOT, d, 'desk-src', 'update-check.cjs')]) {
    if (fs.existsSync(p)) copies.push(p);
  }
}
const digest = (p) => crypto0.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
let drift = 0;
for (const p of copies) {
  const same = digest(p) === digest(SOURCE);
  console.log((same ? 'PASS ' : 'FAIL ') + 'vendored copy matches the source of truth: ' + path0.relative(ROOT, p));
  if (!same) drift++;
}
if (!copies.length) { console.log('FAIL no vendored copy was found, so this test proved nothing about the apps'); drift++; }
srv.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const out = [];
  const a = await uc.check({ app, url: base + '/version/lucid/windows', manual: false });
  out.push(['first check is a 200 and stores the etag', a.kind === 'ok' && n200 === 1 && JSON.parse(fs.readFileSync(path.join(dir,'update-check.json'),'utf8')).etag === '"abc"']);
  const b = await uc.check({ app, url: base + '/version/lucid/windows', manual: false });
  out.push(['a second automatic check inside the window makes no request', b.kind === 'skipped' && n200 === 1 && n304 === 0]);
  const c = await uc.check({ app, url: base + '/version/lucid/windows', manual: true });
  out.push(['a manual check sends If-None-Match and gets a real 304 over the wire', c.kind === 'not-modified' && n304 === 1]);
  const d = await uc.check({ app, url: base + '/refused', manual: true });
  out.push(['a 429 is one request and is remembered', d.kind === 'refused' && d.status === 429 && n429 === 1]);
  const e = await uc.check({ app, url: base + '/refused', manual: false });
  out.push(['after a 429 an automatic check goes quiet', e.kind === 'skipped' && e.why === 'refused-recently' && n429 === 1]);
  const f = await uc.check({ app, url: base + '/flaky', manual: true });
  out.push(['a 503 is retried three times', f.kind === 'refused' && f.status === 503 && n503 === 3]);
  const dir2 = '/tmp/uc-wire-userdata2';
  try { fs.rmSync(dir2, {recursive:true, force:true}); } catch(e){}
  const g = await uc.check({ app: { getPath: () => dir2 }, url: base + '/moved', manual: true });
  out.push(['a 302 is followed to the document', g.kind === 'ok' && JSON.parse(g.body).version === '1.10.121']);
  const dir3 = '/tmp/uc-wire-userdata3';
  try { fs.rmSync(dir3, {recursive:true, force:true}); } catch(e){}
  const st = await uc.check({ app: { getPath: () => dir3 }, url: base + '/stale', manual: true, now: () => Date.parse('2026-12-24T16:11:00Z') });
  out.push(['a document past its staleAfter cannot answer, and says why', st.kind === 'stale' && /went stale at/.test(st.message) && st.staleAfter === '2026-12-24T15:45:56.763Z']);
  const st2 = await uc.check({ app: { getPath: () => dir3 }, url: base + '/stale', manual: true, now: () => Date.parse('2026-12-24T15:00:00Z') });
  out.push(['the same document before its staleAfter answers normally', st2.kind === 'ok' && JSON.parse(st2.body).version === '1.10.121']);
  const pl = await uc.check({ app: { getPath: () => dir3 }, url: base + '/platforms', manual: true });
  out.push(['a per-platform document is a refusal with the platforms named, not an empty answer', pl.kind === 'unreadable' && /per-platform rows \(windows\)/.test(pl.message)]);
  const h = await uc.check({ app, url: base + '/nothing', manual: true });
  out.push(['a 404 is refused with its status', h.kind === 'refused' && h.status === 404]);
  let pass = 0;
  for (const [name, ok] of out) { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (ok) pass++; }
  console.log('wire test: ' + pass + '/' + out.length + (drift ? ' (' + drift + ' vendored copy/copies drifted)' : ''));
  srv.close();
  try { fs.rmSync(dir, {recursive:true, force:true}); } catch(e){}
  process.exit(pass === out.length && !drift ? 0 : 1);
});
