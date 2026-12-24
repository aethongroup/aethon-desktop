#!/usr/bin/env node
/*
 * What each lane's copy of a credential looks like, compared across lanes.
 *
 * Why this exists: on 2026-12-16 the GitHub PAT was rotated in one sandbox. The new value was 93 characters;
 * two other lanes still held the pre-rotation 40-character value with an mtime of 14 December, and every
 * auth shape answered 401 on it. Nothing in the fleet compared the copies, so a per-sandbox probe would have
 * called the stale copy alive right up until a publish needed it - which is exactly what happened.
 *
 * This is the half an Actions runner cannot do: it cannot see inside another lane's saved copy. Each lane
 * runs --record and commits one row; --report compares the rows and prints a divergence.
 *
 * What it reads: the LENGTH of the value, its mtime, and whether it authenticates. Never the value, and never
 * a hash of it - a hash of a secret is a secret-shaped thing in a repository, and length plus capability is
 * enough to see a rotation that did not reach a lane.
 *
 * What it cannot see, stated here rather than left to be discovered: two lanes holding DIFFERENT values of the
 * SAME length, both of which authenticate today, compare as agreeing. That is the case length plus capability
 * gives up - the day one of those copies is revoked, the lane holding it breaks and nothing here warned. It is
 * narrow, and naming it is what separates a check with a known blind spot from a check that looks complete.
 * Closing it later needs a fingerprint computed inside a run and never stored: a salted hash over the value,
 * compared in memory, thrown away. Not built, and not needed while length plus capability still catches the
 * rotation that did not reach a lane - which is the failure this file was written for.
 *
 * Usage:
 *   node tools/ci/credential-copies.mjs --record --lane <name>     # appends this lane's row
 *   node tools/ci/credential-copies.mjs --report                   # compares every row on file
 *   node tools/ci/credential-copies.mjs --self-test
 *
 * Exit codes: 0 every entry agrees across lanes; 1 at least one divergence, each named; 3 nothing was
 * measured (no vault directory, no rows to compare) - never 0.
 *
 * 2026-12-24: this file's first real report named a divergence that had been sitting in the rows since
 * 2026-12-16 and that nothing had ever reported. The divergence was not new; the ability to see it was. That
 * is the sentence to keep: a check that exists and never runs is a dead credential in another shape.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, appendFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const LEDGER = 'tools/ci/credential-copies.jsonl';
const VAULT = process.env.CREDENTIAL_VAULT_DIR || join(homedir(), '.vault');

/* Which probe answers "does this copy authenticate", by entry-name pattern. An entry with no probe declared
   is reported as not-probed - never as alive, and never as a divergence, because nothing was measured. */
const PROBES = [
  { match: /github|pat|release.token|site.read/i, kind: 'github',
    run: (v) => {
      const out = execFileSync('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}',
        '-H', `Authorization: Bearer ${v}`, 'https://api.github.com/user'], { encoding: 'utf8', timeout: 20000 });
      return { capability: out.trim() === '200' ? 'ok' : `http ${out.trim()}`, ok: out.trim() === '200' };
    } },
  { match: /cloudflare|pages.token|workers.token|d1/i, kind: 'cloudflare',
    run: (v) => {
      const out = execFileSync('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}',
        '-H', `Authorization: Bearer ${v}`, 'https://api.cloudflare.com/client/v4/user/tokens/verify'],
        { encoding: 'utf8', timeout: 20000 });
      return { capability: out.trim() === '200' ? 'ok' : `http ${out.trim()}`, ok: out.trim() === '200' };
    } },
];

function probeFor(name) {
  return PROBES.find((p) => p.match.test(name)) || null;
}

/* The rows this lane can produce: one per projected entry, length and mtime only. */
function localRows(lane, nowIso) {
  if (!existsSync(VAULT)) return null;
  const rows = [];
  for (const dir of readdirSync(VAULT)) {
    const file = join(VAULT, dir, 'password');
    if (!existsSync(file)) continue;
    let value, st;
    try { value = readFileSync(file, 'utf8').replace(/\n$/, ''); st = statSync(file); }
    catch { continue; }
    const probe = probeFor(dir);
    let capability = 'not-probed', ok = null;
    if (probe && value) {
      try { const r = probe.run(value); capability = r.capability; ok = r.ok; }
      catch (e) { capability = `probe-failed ${String(e.message || e).slice(0, 60)}`; ok = false; }
    }
    rows.push({ lane, entry: dir, length: value.length, mtime: st.mtime.toISOString(), capability, ok, at: nowIso });
    value = null;
  }
  return rows;
}

/* The comparison, with no filesystem and no network in it, so the self-test can prove every branch. */
function judge(rows) {
  const byEntry = new Map();
  for (const r of rows) {
    if (!byEntry.has(r.entry)) byEntry.set(r.entry, []);
    byEntry.get(r.entry).push(r);
  }
  const lines = [];
  const divergences = [];
  const single = [];
  const history = [];
  for (const [entry, copiesAll] of byEntry) {
    /* A row marked historical is a RECORD, not a lane: on 2026-12-16 the dead pre-rotation copy was written
       into this file on purpose, so the report would have something that names both values. Comparing it as a
       live lane turned that evidence into a permanent red nobody could act on. It is printed as history and
       never counted as a divergence. */
    const copies = copiesAll.filter((c) => c.historical !== true);
    for (const h of copiesAll.filter((c) => c.historical === true)) {
      history.push(`${entry}: ${h.lane}: ${h.length} chars, mtime ${String(h.mtime).slice(0, 10)}, ${h.ok === null ? 'not-probed' : h.capability}${h.note ? ` - ${h.note}` : ''}`);
    }
    if (copies.length === 0) continue;
    const lengths = [...new Set(copies.map((c) => c.length))];
    const caps = [...new Set(copies.map((c) => (c.ok === null ? 'not-probed' : c.ok ? 'ok' : c.capability)))];
    const oldest = copies.slice().sort((a, b) => String(a.mtime).localeCompare(String(b.mtime)))[0];
    const detail = copies.map((c) => `${c.lane}: ${c.length} chars, mtime ${String(c.mtime).slice(0, 10)}, ${c.ok === null ? 'not-probed' : c.capability}`).join(' | ');
    if (copies.length < 2) {
      // One lane is not a comparison. Saying "agree" over a single copy is the shape this whole file exists to
      // refuse - a check that passes because it could not compare - so it is its own line and never a pass.
      single.push(`${entry}: ${detail} - only one lane on file, so nothing was compared`);
      continue;
    }
    if (lengths.length > 1 || caps.length > 1) {
      divergences.push(`${entry}: ${detail}`);
    } else {
      lines.push(`agree ${entry}: ${lengths[0]} chars across ${copies.length} lane(s), ${caps[0]}, oldest copy ${String(oldest.mtime).slice(0, 10)}`);
    }
  }
  return { lines, divergences, single, history };
}

function selfTest() {
  let bad = 0;
  const say = (ok, name, why) => { console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name}${ok ? '' : ` - ${why}`}`); if (!ok) bad++; };
  const row = (lane, length, ok, mtime = '2026-12-16T08:00:00Z', capability = ok ? 'ok' : 'http 401') =>
    ({ lane, entry: 'pat', length, mtime, capability, ok });

  let r = judge([row('landing', 93, true), row('gates', 40, false, '2026-12-14T21:42:00Z')]);
  say(r.divergences.length === 1 && /93 chars/.test(r.divergences[0]) && /40 chars/.test(r.divergences[0]),
    'two lanes holding different lengths is a divergence that names both', JSON.stringify(r));

  r = judge([row('landing', 93, true), row('gates', 93, true)]);
  say(r.divergences.length === 0 && r.lines.length === 1, 'two lanes holding the same length and capability agree', JSON.stringify(r));

  r = judge([row('landing', 93, true), row('gates', 93, false)]);
  say(r.divergences.length === 1, 'the same length with one lane failing to authenticate is still a divergence', JSON.stringify(r));

  r = judge([row('landing', 93, null, '2026-12-16T08:00:00Z', 'not-probed'), row('gates', 93, null, '2026-12-16T08:00:00Z', 'not-probed')]);
  say(r.divergences.length === 0, 'an entry no probe covers is compared on length and not called a divergence for being unprobed', JSON.stringify(r));

  r = judge([]);
  say(r.lines.length === 0 && r.divergences.length === 0, 'no rows produce no claims', JSON.stringify(r));

  r = judge([row('gates', 40, false)]);
  say(r.single.length === 1 && r.lines.length === 0,
    'one lane alone is reported as not compared, never as an agreement', JSON.stringify(r));

  if (bad) { console.log(`SELF-TEST FAILED: ${bad} case(s)`); return 1; }
  console.log('self-test: length divergence is named with both values, equal length and capability agree, equal length with one 401 diverges, an unprobed entry is not a divergence, and no rows claim nothing');
  return 0;
}

function main(argv) {
  if (argv.includes('--self-test')) return selfTest();
  const laneIdx = argv.indexOf('--lane');
  const lane = laneIdx >= 0 ? argv[laneIdx + 1] : process.env.INSTINCT_LANE || null;
  if (argv.includes('--record')) {
    if (!lane) { console.log('COULD-NOT-RUN: --record needs --lane <name>, so a row cannot be attributed to nobody'); return 3; }
    const rows = localRows(lane, new Date().toISOString());
    if (rows === null) { console.log(`COULD-NOT-RUN: there is no vault directory at ${VAULT}, so this lane's copies were not measured`); return 3; }
    if (!rows.length) { console.log(`COULD-NOT-RUN: ${VAULT} holds no projected credential, so this lane recorded nothing`); return 3; }
    appendFileSync(LEDGER, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    console.log(`recorded ${rows.length} entr(y/ies) from lane ${lane} into ${LEDGER} - length, mtime and capability, never a value`);
    return 0;
  }
  if (argv.includes('--report')) {
    if (!existsSync(LEDGER)) { console.log(`COULD-NOT-RUN: no ledger at ${LEDGER}, so there are no lanes to compare`); return 3; }
    const rows = readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    if (!rows.length) { console.log(`COULD-NOT-RUN: ${LEDGER} holds no readable row, so there is nothing to compare`); return 3; }
    const { lines, divergences, single, history } = judge(rows);
    console.log("LIMIT: this compares copies of a credential across lanes. It cannot tell which copy the fleet is meant to be using, and a copy that agrees with another copy can still be the stale one.");
    for (const l of lines) console.log(l);
    for (const s of single) console.log(`single-lane ${s}`);
    for (const h of history) console.log(`history ${h}`);
    if (divergences.length) {
      console.log(`DIVERGENCE: ${divergences.length} entr(y/ies) differ across lanes`);
      for (const d of divergences) console.log(`  ${d}`);
      return 1;
    }
    if (lines.length === 0) {
      console.log('COULD-NOT-RUN: no entry on file was recorded by two lanes, so nothing was compared - a single copy agreeing with itself is not a comparison');
      return 3;
    }
    console.log(`no divergence: ${lines.length} entr(y/ies) agree across the lanes that recorded them${single.length ? `, and ${single.length} had only one lane and were not compared` : ''}`);
    return 0;
  }
  console.log('usage: credential-copies.mjs --record --lane <name> | --report | --self-test');
  return 2;
}

process.exit(main(process.argv.slice(2)));
