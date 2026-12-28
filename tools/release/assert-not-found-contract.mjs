#!/usr/bin/env node
/* A path that cannot exist must answer data, not the site's own page.
 *
 * Why this exists: on a Pages site with no catch-all Function, every missing path answers 404 with the
 * shell's HTML page. The status is right, the site looks healthy, and every caller that parses the body
 * gets a document it cannot read. CORTEX measured this on 2026-12-10; on 2026-12-13 six other product
 * sites on the same account still answer the shell, so this is a fleet contract, not one product's.
 *
 * It asks the deployment it is pointed at, never an alias it infers. Run it against the address a deploy
 * just printed, or against production when the question is what production serves - and say which.
 *
 * usage: assert-not-found-contract.mjs --base https://site.pages.dev [--path /x ...] [--expect json|html]
 *        assert-not-found-contract.mjs --self-test
 * exit:  0 every path met the contract, 1 a path did not, 3 nothing could be measured.
 */
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i > -1 ? args[i + 1] : d; };
const BASE = (arg('base', '') || '').replace(/\/$/, '');
const EXPECT = arg('expect', 'json');
const PATHS = [];
for (let i = 0; i < args.length; i++) if (args[i] === '--path') PATHS.push(args[i + 1]);
const MISSING = PATHS.length ? PATHS : ['/nope-xyz.js', '/api/nope', '/nope.json', '/missing/app.js'];

if (args.includes('--self-test')) {
  // The check has to be able to fail on demand, or it is not a gate. Two local hosts: one answers the
  // contract, one answers the shell, and the same function must grade them differently.
  const http = await import('node:http');
  const serve = (kind) => new Promise((res) => {
    const s = http.createServer((req, rq) => {
      if (kind === 'json') {
        rq.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
        rq.end(JSON.stringify({ error: 'not found', path: req.url }));
      } else {
        rq.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
        rq.end('<!doctype html><html><body>the shell</body></html>');
      }
    }).listen(0, '127.0.0.1', () => res(s));
  });
  const jsonHost = await serve('json');
  const htmlHost = await serve('html');
  let fails = 0;
  /* A HOST THAT ANSWERS THE SHELL WITH 200. This is the case the widened /api/* rule could quietly lose: if the
     only thing that changed were "accept 401", a site that answers every missing path with its own page and a 200
     would still be caught here - and if it were not, the widening would be indistinguishable from a gate that
     stopped checking. */
  const serve200 = () => new Promise((res) => {
    const s = http.createServer((req, rq) => {
      if (/^\/api\//.test(req.url)) {
        rq.writeHead(401, { 'content-type': 'application/json; charset=utf-8' });
        rq.end(JSON.stringify({ error: 'missing or wrong API key or session' }));
        return;
      }
      rq.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      rq.end('<!doctype html><html><body>the shell</body></html>');
    }).listen(0, '127.0.0.1', () => res(s));
  });
  const shell200 = await serve200();
  /* THE API RULE ON ITS OWN: every path 404 JSON, except /api/* which is refused with 401 JSON. This host meets the
     contract - the 401 is the point - so the widened rule must return 0 here, and would return 1 if it demanded 404
     from an API path. */
  const serve401 = () => new Promise((res) => {
    const s = http.createServer((req, rq) => {
      const api = /^\/api\//.test(req.url);
      rq.writeHead(api ? 401 : 404, { 'content-type': 'application/json; charset=utf-8' });
      rq.end(JSON.stringify(api ? { error: 'missing or wrong API key or session' } : { error: 'not found' }));
    }).listen(0, '127.0.0.1', () => res(s));
  });
  const api401 = await serve401();
  const cases = [
    ['a host that answers JSON 404s passes', `http://127.0.0.1:${jsonHost.address().port}`, 'json', 0],
    ['a host that answers the shell fails', `http://127.0.0.1:${htmlHost.address().port}`, 'json', 1],
    ['the same shell host passes when the shell is what is expected', `http://127.0.0.1:${htmlHost.address().port}`, 'html', 0],
    ['a host that answers the shell with 200 on a missing path is still caught', `http://127.0.0.1:${shell200.address().port}`, 'json', 1],
    ['an unknown API path refused with 401 before routing is not a defect', `http://127.0.0.1:${api401.address().port}`, 'json', 0],
  ];
  for (const [name, base, expect, want] of cases) {
    const got = await grade(base, expect, MISSING, true);
    if (got === want) console.log(`PASS self-test: ${name} (exit ${got})`);
    else { console.log(`SELF-TEST FAIL: ${name} exited ${got}, expected ${want}`); fails++; }
  }
  jsonHost.close(); htmlHost.close(); shell200.close(); api401.close();
  if (fails) { console.log(`SELF-TEST FAIL: ${fails} of ${cases.length} case(s)`); process.exit(1); }
  console.log(`selftest: all ${cases.length} cases passed`);
  process.exit(0);
}

if (!BASE) { console.error('CANNOT MEASURE: no --base, so nothing was asked anything'); process.exit(3); }
if (!['json', 'html'].includes(EXPECT)) { console.error(`CANNOT MEASURE: --expect is '${EXPECT}', not json or html`); process.exit(3); }
/* THE FIRST READ IS NOT THE DEPLOYMENT. Measured 2026-12-28 on ident-web's deploy 52279458323: the deploy step
   succeeded, the site still answered a missing .json and a missing .js with the shell page and 200, this gate
   refused - and minutes later the same two paths answered 404 application/json. The gate was right about what it
   saw and wrong about what it meant: an edge that has not finished moving reads exactly like a broken handler.
   So a failure is re-read for a bounded window and only the window's end decides. Nothing is skipped and nothing
   is loosened: if the paths are still wrong when the window closes, this exits 1 as before, and a read that
   cannot be made at all is still 3. */
const WAIT = Number(process.env.NOT_FOUND_SETTLE_SECONDS || 60);
const EVERY = Number(process.env.NOT_FOUND_SETTLE_EVERY || 6);
let rc = await grade(BASE, EXPECT, MISSING, false);
if (rc === 1 && WAIT > 0) {
  const started = Date.now();
  const deadline = started + WAIT * 1000;
  let attempt = 1;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, EVERY * 1000));
    attempt += 1;
    const again = await grade(BASE, EXPECT, MISSING, true);
    if (again === 0) {
      console.log(`SETTLED after ${Math.round((Date.now() - started) / 1000)}s and ${attempt} read(s): the first read met the deployment before it finished moving, and the site now answers as the tree does.`);
      rc = 0;
      break;
    }
    if (again === 3) { rc = 3; break; }
  }
  if (rc === 1) console.log(`STILL WRONG after ${Math.round((Date.now() - started) / 1000)}s and ${attempt} read(s): the window closed with the contract unmet, so this is the handler and not the edge.`);
}
process.exit(rc);

async function grade(base, expect, paths, quiet) {
  let bad = 0;
  for (const p of paths) {
    let r, body = '';
    try {
      r = await fetch(base + p, { headers: { 'cache-control': 'no-cache', pragma: 'no-cache' } });
      body = await r.text();
    } catch (e) {
      console.log(`CANNOT MEASURE: ${base}${p} could not be read (${e.message}), so nothing was graded`);
      return 3;
    }
    const type = (r.headers.get('content-type') || 'none');
    const isJson = /json/i.test(type) && /^[\[{]/.test(body.trim());
    /* AN UNKNOWN API PATH IS REFUSED BEFORE ROUTING, AND THAT IS THE CONTRACT. main's ruling, 28 Dec 2026: an
       unauthenticated caller must not be able to tell an unknown /api/* path from a protected one, so 401 is the
       correct answer there and a 404 would enumerate the route table. The gate's job is narrower than "every
       missing path is 404": it is that a path the site does not serve never comes back as the HTML shell with 200.
       So /api/* passes on 401 or 404 with a JSON body, and every other path keeps the strict 404-with-data rule. */
    const apiPath = expect === 'json' && /^\/api\//.test(p);
    const ok = apiPath
      ? ((r.status === 401 || r.status === 404) && isJson)
      : (expect === 'json' ? (r.status === 404 && isJson) : (r.status === 404 && !isJson));
    if (!quiet) console.log(`${ok ? 'PASS' : 'FAIL'} ${p.padEnd(18)} ${r.status} ${type} ${body.length}B ${body.replace(/\s+/g, ' ').slice(0, 60)}`);
    if (!ok) bad++;
  }
  if (!quiet) {
    if (bad) console.log(`${bad} of ${paths.length} path(s) did not meet the contract: expected a 404 that answers ${expect === 'json' ? 'data, not the shell page' : 'the shell page'}`);
    else console.log(`all ${paths.length} path(s) answered as the contract asks - a missing path with 404 and data, an unknown /api/* path refused before routing - so nothing came back as the shell page with 200 (${base})`);
  }
  return bad ? 1 : 0;
}
