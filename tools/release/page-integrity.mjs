#!/usr/bin/env node
/* Two static checks worth having before a deploy, taken from the v84 pack's QA suite and narrowed to the
 * parts that measure the app rather than a copy of the app.
 *
 * 1. Every inline script on the page compiles. A single broken script in a 500 KB page is invisible until a
 *    user's feature silently stops working, and this costs a second to rule out.
 * 2. The service worker's cache name is a real build number, and it is newer than the one in the last
 *    released payload. A cache name that does not move means a deploy does not invalidate the old cache for
 *    anyone who already has the app - the quiet version of shipping nothing.
 *
 * Deliberately NOT taken from that suite: its pattern assertions (`assert.match(html, /function activeMediaAt/)`)
 * and its habit of re-implementing the logic inside the test. Those check that a string exists, or that a
 * copy of the code behaves, not that the app behaves - the failure mode that let a probe read the wrong
 * subject all day today.
 *
 * Run: node tools/release/page-integrity.mjs [app dir] [previous payload tag]
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const app = process.argv[2] || 'prism/desk-src/app';
const prevTag = process.argv[3] || '';
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(app, 'sw.js'), 'utf8');

let failed = 0;

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter((m) => !/\bsrc=/.test(m[1]) && !/type="text\/plain"/.test(m[1]))
  .map((m) => m[2])
  .filter((s) => s.trim());
let bad = 0;
for (const [i, source] of scripts.entries()) {
  try { new vm.Script(source, { filename: `inline-${i}.js` }); }
  catch (e) { bad++; console.error(`FAIL inline script ${i}: ${e.message}`); }
}
if (bad) failed++;
console.log(`inline scripts: ${scripts.length} compiled, ${bad} broken`);

const cache = /prism-static-v(\d+)/.exec(sw);
if (!cache) { console.error('FAIL: the service worker has no prism-static-vNNN cache name'); failed++; }
else console.log(`service worker cache: prism-static-v${cache[1]}`);
/* The build stamp: the source tree must carry the placeholder, so nobody can hardcode a number that drifts
   the first time the cache name moves; a directory about to be deployed must carry the build it is. */
{
  const page = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const stamp = /<meta name="build" content="([^"]*)">/.exec(page);
  const requireStamp = process.argv.includes('--require-stamp');
  if (!stamp) {
    console.error('FAIL: index.html carries no <meta name="build"> - a browser cannot say which build it holds');
    failed++;
  } else if (requireStamp && cache && stamp[1] !== 'v' + cache[1]) {
    console.error(`FAIL: build stamp says ${stamp[1]} but the service worker cache name is v${cache[1]}`);
    failed++;
  } else if (!requireStamp && stamp[1] !== 'unstamped') {
    console.error(`FAIL: the source tree carries build ${stamp[1]}; it must carry the placeholder "unstamped" and be stamped at build time`);
    failed++;
  } else console.log(`build stamp: ${stamp[1]}${requireStamp ? ' (required to match the cache name)' : ' (placeholder, stamped at build time)'}`);
}

if (prevTag && cache) {
  const man = `/tmp/prev-payload-manifest.json`;
  if (fs.existsSync(man)) {
    const prev = JSON.parse(fs.readFileSync(man, 'utf8'));
    const prevBuild = String(prev.web_build || '').replace(/^v/, '');
    if (prevBuild && Number(cache[1]) <= Number(prevBuild)) {
      console.error(`FAIL: cache name v${cache[1]} is not newer than the last released payload's v${prevBuild} - a deploy would not invalidate the old cache`);
      failed++;
    } else console.log(`cache name advanced from v${prevBuild} to v${cache[1]}`);
  } else console.log(`note: ${man} not present, skipped the comparison against ${prevTag}`);
}

console.log(failed ? 'VERDICT FAIL [page-integrity]' : 'VERDICT PASS [page-integrity]');
process.exit(failed ? 1 : 0);
