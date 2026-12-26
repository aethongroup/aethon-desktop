#!/usr/bin/env node
/* The id-definition ratchet.
 *
 * Every product's web build id is derived under a definition of what counts as content (build-id.py ID_DEF).
 * Definition 3 is the one that does not read a file the stamp writes; products still on 2 produce ids that
 * cannot be compared with a fresh derivation, so tree-drift has to ask both. The migration is therefore a
 * list that must SHRINK: a product moving from 2 to 3 comes off it, and nothing may ever go back on.
 *
 * What this refuses:
 *   - a product whose id_def is lower than the baseline says it was (a regression, whatever the reason);
 *   - a product that is on 2 and is not in the baseline (a new store, or a new product, that skipped the
 *     definition);
 *   - with --require-shrink, a run where the list has not shrunk since the baseline was last written.
 *
 * Usage:
 *   node tools/release/id-def-ratchet.mjs [--products tools/release/products.json] [--baseline FILE]
 *   node tools/release/id-def-ratchet.mjs --require-shrink      (for a cut report: it must have shrunk)
 *   node tools/release/id-def-ratchet.mjs --selftest
 *
 * Exit codes: 0 the list holds or shrank, 1 it grew or a product regressed, 3 nothing could be measured.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const argv = process.argv.slice(2);
const arg = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
const PRODUCTS = arg('--products', 'tools/release/products.json');
const BASELINE = arg('--baseline', 'tools/release/id-def-baseline.json');
const REQUIRE_SHRINK = argv.includes('--require-shrink');

function readStores(file) {
  let doc;
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; }
  const out = {};
  const walk = (o, p) => {
    if (!o || typeof o !== 'object') return;
    if (Object.prototype.hasOwnProperty.call(o, 'id_def')) out[p.replace(/^\//, '').split('/')[0]] = Number(o.id_def);
    for (const [k, v] of Object.entries(o)) walk(v, `${p}/${k}`);
  };
  walk(doc, '');
  return out;
}

function judge(current, baseline, requireShrink) {
  const problems = [];
  const FLOOR = 3;
  const still2 = Object.entries(current).filter(([, d]) => d < FLOOR).map(([p]) => p).sort();
  for (const [p, d] of Object.entries(current)) {
    if (!(p in baseline)) {
      /* BASELINE MEANS OLDER THAN THE RATCHET; ABSENT MEANS NEW, AND ONLY ONE OF THOSE MAY BE BELOW THE FLOOR.
         This used to say "a store may not be added to this list" for both, which was true and useless: on
         2026-12-23 a cut was refused for datum-tv and hub, and the shortest way to a green cut was to write
         both into the baseline - grandfathering a brand new store at definition 2 and turning the ratchet
         into a list anyone may join. So the two cases are named separately, and the one that is debt says
         what to do instead of inviting an exception. */
      if (d < FLOOR) {
        problems.push(`${p} is a NEW store at id_def ${d}, below the floor of ${FLOOR}, and is not in the baseline - the baseline records debt older than the ratchet and may not be added to, so this store has to reach definition ${FLOOR} before it ships`);
      } else {
        problems.push(`${p} is at id_def ${d} and is not in the baseline - record it at that value, because every store that derives an id has to be recorded here (it is above the floor, so recording it is bookkeeping, not debt)`);
      }
      continue;
    }
    if (d < baseline[p]) problems.push(`${p} went from id_def ${baseline[p]} to ${d} - the definition may not move backwards`);
  }
  for (const p of Object.keys(baseline)) {
    // Keys beginning with _ are notes, not stores: the baseline carries one explaining itself, and a note
    // is not a product that went missing.
    if (p.startsWith('_')) continue;
    if (!(p in current)) problems.push(`${p} is in the baseline and no longer in products.json - remove it from the baseline deliberately, not by drift`);
  }
  const wasBelow = Object.keys(baseline).filter((p) => !p.startsWith('_') && baseline[p] < 3).length;
  const shrank = still2.length < wasBelow;
  /* AN EMPTY LIST IS THE FINISHED STATE, NOT A FAILURE TO SHRINK. On 26 December 2026 the baseline recorded
     cortex and forge at 4, which emptied the below-3 list - the migration finished. The shrink test was
     `still2.length < wasBelow`, so with 0 and 0 a feature cut could never satisfy it again: "nothing shrank:
     0 store(s) are still below id_def 3 (none)" on every future minor or major cut, for a migration that had
     already completed. A requirement nobody can ever satisfy again is a red people learn to ignore, and it is
     the same shape as the gates removed the same day. So: a cut must have shrunk the list OR the list must be
     empty. A list that is not empty and did not move still refuses. */
  const finished = still2.length === 0 && wasBelow === 0;
  if (requireShrink && !shrank && !finished) {
    problems.push(`nothing shrank: ${still2.length} store(s) are still below id_def 3 (${still2.join(', ') || 'none'}), so this cut did not move the migration`);
  }
  return { problems, still2, shrank, finished };
}

function selfTest() {
  let failed = 0;
  const check = (label, current, baseline, requireShrink, want) => {
    const { problems } = judge(current, baseline, requireShrink);
    const got = problems.length ? 1 : 0;
    if (got !== want) { console.log(`FAIL ${label}: exit ${got}, expected ${want} (${problems[0] || 'no problem named'})`); failed++; }
    else console.log(`PASS ${label}: exit ${got}${problems[0] ? ' - ' + problems[0] : ''}`);
  };
  const checkMessage = (label, current, baseline, re) => {
    const { problems } = judge(current, baseline, false);
    const hit = problems.find((m) => re.test(m));
    if (hit) console.log(`PASS ${label}: ${hit}`);
    else { console.log(`FAIL ${label}: no problem matched ${re} (${problems.join(' | ') || 'no problem named'})`); failed++; }
  };
  const base = { lucid: 3, prism: 2, cortex: 2 };
  check('the list holding is not a failure', { lucid: 3, prism: 2, cortex: 2 }, base, false, 0);
  check('a product moving to 3 passes', { lucid: 3, prism: 3, cortex: 2 }, base, false, 0);
  check('a product regressing to 2 fails', { lucid: 2, prism: 2, cortex: 2 }, base, false, 1);
  check('a new store below the floor fails', { lucid: 3, prism: 2, cortex: 2, eon: 2 }, base, false, 1);
  /* The two cases the single old sentence conflated, asserted by their words so neither can drift back. */
  checkMessage('a new store below the floor says it is new and names the floor',
    { lucid: 3, prism: 2, cortex: 2, eon: 2 }, base, /eon is a NEW store at id_def 2, below the floor of 3/);
  checkMessage('a new store at the floor is refused for being unrecorded, not for being below it',
    { lucid: 3, prism: 2, cortex: 2, hub: 4 }, base, /hub is at id_def 4 and is not in the baseline - record it at that value/);
  check('a store already in the baseline and below the floor is the debt being paid, not a failure',
    { lucid: 3, prism: 2, cortex: 2 }, base, false, 0);
  check('a product removed from products.json fails', { lucid: 3, prism: 2 }, base, false, 1);
  check('a cut that moved nothing fails when shrink is required', { lucid: 3, prism: 2, cortex: 2 }, base, true, 1);
  check('a cut that moved one store passes when shrink is required', { lucid: 3, prism: 3, cortex: 2 }, base, true, 0);
  check('a note in the baseline is not a missing product', { lucid: 3, prism: 2, cortex: 2 }, Object.assign({ _note: 'x' }, base), false, 0);
  /* THE FINISHED STATE, AND THE CASE THAT MUST STILL REFUSE BESIDE IT. An empty below-3 list is what the
     migration was for; a list that is not empty and did not move is still a cut that owes one. */
  const doneBase = { lucid: 3, prism: 4, cortex: 4 };
  check('a cut on an empty list passes when shrink is required, because the migration is finished',
    { lucid: 3, prism: 4, cortex: 4 }, doneBase, true, 0);
  check('a cut that shrinks nothing and is not empty still fails when shrink is required',
    { lucid: 3, prism: 4, cortex: 2 }, { lucid: 3, prism: 4, cortex: 2 }, true, 1);
  check('a cut that empties a one-store list passes', { lucid: 3, prism: 4, cortex: 4 }, { lucid: 3, prism: 4, cortex: 2 }, true, 0);
  console.log(failed ? `selftest FAILED: ${failed} case(s)` : 'selftest passed: 13 cases - holding passes, shrinking passes, a regression, a new store, a removed product and a cut that moved nothing all refuse, and a cut on an empty list passes because the migration is finished');
  process.exit(failed ? 1 : 0);
}

function cutKind(prevTag, version) {
  const num = (v) => (v.match(/\d+/g) || []).map(Number);
  const a = num(prevTag || ''), b = num(version || '');
  if (a.length < 2 || b.length < 2) return 'unknown';
  return a.slice(0, 2).join('.') === b.slice(0, 2).join('.') ? 'patch' : 'feature';
}

/* --for-cut <version>: the cut decides, not the tool. A PATCH release (same major.minor as the previous
   published desktop release) reports the list and warns; a MINOR or MAJOR release fails when nothing shrank,
   because that is the cut where the migration should have moved. --override <reason> prints what it skipped
   instead, so shipping a fix never means editing the baseline. */
if (argv.includes('--for-cut')) {
  const version = arg('--for-cut', '');
  const reason = arg('--override', '');
  let kind = 'unknown';
  try {
    const { execFileSync } = await import('node:child_process');
    const tags = execFileSync('gh', ['release', 'list', '--limit', '40', '--json', 'tagName', '--jq', '.[].tagName'], { encoding: 'utf8' })
      .split('\n').map((t) => t.trim()).filter((t) => /^lucid-desktop-v\d/.test(t));
    const num = (v) => (v.match(/\d+/g) || []).map(Number);
    tags.sort((a, b) => { const x = num(a), y = num(b); for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i]; return x.length - y.length; });
    const prev = tags[tags.length - 1];
    if (prev && version) kind = cutKind(prev, version);
    if (prev) console.log(`previous desktop release: ${prev}`);
  } catch (e) { console.log(`COULD NOT MEASURE: the previous release could not be read (${e.message.split('\n')[0]}), so this cut is not classified`); }
  console.log(`this cut is ${version || '(no version given)'}, which makes it a ${kind} cut`);
  const cur = readStores(PRODUCTS);
  let base;
  try { base = JSON.parse(fs.readFileSync(BASELINE, 'utf8')); } catch (e) { console.log(`COULD NOT MEASURE: ${BASELINE} could not be read`); process.exit(3); }
  if (!cur) { console.log(`COULD NOT MEASURE: ${PRODUCTS} could not be read`); process.exit(3); }
  const r = judge(cur, base, false);
  if (reason) {
    console.log(`OVERRIDE: ${reason}`);
    console.log(`this cut skips the shrink requirement and did not move: ${r.still2.join(', ') || 'none'}`);
    console.log(`::warning::RATCHET OVERRIDE: ${reason} - ${r.still2.length} store(s) are still below id_def 3 (${r.still2.join(', ') || 'none'}) and this cut shipped anyway, deliberately`);
    process.exit(0);
  }
  if (kind === 'feature') {
    const f = judge(cur, base, true);
    if (f.problems.length) { for (const p of f.problems) console.log(`FAIL: ${p}`); process.exit(1); }
    console.log('the list shrank, which is what a feature cut owes'); process.exit(0);
  }
  if (r.problems.length) { for (const p of r.problems) console.log(`FAIL: ${p}`); process.exit(1); }
  if (r.still2.length) console.log(`::warning::RATCHET: ${r.still2.length} store(s) are still below id_def 3 (${r.still2.join(', ')}); a patch cut may ship without moving them, a minor or major cut may not`);
  console.log('the list held'); process.exit(0);
}

if (argv.includes('--selftest')) selfTest();

const current = readStores(PRODUCTS);
if (!current) { console.log(`COULD NOT MEASURE: ${PRODUCTS} could not be read, so no store was compared`); process.exit(3); }
let baseline;
try { baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8')); } catch (e) { console.log(`COULD NOT MEASURE: ${BASELINE} could not be read, so there is nothing to ratchet against`); process.exit(3); }
const { problems, still2, shrank } = judge(current, baseline, REQUIRE_SHRINK);
console.log(`stores below id_def 3: ${still2.length ? still2.join(', ') : 'none'}`);
for (const [p, d] of Object.entries(current).sort()) console.log(`  ${p}: id_def ${d}`);
if (problems.length) { for (const p of problems) console.log(`FAIL: ${p}`); process.exit(1); }
console.log(shrank ? 'the list shrank since the baseline - write the new baseline into the cut report' : 'the list held');
