#!/usr/bin/env node
// Prove the live LUCID site is the whole site, from outside it.
//
// The deploy saying "Success!" proves a deployment exists, not that the worker is in it. This asks
// the site itself the questions a broken deploy answers wrongly: does /api/health return JSON, does
// /api/chat reach the worker, do the /dl/<os> links redirect to aethon-dl, is /viewer.html the real
// viewer and not the app shell, and which build id does sw.js carry.
//
// Usage:
//   node tools/release/verify-site.mjs --url https://lucid-aethon.pages.dev --web lucid-web
//   node tools/release/verify-site.mjs --url https://lucid-aethon.pages.dev --expect v73g
// Exit code 1 if any check fails. Every line prints the value it read, so the output is the evidence.

import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
/* No default. This gate grades ONE site, and the default used to be LUCID's - so a run with no --url
   silently graded LUCID's site and reported the result as though it were about whatever product the
   caller had in mind. On 2026-12-15 that produced "the live site is not the whole site: /dl/<os>
   redirects to datum-dl" against a host nobody had named, and cost a morning of tracing a redirect on
   the wrong site. A gate that grades one site refuses to guess which. */
const BASE = (args.url || '').replace(/\/$/, '');

/* A bare flag, not a --key value pair: the argument loop above pairs every flag with the next word, so
   --selftest arrived as key 'selftest' with the value undefined. And it is dispatched HERE, above the
   expectation checks, because those exit 3 when no --expect is given - which is the first thing the
   self-test does. A self-test that is skipped in silence is the failure this file exists to catch. */
if (process.argv.includes('--selftest')) { await selfTest(); }
if (!BASE) {
  console.error('COULD NOT MEASURE: no --url given, so which site this run grades is unknown. This gate grades one site and will not guess: pass --url <site>.');
  process.exit(3);
}


/* The expected id comes from the tree, derived the way the deploy derives it - never from the checked-in
   sw.js. That file's `const C` is a pre-stamp placeholder: the deploy overwrites it with the id the tree
   hashes to, so reading it here made the guard compare the live site against a number that no deploy ever
   serves. It failed on every commit, and the temptation with a check that always fails is to relax it. */
let expect = args.expect || null;
if (!expect) {
  console.error('COULD NOT MEASURE: no --expect given. Derive the id from the tree first:');
  console.error('  B=$(python3 tools/release/build-id.py lucid --from-tree lucid-web)');
  console.error('  node tools/release/verify-site.mjs --url <site> --expect "$B"');
  console.error('The checked-in sw.js is not a source for this: its const C is a placeholder the deploy replaces.');
  process.exit(3);
}
if (args.web && !fs.existsSync(path.join(path.resolve(args.web), 'sw.js'))) {
  console.error(`COULD NOT MEASURE: --web ${args.web} has no sw.js, so there is no tree to compare against`);
  process.exit(3);
}

/* A refusal nobody has watched fire is a refusal being trusted on faith. Each of the three ways this
   script can refuse has a case here that makes it happen, and the cases run in CI beside the build-line
   self-test. The third one runs a stub site whose sw.js disagrees with the expected id, so the comparison
   itself is exercised rather than only the argument checks. */
async function selfTest() {
  const { spawnSync, spawn } = await import('node:child_process');
  const os = await import('node:os');
  const http = await import('node:http');
  const self = new URL(import.meta.url).pathname;
  let failed = 0;
  const run = (argv) => spawnSync(process.execPath, [self, ...argv], { encoding: 'utf8' });
  const expect3 = (label, argv, needle) => {
    const r = run(argv);
    const out = (r.stdout || '') + (r.stderr || '');
    if (r.status !== 3) { console.log(`FAIL ${label}: exit ${r.status}, expected 3`); failed++; return; }
    if (!out.includes(needle)) { console.log(`FAIL ${label}: exit 3 but the reason did not name it (${out.trim().split('\n')[0]})`); failed++; return; }
    console.log(`PASS ${label}: exit 3, "${needle}"`);
  };

  expect3('no --expect is a refusal, not a guess', ['--url', 'http://127.0.0.1:1'], 'no --expect given');
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  expect3('a --web tree with no sw.js is a refusal', ['--url', 'http://127.0.0.1:1', '--web', empty, '--expect', 'v0000'], 'has no sw.js');

  // A stub site: everything this script asks for, with an id that is not the one expected.
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, build: 'vSTUB1' })); return; }
    if (url === '/api/chat') { res.writeHead(400); res.end('bad json'); return; }
    if (url === '/sw.js') { res.writeHead(200, { 'cache-control': 'no-cache' }); res.end('const C = "vSTUB1";'); return; }
    if (url === '/viewer.html') { res.writeHead(200); res.end('<div id="m">viewer</div>'); return; }
    // The real route's own host: the checks assert the redirect lands on the download worker, so a stub
    // pointing anywhere else fails them for the wrong reason and the control case proves nothing.
    if (url.startsWith('/dl/')) { res.writeHead(302, { location: 'https://aethon-dl.aethongroup.workers.dev/latest/lucid/' + url.slice(4) }); res.end(''); return; }
    if (url === '/') { res.writeHead(200); res.end('<a href="/dl/android">a</a><a href="/dl/mac">m</a><a href="/dl/mac-intel">i</a>'); return; }
    res.writeHead(404); res.end('no');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    // Asynchronous, because the stub server lives in THIS process: spawnSync would block the event loop
    // and the server could never answer the child, which is how the first version of this case hung.
    const r = await new Promise((resolve) => {
      const cp = spawn(process.execPath, [self, '--url', `http://127.0.0.1:${port}`, '--expect', 'vOTHER'], { encoding: 'utf8' });
      let out = '';
      cp.stdout.on('data', (d) => { out += d; });
      cp.stderr.on('data', (d) => { out += d; });
      cp.on('close', (status) => resolve({ status, out }));
    });
    const out = r.out;
    if (r.status !== 1) { console.log(`FAIL a site whose sw.js disagrees with the expected id: exit ${r.status}, expected 1`); failed++; }
    else if (!/FAIL \/sw\.js carries the expected build id: .*vSTUB1.*vOTHER/.test(out)) { console.log(`FAIL the disagreement was not printed with both values: ${out.trim().split('\n').find((l) => l.startsWith('FAIL')) || out.trim().split('\n')[0]}`); failed++; }
    else console.log('PASS a site whose sw.js disagrees with the expected id: exit 1, both values printed');

    // The control. A case that fails on everything proves nothing about the comparison; the same stub with
    // the id it actually carries must pass, or the case above is just a wall.
    const ok = await new Promise((resolve) => {
      const cp = spawn(process.execPath, [self, '--url', `http://127.0.0.1:${port}`, '--expect', 'vSTUB1'], { encoding: 'utf8' });
      let out = '';
      cp.stdout.on('data', (d) => { out += d; });
      cp.stderr.on('data', (d) => { out += d; });
      cp.on('close', (status) => resolve({ status, out }));
    });
    if (ok.status !== 0) { console.log(`FAIL the same stub with the id it carries must pass: exit ${ok.status}`); console.log(ok.out.split('\n').filter((l) => l.startsWith('FAIL')).join('\n')); failed++; }
    else console.log('PASS the same stub with the id it carries passes: the disagreement case is a comparison, not a wall');
  } finally { server.close(); }

  console.log(failed ? `selftest FAILED: ${failed} case(s)` : 'selftest passed: no --expect refuses, a --web tree with no sw.js refuses, a site whose sw.js disagrees with the expected id fails with both values printed, and the same stub passes on the id it carries');
  process.exit(failed ? 1 : 0);
}


const results = [];
/* WHO IS ASKING: a fetch with no User-Agent arrives at the worker as "node", so an hour of /latest
   traffic cannot be attributed to any script. Measured 2026-12-21: 20,605 of 27,323 requests in one hour
   carried exactly that, across 300 distinct /latest paths. */
const UA = 'aethon-verify-site/1.0';
const record = (ok, name, detail) => { results.push({ ok, name }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); };

async function get(p, opts = {}) {
  const r = await fetch(BASE + p, { redirect: 'manual', ...opts, headers: { 'user-agent': UA, ...((opts && opts.headers) || {}) } });
  const body = await r.text();
  return { status: r.status, headers: r.headers, body };
}

// 1. /api/health: the worker answers, in JSON, and names the build it is serving.
try {
  const r = await get('/api/health');
  const ct = r.headers.get('content-type') || '';
  let j = null;
  try { j = JSON.parse(r.body); } catch (e) {}
  const ok = r.status === 200 && /json/.test(ct) && j && j.ok === true && typeof j.build === 'string';
  record(ok, '/api/health answers JSON from the worker', `status ${r.status}, content-type ${ct || '(none)'}, body ${r.body.slice(0, 120).replace(/\s+/g, ' ')}`);
  if (ok && expect) record(j.build === expect, '/api/health build matches the tree', `serving ${j.build}, expected ${expect}`);
} catch (e) { record(false, '/api/health answers JSON from the worker', `request failed: ${e.message}`); }

// 2. /api/chat: bad JSON must reach the worker and be rejected by it (400). 405 means a static file
//    server answered, which is the signature of a deploy with no _worker.js.
try {
  const r = await get('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'not-json' });
  const ok = r.status === 400 && /bad json/.test(r.body);
  record(ok, '/api/chat reaches the worker', `status ${r.status}, body ${r.body.slice(0, 80).replace(/\s+/g, ' ')}${r.status === 405 ? ' (405 = static file server: no _worker.js in this deployment)' : ''}`);
} catch (e) { record(false, '/api/chat reaches the worker', `request failed: ${e.message}`); }

// 3. The download links are asserted in whichever state the site itself says they are in, because a
//    route the site has switched off is a correct site, not a broken one. There are exactly two
//    acceptable answers and the site has to give one of them: a live route redirects to aethon-dl with
//    this exact platform on the end, and a route the site has turned off answers its own "unknown
//    platform" 404. Anything else fails in either state - a 200 is the app shell, a redirect anywhere
//    but aethon-dl is the dead-host failure, and a 404 with a different body is a route that is broken
//    rather than switched off. So re-enabling a route badly fails here instead of passing quietly.
/* 2026-12-15, recorded so nobody traces this twice. A run of this gate with no --url graded LUCID's
   site by its old default and reported all five /dl/<os> paths as "redirects to datum-dl", which reads
   as a site forwarding a person's download through a second host. Re-measured the same morning against
   the same host, all five answered 302 to https://aethon-dl.aethongroup.workers.dev/latest/lucid/<os> -
   the accepted state below - and the gate passed 15/15. The earlier run had seen a stale edge copy.
   The chain it described would have been a real defect, not a design: datum-dl's bare /dl/<os> answers
   302 to aethon-dl's /dl/<os>, and aethon-dl answers 400 to that, so a bare platform path is not a valid
   router shape. --url is required now, so a run cannot grade a site nobody named. */
for (const os of ['windows', 'mac', 'mac-intel', 'linux', 'android']) {
  try {
    const r = await get(`/dl/${os}`);
    const loc = r.headers.get('location') || '';
    const live = /^30[1278]$/.test(String(r.status)) && new RegExp(`^https://aethon-dl\\.aethongroup\\.workers\\.dev/latest/lucid/${os}$`).test(loc);
    const off = r.status === 404 && /unknown platform/i.test(r.body);
    const detail = live
      ? `live: ${r.status} -> ${loc}`
      : off
        ? `off, as the site says: 404 "${r.body.trim().slice(0, 40)}"`
        : `status ${r.status}, location ${loc || '(none)'}, body ${r.body.slice(0, 60).replace(/\s+/g, ' ')}`;
    record(live || off, `/dl/${os} is live or off as the site says`, detail);
  } catch (e) { record(false, `/dl/${os} is live or off as the site says`, `request failed: ${e.message}`); }
}

// 3b. Every download link the page itself offers has to be live. The loop above accepts a route the site
//     has switched off, which is right for a platform the page no longer offers and wrong for one it does:
//     /dl/android was absent from the site's own list while index.html still carried an Android button
//     (hidden until the page's script reveals it), so the check printed "off, as the site says" and the
//     Android visitor got a 404 from the one link built for them. The page's own links are the contract,
//     so they are read out of the shell and every one of them has to resolve.
try {
  const shell = await get('/');
  // Both shapes of link are read, and what is fetched is the URL the page actually carries. Since
  // 2026-12-14 the page names the downloads host absolutely (https://datum-dl.pages.dev/dl/lucid/<os>)
  // because a relative /dl/<os> resolved against this host and answered 404 here. A reader that only
  // matched href="/dl/<os>" then found no links at all: it printed "no /dl/ links found in the shell",
  // which named the page for a fault in the reader, and it skipped every per-link check below it - the
  // checks that exist because an Android visitor once got a 404 from the one button built for them.
  const links = [...new Map([...shell.body.matchAll(/href="((?:https:\/\/datum-dl\.pages\.dev)?\/dl\/(?:lucid\/)?([a-z0-9-]+))"/g)]
    .map((m) => [m[2], { href: m[1], id: m[2] }])).values()];
  record(links.length > 0, 'the shell carries download links to check', links.length ? links.map((l) => l.id).join(', ') : 'no /dl/ links found in the shell');
  for (const { href, id } of links) {
    // What "resolves" means here is the question the visitor's tap asks: does this link end at a file?
    // Enumerating the hosts it may pass through was the first attempt and it was wrong in the same way the
    // old regex was - the downloads host hands mac to the router's /dl/lucid/mac, the router hands it to the
    // release, and a check that only knew one of those shapes called a working link broken. So the hops are
    // followed (bounded) and the verdict is about where they end: a release asset, or a 200 that is a file.
    let cur = href.startsWith('http') ? href : BASE + href;
    let hops = 0, last = { status: 0, ct: '' }, err = '';
    try {
      for (; hops < 5; hops++) {
        const r = await fetch(cur, { redirect: 'manual', headers: { 'user-agent': UA } });
        const loc = r.headers.get('location') || '';
        last = { status: r.status, ct: r.headers.get('content-type') || '' };
        if (/^30[1278]$/.test(String(r.status)) && loc) { cur = new URL(loc, cur).toString(); continue; }
        if (r.body) { try { await r.body.cancel(); } catch (e) {} }
        break;
      }
    } catch (e) { err = e.message; }
    const atRelease = /^https:\/\/github\.com\/[^ ]*\/releases\/download\/[^ ]+$/.test(cur);
    const isFile = last.status === 200 && /octet-stream|android\.package-archive|diskimage|dmg|msdownload|zip/.test(last.ct);
    record(!err && (atRelease || isFile),
      `the page's ${id} link resolves`,
      err ? `request failed: ${err}`
        : `ended at ${cur} (status ${last.status}${last.ct ? ', ' + last.ct : ''}) after ${hops} hop(s)`
          + (last.status === 200 && !isFile ? ' - a 200 that is not a file is the app shell' : ''));
  }
} catch (e) { record(false, 'the shell carries download links to check', `request failed: ${e.message}`); }

// 4. viewer.html must be the viewer, not the app shell Pages falls back to for a missing file.
//    Pages answers /viewer.html with a 308 to the clean /viewer, so follow it and judge the body.
try {
  const r = await fetch(BASE + '/viewer.html', { redirect: 'follow', headers: { 'user-agent': UA } });
  const body = await r.text();
  const isViewer = /id="m"/.test(body) && !/name="lucid-build"/.test(body);
  record(r.status === 200 && isViewer, '/viewer.html is the real viewer file', `status ${r.status} at ${r.url}, ${body.length} bytes, ${isViewer ? 'the viewer' : 'the app shell (file missing from the deployment)'}`);
} catch (e) { record(false, '/viewer.html is the real viewer file', `request failed: ${e.message}`); }

// 5. sw.js: the service worker browsers will install, and the build id the rest of the pipeline reads.
try {
  const r = await get('/sw.js');
  const m = /const C = "([^"]+)"/.exec(r.body);
  const ok = r.status === 200 && m && (!expect || m[1] === expect);
  record(ok, '/sw.js carries the expected build id', `status ${r.status}, ${r.body.length} bytes, ${m ? `const C = "${m[1]}"` : 'no const C'}${expect ? `, expected "${expect}"` : ''}`);
  const cc = r.headers.get('cache-control') || '';
  record(!/s-maxage=(3[0-9]{5,}|[4-9][0-9]{5,})/.test(cc), '/sw.js is not edge-cached for days', `cache-control ${cc || '(none)'}`);
} catch (e) { record(false, '/sw.js carries the expected build id', `request failed: ${e.message}`); }

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed on ${BASE}`);
if (failed.length) {
  // "failed:" in front of the list, because without it the sentence reads as the list of things this
  // check looks at rather than the list of things that did not hold - main read it that way on
  // 2026-12-14 and asked which of the three had failed when the answer was all three.
  console.error(`FAIL the live site is not the whole site - failed: ${failed.map((f) => f.name).join('; ')}`);
  process.exit(1);
}
