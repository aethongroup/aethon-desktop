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
const BASE = (args.url || 'https://lucid-aethon.pages.dev').replace(/\/$/, '');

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

const results = [];
const record = (ok, name, detail) => { results.push({ ok, name }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); };

async function get(p, opts = {}) {
  const r = await fetch(BASE + p, { redirect: 'manual', ...opts });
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
  const ids = [...new Set([...shell.body.matchAll(/href="\/dl\/([a-z0-9-]+)"/g)].map((m) => m[1]))];
  record(ids.length > 0, 'the shell carries download links to check', ids.length ? ids.join(', ') : 'no /dl/ links found in the shell');
  for (const id of ids) {
    const r = await get(`/dl/${id}`);
    const loc = r.headers.get('location') || '';
    const live = /^30[1278]$/.test(String(r.status)) && new RegExp(`^https://aethon-dl\\.aethongroup\\.workers\\.dev/latest/lucid/${id}$`).test(loc);
    record(live, `/dl/${id} is live, because the page links to it`, `status ${r.status}, location ${loc || '(none)'}, body ${r.body.slice(0, 60).replace(/\s+/g, ' ')}`);
  }
} catch (e) { record(false, 'the shell carries download links to check', `request failed: ${e.message}`); }

// 4. viewer.html must be the viewer, not the app shell Pages falls back to for a missing file.
//    Pages answers /viewer.html with a 308 to the clean /viewer, so follow it and judge the body.
try {
  const r = await fetch(BASE + '/viewer.html', { redirect: 'follow' });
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
  console.error(`FAIL the live site is not the whole site: ${failed.map((f) => f.name).join('; ')}`);
  process.exit(1);
}
