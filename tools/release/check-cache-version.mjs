#!/usr/bin/env node
/* The build version has exactly one source: the CACHE constant in sw.js, which stamp-build.mjs reads.
 * A deploy whose CACHE constant was not bumped ships new bytes under the old version: the page looks
 * like the previous build, and every installed copy keeps serving the old cache because the name never
 * moved. That happened once (a sed pattern that matched nothing), so the deploy now fails instead.
 *
 *   --pre  <dir>  before deploying: the build's cache version must be ahead of the live one.
 *   --post <dir>  after deploying: what a phone fetches must be this build. Two different things are
 *                 checked, and they answer different questions:
 *                   build id            - the CACHE constant, a version. Which version is live.
 *                   content fingerprint - the sha256 of the built bytes. Whether what is served is what
 *                                         was built.
 *                 The build id is checked against the served sw.js; the fingerprint against the served
 *                 page, worker and one pack. Checking the version with a fingerprint, or the bytes with a
 *                 version, gives a confident wrong answer to whichever question was actually asked.
 * Usage: node tools/release/check-cache-version.mjs --pre|--post <built-dir> [live-base-url]
 *
 * WHY THIS ONE STILL LOADS THE DEPLOYED SITE, when the other gates were moved to a local server: the
 * question here is what the edge serves after a deploy - which version is live, and whether the bytes a
 * phone fetches are the bytes that were built. A local server answers both out of the directory it was
 * pointed at, so it would pass by construction and the check would stop existing. Do not convert it: the
 * handful of fetches per run is the price of the only gate that can catch a deploy that published nothing.
 * (Same reasoning for health-gate, mirror-live, verify-site, assert-published and verify-published.) */
import fs from 'node:fs';
import crypto from 'node:crypto';

const mode = process.argv[2];
const dir = process.argv[3];
const base = (process.argv[4] || 'https://prism-axd.pages.dev').replace(/\/$/, '');
if (!['--pre', '--post'].includes(mode) || !dir) {
  console.error('usage: check-cache-version.mjs --pre|--post <built-dir> [live-base-url]');
  process.exit(2);
}

const pick = (text) => (text.match(/const CACHE="([^"]+)"/) || [])[1];
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const builtSw = fs.readFileSync(`${dir}/sw.js`, 'utf8');
const mine = pick(builtSw);
if (!mine) { console.error('FAIL: no CACHE constant in the built sw.js'); process.exit(1); }
/* A counter id is a bare number after the v (v272). A content id is a hash (v147e584), and a hash has no
 * order: reading its trailing digits as a number is how v147e584 became "584" against live "8733" and a
 * legitimate deploy was refused as a rollback. Only a bare-number id is compared as a number. */
const num = (v) => {
  const tail = (String(v).match(/v([0-9a-z]+)$/) || [])[1] || '';
  return /^\d+$/.test(tail) ? Number(tail) : NaN;
};

const get = async (path) => {
  const r = await fetch(`${base}${path}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${path} answered ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};

if (mode === '--pre') {
  let live = null;
  try { live = pick((await get('/sw.js')).toString('utf8')); }
  catch (e) { console.log(`note: live sw.js unreadable (${e.message}); only checking that a version is set`); }
  if (live === mine) { console.error(`FAIL: the build ships ${mine}, which is already live - the CACHE constant was not bumped`); process.exit(1); }
  /* A content id is a hash, so it has no order and "forward" cannot be asked of it: what a deploy must not
   * do is keep the live cache name, which the line above already refuses. The numeric comparison stays for a
   * counter, where a lower number is a rollback and worth failing. */
  const bothNumbers = Number.isFinite(num(mine)) && Number.isFinite(num(live));
  if (live && bothNumbers && !(num(mine) > num(live))) { console.error(`FAIL: the build ships ${mine} but live is ${live}; a deploy must move forward`); process.exit(1); }
  console.log(`ok pre: ${mine} replaces live ${live ?? '(unknown)'}${live && !bothNumbers ? ' (content ids: a different id is the move)' : ''}`);
} else {
  let ok = true;
  const liveSw = (await get('/sw.js')).toString('utf8');
  const liveCache = pick(liveSw);
  if (liveCache !== mine) { console.error(`FAIL post: build id - live sw.js serves ${liveCache}, the build is ${mine}`); ok = false; }
  else console.log(`ok post: build id ${mine} is what the served worker carries`);
  /* Three things must agree with the build on disk: the page, the service worker, and one asset that is
   * part of the build rather than of the shell. Nothing here writes, so the check cannot move the build
   * it is checking. */
  for (const [label, path] of [['page', '/'], ['sw.js', '/sw.js'], ['pack', '/i18n/de.json']]) {
    const want = sha(fs.readFileSync(`${dir}${path === '/' ? '/index.html' : path}`));
    const got = sha(await get(path));
    if (want !== got) { console.error(`FAIL post: content fingerprint - the served ${label} is ${got.slice(0, 16)}, the build is ${want.slice(0, 16)}`); ok = false; }
    else console.log(`ok post: content fingerprint of ${label} is ${got.slice(0, 16)}, same as the build`);
  }
  console.log(ok
    ? `ok post: served bytes and build id both match the build on disk (${mine})`
    : 'the served page is not this build yet (alias lag is 12-16 s)');
  process.exit(ok ? 0 : 1);
}
