#!/usr/bin/env node
/* A ROW MUST NOT PRINT A VERSION ITS OWN DOOR DOES NOT SERVE - AND A RETIRED ROW MUST SAY WHERE ITS DOOR GOES.
 *
 * Measured 2027-01-02: an alhayat row printing 2.6.25 beside a door that hands Al-Hayat Room 1.5.363 was read
 * twice in one morning as a wrong-product defect. It was not: the row is `state: retired`, its door names the
 * successor in the field itself, and the version is the retired family's own last build, kept deliberately so an
 * installed classroom phone is still told its own number (main, 2026-12-23 07:30) while a person clicking is sent
 * to the app that replaced it (main, 2026-12-23 04:28). The defect was in the reading, not the row - which is
 * exactly why the rule has to be written down as a check rather than remembered as a feeling.
 *
 * So the assertion has two halves, and it is true of the document as it stands:
 *   - a row whose state is build must have a door that serves ITS OWN row: the bytes behind the door must be the
 *     size the row states. The name is not the identity - a door on the worker host ends on a signed URL with a
 *     UUID name, and judging by file name called that a mismatch twice today.
 *   - a retired row must name its successor, and its door must point at that successor's route, so a reader can
 *     see where the click goes without following it.
 * A row that is neither a build nor retired is left to the rules that own it (held, withheld, not_available) and
 * is counted, not judged.
 *
 * usage: node tools/release/check-door-serves-the-row.mjs [--document URL|FILE] [--platforms windows,android]
 *                                                          [--limit N] [--self-test]
 * exit: 0 every row agrees with its door, 1 a row does not (named), 3 a row could not be measured - never a pass,
 *       because "could not compare" is the state that produced every defect this file exists for.
 */
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const DOC = opt('document', 'https://datum-dl.pages.dev/versions.json');
const PLATFORMS = (opt('platforms', 'windows,android')).split(',').map((s) => s.trim()).filter(Boolean);
const LIMIT = Number(opt('limit', '0')) || 0;
const CONCURRENCY = 6;

/* THE VERDICT FOR ONE ROW, WITH NO NETWORK IN IT, so every shape can be put through it by a fixture. */
export function judgeRow(product, os, row, answer) {
  const state = row && row.state;
  if (!row) return { verdict: 'skip', why: 'no row' };
  if (state === 'retired') {
    const successor = row.retired_of || (row.successor && (row.successor.product || row.successor.slug)) || null;
    if (!successor) return { verdict: 'fail', why: `${product}/${os}: retired and names no successor, so a reader cannot tell where its door goes` };
    if (row.door && !String(row.door).includes('/' + successor + '/')) {
      return { verdict: 'fail', why: `${product}/${os}: retired of ${successor} but its door is ${row.door}, which does not name that product` };
    }
    return { verdict: 'pass', why: `${product}/${os}: retired of ${successor}, door names it` };
  }
  if (state !== 'build') return { verdict: 'skip', why: `${product}/${os}: state ${state || '(none)'} is another rule's to judge` };
  if (!row.door) return { verdict: 'fail', why: `${product}/${os}: a build row with no door, so nothing can be served` };
  if (!Number.isFinite(Number(row.size)) || Number(row.size) <= 0) {
    return { verdict: 'unmeasured', why: `${product}/${os}: the row states no size, so the bytes behind its door were not compared with anything` };
  }
  if (!answer) return { verdict: 'unmeasured', why: `${product}/${os}: its door could not be read` };
  if (answer.status !== 200 && answer.status !== 206) {
    return { verdict: 'fail', why: `${product}/${os}: the door answered HTTP ${answer.status}, so the row offers a file nobody can fetch` };
  }
  if (!Number.isFinite(Number(answer.length)) || Number(answer.length) <= 0) {
    return { verdict: 'unmeasured', why: `${product}/${os}: the door answered without a length, so its bytes were not compared with the row's ${row.size}` };
  }
  if (Number(answer.length) !== Number(row.size)) {
    return { verdict: 'fail', why: `${product}/${os}: the row states ${row.size} bytes and its door serves ${answer.length} - the row is not describing the file it hands over` };
  }
  return { verdict: 'pass', why: `${product}/${os}: ${row.version} at ${row.size} bytes, and the door serves that size` };
}

async function answerFor(door, base) {
  const url = /^https?:/.test(door) ? door : base + door;
  try {
    const r = await fetch(url, { method: 'HEAD', redirect: 'follow', headers: { 'cache-control': 'no-cache' } });
    const len = r.headers.get('content-length');
    return { status: r.status, length: len === null ? null : Number(len) };
  } catch (_) {
    return null;
  }
}

if (argv.includes('--self-test')) {
  let failed = 0;
  const check = (name, got, want) => {
    const ok = got === want;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` -> ${got}, expected ${want}`}`);
    if (!ok) failed += 1;
  };
  const build = (o = {}) => ({ state: 'build', version: '1.2.3', door: '/dl/p/windows', size: 100, ...o });

  check('a build row whose door serves its own size passes', judgeRow('p', 'windows', build(), { status: 200, length: 100 }).verdict, 'pass');
  check('THE PLANTED CASE: a build row whose door serves another file is refused', judgeRow('p', 'windows', build(), { status: 200, length: 250 }).verdict, 'fail');
  check('a door that answers nothing usable is a failure, not a pass', judgeRow('p', 'windows', build(), { status: 404, length: 0 }).verdict, 'fail');
  check('a row with no size is unmeasured, never a pass', judgeRow('p', 'windows', build({ size: null }), { status: 200, length: 100 }).verdict, 'unmeasured');
  check('a door that could not be read is unmeasured, never a pass', judgeRow('p', 'windows', build(), null).verdict, 'unmeasured');
  check('a door with no length is unmeasured, never a pass', judgeRow('p', 'windows', build(), { status: 200, length: null }).verdict, 'unmeasured');
  check('a retired row that names its successor passes', judgeRow('p', 'windows', { state: 'retired', version: '2.6.25', door: '/dl/room/windows', retired_of: 'room' }, null).verdict, 'pass');
  check('a retired row that names no successor is refused', judgeRow('p', 'windows', { state: 'retired', version: '2.6.25', door: '/dl/room/windows' }, null).verdict, 'fail');
  check('a retired row whose door names a different product is refused', judgeRow('p', 'windows', { state: 'retired', retired_of: 'room', door: '/dl/other/windows' }, null).verdict, 'fail');
  check('a held row is another rule\'s to judge', judgeRow('p', 'mac', { state: 'held' }, null).verdict, 'skip');
  console.log(failed ? `selftest FAILED: ${failed} case(s)` : 'selftest passed: 10 cases - a build row and its own size, a door serving another file, a door that 404s, three unmeasured shapes, a retired row that names its successor, one that does not, one whose door names another product, and a held row left alone');
  process.exit(failed ? 1 : 0);
}

/* ------------------------------------------------------------------ the document */
let doc;
try {
  if (/^https?:/.test(DOC)) {
    const r = await fetch(DOC + (DOC.includes('?') ? '&' : '?') + 'cb=' + Date.now(), { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    doc = await r.json();
  } else {
    doc = JSON.parse(readFileSync(DOC, 'utf8'));
  }
} catch (e) {
  console.log(`COULD-NOT-RUN: ${DOC} could not be read (${String(e && e.message || e).split('\n')[0]}), so no row was compared with its door`);
  process.exit(3);
}

const base = 'https://datum-dl.pages.dev';
const work = [];
for (const [product, p] of Object.entries(doc.products || {})) {
  for (const os of PLATFORMS) {
    const row = (p.platforms || {})[os];
    if (!row) continue;
    work.push({ product, os, row });
  }
}
const queue = LIMIT ? work.slice(0, LIMIT) : work;

const results = [];
let i = 0;
const worker = async () => {
  while (i < queue.length) {
    const { product, os, row } = queue[i++];
    const needsFetch = row.state === 'build' && row.door;
    const answer = needsFetch ? await answerFor(row.door, base) : null;
    results.push(judgeRow(product, os, row, answer));
  }
};
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));

const pass = results.filter((r) => r.verdict === 'pass');
const skip = results.filter((r) => r.verdict === 'skip');
const unmeasured = results.filter((r) => r.verdict === 'unmeasured');
const fail = results.filter((r) => r.verdict === 'fail');
for (const u of unmeasured) console.log('COULD-NOT-RUN: ' + u.why);
for (const f of fail) console.log('FAIL: ' + f.why);
console.log(`door vs row: ${pass.length} row(s) agree with the file their door hands over, ${skip.length} left to another rule, ${unmeasured.length} could not be measured, ${fail.length} refused`);
if (unmeasured.length) { console.log(`COULD-NOT-RUN: ${unmeasured.length} row(s) could not be compared, so this is not a pass`); process.exit(3); }
if (fail.length) { console.log(`FAIL: ${fail.length} row(s) do not describe the file their door serves`); process.exit(1); }
console.log('every row measured describes the file its own door hands over');
