#!/usr/bin/env node
// Prove the live LUCID site is the whole site, from outside it.
//
// The deploy saying "Success!" proves a deployment exists, not that the worker is in it. This asks
// the site itself the questions a broken deploy answers wrongly: does /api/health return JSON, does
// /api/chat reach the worker, do the /dl/<os> links redirect to aethon-dl, is /viewer.html the real
// viewer and not the app shell, and which build id does sw.js carry.
//
// Usage:
//   node tools/release/verify-site.mjs --url https://lucid-aethon.pages.dev --product lucid --web lucid-web
//   node tools/release/verify-site.mjs --url https://lucid-aethon.pages.dev --product lucid --expect v73g
// --product has no default and only products with a surface list here are graded (LUCID today); any other
// product is refused with exit 3 rather than graded by LUCID's list.
// Exit code 1 if any check fails. Every line prints the value it read, so the output is the evidence.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { freshRead, withoutBuster } from './fresh-read.mjs';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
/* No default. This gate grades ONE site, and the default used to be LUCID's - so a run with no --url
   silently graded LUCID's site and reported the result as though it were about whatever product the
   caller had in mind. On 2026-12-15 that produced "the live site is not the whole site: /dl/<os>
   redirects to datum-dl" against a host nobody had named, and cost a morning of tracing a redirect on
   the wrong site. A gate that grades one site refuses to guess which. */
/* THE HOST RULE, learned the expensive way on 2026-12-21.
   This check pinned one host by name - aethon-dl.aethongroup.workers.dev - for where /dl/<os> must land.
   The estate legitimately has two: the route host answers live, and the document host (datum-dl.pages.dev)
   serves the same paths from the last generation. When the site's links moved to the document host, every
   link worked and this check called all five dead, for four hours and six runs, on main.
   A check may pin a path and the set of hosts that may answer it. It may not pin one host by name, because
   the day the estate uses the other one, the check starts lying about working links - and a check that lies
   about a working link is worse than no check, since the first thing anyone does is learn to ignore it.
   So: pin the path, name the set, and print which host answered. A host outside the set still fails. */
const BASE = (args.url || '').replace(/\/$/, '');
/* WHICH ROW THIS GATE IS GRADING, and the feed that states what each row should name. The link follow below
   proves a visitor's tap lands at a file; this proves the file is the release the feed says is current. They
   are different questions and a page can pass the first while failing the second - a link that names a tag
   two releases old still resolves to a real file. One feed read answers it for every link. */
const FEED_URL = args.feed || 'https://datum-dl.pages.dev/versions.json';

/* WHAT A RESOLVED URL SAYS IT IS. Three shapes reach a visitor here: the branded /gh/<owner>/<repo>/<tag>/ path,
   github's /releases/download/<tag>/, and the signed asset URL github redirects to, which names no tag at all
   but carries the release in its filename (rscd=attachment; filename=LUCID-1.10.108-release.apk). Read on
   2026-12-21: all three LUCID links on the live shell end at that third shape, so a reader that only knew tags
   would have failed every link - a gate that can never pass. The version is what every shape carries. */
export function versionOfUrl(u) {
  const raw = String(u || '');
  /* Decoded first, because github's signed asset URL percent-encodes the separator: the filename arrives as
     rscd=attachment%3B+filename%3DLUCID-1.10.108-release.apk, where a reader matching the literal "filename="
     finds nothing and calls every working link unreadable. */
  let s = raw;
  try { s = decodeURIComponent(raw); } catch (e) { s = raw; }
  const tag = /\/gh\/[^/]+\/[^/]+\/([^/]+)\//.exec(s) || /\/releases\/download\/([^/]+)\//.exec(s);
  if (tag) {
    const v = /(\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)/.exec(tag[1]);
    if (v) return v[1];
  }
  /* An asset filename carries the version and then more of its own name (LUCID-1.10.108-release.apk,
     LUCID-1.10.108-arm64.dmg), so only the numeric core is the version here - a reader that kept the tail read
     "1.10.108-release.apk" as a version and called three matching links stale. */
  const name = /filename=([^&]+)/.exec(s);
  const from = name ? name[1].replace(/\+/g, ' ').trim() : s.split('?')[0].split('/').pop() || '';
  const v = /(\d+\.\d+\.\d+)/.exec(from);
  return v ? v[1] : null;
}

/* A bare flag, not a --key value pair: the argument loop above pairs every flag with the next word, so
   --selftest arrived as key 'selftest' with the value undefined. And it is dispatched HERE, above the
   expectation checks, because those exit 3 when no --expect is given - which is the first thing the
   self-test does. A self-test that is skipped in silence is the failure this file exists to catch. */
if ((IS_PROGRAM && process.argv.includes('--selftest'))) { await selfTest(); }

/* The refusals below run after --selftest, because the suite proves this file's own cases and names its own
   product in every subprocess it starts; a refusal placed above it would make --selftest unable to run. */
/* NO DEFAULT PRODUCT, for the same reason --url has none. Measured 2026-12-25: a run that named
   https://prism-axd.pages.dev but not the product read LUCID's row out of the feed, checked LUCID's surfaces,
   and printed nine failures about things PRISM never promised - a whole diagnosis about a product the check
   had never been told it was looking at. A default here is a guess dressed as a default, so the caller says. */
const PRODUCT = args.product || '';
if (!PRODUCT) {
  console.error('COULD NOT MEASURE: say which product this site is with --product. This check has no default: a run that named one product\'s host and defaulted the product to another graded a site by a list it never promised, which is the defect this check spent 2026-12-25 learning.');
  process.exit(3);
}
/* WHICH PRODUCTS THIS CHECK MAY GRADE, AND WHY IT REFUSES THE OTHERS. Every row below is one of LUCID's
   surfaces: a chat endpoint, /dl/<os> on the site's own host, a media viewer, a download link written as an
   href. Measured 2026-12-25: pointed at https://prism-axd.pages.dev this printed 3/12, and all nine failures
   were LUCID's list applied to a product that never promised any of it - PRISM has no chat endpoint (its
   worker answers JSON 404 by design), serves no /dl/ path on its own host (its page composes the address on
   datum-dl in JS), has no viewer.html, and carries its build id as CACHE="prism-static-<id>", which
   products.json already declares. A FAIL that means nothing teaches everyone to read FAILs as noise, so a
   product with no list of its own is refused rather than graded by LUCID's. Adding one is a block in
   products.json's `verify` map plus a row here, when somebody actually wants that product graded. */
const GRADED = ['lucid'];
if (!GRADED.includes(PRODUCT)) {
  console.error(`COULD NOT MEASURE: this check grades ${GRADED.join(', ')}'s surfaces - a chat endpoint, /dl/<os> on the site's own host, a viewer, download links written as hrefs - and it has no such list for ${PRODUCT}. Grading ${PRODUCT} by LUCID's list would print failures about surfaces it never promised, which is worse than not grading it: a FAIL that means nothing is how a real FAIL gets ignored.`);
  process.exit(3);
}
/* THE ID IS READ WITH THE PRODUCT'S OWN REGEX. products.json declares it per product - LUCID's sw.js writes
   `const C = "<id>"`, PRISM's writes `CACHE="prism-static-<id>"` - and this check used to hardcode LUCID's, so
   every other product read as "no const C" while its id sat in the file in the shape its own declaration
   names. Same source of truth as build-id.py, so the two cannot disagree about what an id is. */
const BUILD_DOC = (() => {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const spec = JSON.parse(fs.readFileSync(path.join(here, 'products.json'), 'utf8'))[PRODUCT];
    const b = spec && spec.web && spec.web.build;
    if (!b || !b.regex) return null;
    return { file: b.file || 'sw.js', re: new RegExp(b.regex), source: b.regex };
  } catch (e) { return null; }
})();
if (!BUILD_DOC) {
  console.error(`COULD NOT MEASURE: products.json declares no web.build.regex for ${PRODUCT}, so there is no declared shape to read its build id out of - and guessing one product's shape for another is how this check lied about PRISM.`);
  process.exit(3);
}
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

  /* THE TWO REFUSALS THAT CAME OUT OF GRADING PRISM BY LUCID'S LIST, each watched firing. A product that is
     not named is refused rather than defaulted, and a product with no surface list of its own is refused
     rather than graded by another product's - the case exists so neither can quietly become a default again. */
  expect3('no --product is a refusal, not a default', ['--url', 'http://127.0.0.1:1', '--expect', 'v0000'], 'say which product this site is with --product');
  expect3('a product with no surface list of its own is refused, not graded by LUCID\'s', ['--url', 'http://127.0.0.1:1', '--product', 'prism', '--expect', 'v0000'], 'no such list for prism');
  expect3('no --expect is a refusal, not a guess', ['--url', 'http://127.0.0.1:1', '--product', 'lucid'], 'no --expect given');
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-'));
  expect3('a --web tree with no sw.js is a refusal', ['--url', 'http://127.0.0.1:1', '--product', 'lucid', '--web', empty, '--expect', 'v0000'], 'has no sw.js');

  // The feed the stub serves: the live one, read once, so the version comparison is exercised against the
  // same rows the real gate compares. The stale copy exists so the comparison can be shown to fail.
  let liveFeed = null;
  const getFeed = async () => {
    if (liveFeed !== null) return liveFeed;
    try {
      const r = await freshRead('https://datum-dl.pages.dev/versions.json', { headers: { 'user-agent': 'verify-site-selftest' } });
      liveFeed = r.ok ? await r.json() : null;
    } catch (e) { liveFeed = null; }
    return liveFeed;
  };

  // Which host the stub's /dl/<os> hands the visitor to: the route host, the document host, or a stranger.
  let stubTarget = 'route';

  // A stub site: everything this script asks for, with an id that is not the one expected.
  const server = http.createServer(async (req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, build: 'vSTUB1' })); return; }
    if (url === '/api/chat') { res.writeHead(400); res.end('bad json'); return; }
    if (url === '/sw.js') { res.writeHead(200, { 'cache-control': 'no-cache' }); res.end('const C = "vSTUB1";'); return; }
    if (url === '/viewer.html') { res.writeHead(200); res.end('<div id="m">viewer</div>'); return; }
    // The real route's own host: the checks assert the redirect lands on the download worker, so a stub
    // pointing anywhere else fails them for the wrong reason and the control case proves nothing.
    if (url.startsWith('/dl/')) {
      const host = stubTarget === 'datum' ? 'https://datum-dl.pages.dev'
        : stubTarget === 'foreign' ? 'https://evil.example'
          : 'https://aethon-dl.aethongroup.workers.dev';
      res.writeHead(302, { location: `${host}/latest/lucid/` + url.slice(4) }); res.end(''); return;
    }
    if (url === '/versions.json' || url === '/versions-stale.json') {
      const f = await getFeed();
      if (!f) { res.writeHead(503); res.end('no feed'); return; }
      const copy = JSON.parse(JSON.stringify(f));
      if (url === '/versions-stale.json') {
        const rows = (copy.products && copy.products.lucid && copy.products.lucid.platforms) || {};
        for (const k of Object.keys(rows)) if (rows[k].version) rows[k].version = '0.0.1';
      }
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(copy)); return;
    }
    if (url === '/') { res.writeHead(200); res.end('<a href="/dl/android">a</a><a href="/dl/mac">m</a><a href="/dl/mac-intel">i</a>'); return; }
    res.writeHead(404); res.end('no');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    // Asynchronous, because the stub server lives in THIS process: spawnSync would block the event loop
    // and the server could never answer the child, which is how the first version of this case hung.
    const r = await new Promise((resolve) => {
      const cp = spawn(process.execPath, [self, '--url', `http://127.0.0.1:${port}`, '--product', 'lucid', '--expect', 'vOTHER', '--feed', `http://127.0.0.1:${port}/versions.json`], { encoding: 'utf8' });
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
      const cp = spawn(process.execPath, [self, '--url', `http://127.0.0.1:${port}`, '--product', 'lucid', '--expect', 'vSTUB1', '--feed', `http://127.0.0.1:${port}/versions.json`], { encoding: 'utf8' });
      let out = '';
      cp.stdout.on('data', (d) => { out += d; });
      cp.stderr.on('data', (d) => { out += d; });
      cp.on('close', (status) => resolve({ status, out }));
    });
    if (ok.status !== 0) { console.log(`FAIL the same stub with the id it carries must pass: exit ${ok.status}`); console.log(ok.out.split('\n').filter((l) => l.startsWith('FAIL')).join('\n')); failed++; }
    else console.log('PASS the same stub with the id it carries passes: the disagreement case is a comparison, not a wall');

    // The feed comparison: the same site and the same links, with a feed whose lucid versions are older than
    // the builds the links hand over. The resolve assertion must still pass - a stale link resolves fine,
    // which is why this assertion exists - and only the feed comparison may fail, naming both values.
    const stale = await new Promise((resolve) => {
      const cp = spawn(process.execPath, [self, '--url', `http://127.0.0.1:${port}`, '--product', 'lucid', '--expect', 'vSTUB1', '--feed', `http://127.0.0.1:${port}/versions-stale.json`], { encoding: 'utf8' });
      let out = '';
      cp.stdout.on('data', (d) => { out += d; });
      cp.stderr.on('data', (d) => { out += d; });
      cp.on('close', (status) => resolve({ status, out }));
    });
    const staleFail = /FAIL the page's (android|mac|mac-intel) link hands over the build the feed states: it hands over (\d+\.\d+\.\d+) and the feed states 0\.0\.1/.exec(stale.out);
    const resolveStillPassed = (stale.out.match(/PASS the page's (android|mac|mac-intel) link resolves/g) || []).length === 3;
    if (stale.status !== 1) { console.log(`FAIL a feed whose versions are older than the links: exit ${stale.status}, expected 1`); failed++; }
    else if (!staleFail) { console.log(`FAIL the stale feed was not named with both versions: ${stale.out.split('\n').filter((l) => l.startsWith('FAIL')).join(' | ') || stale.out.trim().split('\n')[0]}`); failed++; }
    else if (!resolveStillPassed) { console.log('FAIL the stale case failed the resolve assertion too, so it does not isolate the feed comparison'); failed++; }
    else console.log(`PASS a stale feed fails only the build comparison, naming ${staleFail[2]} against 0.0.1 while all three links still resolve`);

    /* The route host: the site moved /dl/<os> from the route host to the document host and this check, pinning
       the old one, stayed red for six runs while every link worked. Both must be accepted, and a stranger must
       not be - so the same stub is run twice, once handing over to datum-dl and once to evil.example. */
    const withTarget = async (target) => {
      stubTarget = target;
      const r = await new Promise((resolve) => {
        const cp = spawn(process.execPath, [self, '--url', `http://127.0.0.1:${port}`, '--product', 'lucid', '--expect', 'vSTUB1', '--feed', `http://127.0.0.1:${port}/versions.json`], { encoding: 'utf8' });
        let out = '';
        cp.stdout.on('data', (d) => { out += d; });
        cp.stderr.on('data', (d) => { out += d; });
        cp.on('close', (status) => resolve({ status, out }));
      });
      stubTarget = 'route';
      return r;
    };
    const datum = await withTarget('datum');
    if (datum.status !== 0) { console.log(`FAIL a redirect to the document host must count as live: exit ${datum.status}`); console.log(datum.out.split('\n').filter((l) => l.startsWith('FAIL')).join('\n')); failed++; }
    else if (!/PASS \/dl\/mac is live or off as the site says: live on datum-dl\.pages\.dev/.test(datum.out)) { console.log('FAIL the document host passed without being named in the line'); failed++; }
    else console.log('PASS a redirect to the document host counts as live and the line names the host that answered');

    const foreign = await withTarget('foreign');
    const foreignFail = /FAIL \/dl\/windows is live or off as the site says: status 302, location https:\/\/evil\.example/.exec(foreign.out);
    if (foreign.status !== 1) { console.log(`FAIL a redirect to a stranger: exit ${foreign.status}, expected 1`); failed++; }
    else if (!foreignFail) { console.log(`FAIL the stranger host was not named: ${foreign.out.split('\n').filter((l) => l.startsWith('FAIL')).join(' | ')}`); failed++; }
    else console.log('PASS a redirect to a host that is not the estate\'s fails, naming it');
  } finally { server.close(); }

  console.log(failed ? `selftest FAILED: ${failed} case(s)` : 'selftest passed: no --product refuses instead of defaulting and a product with no surface list of its own is refused rather than graded by another product, no --expect refuses, a --web tree with no sw.js refuses, a site whose sw.js disagrees with the expected id fails with both values printed, the same stub passes on the id it carries, a stale feed fails only the build comparison while every link still resolves, the document host counts as live and is named, and a host outside that set fails');
  process.exit(failed ? 1 : 0);
}


const results = [];
/* WHO IS ASKING: a fetch with no User-Agent arrives at the worker as "node", so an hour of /latest
   traffic cannot be attributed to any script. Measured 2026-12-21: 20,605 of 27,323 requests in one hour
   carried exactly that, across 300 distinct /latest paths. */
const UA = 'aethon-verify-site/1.0';
const record = (ok, name, detail) => { results.push({ ok, name }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); };

async function get(p, opts = {}) {
  const r = await freshRead(BASE + p, { redirect: 'manual', ...opts, headers: { 'user-agent': UA, ...((opts && opts.headers) || {}) } });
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
  /* THREE ANSWERS, THREE FACTS, and the old sentence collapsed them into one. Measured 2026-12-25 against
     PRISM, whose worker has no chat endpoint and answers JSON 404 by design: the row read "does not reach the
     worker" about a response the worker wrote - the opposite of what happened. A check that describes a fact
     as its opposite sends the next reader to the wrong place, which is the whole failure mode this file is
     about. So: 405 means a static server answered, a JSON body naming the service means the worker answered,
     and anything else is a request that did not reach a worker this can recognise. */
  const fromWorker = /json/.test(r.headers.get('content-type') || '') && /"service"\s*:/.test(r.body);
  record(ok, '/api/chat reaches the worker',
    ok ? `status ${r.status}, body ${r.body.slice(0, 80).replace(/\s+/g, ' ')}`
      : r.status === 405 ? `status 405 from a static file server, so this deployment carries no _worker.js - the request never reached a worker`
        : fromWorker ? `reached the worker, which answered ${r.status} ${r.body.slice(0, 80).replace(/\s+/g, ' ')} - this product's worker owns no /api/chat, so this row is about LUCID's API rather than this product's`
          : `status ${r.status}, body ${r.body.slice(0, 80).replace(/\s+/g, ' ')} - not a worker answer this can recognise`);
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
    /* The site's route echoes the query it was asked with, so our buster comes back in Location. It is ours,
       not the site's, and a row that prints it would name a parameter no reader can act on. */
    const loc = withoutBuster(r.headers.get('location') || '');
    /* The host the site's route hands the visitor to, and the path it must land on. Read on 2026-12-21: the
       site's /dl/<os> had moved from the route host (aethon-dl.aethongroup.workers.dev) to the document host
       (datum-dl.pages.dev) and this check, which pinned the old host, had been red for six runs while every
       link worked. Both are the estate's own hosts and the path is still pinned, so a redirect to either is
       live; a redirect anywhere else is not, and the detail line names which host answered. */
    const ROUTER_HOSTS = ['aethon-dl.aethongroup.workers.dev', 'datum-dl.pages.dev'];
    const toRouter = (u) => {
      try { const x = new URL(u); return ROUTER_HOSTS.includes(x.host) && x.pathname === `/latest/lucid/${os}`; }
      catch (e) { return false; }
    };
    const live = /^30[1278]$/.test(String(r.status)) && toRouter(loc);
    const off = r.status === 404 && /unknown platform/i.test(r.body);
    const detail = live
      ? `live on ${new URL(loc).host}: ${r.status} -> ${loc}`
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
  let feed = null;
  try {
    const fr = await freshRead(FEED_URL, { headers: { 'user-agent': UA } });
    feed = fr.ok ? await fr.json() : null;
  } catch (e) { feed = null; }
  const feedRow = (id) => {
    const p = feed && feed.products && feed.products[PRODUCT];
    const row = p && p.platforms && p.platforms[id];
    return row ? { tag: row.tag || null, version: row.version || null } : null;
  };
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
        const r = await freshRead(cur, { redirect: 'manual', headers: { 'user-agent': UA } });
        const loc = r.headers.get('location') || '';
        last = { status: r.status, ct: r.headers.get('content-type') || '' };
        if (/^30[1278]$/.test(String(r.status)) && loc) { cur = withoutBuster(new URL(loc, cur).toString()); continue; }
        if (r.body) { try { await r.body.cancel(); } catch (e) {} }
        break;
      }
    } catch (e) { err = e.message; }
    const atRelease = /^https:\/\/github\.com\/[^ ]*\/releases\/download\/[^ ]+$/.test(cur);
    const isFile = last.status === 200 && /octet-stream|android\.package-archive|diskimage|dmg|msdownload|zip/.test(last.ct);
    /* THE TAG IT LANDS ON, AGAINST THE TAG THE FEED STATES. Added 2026-12-21: the follow above proves a file
       is there, not that it is the current release - a link naming a tag two releases old resolves fine and
       hands the visitor the old build. One feed read makes that visible for every link on the page. */
    const row = feedRow(id);
    const landedV = versionOfUrl(cur);
    const ok = Boolean(row && row.version) && Boolean(landedV) && landedV === String(row.version).split('-')[0];
    record(ok,
      `the page's ${id} link hands over the build the feed states`,
      !feed ? `the feed at ${FEED_URL} could not be read, so which build this link should hand over was not measured`
        : !row || !row.version ? `the feed states no version for ${PRODUCT}/${id}, so this link's build was not compared`
          : !landedV ? `the link ended at ${cur.slice(0, 160)}, which names no version this reader can read (the feed states ${row.version})`
            : ok ? `${landedV} (feed tag ${row.tag || 'not stated'})`
              : `it hands over ${landedV} and the feed states ${row.version} (${row.tag || 'no tag'})`);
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
  const r = await freshRead(BASE + '/viewer.html', { redirect: 'follow', headers: { 'user-agent': UA } });
  const body = await r.text();
  const isViewer = /id="m"/.test(body) && !/name="lucid-build"/.test(body);
  record(r.status === 200 && isViewer, '/viewer.html is the real viewer file', `status ${r.status} at ${withoutBuster(r.url)}, ${body.length} bytes, ${isViewer ? 'the viewer' : 'the app shell (file missing from the deployment)'}`);
} catch (e) { record(false, '/viewer.html is the real viewer file', `request failed: ${e.message}`); }

// 5. sw.js: the service worker browsers will install, and the build id the rest of the pipeline reads.
try {
  const r = await get('/' + BUILD_DOC.file);
  const m = BUILD_DOC.re.exec(r.body);
  const ok = r.status === 200 && m && (!expect || m[1] === expect);
  record(ok, `/${BUILD_DOC.file} carries the expected build id`,
    `status ${r.status}, ${r.body.length} bytes, ${m ? `id "${m[1]}"` : `nothing matching products.json's ${BUILD_DOC.source}`}${expect ? `, expected "${expect}"` : ''}`);
  const cc = r.headers.get('cache-control') || '';
  record(!/s-maxage=(3[0-9]{5,}|[4-9][0-9]{5,})/.test(cc), `/${BUILD_DOC.file} is not edge-cached for days`, `cache-control ${cc || '(none)'}`);
} catch (e) { record(false, `/${BUILD_DOC.file} carries the expected build id`, `request failed: ${e.message}`); }

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed on ${BASE}`);
if (failed.length) {
  // "failed:" in front of the list, because without it the sentence reads as the list of things this
  // check looks at rather than the list of things that did not hold - main read it that way on
  // 2026-12-14 and asked which of the three had failed when the answer was all three.
  console.error(`FAIL the live site is not the whole site - failed: ${failed.map((f) => f.name).join('; ')}`);
  process.exit(1);
}
