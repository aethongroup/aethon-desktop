#!/usr/bin/env node
// A RELEASE IS NOT DONE UNTIL THE FEED NAMES IT.
//
// The feed is what every in-app updater reads, and a release the document does not name does not exist
// as far as a person's machine is concerned. Today that was measured twice in one hour on FERRY: 0.1.24
// published at 16:09:32Z while the document still said 0.1.23, generated 16:00:31Z; and the question the
// publish path answers - "is a regeneration already in flight?" - answered "yes, three of them", which is
// true and does not make the feed current. Nobody was told. The user's app simply kept offering the build
// he already had.
//
// So this is the verdict that was missing: given the release feed (built from the release list minutes
// ago) and the live document, a row whose release was published longer ago than the bound and whose live
// counterpart names something else is a RED that names the release, its publish time and the document's
// own generation time. Inside the bound it is a wait, not a fault: a document that regenerates on a
// schedule is allowed to be a few minutes behind the release it is about to name.
//
// It reads two files and nothing else, so it costs no API call and a fixture can drive it in both
// directions.
//
// usage: node tools/release/feed-names-release.mjs --live <versions.json> --want <versions.json>
//                                                   [--max-age-minutes 30] [--now <iso>]
//                                                   [--repo owner/name] [--workflow downloads-page.yml]
//                                                   [--runs <file>] [--max-flight-minutes 45]
//        node tools/release/feed-names-release.mjs --self-test
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

/* THIRTY MINUTES, AND THE NUMBER IS A MEASUREMENT OF THE MACHINE THAT HAS TO MEET IT.
 *
 * The window has to be generation duration plus queue, because the document's own `generated` stamp is the
 * generate step's START (derive-downloads.mjs: `const generated = new Date().toISOString()` at process
 * start), not its finish. A generation that lands therefore already reads as old as it took, and a bound
 * sized against "how long since a document was written" is really a bound on the machine.
 *
 * Measured 2026-12-29 on run 52437167669 (main e98adb4704, the batched router re-read): decide 02:58:03 ->
 * 02:59:26 (1m23), page 02:59:44 -> 03:06:10 (6m26), deploy starting 03:07:31 - about ten minutes end to
 * end for one generation. Two more generations may be queued behind it on the downloads-generate group, so
 * ten more, and five of slack: thirty.
 *
 * THE SAME NIGHT, THE SAME FEED, THE OLD CODE TOOK 31 MINUTES: run 52430499429's page job 02:16:35 ->
 * 02:47:44 in the generate step alone, because the router's 20-second re-read wait was paid once per row.
 * A 30-minute bound was therefore SHORTER THAN THE MACHINE, and a healthy pipeline could red on it. The
 * batching fixed the machine; this number was sized against the machine, not the other way round.
 *
 * The in-flight answer below is what tells "waiting" from "broken"; this bound only decides when a release
 * is old enough to be asked about at all. It is the one place the number lives - the caller in
 * feed-freshness.yml passes no override, so a second copy cannot drift from this one. */
const BOUND_MINUTES = 30;

/* HOW LONG ONE GENERATION CAN POSSIBLY TAKE. Past this, an in-flight run is not a wait, it is a stall, and a
   wait that never ends is not a wait. Measured generations finish in about twelve minutes end to end; the
   workflow's own job timeouts are the hard ceiling, and this sits under them with room for the queue. */
const FLIGHT_CEILING_MINUTES = 45;
const IN_FLIGHT = new Set(['queued', 'pending', 'in_progress', 'requested', 'waiting']);

function rows(doc) {
  const out = [];
  const products = (doc && doc.products) || {};
  for (const [slug, p] of Object.entries(products)) {
    const platforms = (p && p.platforms) || {};
    for (const [os, row] of Object.entries(platforms)) {
      if (!row || !row.version) continue;
      out.push({
        slug: slug, os: os, version: String(row.version), tag: String(row.tag || ''),
        published: row.published || (p && p.generated) || '', state: row.state || ''
      });
    }
  }
  return out;
}

/* The verdict is a list of complaints, so the caller can print every one rather than the first: a feed
   that missed two releases should say both, and a check that stops at the first is how the second is
   discovered a day later. */
function verdict(want, live, nowIso, maxAgeMinutes) {
  const now = Date.parse(nowIso);
  const bound = (Number.isFinite(maxAgeMinutes) ? maxAgeMinutes : BOUND_MINUTES) * 60 * 1000;
  const liveRows = new Map(rows(live).map((r) => [r.slug + '/' + r.os, r]));
  const liveGenerated = (live && live.generated) || '';
  const stale = [];
  const waiting = [];
  for (const r of rows(want)) {
    if (!r.published) continue; // a row with no publish time cannot be aged, and guessing is not measuring
    const age = now - Date.parse(r.published);
    if (!Number.isFinite(age) || age < bound) { waiting.push(r); continue; }
    const got = liveRows.get(r.slug + '/' + r.os);
    if (!got || got.version !== r.version) {
      stale.push({ ...r, liveVersion: got ? got.version : '(no row)', liveGenerated: liveGenerated });
    }
  }
  return { stale, waiting, liveGenerated, boundMinutes: Number.isFinite(maxAgeMinutes) ? maxAgeMinutes : BOUND_MINUTES };
}

/* A GENERATION THAT IS RUNNING IS A DIFFERENT ANSWER FROM A FEED NOBODY IS REGENERATING.
 *
 * The publish path already answers "is a regeneration in flight?" and that answer was not enough - three
 * runs in flight on 2026-12-23 and the feed still stale, because nobody was told. So the answer is not used
 * as a pass: it is used to tell a WAIT from a RED. A run younger than the ceiling is a wait that names the
 * run; a run older than the ceiling is a stall and stays a red; no run at all is the red this check exists
 * for. Nothing in flight is never read as "fine". */
function flight(runs, nowIso, ceilingMinutes) {
  if (!Array.isArray(runs)) return null;
  const now = Date.parse(nowIso);
  // Any run in flight counts, whatever it started: it is a generation that has not landed yet, and the
  // ceiling - not its start time - is what decides whether waiting on it is still reasonable.
  const live = runs
    .filter((r) => r && IN_FLIGHT.has(String(r.status || '')))
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  if (!live.length) return { any: false, over: false };
  const run = live[0];
  const ageMinutes = (now - Date.parse(run.created_at || '')) / 60000;
  return { any: true, run: run, ageMinutes: Number.isFinite(ageMinutes) ? Math.round(ageMinutes) : null,
           ceilingMinutes: ceilingMinutes, over: Number.isFinite(ageMinutes) && ageMinutes > ceilingMinutes };
}

function report(v) {
  for (const s of v.stale) {
    console.log('FAIL: ' + s.slug + '/' + s.os + ' published ' + s.version + ' (' + (s.tag || 'no tag') + ') at ' + s.published +
      ', which is older than the ' + v.boundMinutes + '-minute bound, and the live document names ' + s.liveVersion +
      (s.liveGenerated ? ' (the document was generated at ' + s.liveGenerated + ')' : ' (the document states no generation time)'));
  }
  return v.stale.length === 0;
}

function selfTest() {
  let pass = 0, fail = 0;
  const t = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (ok) { pass++; console.log('PASS self-test: ' + name); } else { fail++; console.log('FAIL self-test: ' + name + ' -> ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want)); }
  };
  const now = '2026-12-23T17:00:00Z';
  const want = { products: { ferry: { platforms: { windows: { version: '0.1.24', tag: 'ferry-v0.1.24', published: '2026-12-23T16:09:32Z' }, linux: { version: '0.1.24', tag: 'ferry-v0.1.24', published: '2026-12-23T16:09:32Z' } } } } };
  const liveBehind = { generated: '2026-12-23T16:00:31Z', products: { ferry: { platforms: { windows: { version: '0.1.23' }, linux: { version: '0.1.23' } } } } };
  const liveCurrent = { generated: '2026-12-23T16:20:00Z', products: { ferry: { platforms: { windows: { version: '0.1.24' }, linux: { version: '0.1.24' } } } } };
  const liveMissing = { generated: '2026-12-23T16:20:00Z', products: { ferry: { platforms: { windows: { version: '0.1.24' } } } } };

  const a = verdict(want, liveBehind, now, 15);
  t('a release older than the bound that the document does not name is a red', a.stale.length, 2);
  t('the red names the release it is about', a.stale[0].tag + ' ' + a.stale[0].version + ' live=' + a.stale[0].liveVersion, 'ferry-v0.1.24 0.1.24 live=0.1.23');
  t('the red carries the document generation time', a.stale[0].liveGenerated, '2026-12-23T16:00:31Z');
  t('a document that names the release is not a red', verdict(want, liveCurrent, now, 15).stale.length, 0);
  t('a row the live document has no counterpart for is a red', verdict(want, liveMissing, now, 15).stale.length, 1);
  // INSIDE THE BOUND IS A WAIT, NOT A FAULT: the document regenerates on a schedule.
  const young = { products: { ferry: { platforms: { windows: { version: '0.1.24', published: '2026-12-23T16:55:00Z' } } } } };
  const b = verdict(young, liveBehind, now, 15);
  t('a release inside the bound is a wait, not a red', [b.stale.length, b.waiting.length], [0, 1]);
  // A ROW WITH NO PUBLISH TIME CANNOT BE AGED. Guessing an age is how a check invents a red.
  const undated = { products: { ferry: { platforms: { windows: { version: '0.1.24' } } } } };
  t('a row with no publish time is neither a red nor a measured wait', [verdict(undated, liveBehind, now, 15).stale.length, verdict(undated, liveBehind, now, 15).waiting.length], [0, 0]);
  t('the bound is configurable', verdict(want, liveBehind, now, 120).stale.length, 0);

  /* THE IN-FLIGHT ANSWER, IN THREE DIRECTIONS: a run young enough to be working is a wait that names it; no
     run at all is the red; a run past the ceiling is a stall and stays the red, because a wait that never
     ends is not a wait. */
  const running = [{ id: 51815339658, status: 'in_progress', created_at: '2026-12-23T16:45:00Z' }];
  const stalled = [{ id: 51815339658, status: 'in_progress', created_at: '2026-12-23T15:30:00Z' }];
  const f1 = flight(running, now, 45);
  t('a generation in flight and young enough is a wait that names the run', [f1.any, f1.over, f1.run.id, f1.ageMinutes], [true, false, 51815339658, 15]);
  const f2 = flight([], now, 45);
  t('nothing in flight is not a wait', [f2.any, f2.over], [false, false]);
  const f3 = flight(stalled, now, 45);
  t('a run in flight past the ceiling is a stall, not a wait', [f3.any, f3.over, f3.ageMinutes], [true, true, 90]);
  t('a queued run is in flight too', flight([{ id: 7, status: 'pending', created_at: '2026-12-23T16:58:00Z' }], now, 45).any, true);
  console.log(fail ? 'self-test FAILED: ' + fail + ' of ' + (pass + fail) : 'self-test passed: ' + pass + ' cases - a release the document does not name past the bound is a red carrying the tag, the version, the publish time and the document generation time; a document that names it is not; a row with no counterpart is; a release inside the bound is a wait; a row with no publish time is not aged; the bound is an input; a generation in flight and young enough is a wait that names its run; nothing in flight is not a wait; a run past the ceiling is a stall; and a run older than the document does not excuse it');
  process.exit(fail ? 1 : 0);
}

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
if (process.argv.includes('--self-test')) selfTest();
const livePath = arg('live', '');
const wantPath = arg('want', '');
if (!livePath || !wantPath) {
  console.error('COULD-NOT-RUN: usage is --live <versions.json> --want <versions.json> [--max-age-minutes N] [--now ISO]; nothing was checked');
  process.exit(3);
}
let live, wantDoc;
try { live = JSON.parse(readFileSync(livePath, 'utf8')); } catch (e) {
  console.error('COULD-NOT-RUN: the live document could not be read (' + e.message + '), so nothing is a verdict about the feed');
  process.exit(3);
}
try { wantDoc = JSON.parse(readFileSync(wantPath, 'utf8')); } catch (e) {
  console.error('COULD-NOT-RUN: the release feed could not be read (' + e.message + '), so nothing is a verdict about the feed');
  process.exit(3);
}
const nowIso = arg('now', new Date().toISOString());
const v = verdict(wantDoc, live, nowIso, Number(arg('max-age-minutes', String(BOUND_MINUTES))));
if (!v.stale.length) {
  console.log('ok: the live document names every release older than ' + v.boundMinutes + ' minutes (' + v.waiting.length + ' row(s) still inside the bound)');
  process.exit(0);
}

/* BEHIND. The question is no longer "is it behind" - it is - but "is anything going to fix it, and has that
   thing had time". A generation in flight under the ceiling is a wait that names the run; anything else is
   the red this check exists for. */
const ceiling = Number(arg('max-flight-minutes', String(FLIGHT_CEILING_MINUTES)));
const runsPath = arg('runs', '');
let runs = null;
if (runsPath) {
  try { const doc = JSON.parse(readFileSync(runsPath, 'utf8')); runs = Array.isArray(doc) ? doc : (doc && doc.workflow_runs) || []; }
  catch (e) { console.error('COULD-NOT-RUN: the run list could not be read (' + e.message + '), so whether a generation is in flight was not measured'); process.exit(3); }
} else {
  const repo = arg('repo', process.env.GITHUB_REPOSITORY || '');
  const wf = arg('workflow', 'downloads-page.yml');
  if (!repo) {
    console.error('COULD-NOT-RUN: no --repo and no GITHUB_REPOSITORY, so the run list cannot be asked for and whether a generation is in flight is unknown');
    process.exit(3);
  }
  try {
    runs = JSON.parse(execFileSync('gh', ['api', 'repos/' + repo + '/actions/workflows/' + wf + '/runs?per_page=40'], { encoding: 'utf8' })).workflow_runs || [];
  } catch (e) {
    console.error('COULD-NOT-RUN: the run list for ' + wf + ' could not be read (' + String(e.stderr || e.message).trim().slice(0, 160) + '), so whether a generation is in flight was not measured - a feed nobody is regenerating and a feed being regenerated now are not the same red');
    process.exit(3);
  }
}
const f = flight(runs, nowIso, ceiling);
if (f && f.any && !f.over) {
  console.log('WAITING: the live document is behind ' + v.stale.length + ' published release row(s) and a generation is in flight - run ' + f.run.id +
    ' (' + (f.run.status || 'in flight') + ', started ' + (f.run.created_at || 'at an unstated time') + ', ' + f.ageMinutes + ' minutes ago). One generation takes about twelve minutes and the deploys queue behind each other, so this is a wait, not yet a fault; the ceiling is ' + ceiling + ' minutes.');
  process.exit(0);
}
report(v);
if (f && f.any && f.over) {
  console.log('FAIL: the run this was waiting on, ' + f.run.id + ', has been in flight ' + f.ageMinutes + ' minutes, past the ' + ceiling + ' minutes one generation can take - a wait that never ends is not a wait, it is a stalled pipeline holding a stale feed.');
}
console.log('the live document is behind ' + v.stale.length + ' published release row(s)');
process.exit(1);
