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
  const still2 = Object.entries(current).filter(([, d]) => d < 3).map(([p]) => p).sort();
  for (const [p, d] of Object.entries(current)) {
    if (!(p in baseline)) { problems.push(`${p} is at id_def ${d} and is not in the baseline - a store may not be added to this list`); continue; }
    if (d < baseline[p]) problems.push(`${p} went from id_def ${baseline[p]} to ${d} - the definition may not move backwards`);
  }
  for (const p of Object.keys(baseline)) {
    // Keys beginning with _ are notes, not stores: the baseline carries one explaining itself, and a note
    // is not a product that went missing.
    if (p.startsWith('_')) continue;
    if (!(p in current)) problems.push(`${p} is in the baseline and no longer in products.json - remove it from the baseline deliberately, not by drift`);
  }
  const shrank = still2.length < Object.keys(baseline).filter((p) => !p.startsWith('_') && baseline[p] < 3).length;
  if (requireShrink && !shrank) problems.push(`nothing shrank: ${still2.length} store(s) are still below id_def 3 (${still2.join(', ') || 'none'}), so this cut did not move the migration`);
  return { problems, still2, shrank };
}

function selfTest() {
  let failed = 0;
  const check = (label, current, baseline, requireShrink, want) => {
    const { problems } = judge(current, baseline, requireShrink);
    const got = problems.length ? 1 : 0;
    if (got !== want) { console.log(`FAIL ${label}: exit ${got}, expected ${want} (${problems[0] || 'no problem named'})`); failed++; }
    else console.log(`PASS ${label}: exit ${got}${problems[0] ? ' - ' + problems[0] : ''}`);
  };
  const base = { lucid: 3, prism: 2, cortex: 2 };
  check('the list holding is not a failure', { lucid: 3, prism: 2, cortex: 2 }, base, false, 0);
  check('a product moving to 3 passes', { lucid: 3, prism: 3, cortex: 2 }, base, false, 0);
  check('a product regressing to 2 fails', { lucid: 2, prism: 2, cortex: 2 }, base, false, 1);
  check('a store added to the list fails', { lucid: 3, prism: 2, cortex: 2, eon: 2 }, base, false, 1);
  check('a product removed from products.json fails', { lucid: 3, prism: 2 }, base, false, 1);
  check('a cut that moved nothing fails when shrink is required', { lucid: 3, prism: 2, cortex: 2 }, base, true, 1);
  check('a cut that moved one store passes when shrink is required', { lucid: 3, prism: 3, cortex: 2 }, base, true, 0);
  check('a note in the baseline is not a missing product', { lucid: 3, prism: 2, cortex: 2 }, Object.assign({ _note: 'x' }, base), false, 0);
  console.log(failed ? `selftest FAILED: ${failed} case(s)` : 'selftest passed: holding passes, shrinking passes, a regression, a new store, a removed product and a cut that moved nothing all refuse');
  process.exit(failed ? 1 : 0);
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
