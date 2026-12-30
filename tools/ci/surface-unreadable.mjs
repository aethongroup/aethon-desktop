#!/usr/bin/env node
// Hold the set of surfaces that could not be read to a committed baseline, and print the count either way.
//
// WHY A SET AND NOT A COUNT. "Four surfaces could not be read" is the same number whether nothing moved,
// or one surface was fixed while another broke. The number cannot tell those apart; the set can. So the
// baseline holds the NAMES, the count is derived from them, and the comparison is set membership.
//
// WHY A THRESHOLD AT ALL. The job's own header says a surface that cannot be read "is a debt to be written
// down, not an alarm to be raised at night", and that is true about the artifact. It is false about the
// gate: a scheduled run that is green on an unreadable surface reads as "every surface traced", which is
// the lie this fleet has spent the night removing. A permanent red is the other failure - it is ignored
// within a week and then it is a green with extra steps. So the verdict is a comparison: red when the
// current set contains a surface the baseline did not, green when it holds or shrinks, and the count is
// printed on every run so the green never hides the number.
//
// THE BASELINE IS NEVER REWRITTEN BY A RUN THAT FAILED. --write refuses when the set grew: a failing run
// that also blesses its own new debt is how a threshold becomes a rubber stamp. It rewrites only when the
// set holds or shrinks, and it stamps the date and the writer it read, so the record says who accepted it.
//
// Usage:
//   node tools/ci/surface-unreadable.mjs --table /tmp/provenance.txt --baseline tools/ci/surface-unreadable-baseline.json [--write] [--json]
// Exit: 0 the set held or shrank; 1 it grew; 3 the inputs could not be read.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);
const JSON_OUT = has('json');

/* The verdicts that mean "this surface was not measured". A red is not one of them: red is a measurement
   that came back wrong, and it has its own gate. Unverified is not one either - it is a record that cannot
   be proved, which is a different debt and is counted by the check's own rules. */
const UNREADABLE = new Set(['could-not-run']);

export function parseTable(text) {
  const rows = [];
  for (const line of String(text || '').split('\n')) {
    const t = line.trim();
    if (!t.startsWith('|')) continue;
    const cells = t.split('|').map((c) => c.trim());
    // | surface | live build id | commit | workflow run | verdict |
    if (cells.length < 7) continue;
    const surface = cells[1];
    const verdict = cells[5];
    if (!surface || surface === 'surface' || /^-+$/.test(surface)) continue;
    rows.push({ surface, verdict });
  }
  return rows;
}

export function compare(rows, baseline) {
  const current = rows.filter((r) => UNREADABLE.has(r.verdict)).map((r) => r.surface).sort();
  const known = new Set((baseline && baseline.unreadable) || []);
  const grew = current.filter((s) => !known.has(s));
  const recovered = [...known].filter((s) => !current.includes(s)).sort();
  return { current, known: [...known].sort(), grew, recovered, total: rows.length };
}

function selfTest() {
  let bad = 0;
  const ok = (label, cond, detail) => { if (!cond) { bad += 1; console.log(`FAIL ${label}${detail ? ': ' + detail : ''}`); } else console.log(`ok   ${label}`); };
  const table = [
    '| surface | live build id | commit | workflow run | verdict |',
    '| --- | --- | --- | --- | --- |',
    '| s-one | v1 | abc123 | 12 (w.yml) | pass |',
    '| s-two | unreadable: no host read | - | - | could-not-run |',
    '| s-three | v3 | def456 | 13 (w.yml) | red |',
    '| s-four | - | - | - | unverified |',
  ].join('\n');
  const rows = parseTable(table);
  ok('the table parses to four rows', rows.length === 4, String(rows.length));
  ok('the unreadable set is exactly s-two', JSON.stringify(rows.filter((r) => UNREADABLE.has(r.verdict)).map((r) => r.surface)) === '["s-two"]');
  ok('a red is not unreadable, and unverified is not either', !rows.some((r) => r.surface !== 's-two' && UNREADABLE.has(r.verdict)));

  const holds = compare(rows, { unreadable: ['s-two'] });
  ok('the set holds: nothing grew, nothing recovered', holds.grew.length === 0 && holds.recovered.length === 0);
  ok('the count is derived from the set', holds.current.length === 1 && holds.total === 4);

  const shrank = compare(rows, { unreadable: ['s-two', 's-old'] });
  ok('the set shrank: the recovered surface is named', shrank.grew.length === 0 && shrank.recovered.join() === 's-old');

  const grew = compare(rows, { unreadable: ['s-other'] });
  ok('a new unreadable surface is growth, and is named', grew.grew.join() === 's-two' && grew.recovered.join() === 's-other');

  const empty = compare(rows, null);
  ok('no baseline at all reads as growth, not as a pass', empty.grew.join() === 's-two');

  const one = parseTable('| surface | live build id | commit | workflow run | verdict |\n| --- | --- | --- | --- | --- |\n| s-only | v | c | r | could-not-run |');
  ok('a one-row table parses', one.length === 1 && one[0].surface === 's-only');

  const junk = parseTable('not a table at all');
  ok('junk parses to nothing rather than throwing', junk.length === 0);

  console.log(bad === 0 ? 'self-test: every case passed' : `self-test: ${bad} case(s) failed`);
  return bad === 0 ? 0 : 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (has('self-test')) process.exit(selfTest());
  const tableFile = opt('table', '/tmp/provenance.txt');
  const baselineFile = opt('baseline', path.join('tools', 'ci', 'surface-unreadable-baseline.json'));
  let text;
  try { text = fs.readFileSync(tableFile, 'utf8'); } catch (e) {
    console.error(`COULD-NOT-RUN: the check's own table (${tableFile}) could not be read, so which surfaces could not be read is unknown: ${e.message}`);
    process.exit(3);
  }
  const rows = parseTable(text);
  if (rows.length === 0) {
    console.error(`COULD-NOT-RUN: ${tableFile} holds no surface rows, so the unreadable set is unknown rather than empty`);
    process.exit(3);
  }
  /* A SHORT TABLE IS NOT A SMALL FLEET. The table is written by a check that can die partway, and every surface it
     did not reach is then absent from it - which the first-reading path would record as "not unreadable" and no
     later run would ever expect again. Measured 2026-12-30 on main's own point: a baseline taken from a table of
     two rows prints "2 of 2" and looks complete whether the fleet has two surfaces or twelve.
     So when the declared list is given, the table must cover it. Coverage, not a count: a count cannot tell a
     missing surface from a renamed one, and it is the names the record holds. */
  const declaredFile = opt('declared', '');
  if (declaredFile) {
    let names = [];
    try {
      const doc = JSON.parse(fs.readFileSync(declaredFile, 'utf8'));
      names = (doc.surfaces || []).map((x) => x.surface).filter(Boolean);
    } catch (e) {
      console.error(`COULD-NOT-RUN: the declared surface list (${declaredFile}) could not be read: ${e.message}`);
      process.exit(3);
    }
    if (names.length === 0) {
      console.error(`COULD-NOT-RUN: ${declaredFile} declares no surfaces, so whether this table covers the fleet is unknown`);
      process.exit(3);
    }
    const present = new Set(rows.map((r) => r.surface));
    const missing = names.filter((n) => !present.has(n));
    if (missing.length > 0) {
      console.error(`COULD-NOT-RUN: the table covers ${names.length - missing.length} of ${names.length} declared surfaces, so it is a short read and not a fleet reading. Missing: ${missing.join(', ')}. Recording a baseline from this would make every one of them a surface nothing expects to hear from again.`);
      process.exit(3);
    }
  }
  let baseline = null;
  let baselineMissing = false;
  try { baseline = JSON.parse(fs.readFileSync(baselineFile, 'utf8')); } catch (e) { baseline = null; baselineMissing = true; }
  /* A MISSING RECORD IS NOT A PASS, AND IT IS NOT GROWTH EITHER. Growth would red on the fleet's existing
     debt the first time this gate ever runs, which is the alarm the header argues against; a pass would
     bless a set nobody ever wrote down. So the first run WRITES the record - dated, with the writer, and
     with the list printed - and says in as many words that this is a first reading and not a verdict.
     From the second run on, the comparison is the verdict. */
  if (baselineMissing) {
    if (!has('write')) {
      console.error(`COULD-NOT-RUN: ${baselineFile} does not exist, so whether the unreadable set grew is unknown. Run with --write once to create the record.`);
      process.exit(3);
    }
    const first = { date: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), writer: process.env.GITHUB_ACTOR || 'surface-provenance', note: 'FIRST READING: the set of surfaces that could not be read when this record was created. From the next run on, a surface in this list that recovers shrinks it and a surface not in it that fails reds the run.', unreadable: rows.filter((r) => UNREADABLE.has(r.verdict)).map((r) => r.surface).sort() };
    fs.writeFileSync(baselineFile, JSON.stringify(first, null, 1) + '\n');
    const line = `${first.unreadable.length} of ${rows.length} surfaces could not be read, and this is the FIRST READING - the record did not exist until now`;
    if (JSON_OUT) console.log(JSON.stringify({ line, verdict: 'first-reading', unreadable: first.unreadable, total: rows.length, baseline_file: baselineFile }));
    else console.log(`UNREADABLE SURFACES: ${line}\n  recorded in ${baselineFile} with the date and the writer; a new unreadable surface reds the run from here on`);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### Unreadable surfaces\n\n${line}\n\nFirst reading: the record did not exist, so nothing is compared yet. A surface that is not in this list and fails will red the next run.\n`);
    process.exit(0);
  }
  const c = compare(rows, baseline);
  const baselineCount = c.known.length;
  const line = `${c.current.length} of ${c.total} surfaces could not be read, baseline ${baselineCount}`;
  const verdict = c.grew.length > 0 ? 'red' : 'green';
  const why = c.grew.length > 0
    ? `NEW: ${c.grew.join(', ')} - not in the baseline, so this run got worse, not the same`
    : c.recovered.length > 0
      ? `recovered: ${c.recovered.join(', ')} - fewer than the baseline, and the baseline is rewritten to match`
      : 'the set holds';
  if (JSON_OUT) console.log(JSON.stringify({ line, verdict, ...c, baseline_file: baselineFile }));
  else {
    console.log(`UNREADABLE SURFACES: ${line}`);
    console.log(`  ${why}`);
    if (c.current.length) console.log(`  unreadable: ${c.current.join(', ')}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### Unreadable surfaces\n\n${line}\n\n${why}\n${c.current.length ? `\nUnreadable: ${c.current.join(', ')}\n` : ''}`);
  }
  if (c.grew.length > 0) process.exit(1);
  /* A FAILING RUN NEVER BLESSES ITS OWN DEBT: the exit above happens first. A holding or shrinking run
     rewrites the record with the date and the writer it read, so the next reader knows who accepted it. */
  if (has('write') && (c.recovered.length > 0 || !baseline)) {
    const next = { date: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), writer: process.env.GITHUB_ACTOR || 'surface-provenance', note: 'the set of surfaces that could not be read, as of the date above; the count is derived from this list', unreadable: c.current };
    fs.writeFileSync(baselineFile, JSON.stringify(next, null, 1) + '\n');
    console.log(`baseline rewritten: ${baselineFile} (${c.current.length} unreadable, writer ${next.writer})`);
  }
  process.exit(0);
}
