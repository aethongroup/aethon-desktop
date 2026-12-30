#!/usr/bin/env node
/* THE FRAMES TABLE, READ BACK: EVERY SURFACE AT 390 AND 1440, AND THE TREE THAT SERVED IT.
 *
 * frames-manifest.jsonl is appended to one line per capture by tools/release/frames-manifest.mjs, which also
 * reads the file back in its own --report. Read as a file, it answers the question only for a reader who already
 * knows which products to expect: the two rows on main are both PRISM, and a reader that prints them and stops has
 * told a person the fleet is covered when one product has been photographed at two widths. So this reader does
 * what the raw file cannot:
 *
 *   IT NAMES THE PRODUCTS THAT ARE NOT THERE. The expected set is derived from the list the frame clock itself
 *   dispatches from (FLEET_FILE and FLEET_FIELD, below - the only place a product enters this table), and every
 *   expected product with no row is printed, counted and named again in the verdict. A product with a row at one
 *   width is named as missing the other. Silence is the one thing this output never does.
 *
 *   IT GROUPS BY PRODUCT AND THEN BY WIDTH, because that is how the question is asked: every surface, at 390 and
 *   at 1440, with the tag, the build id, the tree sha and the frame sha of each - printed in full, because a
 *   truncated hash cannot be compared with the next row's.
 *
 *   IT REPORTS ROWS THAT CANNOT ANSWER. The recorder writes "unmeasured" for a field a run could not fill rather
 *   than leaving it out, so a row can be present and still unable to say which build it is. Those rows are named
 *   with the exact fields, and counted apart from the missing ones: three different gaps have three different
 *   owners - the clock has to dispatch, the capture has to run at the second width, the recorder has to fill a
 *   field - and one number covering all three would send a person to the wrong place.
 *
 *   IT CAN FAIL, THREE WAYS, EACH FOR ONE REASON. --fail-on-missing-product reddens when a product has no row at
 *   any width. --fail-on-missing-width reddens when a product has a row but not at every width asked: half a
 *   surface is the same hole to the person looking at that width. --fail-on-unmeasured reddens only when a row
 *   exists and carries an unmeasured field. None reddens for another's reason, and the fixtures beside this file
 *   prove that including the negative cases - a report nobody can fail is a report nobody reads.
 *
 * THE EXPECTED SET IS DERIVED, NOT TYPED. When the fleet list cannot be read, this run does not judge coverage
 * against an empty set (an empty expected set makes every table look complete): it prints the rows it has, says
 * the coverage was not judged, and exits 3. --expect NAME,NAME is the one override, and the output says so.
 *
 * AN EMPTY MANIFEST IS AN ANSWER, NOT A FAILURE TO RUN. Zero lines means nothing has been captured, which is the
 * loudest coverage gap this table can have; it is printed as every expected product missing, not as a broken read.
 * Only an unreadable file or an unreadable fleet list is could-not-run.
 *
 * Nothing here writes: it never appends a row, never repairs one, and never captures a frame.
 *
 * Usage:
 *   node tools/release/frames-table.mjs [--manifest frames-manifest.jsonl] [--widths 390,1440]
 *        [--fleet tools/release/frames-targets.json | --expect PRISM,LUCID]
 *        [--fail-on-missing-product] [--fail-on-missing-width] [--fail-on-unmeasured]
 *   node tools/release/frames-table.mjs --selftest
 *
 * Exit: 0 the table was read and every gate asked for was satisfied; 1 a gate failed; 2 usage;
 *       3 could not run (the manifest or the fleet list could not be read).
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');

const UNMEASURED = 'unmeasured';
const DEFAULT_WIDTHS = ['390', '1440'];

/* THE ONE PLACE A PRODUCT ENTERS THIS TABLE: the fleet list the served-build frame clock dispatches from. It is
   read, not copied, so a product added to the clock is expected here without a second edit and a product taken
   off it stops being claimed. That file's own header forbids deleting a row to make the list look finished, which
   is the same rule as this reader's: a product nobody photographed is named, not dropped. */
const FLEET_FILE = resolve(REPO, 'tools/release/frames-targets.json');
const FLEET_FIELD = 'targets[].label';

const DEFAULT_MANIFEST = resolve(REPO, 'frames-manifest.jsonl');

/* The recorder's field list, repeated rather than imported: importing tools/release/frames-manifest.mjs would run
   its module body, which ends in process.exit(append()) - asking this table a question would append a row to it. */
const ROW_FIELDS = ['product', 'tree_sha', 'tag', 'asset', 'asset_sha256', 'build_id', 'width', 'height',
                    'frame_sha256', 'run_id', 'at'];

const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
const unmeasured = (v) => { const s = str(v); return s === '' || s === UNMEASURED; };
const shown = (v) => (unmeasured(v) ? UNMEASURED : str(v));
const joinWidths = (ws) => (ws.length > 1 ? `${ws.slice(0, -1).join(', ')} and ${ws[ws.length - 1]}` : String(ws[0]));
/* Paths are printed relative to the repository when they are inside it: a person reads "frames-manifest.jsonl",
   and a path that only means something on this machine reads as a fact about the file that it is not. */
const rel = (p) => { const r = resolve(p); return r.startsWith(REPO + '/') ? r.slice(REPO.length + 1) : r; };

class Usage extends Error {}

function usage() {
  return [
    'usage: node tools/release/frames-table.mjs [--manifest FILE] [--widths 390,1440]',
    '         [--fleet FILE | --expect NAME,NAME]',
    '         [--fail-on-missing-product] [--fail-on-missing-width] [--fail-on-unmeasured]',
    '       node tools/release/frames-table.mjs --selftest',
    '',
    'Prints every surface in the frames manifest, grouped by product and then by width, with the tag, build id,',
    'tree sha and frame sha of each, and names every expected product that has no row and every width a product is',
    'missing. The expected set is read from the fleet list the frame clock dispatches from; --expect overrides it.',
    'Exit: 0 read and every gate satisfied, 1 a gate failed, 2 usage, 3 could not run.',
  ].join('\n') + '\n';
}

function parseArgs(argv) {
  const o = {
    manifest: DEFAULT_MANIFEST, widths: DEFAULT_WIDTHS, fleet: FLEET_FILE, expect: null,
    failOnMissingProduct: false, failOnMissingWidth: false, failOnUnmeasured: false, help: false,
  };
  const value = (i, name) => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Usage(`${name} needs a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--manifest') { o.manifest = resolve(value(i, a)); i += 1; }
    else if (a === '--fleet') { o.fleet = resolve(value(i, a)); i += 1; }
    else if (a === '--widths') {
      const w = value(i, a).split(',').map((s) => s.trim()).filter(Boolean);
      i += 1;
      if (!w.length) throw new Usage('--widths needs at least one width, e.g. --widths 390,1440');
      const bad = w.filter((s) => !/^\d+$/.test(s));
      if (bad.length) throw new Usage(`--widths takes widths in pixels; ${bad.join(', ')} is not one`);
      o.widths = [...new Set(w)];
    }
    else if (a === '--expect') {
      const names = value(i, a).split(',').map((s) => s.trim()).filter(Boolean);
      i += 1;
      if (!names.length) throw new Usage('--expect needs at least one product name');
      o.expect = names;
    }
    else if (a === '--fail-on-missing-product') o.failOnMissingProduct = true;
    else if (a === '--fail-on-missing-width') o.failOnMissingWidth = true;
    else if (a === '--fail-on-unmeasured') o.failOnUnmeasured = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else throw new Usage(`unknown flag ${a}`);
  }
  return o;
}

/* A label repeated in the fleet list is one product: frames-targets.json names PRISM twice today (a pointed row
   and an unpointed one), and counting that as two products would invent a gap that does not exist. The repeat is
   reported rather than silently folded, because a duplicate row in the clock's list is worth knowing about. */
function dedupeLabels(names) {
  const seen = new Map();
  const dupes = [];
  for (const name of names) {
    const key = name.toUpperCase();
    if (seen.has(key)) { if (!dupes.includes(name)) dupes.push(name); continue; }
    seen.set(key, name);
  }
  return { labels: [...seen.values()], dupes };
}

function deriveFleet(file) {
  let doc;
  try { doc = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { return { labels: [], dupes: [], unlabelled: 0, why: `${file} could not be read (${e.message})` }; }
  const targets = doc && Array.isArray(doc.targets) ? doc.targets : null;
  if (!targets) {
    return { labels: [], dupes: [], unlabelled: 0, why: `${file} carries no targets[] array, and ${FLEET_FIELD} is where the fleet list lives` };
  }
  const named = [];
  let unlabelled = 0;
  for (const t of targets) {
    const label = str(t && t.label);
    if (!label) { unlabelled += 1; continue; }
    named.push(label);
  }
  const { labels, dupes } = dedupeLabels(named);
  if (!labels.length) return { labels, dupes, unlabelled, why: `${file} names no product in ${FLEET_FIELD}` };
  return { labels, dupes, unlabelled, why: null };
}

function run(argv, write) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof Usage)) throw e;
    write(`REFUSED: ${e.message}\n\n${usage()}`);
    return 2;
  }
  if (o.help) { write(usage()); return 0; }

  /* THE MANIFEST, OR NOTHING TO READ. An unreadable path is could-not-run; an empty file is a table with no
     captures in it, which the coverage below reports as every expected product missing. */
  let text;
  try { text = readFileSync(o.manifest, 'utf8'); }
  catch (e) {
    write(`COULD-NOT-RUN: ${rel(o.manifest)} could not be read (${e.message}), so no surface was reported\n`);
    return 3;
  }

  const rows = [];
  const unreadable = [];
  text.split('\n').forEach((line, n) => {
    if (!line.trim()) return;
    try {
      const row = JSON.parse(line);
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('not a JSON object');
      rows.push({ row, line: n + 1 });
    } catch (e) {
      unreadable.push({ line: n + 1, why: e.message });
    }
  });

  /* THE EXPECTED SET, DERIVED. --expect is the one override and the output names which source judged coverage. */
  let fleet;
  if (o.expect) {
    const { labels, dupes } = dedupeLabels(o.expect);
    fleet = { labels, dupes, unlabelled: 0, why: null, source: `--expect on the command line (${o.expect.join(', ')})` };
  } else {
    fleet = deriveFleet(o.fleet);
    fleet.source = `${rel(o.fleet)} ${FLEET_FIELD}`;
  }

  const groups = new Map();
  for (const { row, line } of rows) {
    const label = str(row.product) || '(no product field)';
    const key = label.toUpperCase();
    if (!groups.has(key)) groups.set(key, { label, widths: new Map() });
    const g = groups.get(key);
    const w = str(row.width) || UNMEASURED;
    if (!g.widths.has(w)) g.widths.set(w, []);
    g.widths.get(w).push({ row, line });
  }
  /* Newest first inside a width: when a surface has been captured twice, the row a person wants first is the one
     that describes what is served now. A row with no readable date sorts last rather than pretending to be new. */
  for (const g of groups.values()) {
    for (const list of g.widths.values()) {
      list.sort((a, b) => (Date.parse(str(b.row.at)) || 0) - (Date.parse(str(a.row.at)) || 0));
    }
  }

  write(`FRAMES TABLE  ${rel(o.manifest)}\n`);
  write(`  rows          ${rows.length} capture line(s)${unreadable.length ? `, ${unreadable.length} unreadable line(s)` : ''}\n`);
  write(`  expected set  ${fleet.labels.length} product(s), read from ${fleet.source}\n`);
  write(`  widths        ${joinWidths(o.widths)}\n`);
  if (fleet.unlabelled) {
    write(`  NOTE          ${fleet.unlabelled} target row(s) in the fleet list carry no label, so nothing could be expected for them\n`);
  }
  if (fleet.dupes && fleet.dupes.length) {
    write(`  NOTE          the fleet list names ${fleet.dupes.join(', ')} more than once; each is read as one product\n`);
  }
  write('\n');

  if (!fleet.labels.length) {
    /* NO EXPECTED SET, NO VERDICT. Printing rows and stopping here is exactly the silence this file exists to
       remove, so the rows are printed and the coverage is declared unjudged. */
    for (const g of groups.values()) printProduct(write, g.label, g, o.widths, 'rows only - the expected set could not be derived, so coverage was not judged');
    write(`\nCOVERAGE NOT JUDGED: the expected set could not be derived (${fleet.why}), so this table cannot say whether the\n`);
    write('fleet is covered. Pass --expect NAME,NAME, or fix the fleet list it reads.\n');
    return 3;
  }

  const expectedKeys = new Set(fleet.labels.map((l) => l.toUpperCase()));
  const absent = [];
  const halfCovered = [];
  const covered = [];
  for (const label of fleet.labels) {
    const g = groups.get(label.toUpperCase());
    if (!g) { absent.push(label); continue; }
    const have = o.widths.filter((w) => g.widths.has(w));
    const missing = o.widths.filter((w) => !g.widths.has(w));
    if (missing.length) halfCovered.push({ label: g.label, have, missing });
    else covered.push({ label: g.label, widths: have });
  }
  const extras = [...groups.entries()].filter(([key]) => !expectedKeys.has(key)).map(([, g]) => g);

  /* A row captured at a width this run did not ask about is not a gap, but it is not nothing either: a person who
     asked for 390 and 1440 and sees no 768 line should be told the row exists rather than wonder where it went. */
  const strays = rows
    .filter(({ row }) => !o.widths.includes(str(row.width)))
    .map(({ row, line }) => ({ label: str(row.product) || '(no product field)', width: str(row.width) || UNMEASURED, line }));

  const unmeasuredRows = [];
  for (const { row, line } of rows) {
    const fields = ROW_FIELDS.filter((f) => unmeasured(row[f]));
    if (fields.length) {
      unmeasuredRows.push({ label: str(row.product) || '(no product field)', width: str(row.width) || UNMEASURED, line, fields });
    }
  }

  for (const label of fleet.labels) {
    const g = groups.get(label.toUpperCase());
    if (!g) continue;
    const missing = o.widths.filter((w) => !g.widths.has(w));
    printProduct(write, g.label, g, o.widths,
      missing.length ? `missing ${joinWidths(missing)}` : `covered at ${joinWidths(o.widths)}`);
  }
  for (const g of extras) {
    printProduct(write, g.label, g, o.widths, 'not in the fleet list - this row was captured for a product the list does not name');
  }

  if (absent.length) {
    write(`NOT IN THE TABLE - no row at any width (${absent.length} of ${fleet.labels.length} expected):\n`);
    for (const label of absent) write(`  ${label}\n`);
    write('\n');
  }
  if (halfCovered.length) {
    write(`HALF-COVERED - a row at one width, nothing at the other (${halfCovered.length}):\n`);
    for (const h of halfCovered) write(`  ${h.label}: has ${h.have.join(', ')}; no row at ${h.missing.join(', ')}\n`);
    write('\n');
  }
  if (unmeasuredRows.length) {
    write(`ROWS THAT CANNOT ANSWER - the row exists but a field was never measured (${unmeasuredRows.length} of ${rows.length} row(s)):\n`);
    for (const u of unmeasuredRows) write(`  ${u.label} at ${u.width} (line ${u.line}): ${u.fields.join(', ')}\n`);
    write('\n');
  }
  if (unreadable.length) {
    write(`UNREADABLE LINES - in the table, and no reader can say what they record (${unreadable.length}):\n`);
    for (const u of unreadable) write(`  line ${u.line}: ${u.why}\n`);
    write('\n');
  }
  if (strays.length) {
    write(`AT A WIDTH NOT ASKED FOR - captured, and outside the widths this run asked about (${strays.length}):\n`);
    for (const s of strays) write(`  ${s.label} at ${s.width} (line ${s.line})\n`);
    write('\n');
  }
  if (extras.length) {
    write(`NOT IN THE FLEET LIST (${extras.length}):\n`);
    for (const g of extras) write(`  ${g.label}: either the fleet list is behind the fleet or the row's product name is a typo\n`);
    write('\n');
  }

  const bothWidths = covered.length;
  write(`SUMMARY  ${bothWidths} of ${fleet.labels.length} expected product(s) covered at ${joinWidths(o.widths)}; ` +
        `${halfCovered.length} half-covered; ${absent.length} with no row; ` +
        `${unmeasuredRows.length} of ${rows.length} row(s) carrying an unmeasured field; ` +
        `${unreadable.length} unreadable line(s)\n`);

  const gaps = [];
  if (absent.length) gaps.push(`${absent.length} product(s) have no row at all: ${absent.join(', ')}`);
  if (halfCovered.length) gaps.push(`${halfCovered.length} product(s) ${halfCovered.length === 1 ? 'is' : 'are'} missing a width: ${halfCovered.map((h) => `${h.label} (no ${h.missing.join(', ')})`).join(', ')}`);
  if (unmeasuredRows.length) gaps.push(`${unmeasuredRows.length} row(s) cannot answer: ${unmeasuredRows.map((u) => `${u.label} at ${u.width} (${u.fields.join(', ')})`).join(', ')}`);
  if (unreadable.length) gaps.push(`${unreadable.length} line(s) cannot be read`);
  if (gaps.length) write(`VERDICT  INCOMPLETE - ${gaps.join('; ')}\n`);
  else write(`VERDICT  COMPLETE - every expected product has a measured row at ${joinWidths(o.widths)}\n`);

  /* THE GATES. Each one names its own reason, and none of them can pass because another one's condition held. */
  /* A SATISFIED GATE NAMES THE CONDITION IT MEASURED, in the same words a failed one uses. It used to print only
     the flag name - `GATE     satisfied --fail-on-unmeasured` - which was the only line in this whole output that
     withheld what it had measured, and it is how a satisfied gate came to sit beside "VERDICT INCOMPLETE - 6
     product(s) have no row at all" and read as a contradiction. Measured 2026-12-30 on run 52825502550: the two
     lines answer different questions (a row that cannot answer, versus a product with no row), and only the
     failure line said so. */
  let failed = 0;
  const gate = (asked, condition, line) => {
    if (!asked) return;
    if (condition) { write(`GATE     FAILED ${line}\n`); failed += 1; }
    else write(`GATE     satisfied ${line}\n`);
  };
  gate(o.failOnMissingProduct, absent.length > 0,
    `--fail-on-missing-product: ${absent.length} product(s) have no row at any width${absent.length ? ` (${absent.join(', ')})` : ''}`);
  gate(o.failOnMissingWidth, halfCovered.length > 0,
    `--fail-on-missing-width: ${halfCovered.length} product(s) have a row at one width and none at another${halfCovered.length ? ` (${halfCovered.map((h) => `${h.label}: no ${h.missing.join(', ')}`).join('; ')})` : ''}`);
  gate(o.failOnUnmeasured, unmeasuredRows.length > 0 || unreadable.length > 0,
    `--fail-on-unmeasured: ${unmeasuredRows.length} row(s) carry an unmeasured field, ${unreadable.length} line(s) cannot be read`);

  return failed ? 1 : 0;
}

function printProduct(write, label, g, widths, status) {
  write(`${label}  -  ${status}\n`);
  const pad = ' '.repeat(8);
  for (const w of widths) {
    const list = g.widths.get(w);
    if (!list) { write(`  ${w.padEnd(6)}no row at this width\n`); continue; }
    list.forEach(({ row, line }, idx) => {
      const fields = ROW_FIELDS.filter((f) => unmeasured(row[f]));
      const newest = list.length > 1 ? (idx === 0 ? '  newest' : '  older') : '';
      const cannot = fields.length ? `  [cannot answer: ${fields.join(', ')} unmeasured]` : '';
      write(`  ${w.padEnd(6)}tag ${shown(row.tag)}   build ${shown(row.build_id)}   at ${shown(row.at)}` +
            `${unmeasured(row.run_id) ? '' : `   run ${str(row.run_id)}`}${newest}${cannot}\n`);
      write(`${pad}tree  ${shown(row.tree_sha)}\n`);
      write(`${pad}frame ${shown(row.frame_sha256)}\n`);
      write(`${pad}      ${shown(row.width)}x${shown(row.height)}, asset ${shown(row.asset)}, line ${line}\n`);
    });
  }
  write('\n');
}

/* THE FIXTURES PROVE THE GATES, INCLUDING THE CASES WHERE THEY MUST NOT FIRE. Every case asserts the exit code
   and a phrase in the output, so a gate that goes red for the wrong reason (a crash, a missing file) fails here
   instead of passing as a caught gap. The negative cases matter as much: a missing product must not redden the
   unmeasured gate, and an unmeasured row must not redden the missing-product gate. */
function selftest(write) {
  const F = (name) => resolve(HERE, 'fixtures/frames', name);
  let bad = 0;
  const ok = (cond, msg) => {
    if (cond) write(`ok   ${msg}\n`);
    else { bad += 1; write(`FAIL ${msg}\n`); }
  };
  const call = (argv) => {
    let text = '';
    const code = run(argv, (s) => { text += s; });
    return { code, text };
  };
  const has = (text, phrase) => text.includes(phrase);

  // a covered product: both widths, every field measured, every gate asked for
  const allGates = ['--fail-on-missing-product', '--fail-on-missing-width', '--fail-on-unmeasured'];
  const covered = call(['--manifest', F('covered.jsonl'), '--expect', 'PRISM', ...allGates]);
  ok(covered.code === 0, `a covered product passes every gate (exit ${covered.code})`);
  ok(has(covered.text, 'VERDICT  COMPLETE'), 'a covered product is called COMPLETE');
  ok(has(covered.text, 'covered at 390 and 1440'), 'the widths asked for are the ones reported');
  ok(has(covered.text, 'tag fixture-web-vabc1234') && has(covered.text, 'tree  1111111111111111111111111111111111111111') &&
     has(covered.text, `frame ${'c'.repeat(64)}`),
     'the tag, the full tree sha and the full frame sha are printed, untruncated');
  ok(has(covered.text, 'build vabc1234'), 'the build id is printed');

  // a product with no rows: named, counted, and gateable - but not by the unmeasured gate
  const absent = call(['--manifest', F('covered.jsonl'), '--fleet', F('fleet-three.json')]);
  ok(absent.code === 0, `a report that names a missing product is still readable (exit ${absent.code})`);
  ok(has(absent.text, 'no row at any width') && has(absent.text, 'LUCID') && has(absent.text, 'EON'),
     'a product with no row is named under its own heading');
  ok(has(absent.text, 'VERDICT  INCOMPLETE - 2 product(s) have no row at all: LUCID, EON'),
     'the verdict names the missing products rather than only counting them');
  const absentGate = call(['--manifest', F('covered.jsonl'), '--fleet', F('fleet-three.json'), '--fail-on-missing-product']);
  ok(absentGate.code === 1, `--fail-on-missing-product goes red when a product has no row (exit ${absentGate.code})`);
  ok(has(absentGate.text, 'GATE     FAILED --fail-on-missing-product: 2 product(s)'), 'the failed gate says why it failed');
  const absentUnmeasured = call(['--manifest', F('covered.jsonl'), '--fleet', F('fleet-three.json'), '--fail-on-unmeasured']);
  ok(absentUnmeasured.code === 0, `--fail-on-unmeasured does not go red for a product that has no row (exit ${absentUnmeasured.code})`);
  /* A GREEN LINE HAS TO CARRY ITS EVIDENCE. This is the case that made a satisfied gate unreadable: a product
     with no row, the unmeasured gate satisfied, and the satisfied line saying what it measured rather than only
     which flag was asked for. */
  ok(has(absentUnmeasured.text, 'GATE     satisfied --fail-on-unmeasured: 0 row(s) carry an unmeasured field'),
     'a satisfied gate names the condition it measured, not only the flag it was asked with');
  ok(has(absentUnmeasured.text, 'VERDICT  INCOMPLETE') && has(absentUnmeasured.text, 'no row at all'),
     'the verdict still names the products with no row while the unmeasured gate is satisfied');

  // a row that exists but is unmeasured: gateable - but not by the missing-product gate
  const unmeas = call(['--manifest', F('unmeasured.jsonl'), '--expect', 'PRISM', '--fail-on-unmeasured']);
  ok(unmeas.code === 1, `--fail-on-unmeasured goes red on a row with an unmeasured field (exit ${unmeas.code})`);
  ok(has(unmeas.text, 'build_id, height'), 'the unmeasured fields are named');
  ok(has(unmeas.text, 'VERDICT  INCOMPLETE') && has(unmeas.text, 'cannot answer'), 'an unmeasured row is a gap, not a pass');
  const unmeasMissing = call(['--manifest', F('unmeasured.jsonl'), '--expect', 'PRISM', '--fail-on-missing-product', '--fail-on-missing-width']);
  ok(unmeasMissing.code === 0, `the missing gates do not go red for an unmeasured row (exit ${unmeasMissing.code})`);

  // a product with a row at one width only: named as missing the other, and gateable
  const half = call(['--manifest', F('one-width.jsonl'), '--expect', 'PRISM', '--fail-on-missing-width']);
  ok(half.code === 1, `--fail-on-missing-width goes red when a width has no row (exit ${half.code})`);
  ok(has(half.text, 'no row at 1440') && has(half.text, 'HALF-COVERED'), 'the missing width is named');
  const halfMissing = call(['--manifest', F('one-width.jsonl'), '--expect', 'PRISM', '--fail-on-missing-product']);
  ok(halfMissing.code === 0, `a half-covered product is not also counted as having no row (exit ${halfMissing.code})`);

  // an empty manifest: every expected product named, nothing silently fine
  const empty = call(['--manifest', F('empty.jsonl'), '--expect', 'PRISM,LUCID']);
  ok(empty.code === 0, `an empty manifest is read, not treated as a broken read (exit ${empty.code})`);
  ok(has(empty.text, '0 capture line(s)') && has(empty.text, '2 with no row') && has(empty.text, 'PRISM') && has(empty.text, 'LUCID'),
     'an empty manifest names every expected product as missing');
  const emptyGate = call(['--manifest', F('empty.jsonl'), '--expect', 'PRISM,LUCID', '--fail-on-missing-product']);
  ok(emptyGate.code === 1, `an empty manifest fails the missing-product gate (exit ${emptyGate.code})`);

  // a line that is not JSON is named, and does not vanish into a green table
  const broken = call(['--manifest', F('broken-line.jsonl'), '--expect', 'PRISM']);
  ok(broken.code === 0 && has(broken.text, 'UNREADABLE LINES') && has(broken.text, 'line 3'),
     'a line that is not JSON is named with its line number');
  const brokenGate = call(['--manifest', F('broken-line.jsonl'), '--expect', 'PRISM', '--fail-on-unmeasured']);
  ok(brokenGate.code === 1, `an unreadable line fails the unmeasured gate rather than passing as measured (exit ${brokenGate.code})`);

  // a row for a product the fleet list does not name is surfaced, not dropped
  const extra = call(['--manifest', F('extra-product.jsonl'), '--expect', 'PRISM']);
  ok(extra.code === 0 && has(extra.text, 'NOT IN THE FLEET LIST') && has(extra.text, 'SENTRIX'),
     'a row for a product outside the expected set is named');

  // a row at a width this run did not ask about is shown as captured, not dropped
  const stray = call(['--manifest', F('covered.jsonl'), '--expect', 'PRISM', '--widths', '390']);
  ok(stray.code === 0 && has(stray.text, 'AT A WIDTH NOT ASKED FOR') && has(stray.text, 'PRISM at 1440'),
     'a row at a width outside --widths is named rather than silently dropped');

  // could-not-run, and the override that turns it back into a report
  const noFile = call(['--manifest', F('does-not-exist.jsonl'), '--expect', 'PRISM']);
  ok(noFile.code === 3 && has(noFile.text, 'COULD-NOT-RUN'), `an unreadable manifest is could-not-run, not a pass (exit ${noFile.code})`);
  const noFleet = call(['--manifest', F('covered.jsonl'), '--fleet', F('does-not-exist.json')]);
  ok(noFleet.code === 3 && has(noFleet.text, 'COVERAGE NOT JUDGED'), `an unreadable fleet list refuses to judge coverage (exit ${noFleet.code})`);
  const noFleetExpect = call(['--manifest', F('covered.jsonl'), '--fleet', F('does-not-exist.json'), '--expect', 'PRISM']);
  ok(noFleetExpect.code === 0 && has(noFleetExpect.text, '--expect on the command line'),
     '--expect replaces an unreadable fleet list, and the output says which source judged coverage');

  // usage
  const unknown = call(['--nope']);
  ok(unknown.code === 2 && has(unknown.text, 'REFUSED'), `an unknown flag is a usage error (exit ${unknown.code})`);

  // the expected set really is derived from the fleet list the clock dispatches from
  let realLabels = [];
  try {
    realLabels = JSON.parse(readFileSync(FLEET_FILE, 'utf8')).targets.map((t) => str(t.label)).filter(Boolean);
  } catch { /* the case below fails and says so */ }
  const realUnique = new Set(realLabels.map((l) => l.toUpperCase())).size;
  const derived = call(['--manifest', F('covered.jsonl')]);
  ok(realUnique > 0 && has(derived.text, `${realUnique} product(s), read from ${rel(FLEET_FILE)} targets[].label`),
     `the expected set is derived from ${rel(FLEET_FILE)} (${realUnique} product(s)), not typed here`);

  write(bad ? `SELFTEST FAIL (${bad} case(s))\n` : 'SELFTEST PASS: a covered product, a product with no row, a product missing a width, a row that cannot answer, an empty manifest, an unreadable line, a row outside the fleet list, two could-not-run paths, and the expected set derived from the fleet list\n');
  return bad ? 1 : 0;
}

const argv = process.argv.slice(2);
if (argv.includes('--selftest')) process.exit(selftest((s) => process.stdout.write(s)));
process.exit(run(argv, (s) => process.stdout.write(s)));
