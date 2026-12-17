#!/usr/bin/env node
/* Route-by-route parity between the live router and a candidate.
 *
 * The live router bundle (sha256 0c4cd655, 72,039 bytes) is ahead of the readable source in
 * tools/release/datum-dl-worker/worker.js: the bundle carries a version-document layer, a last-good
 * registry, asset resolution and streaming with hash verification, naming guards and an alhayat family
 * that the source has never had. So the bundle is the source of truth until a candidate proves it
 * answers the same things.
 *
 * This is the instrument that decides "the same". It asks both hosts the same fixed set of questions -
 * the routes a person's download and an app's update check actually use - and compares the status, the
 * location header and the body, printing SAME, DIFF or COULD-NOT-MEASURE per route. A DIFF names which
 * of the three differed and what each side said.
 *
 * Usage:
 *   node tools/release/router-parity.mjs --live https://aethon-dl.aethongroup.workers.dev \
 *        [--candidate https://<preview>] [--only gh,dl,latest] [--json]
 *
 * With no --candidate it asks the live host alone and reports what it answers: that is a survey, not a
 * comparison, and it says so rather than printing SAME.
 *
 * Exit: 0 all compared routes agree; 1 any route differs; 3 nothing could be compared.
 */
const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const flag = (n) => args.includes(n);
const live = (opt('--live', 'https://aethon-dl.aethongroup.workers.dev') || '').replace(/\/$/, '');
const candidate = (opt('--candidate', '') || '').replace(/\/$/, '');
const only = (opt('--only', '') || '').split(',').map((s) => s.trim()).filter(Boolean);

/* The questions. Each is a path the router answers, chosen because something depends on it: a person's
   download (/dl, /gh, /latest), an app's update check (/version, /versions.json, /document/versions.json),
   the last-good registry an updater falls back to (/lastgood), and hash verification (/sha256). */
const ROUTES = [
  ['version', '/version/forge/windows'],
  ['version', '/version/sentrix/windows'],
  ['version', '/version/eon/linux'],
  ['versions-doc', '/versions.json'],
  ['versions-doc', '/document/versions.json'],
  ['latest', '/latest/forge/windows'],
  ['latest', '/latest/ferry/android'],
  ['latest', '/latest/sentrix/mac'],
  ['gh', '/gh/aethongroup/aethon-desktop/forge-desktop-v1.0.41/FORGE-Setup.exe'],
  ['dl', '/dl/forge/windows'],
  ['sha256', '/sha256/forge/windows'],
  ['lastgood', '/lastgood'],
  ['lastgood', '/lastgood/forge/windows'],
];

const wanted = (kind) => !only.length || only.includes(kind);

async function ask(base, path) {
  try {
    const r = await fetch(base + path, { redirect: 'manual', headers: { 'User-Agent': 'aethon-router-parity' } });
    const body = await r.text();
    return { status: r.status, location: r.headers.get('location') || '', body };
  } catch (e) {
    return { err: String(e.message || e).split('\n')[0] };
  }
}

const short = (s, n = 90) => (s && s.length > n ? s.slice(0, n) + '…' : s || '');

function compare(a, b) {
  if (a.err || b.err) return { verdict: 'COULD-NOT-MEASURE', why: `live: ${a.err || 'answered'} | candidate: ${b.err || 'answered'}` };
  const diffs = [];
  if (a.status !== b.status) diffs.push(`status live ${a.status} candidate ${b.status}`);
  if (a.location !== b.location) diffs.push(`location live "${short(a.location)}" candidate "${short(b.location)}"`);
  if (a.body !== b.body) diffs.push(`body differs (live ${a.body.length} bytes, candidate ${b.body.length} bytes)`);
  return diffs.length ? { verdict: 'DIFF', why: diffs.join('; ') } : { verdict: 'SAME', why: `${a.status}${a.location ? ' -> ' + short(a.location, 60) : ''}` };
}

function selfTest() {
  const cases = [
    ['identical answers are SAME', { status: 302, location: 'x', body: '' }, { status: 302, location: 'x', body: '' }, 'SAME'],
    ['a different status is a DIFF', { status: 200, location: '', body: 'a' }, { status: 404, location: '', body: 'a' }, 'DIFF'],
    ['a different location is a DIFF', { status: 302, location: 'x', body: '' }, { status: 302, location: 'y', body: '' }, 'DIFF'],
    ['a different body is a DIFF', { status: 200, location: '', body: 'a' }, { status: 200, location: '', body: 'b' }, 'DIFF'],
    ['an error on either side is COULD-NOT-MEASURE', { err: 'boom' }, { status: 200, location: '', body: '' }, 'COULD-NOT-MEASURE'],
  ];
  let pass = 0;
  for (const [name, a, b, want] of cases) {
    const got = compare(a, b).verdict;
    console.log(`${got === want ? 'ok  ' : 'FAIL'} ${name}${got === want ? '' : ` - got ${got}`}`);
    if (got === want) pass += 1;
  }
  console.log(`${pass}/${cases.length}`);
  process.exit(pass === cases.length ? 0 : 1);
}

if (flag('--self-test')) selfTest();

const rows = [];
let compared = 0;
let differed = 0;
for (const [kind, path] of ROUTES) {
  if (!wanted(kind)) continue;
  const a = await ask(live, path);
  if (!candidate) {
    rows.push({ kind, path, verdict: a.err ? 'COULD-NOT-MEASURE' : 'LIVE', why: a.err || `${a.status}${a.location ? ' -> ' + short(a.location, 70) : ''}` });
    continue;
  }
  const b = await ask(candidate, path);
  const c = compare(a, b);
  compared += 1;
  if (c.verdict === 'DIFF') differed += 1;
  rows.push({ kind, path, verdict: c.verdict, why: c.why });
}

if (flag('--json')) {
  console.log(JSON.stringify({ live, candidate: candidate || null, rows }, null, 2));
} else {
  for (const r of rows) console.log(`${r.verdict.padEnd(17)} ${r.path} - ${r.why}`);
  if (!candidate) {
    console.log(`\nsurvey of ${rows.length} route(s) on ${live}. This is what the live router answers; it is not a comparison, and no SAME was printed.`);
    process.exit(rows.some((r) => r.verdict === 'COULD-NOT-MEASURE') ? 3 : 0);
  }
  console.log(`\n${compared} route(s) compared against ${candidate}: ${compared - differed} SAME, ${differed} DIFF`);
}

if (!candidate) process.exit(0);
if (!compared) {
  console.error('COULD-NOT-RUN: no route was compared, so nothing was proved either way');
  process.exit(3);
}
process.exit(differed ? 1 : 0);
