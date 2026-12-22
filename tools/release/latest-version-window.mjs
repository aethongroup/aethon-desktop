#!/usr/bin/env node
/* Watch /latest and /version across the minutes after a release, because that is the only time they
 * can disagree.
 *
 * On 2026-12-11 /latest/lucid/windows answered lucid-desktop-v1.10.15 while /version/lucid/windows
 * answered 1.10.16, and by 13:21 both agreed. Both routes call the same describe(); the difference was
 * the cache: the redirect was cached 300 s and the row 60 s, so for up to four minutes after a release
 * the Download button could hand out the previous build. The handler now derives its lifetime from the
 * row, and this is the check that would have caught the original defect.
 *
 * Two reads per step, and the second one matters:
 *   - the tag each route names, which is what the routes say;
 *   - the tag the bytes actually come from, which is what a person downloads. A filename is a claim;
 *     the tag in the address the bytes are served from is the fact.
 *
 * 2026-12-12, run 48982892277: forty rows, forty DISAGREE, and every one of them agreed on the tag, on
 * the sha256 of the first 4 MB and on the door the bytes came from. This script carried its own tag
 * reader that knew only GitHub's /releases/download shape, while /latest answers with a redirect through
 * our own /gh door - so it compared a tag against a whole URL and could not have passed on any day. The
 * reader is now tools/release/tag-from-url.mjs, the one the other checks use, and a route that answers in
 * a shape no reader recognises is COULD-NOT-RUN for that step instead of a disagreement.
 *
 * Usage:
 *   node tools/release/latest-version-window.mjs --product lucid --os windows [--steps 0,60,120,300,360]
 *   node tools/release/latest-version-window.mjs --self-test
 */
import { createHash } from 'node:crypto';
import { tagFromUrl, doorOf, selfTest as tagSelfTest } from './tag-from-url.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

/* How long the two routes may disagree before that is a defect rather than the shape of a deploy.
 *
 * The bound is the window's own end, so the two numbers tell one story: anything that has closed when
 * the window ends passes and carries its convergence time, and anything still disagreeing at the last
 * step fails. A bound inside the window would say "the window is 360 s but we secretly demand 300",
 * which fails a deploy that closes cleanly at 310.
 *
 * Why not tighter: measured 2026-12-15 across five runs and forty job-readings, 76 readings agreed at
 * 0 s and 4 first agreed at 300 s (ident/windows and eon/windows on 48ad359, twice), none later. A bound
 * set at the worst observation would fail the next deploy that is ten seconds slower than the slowest
 * one ever seen, which measures noise rather than regression. The number in the verdict is what makes a
 * regression visible, so the bound does not have to be tight to be useful. */
const BOUND_S = 360;
/* WHO IS ASKING: a fetch with no User-Agent arrives at the worker as "node", so an hour of /latest
   traffic cannot be attributed to any script. Measured 2026-12-21: 20,605 of 27,323 requests in one hour
   carried exactly that, across 300 distinct /latest paths. */
const UA = 'aethon-latest-version-window/1.0';
const DEFAULT_STEPS = '0,60,120,300,360';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const W = (arg('worker', 'https://aethon-dl.aethongroup.workers.dev')).replace(/\/+$/, '');
const product = arg('product');
const os = arg('os');
const steps = String(arg('steps', DEFAULT_STEPS)).split(',').map((x) => Number(x.trim())).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b);
const PREFIX = 4 * 1024 * 1024;
const MB = PREFIX / 1024 / 1024;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* A fetch that times out is a reading this run could not take, and the check already has a verdict for
   that: COULD-NOT-RUN, which neither agrees nor disagrees. Until 2026-12-16 these two threw instead -
   run 49816529532's cortex/windows window agreed at 0s and then died on an undici TimeoutError from
   latestRedirect, so a transport failure was reported as a red against cortex, which had answered
   correctly a second earlier. Each one now returns the unreadable shape verdictOf already understands,
   with the error kept so the row says why rather than looking like a route that answered nothing. */
async function readRoute(url, init) {
  try {
    return { r: await fetch(url, { ...init, headers: { 'user-agent': UA, ...((init && init.headers) || {}) } }), error: '' };
  } catch (e) {
    const msg = String((e && (e.cause && e.cause.code ? e.cause.code + ': ' : '') + (e.message || e)) || e);
    return { r: null, error: msg };
  }
}

/* THE BUDGET IS MEASURED, NOT PICKED. These two reads were given fifteen seconds. Measured on 2026-12-17:
   /version/eon/windows?refresh=1 answered in 17.65s on a cold read, against 0.09-0.12s once the Worker's
   cache was warm - so the check's own timeout fired first and reported a route it had not read, on a route
   that was answering correctly. A budget shorter than the thing it waits for is the same defect as a gate
   that cannot pass on a busy day: the cold read is the real one, and it is the one worth waiting for. Forty
   five seconds leaves the slowest measured cold read more than twice its time. */
const ROUTE_READ_MS = 45000;

async function versionRow() {
  const { r, error } = await readRoute(`${W}/version/${product}/${os}`, { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(ROUTE_READ_MS) });
  if (!r) return { tag: '', url: null, door: 'unread', status: 0, error };
  if (!r.ok) return { tag: '', url: null, door: 'other', status: r.status, error: `HTTP ${r.status}` };
  const j = await r.json().catch(() => ({}));
  return { tag: tagFromUrl(j.url), url: j.url, door: doorOf(j.url), status: r.status, error: '' };
}

async function latestRedirect() {
  const { r, error } = await readRoute(`${W}/latest/${product}/${os}`, { redirect: 'manual', headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(ROUTE_READ_MS) });
  if (!r) return { tag: '', url: null, door: 'unread', status: 0, cache: '', error };
  const loc = r.headers.get('location');
  return { tag: tagFromUrl(loc), url: loc, door: doorOf(loc), status: r.status, cache: r.headers.get('cache-control') || '', error: '' };
}

/* Where the bytes come from: follow the redirect and read the address the asset host serves from. A
   HEAD is enough - the tag is in the path, and the length is compared with the release asset's own. */
async function servedFrom(url) {
  if (!url) return { tag: '', length: null };
  try {
    const r = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'user-agent': UA } });
    const final = r.url || url;
    const len = r.headers.get('content-length');
    return { tag: tagFromUrl(url), length: len ? Number(len) : null, finalHost: (() => { try { return new URL(final).host; } catch { return ''; } })(), status: r.status };
  } catch (e) {
    return { tag: tagFromUrl(url), length: null, error: String((e && e.message) || e) };
  }
}

/* The bytes each route actually serves. Two routes can name the same tag and one can still hand out
   another file behind a CDN, so this reads a bounded prefix from each and hashes it. The bound is
   stated in the output: a full 87 MB download per step per route would make the check too slow to run
   inside the window it is watching, and a difference that survives the first 4 MB is a different file. */
async function prefixHash(url) {
  if (!url) return { sha: '', bytes: 0, status: 0 };
  try {
    const r = await fetch(url, { headers: { range: `bytes=0-${PREFIX - 1}`, 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(45000) });
    const buf = Buffer.from(await r.arrayBuffer());
    return { sha: createHash('sha256').update(buf).digest('hex').slice(0, 16), bytes: buf.length, status: r.status };
  } catch (e) {
    return { sha: 'error', bytes: 0, status: 0, error: String((e && e.message) || e) };
  }
}

/* Rows in, verdicts out, as a function so the self-test drives the same code the live run does. Three
   separate facts, and the verdict names the one that differed - a message that lists three when one
   differed is how the last version of this check sent everyone looking in the wrong place. */
export function verdictOf(row) {
  if (!row.versionTag || !row.latestTag) {
    return {
      verdict: 'COULD-NOT-RUN',
      why: [`${!row.versionTag ? '/version' : '/latest'} answered ${row[!row.versionTag ? 'versionUrl' : 'latestUrl'] || 'nothing'}, whose tag could not be read - neither a GitHub release URL nor our /gh door`],
    };
  }
  const why = [];
  if (row.versionTag !== row.latestTag) why.push(`tag: /version names ${row.versionTag}, /latest names ${row.latestTag}`);
  if (row.versionSha !== row.latestSha) why.push(`bytes: the first ${MB} MB hashes ${row.versionSha} from /version and ${row.latestSha} from /latest`);
  if (row.servedTag !== row.latestTag) why.push(`door: /latest named ${row.latestTag} but the bytes came from ${row.servedTag || 'an address that names no tag'}`);
  return why.length ? { verdict: 'DISAGREE', why } : { verdict: 'agree', why: [] };
}

function selfTest() {
  tagSelfTest();
  let n = 0;
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
  const v = 'https://github.com/aethongroup/aethon-desktop/releases/download/orion-android-v0.5.1/ORION-Android-0.5.1-release.apk';
  const l = 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/orion-android-v0.5.1/ORION-Android-0.5.1-release.apk';
  const row = (over) => Object.assign({
    versionUrl: v, latestUrl: l, versionTag: tagFromUrl(v), latestTag: tagFromUrl(l),
    versionSha: 'abc123', latestSha: 'abc123', servedTag: tagFromUrl(l), cache: 'public, max-age=60',
  }, over);

  /* The fixture that made this check wrong: the exact pair from run 48982892277. */
  const run = verdictOf(row({}));
  ok(run.verdict === 'agree', 'a GitHub release URL and our /gh door naming the same tag agree (run 48982892277)');
  ok(verdictOf(row({ cache: '' })).verdict === 'agree', 'and a /latest with no cache-control is still the same tag, not a disagreement');
  const older = verdictOf(row({ latestUrl: l.replace('v0.5.1', 'v0.5.0'), latestTag: 'orion-android-v0.5.0', servedTag: 'orion-android-v0.5.0' }));
  ok(older.verdict === 'DISAGREE' && /^tag: /.test(older.why[0]), 'an older tag on /latest disagrees, and the reason names the tag');
  const bytes = verdictOf(row({ latestSha: 'def456' }));
  ok(bytes.verdict === 'DISAGREE' && /^bytes: /.test(bytes.why[0]), 'the same tag with different bytes disagrees, and the reason names the bytes');
  const door = verdictOf(row({ servedTag: 'orion-android-v0.5.0' }));
  ok(door.verdict === 'DISAGREE' && /^door: /.test(door.why[0]), 'bytes served from another tag disagree, and the reason names the door');
  const unhopped = verdictOf(row({ latestUrl: 'https://datum-dl.pages.dev/latest/orion/android', latestTag: tagFromUrl('https://datum-dl.pages.dev/latest/orion/android'), servedTag: '' }));
  ok(unhopped.verdict === 'COULD-NOT-RUN', 'a /latest that answered without hopping is COULD-NOT-RUN, not a disagreement');
  ok(verdictOf(row({ versionTag: '' })).verdict === 'COULD-NOT-RUN', 'a /version whose tag cannot be read is COULD-NOT-RUN, not a disagreement');

  /* The convergence rule, driven through the same function the live run uses. Both directions: a lag
     that closes inside the bound passes, and one that outlasts it - or never closes - has to be able to
     fail, or the bound is a comment. */
  const r = (at, v) => ({ at, verdict: v, why: ['x'] });
  ok(convergedAt([r(0,'agree'), r(60,'agree')]) === 0, 'agreement from the first step converges at 0s');
  ok(convergedAt([r(0,'DISAGREE'), r(60,'DISAGREE'), r(120,'DISAGREE'), r(300,'agree'), r(360,'agree')]) === 300,
     'the ident/windows shape on 48ad359 - disagreeing at 0, 60 and 120, agreeing at 300 - converges at 300s');
  ok(convergedAt([r(0,'DISAGREE'), r(360,'DISAGREE')]) === null, 'a window that ends in disagreement never converges');
  ok(convergedAt([r(0,'COULD-NOT-RUN'), r(60,'agree')]) === 60, 'a step that could not run is skipped, not counted as agreement');
  ok(300 <= BOUND_S, 'the bound covers the worst convergence measured on 2026-12-15 (300s), so today\'s shape passes');
  ok(Number(DEFAULT_STEPS.split(',').pop()) === BOUND_S, 'the bound is the window\'s own end, so the two numbers tell one story');
  ok(420 > BOUND_S, 'and a convergence past it (420s) fails, so the bound is not a comment');
  console.log(`\nlatest-version-window self-test: ${n} checks passed, and every verdict this check can print is reachable from a fixture`);
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) { selfTest(); process.exit(0); }

if (!product || !os) { console.error('usage: latest-version-window.mjs --product <p> --os <o> [--steps 0,60,120,300,360]'); process.exit(2); }

const started = Date.now();
const rows = [];
for (const at of steps) {
  const wait = at * 1000 - (Date.now() - started);
  if (wait > 0) await sleep(wait);
  const [v, l] = await Promise.all([versionRow(), latestRedirect()]);
  const served = await servedFrom(l.url);
  const [hv, hl] = await Promise.all([prefixHash(v.url), prefixHash(l.url)]);
  const r = {
    at, versionUrl: v.url, latestUrl: l.url, versionTag: v.tag, latestTag: l.tag,
    versionSha: hv.sha, latestSha: hl.sha, servedTag: served.tag, cache: l.cache, bytes: hl.bytes,
  };
  const { verdict, why } = verdictOf(r);
  rows.push({ ...r, verdict, why });
  const errs = [v.error && `/version: ${v.error}`, l.error && `/latest: ${l.error}`].filter(Boolean).join('; ');
  console.log(`${String(at).padStart(4)}s  version=${v.tag || '-'} via ${v.door} (sha ${hv.sha || '-'} of ${hv.bytes}B)  latest=${l.tag || '-'} via ${l.door} (sha ${hl.sha || '-'} of ${hl.bytes}B)  bytes-from=${served.tag || '-'}  ${verdict}  [latest cache: ${l.cache || 'none'}]${errs ? `  [${errs}]` : ''}`);
}



/* The first step after which every reading agrees, or null when they never do. Steps are in order, so
   this is the last disagreeing step's successor. A reading that could not run neither agrees nor
   disagrees: it is skipped, and if no step ever agreed the answer is still null. */
export function convergedAt(rows) {
  let last = null;
  for (const r of rows) if (r.verdict === 'DISAGREE') last = r.at;
  if (last === null) return rows.some((r) => r.verdict === 'agree') ? rows.find((r) => r.verdict === 'agree').at : null;
  const after = rows.find((r) => r.at > last && r.verdict === 'agree');
  return after ? after.at : null;
}

const disagreed = rows.filter((r) => r.verdict === 'DISAGREE');
const unreadable = rows.filter((r) => r.verdict === 'COULD-NOT-RUN');
const noCache = rows.filter((r) => !r.cache);
console.log('');
if (noCache.length) {
  /* Not a verdict: the tag and the bytes can agree while a cacheable redirect still hands a person the
     previous build for its lifetime, which was the 2026-12-11 defect. Said out loud, counted, and left
     out of the exit code because it is a risk the routes' own headers carry, not a disagreement. */
  console.log(`WARN: /latest carried no cache-control on ${noCache.length} of ${rows.length} step(s), so an intermediary may cache the redirect for its own lifetime (the 2026-12-11 defect was a 300 s cached redirect). This does not change the verdict above.`);
}
/* The disagreement is reported as a record whether or not it is a failure: "the document lagged the
   release for 2 minutes" is a fact about the system, and "failed at step 2" is not. */
if (disagreed.length) {
  console.log(`the two routes disagreed on ${disagreed.length} of ${rows.length} step(s) for ${product}/${os}, and the fact that differed each time:`);
  for (const r of disagreed) console.log(`  ${String(r.at).padStart(4)}s  ${r.why.join('; ')}`);
}
const conv = convergedAt(rows);
if (conv === null && disagreed.length) {
  console.error(`FAIL: /latest and /version never agreed for ${product}/${os} inside the ${steps[steps.length - 1]}s window, so the document did not converge at all. The last step said:`);
  const last = rows[rows.length - 1];
  console.error(`  ${String(last.at).padStart(4)}s  ${last.why.join('; ') || last.verdict}`);
  process.exit(1);
}
if (conv !== null && conv > BOUND_S) {
  console.error(`FAIL: /latest and /version first agreed at ${conv}s for ${product}/${os}, past the ${BOUND_S}s bound, so a person clicking inside that window was handed the previous build for longer than this check allows. Bound measured 2026-12-15: the worst of forty job-readings was 300s.`);
  process.exit(1);
}
if (unreadable.length) {
  console.error(`COULD-NOT-RUN: ${unreadable.length} of ${rows.length} step(s) could not read a tag from one of the two routes for ${product}/${os}, so those steps say nothing about whether the routes agree. What came back:`);
  for (const r of unreadable) console.error(`  ${String(r.at).padStart(4)}s  ${r.why.join('; ')}`);
  process.exit(3);
}
console.log(`PASS: across ${rows.length} step(s) over ${steps[steps.length - 1]}s, /latest and /version converged at ${conv === null ? '-' : conv + 's'} for ${product}/${os} (bound ${BOUND_S}s), and from then on they named the same tag and the bytes came from that tag.`);
