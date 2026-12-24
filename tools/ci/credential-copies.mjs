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
 * The lane is DERIVED, not typed. On 2026-12-24 the rows on file carried hand-typed labels ("gates",
 * "aethon-desktop-builds") that nothing else in the repository or memory had ever heard of, so the ledger
 * could not say who held anything and one label per secret could never find a second lane. The lane now comes
 * from facts the runner already has: GITHUB_REPOSITORY/GITHUB_WORKFLOW in a workflow, and in a sandbox the
 * hostname and the working directory. --lane still overrides it, and a row says which it was.
 *
 * Usage:
 *   node tools/ci/credential-copies.mjs --record --lane <name>     # appends this lane's row (lane optional)
 *   node tools/ci/credential-copies.mjs --record-env A_TOKEN,B_TOKEN  # records the secrets this job was given
 *   node tools/ci/credential-copies.mjs --report                   # compares every row on file
 *   node tools/ci/credential-copies.mjs --self-test
 *
 * --record-env records each named environment variable that is set, under the entry id "secret:<NAME>". That id
 * is the same for every workflow that reads the same secret, which is what lets the comparison find a second
 * lane the first time a second workflow reads it - without anybody being found and asked to type a name.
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
/* Where a run writes its rows before they are published. A workflow records into $RUNNER_TEMP and the commit
   script appends after it has checked out origin, so a row cannot be lost by a checkout and cannot land on
   another run's push. Defaults to the ledger itself for a sandbox recording straight into its own clone. */
const OUT = (() => { const i = process.argv.indexOf('--out'); return i > -1 ? process.argv[i + 1] : null; })();
const VAULT = process.env.CREDENTIAL_VAULT_DIR || join(homedir(), '.vault');

/* Which probe answers "does this copy authenticate", by entry-name pattern. An entry with no probe declared
   is reported as not-probed - never as alive, and never as a divergence, because nothing was measured. */
const PROBES = [
  { match: /github|pat|release.token|site.read|gh_dl/i, kind: 'github',
    run: (v) => {
      const out = execFileSync('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}',
        '-H', `Authorization: Bearer ${v}`, 'https://api.github.com/user'], { encoding: 'utf8', timeout: 20000 });
      return { capability: out.trim() === '200' ? 'ok' : `http ${out.trim()}`, ok: out.trim() === '200' };
    } },
  { match: /cloudflare|pages.token|workers.token|d1|cf_api/i, kind: 'cloudflare',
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

/* Where this lane's identity comes from, and never from somebody typing it. */
function deriveLane() {
  if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY) {
    const wf = process.env.GITHUB_WORKFLOW || 'workflow';
    return { lane: `${process.env.GITHUB_REPOSITORY}/${wf}`, source: 'derived:github' };
  }
  let host = 'sandbox';
  try { host = execFileSync('hostname', [], { encoding: 'utf8' }).trim() || host; } catch {}
  let cwd = process.cwd();
  return { lane: `sandbox:${host}:${cwd}`, source: 'derived:sandbox' };
}

/* Rows for the secrets a job was actually handed, by name. Length, capability and the run - never the value. */
function envRows(lane, names, nowIso) {
  const rows = [];
  for (const name of names) {
    const v = process.env[name];
    if (!v) continue;
    const probe = probeFor(name);
    let capability = 'not-probed', ok = null;
    if (probe) {
      try { const r = probe.run(v); capability = r.capability; ok = r.ok; }
      catch (e) { capability = `probe-failed ${String(e.message || e).slice(0, 60)}`; ok = false; }
    }
    rows.push({ lane, entry: `secret:${name}`, length: v.length, mtime: nowIso, capability, ok, at: nowIso,
      run: process.env.GITHUB_RUN_ID || null });
  }
  return rows;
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
function judge(rowsAll) {
  /* ONE ROW PER LANE AND ENTRY: THE NEWEST. A lane that records every day would otherwise look like a crowd of
     lanes agreeing with each other, and its own yesterday would count as a second opinion. Measured need
     2026-12-24, the first day the daily probe recorded rows of its own. */
  const newest = new Map();
  for (const r of rowsAll) {
    const k = `${r.lane}\u0000${r.entry}`;
    const prev = newest.get(k);
    if (!prev || String(r.at || '') >= String(prev.at || '')) newest.set(k, r);
  }
  const rows = [...newest.values()];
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
  if (argv.includes('--record-env')) {
    const names = (argv[argv.indexOf('--record-env') + 1] || '').split(',').map((x) => x.trim()).filter(Boolean);
    if (!names.length) { console.log('COULD-NOT-RUN: --record-env needs a comma-separated list of environment variable names'); return 3; }
    const d = lane ? { lane, source: 'typed' } : deriveLane();
    const nowIso = new Date().toISOString();
    const rows = envRows(d.lane, names, nowIso);
    if (!rows.length) { console.log(`COULD-NOT-RUN: none of ${names.join(', ')} was set in this job, so nothing was recorded`); return 3; }
    const stamped = rows.map((r) => ({ ...r, lane_source: d.source }));
    appendFileSync(OUT || LEDGER, stamped.map((r) => JSON.stringify(r)).join('\n') + '\n');
    console.log(`recorded ${stamped.length} entr(y/ies) from lane ${d.lane} (${d.source}) into ${LEDGER} - length, capability and the run, never a value`);
    return 0;
  }
  if (argv.includes('--record')) {
    const d = lane ? { lane, source: 'typed' } : deriveLane();
    const rows = localRows(d.lane, new Date().toISOString());
    if (rows === null) { console.log(`COULD-NOT-RUN: there is no vault directory at ${VAULT}, so this lane's copies were not measured`); return 3; }
    if (!rows.length) { console.log(`COULD-NOT-RUN: ${VAULT} holds no projected credential, so this lane recorded nothing`); return 3; }
    appendFileSync(OUT || LEDGER, rows.map((r) => JSON.stringify({ ...r, lane_source: d.source })).join('\n') + '\n');
    console.log(`recorded ${rows.length} entr(y/ies) from lane ${d.lane} (${d.source}) into ${LEDGER} - length, mtime and capability, never a value`);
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
