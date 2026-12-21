#!/usr/bin/env node
// A route that serves the previous release while the feed names the new one, and nobody finds out for
// hours. That is not hypothetical: on 2026-12-21 FORGE's route answered 1.0.49 for six hundred seconds
// after 1.0.53 was published and complete, and the first thing to notice was a build lane's own wait,
// ten minutes into failing. Nothing was watching the two facts against each other on a clock.
//
// This is that watch, and it is deliberately small. It runs the same comparison latest-vs-version.mjs
// already makes - the tag /version names against the tag /latest lands on, read from the bytes each
// address serves - on a cadence with no deploy behind it, which is the one place the cache earns itself:
// the feed's own generation stamp keys 84 pairs down to one control pair measured and 83 held.
//
// WHAT GOES RED, AND WHAT ONLY GETS SAID. A release does not propagate instantly: the router's own
// redirects carry s-maxage=900, so a pair can legitimately disagree for one cache lifetime after a
// publish. So a disagreement is reported on the run that sees it, every run, with both tags and how long
// it has been disagreeing - and it is RED only once it has been disagreeing for longer than that window
// (--grace-seconds, default 1200: one cache lifetime and a little). A watch that reds on the first read
// after every publish is a watch everybody learns to ignore.
//
// It is not a user-facing alarm and it does not touch the site. It writes lines, and a workflow puts them
// in the run summary.
//
//   node tools/release/route-watch.mjs --site https://datum-dl.pages.dev --cache /tmp/rt-cache.json \
//        --state /tmp/rt-state.json --report /tmp/rt-report.md
//   node tools/release/route-watch.mjs --self-test
//
// exit: 0 nothing is late / 1 a pair has been disagreeing longer than the window / 3 the feed or the walk
// could not be read, so nothing is claimed.

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check } from './latest-vs-version.mjs';

const DEFAULT_SITE = 'https://datum-dl.pages.dev';
/* The default window: the router's redirects carry s-maxage=900, so 1200s is one cache lifetime and a
   little. Measured, not guessed - the header is on the live /latest response. */
const DEFAULT_GRACE = 1200;

const say = (s) => process.stdout.write(s + '\n');
const err = (s) => process.stderr.write(s + '\n');

export function readJson(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch (e) { return null; }
}
export function writeJson(path, obj) {
  try { writeFileSync(path, JSON.stringify(obj, null, 1)); return true; } catch (e) { return false; }
}

/* THE STATE MACHINE, AND IT IS PURE SO IT CAN BE TESTED.
   pairs: [{ key, verdict, tag, want }] as the walk reported them this run.
   state: { pairs: { key: { since, tag, wantTag } } } from the last run.
   A disagreement starts a clock the first time it is seen and keeps it while it lasts; agreement clears
   it; could-not-run does neither, because a pair nobody could read is not evidence either way and a watch
   that cleared on a network blip would never accumulate the age that makes a red mean something. */
export function updateState(state, pairs, nowMs, graceSeconds) {
  const prev = (state && state.pairs) || {};
  const next = {};
  const disagreeing = [];
  const late = [];
  const recovered = [];
  const unmeasured = [];
  for (const p of pairs) {
    const before = prev[p.key];
    if (p.verdict === 'fail') {
      const since = before && before.since ? before.since : new Date(nowMs).toISOString();
      next[p.key] = { since, tag: p.tag || null, wantTag: (p.want && p.want.tag) || null };
      const age = Math.max(0, Math.round((nowMs - Date.parse(since)) / 1000));
      const rec = { key: p.key, since, age, tag: p.tag || null, wantTag: (p.want && p.want.tag) || null };
      disagreeing.push(rec);
      if (age > graceSeconds) late.push(rec);
    } else if (p.verdict === 'ok' || p.verdict === 'held') {
      if (before && before.since) recovered.push({ key: p.key, since: before.since, age: Math.round((nowMs - Date.parse(before.since)) / 1000) });
    } else {
      unmeasured.push({ key: p.key, verdict: p.verdict });
      if (before) next[p.key] = before;   // a pair we could not read keeps whatever age it had
    }
  }
  return { state: { pairs: next, at: new Date(nowMs).toISOString() }, disagreeing, late, recovered, unmeasured };
}

function report({ pairs, disagreeing, late, recovered, unmeasured, held, measured, graceSeconds, site, feedStamp, rc }) {
  const lines = [];
  lines.push(`route-watch ${site} at ${new Date().toISOString()}${feedStamp ? `, feed stamp ${feedStamp}` : ''}`);
  lines.push(`  ${pairs.length} pair(s): ${measured} measured this run, ${held} held from the cache, ${unmeasured.length} could not be read`);
  if (recovered.length) for (const r of recovered) lines.push(`  RECOVERED ${r.key}: disagreed for ${r.age}s and now agrees (since ${r.since})`);
  for (const d of disagreeing) {
    const lateMark = late.some((l) => l.key === d.key) ? 'LATE' : 'disagreeing';
    lines.push(`  ${lateMark} ${d.key}: the route serves ${d.tag || '(unreadable)'} and the feed states ${d.wantTag || '(no tag)'} - disagreeing for ${d.age}s (since ${d.since})`);
  }
  for (const u of unmeasured) lines.push(`  could-not-read ${u.key}: ${u.verdict}`);
  lines.push(late.length
    ? `RED: ${late.length} pair(s) have been disagreeing longer than ${graceSeconds}s, which is longer than a release takes to propagate: ${late.map((l) => l.key).join(', ')}`
    : disagreeing.length
      ? `within the window: ${disagreeing.length} pair(s) disagree and the oldest has been so for ${Math.max(...disagreeing.map((d) => d.age))}s, under the ${graceSeconds}s a release is allowed to take. Nothing is red yet.`
      : 'every pair the feed names is the build the route serves.');
  return lines.join('\n');
}

async function main() {
  const argv = process.argv.slice(2);
  const arg = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
  const site = arg('--site', DEFAULT_SITE);
  const cachePath = arg('--cache', '') || null;
  const statePath = arg('--state', '') || null;
  const reportPath = arg('--report', '') || null;
  const graceSeconds = Number(arg('--grace-seconds', String(DEFAULT_GRACE)));
  const products = arg('--products', '') ? arg('--products', '').split(',').map((s) => s.trim()).filter(Boolean) : null;

  const pairs = [];
  let feedStamp = null;
  const feedOut = (l) => { if (/^reading: /.test(l)) say(l); };
  const rc = await check({
    site,
    products,
    cachePath,
    // The control pair rotates with the hour, so a cache hit does not keep proving the same row for ever.
    cacheSeed: Math.floor(Date.now() / 3600000),
    stampLabel: process.env.GITHUB_RUN_ID ? `run ${process.env.GITHUB_RUN_ID}` : `route-watch ${new Date().toISOString()}`,
    out: (l) => { const m = /feed stamp ([0-9T:.Z-]+)/.exec(l); if (m) feedStamp = m[1]; feedOut(l); },
    onPair: (key, verdict, info) => pairs.push({ key, verdict, tag: info && info.tag, want: info && info.want }),
  });
  if (rc === 3 && !pairs.length) { err('COULD-NOT-RUN: the feed or the walk could not be read, so nothing is claimed about any pair'); return 3; }

  const now = Date.now();
  const state = statePath ? readJson(statePath) : null;
  const u = updateState(state, pairs, now, graceSeconds);
  if (statePath) {
    const ok = writeJson(statePath, u.state);
    if (!ok) err(`could not write the state file ${statePath}: the next run will start every clock again`);
  }
  const held = pairs.filter((p) => p.verdict === 'held').length;
  const measured = pairs.filter((p) => p.verdict !== 'held').length;
  const text = report({ pairs, ...u, held, measured, graceSeconds, site, feedStamp, rc });
  say(text);
  if (reportPath) writeJson(reportPath, { text, ...u, feedStamp, site, at: new Date(now).toISOString() });
  if (u.late.length) return 1;
  return 0;
}

function selfTest() {
  let n = 0, bad = 0;
  const pass = (name) => { n += 1; say(`PASS self-test: ${name}`); };
  const fail = (name, why) => { n += 1; bad += 1; say(`SELF-TEST FAIL ${name}: ${why}`); };
  const T0 = Date.parse('2026-12-21T15:00:00Z');
  const pair = (verdict, tag = 'v1.0.49', wantTag = 'v1.0.53') => ({ key: 'forge/windows', verdict, tag, want: { tag: wantTag } });

  let r = updateState(null, [pair('fail')], T0, 1200);
  if (r.disagreeing.length === 1 && r.late.length === 0) pass('a disagreement seen for the first time starts a clock and is not red');
  else fail('a disagreement seen for the first time starts a clock and is not red', JSON.stringify(r));

  r = updateState(r.state, [pair('fail')], T0 + 600 * 1000, 1200);
  if (r.disagreeing[0].age === 600 && r.late.length === 0) pass('six hundred seconds of disagreement is still inside the window a release may take');
  else fail('six hundred seconds of disagreement is still inside the window a release may take', JSON.stringify(r.disagreeing));

  r = updateState(r.state, [pair('fail')], T0 + 1300 * 1000, 1200);
  if (r.late.length === 1 && r.late[0].age === 1300) pass('past the window the same pair is red, and its age is the time it has been disagreeing');
  else fail('past the window the same pair is red, and its age is the time it has been disagreeing', JSON.stringify(r.late));

  const before = { pairs: { 'forge/windows': { since: '2026-12-21T15:00:00Z', tag: 'v1.0.49', wantTag: 'v1.0.53' } } };
  r = updateState(before, [pair('ok', 'v1.0.53', 'v1.0.53')], T0 + 700 * 1000, 1200);
  if (r.disagreeing.length === 0 && r.recovered.length === 1 && r.recovered[0].age === 700 && !r.state.pairs['forge/windows'])
    pass('agreement clears the clock and says how long the pair was disagreeing');
  else fail('agreement clears the clock and says how long the pair was disagreeing', JSON.stringify(r));

  r = updateState(before, [pair('unmeasured')], T0 + 5000 * 1000, 1200);
  if (r.disagreeing.length === 0 && r.late.length === 0 && r.state.pairs['forge/windows'] && r.unmeasured.length === 1)
    pass('a pair that could not be read keeps the age it had: a network blip neither clears a clock nor starts one');
  else fail('a pair that could not be read keeps the age it had: a network blip neither clears a clock nor starts one', JSON.stringify(r));

  const heldPair = { key: 'nur/android', verdict: 'held', tag: 'nur-android-v1.0.7' };
  r = updateState(before, [heldPair], T0, 1200);
  if (r.disagreeing.length === 0 && !r.state.pairs['nur/android']) pass('a held pair counts as agreement: it was green at this feed stamp');
  else fail('a held pair counts as agreement: it was green at this feed stamp', JSON.stringify(r));

  say(bad ? `self-test FAILED: ${bad} of ${n}` : `self-test: ${n}/${n} - a first disagreement starts a clock without redding; 600s is inside the window; 1300s is red with its age; agreement clears the clock and reports the recovery; a pair that could not be read keeps its age; a held pair counts as agreement`);
  return bad ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--self-test')) process.exit(selfTest());
  main().then((rc) => process.exit(rc)).catch((e) => { err(`COULD-NOT-RUN: ${e.message}`); process.exit(3); });
}
