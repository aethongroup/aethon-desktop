#!/usr/bin/env node
/* Does each content-addressed web tree carry the id its own bytes derive?
 *
 * On 10 Dec at 03:05 a payload run refused to pack PRISM:
 *   "the site serves v6a28d02 and this tree hashes to v67a81d2, so a payload packed now would bundle a
 *    shell that is not what is live. Deploy this tree, then pack again."
 * The site was fine - it served a committed build (bd10f15, prism-web-v6a28d02). The tree was the liar:
 * 3c630f5e changed 96 locale packs and never restamped sw.js, so main has carried CACHE="prism-static-
 * v67a81d2" over bytes that derive v1e49be0 ever since. Nothing noticed, because the push-time checks
 * tested the id's properties (content-addressed, moves when a byte moves) and never asked whether the
 * tree's own stamp was the tree's own id. The first thing that asked was deploy-prism.sh step 1, hours
 * later, with a release waiting behind it.
 *
 * So this asks it on every push that touches a web tree: derive the id from the bytes, read the id the
 * tree carries, and fail when they disagree, naming both numbers and the command that fixes it.
 *
 *   node tools/release/tree-carries-its-id.mjs
 *
 * The derivation is not reimplemented here. It is build-id.py's, called, because a second copy of a
 * derivation is a second answer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/* THE DECLARED ID WIDTH, READ ONCE, FROM THE ONE FILE THAT DECLARES IT (tools/release/content-id.json).
   A declaration that cannot be read is a failure rather than a guess: this script exists to say whether a
   tree carries its own id, and a shape typed into it would answer a different question. */
const DECLARATION = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'content-id.json'), 'utf8'));
  } catch {
    return null;
  }
})();
const DECLARED_HEX = Number(DECLARATION && DECLARATION.hex);
if (!Number.isInteger(DECLARED_HEX) || DECLARED_HEX < 7) {
  console.error('FAIL [tree-carries-its-id]: tools/release/content-id.json gave no usable width, so an id cannot be checked for its shape');
  process.exit(1);
}
/* THE RECORDED WIDTH IS THE WIDTH THE TREE MUST CARRY, and this check never asked for it. It compared a tree
   with its own derivation, so a tree whose id had silently widened agreed with itself and passed: measured
   2026-12-29, lucid and cortex both carry twelve hex while content-id.json records them at seven, and every
   gate read them as fine. The tree does not get to change the width on its own - a width change is a
   declared, versioned event in that file, with a note saying why, and never a side effect of a restamp. So
   the record is read per product and the id the tree carries, and the id its bytes derive, are both measured
   against it. */
const RECORDED_HEX = (DECLARATION && DECLARATION.products) || {};
const widthFor = (product) => {
  const w = RECORDED_HEX[product];
  return Number.isInteger(w) && w >= 7 ? w : DECLARED_HEX;
};
const hexWidth = (id) => ((String(id || '').match(/[0-9a-f]+$/) || [''])[0]).length;

/* ONE DECISION, SO A CASE CAN FIRE IT. The width rule is the whole point of this change, and a rule that only
   exists inside a loop over products.json cannot be shown to refuse anything: the fixture below calls this. */
export function widthVerdict({ recorded, derived, carried }) {
  const d = hexWidth(derived);
  const c = hexWidth(carried);
  if (d !== recorded) {
    return { code: 1, where: 'derivation', message: `the derivation gives ${derived} (${d} hex) and the record says ${recorded} hex` };
  }
  if (c !== recorded) {
    return { code: 1, where: 'carrier', message: `the carrier holds ${carried} (${c} hex) and the record says ${recorded} hex` };
  }
  return { code: 0, where: null, message: `the derivation and the carrier are both ${recorded} hex` };
}

/* THE RULE'S OWN CASES, BEFORE THE RULE JUDGES ANYTHING. Two of them must refuse: a derivation that is not the
   recorded width, and a carrier that is not. One must pass, or the check could pass by refusing everything. And
   one pins the hole this change closed: a tree that widened its own id used to agree with itself, because the
   only comparison was carrier-against-derivation and both had moved together. */
if (process.argv.includes('--self-test')) {
  const cases = [
    ['a derivation wider than the record is refused', { recorded: 7, derived: 'v97d65841114a', carried: 'v97d65841114a' }, 1, 'derivation'],
    ['a carrier narrower than the record is refused', { recorded: 12, derived: 'v97d65841114a', carried: 'vdf3618f' }, 1, 'carrier'],
    ['a tree and a record that agree pass', { recorded: 12, derived: 'v125da7e8b5c4', carried: 'v125da7e8b5c4' }, 0, null],
    ['an id with no leading v is measured by its hex, as eon publishes', { recorded: 12, derived: 'a76bb431204e', carried: 'a76bb431204e' }, 0, null],
    ['the hole: a tree that widened its id agrees with itself, and only the record refuses it', { recorded: 7, derived: 'v97d65841114a', carried: 'v97d65841114a' }, 1, 'derivation'],
  ];
  let bad = 0;
  for (const [label, input, want, where] of cases) {
    const got = widthVerdict(input);
    const ok = got.code === want && (where === null ? got.where === null : got.where === where);
    if (ok) console.log('PASS width case: ' + label);
    else { console.log(`FAIL width case: ${label} (got ${got.code} ${got.where}: ${got.message})`); bad++; }
  }
  console.log(`tree-carries-its-id self-test: ${cases.length} width case(s) ran`);
  process.exit(bad ? 1 : 0);
}

const here = path.dirname(new URL(import.meta.url).pathname);
const products = JSON.parse(fs.readFileSync(path.join(here, 'products.json'), 'utf8'));

/* THE VERDICT COMES FROM WHAT THE SITE SERVES, NOT FROM WHAT IS CHECKED OUT. On 2026-12-24 this rule
   reported CORTEX as a mismatch - sw.js carrying v0fc021e while "its own bytes" derived vd71b828 - and CORTEX
   was right on all three counts. vd71b828 came from a local worktree holding unlanded site-src edits, so the
   rule compared a site with a tree that is not the one it serves: it reds a healthy product, and it would go
   green on a broken one whose worktree happened to match. With --served, a product that declares a site is
   measured through served-derives-its-stamp.mjs: the commit the site names, fetched, derived with the
   product's own definition. The local derivation is printed as a note and is never the verdict, and a site
   that names no commit is COULD-NOT-RUN rather than a pass. */
const SERVED = process.argv.includes('--served');

const rows = [];
let failed = 0;
let unmeasured = 0;

/* A product whose web tree lives in another repository is only checkable when that repository is checked
   out here, and until 14 December this script printed "the web tree web/public is not in this checkout" for
   EON and then PASS - a skip that reads exactly like a result. It is the same defect the fleet check had,
   one line lower in the same run (49163633364 fixed the fleet check and left this one), so it gets the same
   treatment: --tree product=dir supplies the checkout, and a content-addressed tree that is neither here nor
   supplied exits 3 naming the product rather than passing. */
const supplied = new Map();
for (let i = 0; i < process.argv.length; i++) {
  if (process.argv[i] !== '--tree') continue;
  const v = process.argv[i + 1] || '';
  const eq = v.indexOf('=');
  if (eq < 1 || eq === v.length - 1) { console.error(`COULD-NOT-RUN: --tree wants product=dir, got '${v}'`); process.exit(3); }
  supplied.set(v.slice(0, eq), path.resolve(v.slice(eq + 1)));
}

/* Which trees this push touched. The gate exports the list it scoped to in CHANGED, and --changed <file>
 * names one directly; with neither, every tree is asked, which is right for a release check. A lane is the
 * case that was wrong: a push touching cortex was asked about eon, and in a clone without eon checked out
 * that answer was COULD-NOT-RUN - so a correct cortex change was refused for a tree it never touched. A
 * tree this push does not touch is now named as not asked: not measured, not a pass, and not a reason to
 * refuse. What remains is the honest warning: this push touched a tree this run could not measure. */
let touched = null;
{
  const i = process.argv.indexOf('--changed');
  const listPath = i > 0 ? process.argv[i + 1] : process.env.CHANGED;
  if (listPath && fs.existsSync(listPath)) touched = fs.readFileSync(listPath, 'utf8').split('\n').filter(Boolean);
}
const touches = (roots) => {
  if (!touched) return true;
  return touched.some((p) => roots.some((r) => p === r.replace(/\/$/, '') || p.startsWith(r.replace(/\/$/, '') + '/')));
};

let asked = 0;
let agreed = 0;
let notAsked = 0;
for (const [name, spec] of Object.entries(products)) {
  if (name.startsWith('_') || !spec || typeof spec !== 'object') continue;
  const web = spec.web || {};
  const dir = web.dir;
  const build = web.build || {};
  if (!dir) continue;
  const roots = [dir, ...(build.served || [])].filter(Boolean);
  if (!touches(roots)) {
    notAsked++;
    rows.push(`${name}: not asked - this push touches none of ${roots.join(' ')}`);
    continue;
  }
  asked++;
  /* A product whose id is derived from a tree that is not the served directory, and whose carrier document is
     written by the build, has nothing committed to compare: the room derives its id from app/ and build.sh writes
     it into deploy/public/version/web.json, which is generated and gitignored. Asking this check for a carrier in
     the tree would be asking for a file the product does not have by design. The derivation's own properties -
     derived twice is the same id, one byte moves it, an untracked file does not - are tested in
     tests/build-id-fleet.mjs, which is the check that can see that tree. */
  if (web.derive_from) {
    rows.push(`${name}: not checked here - the id is derived from ${web.derive_from} and ${build.file || 'its document'} is written by the build, so no committed file carries an id to compare; the derivation is tested in tests/build-id-fleet.mjs`);
    continue;
  }
  if (build.content_addressed !== true) {
    rows.push(`${name}: skipped, products.json does not claim a content-addressed id for this tree`);
    continue;
  }
  if (build.stamped_in_tree !== true) {
    // A product may declare that its id is written outside the tree the id is derived from - at pack or
    // deploy time - and then there is nothing committed to compare. products.json's stamped_in_tree names
    // which products those are, and this skip is for them alone. LUCID is not one of them: on 17 December
    // this comment still described LUCID as a placeholder product while its declaration said true, so the
    // check demanded a stamp LUCID had stopped carrying, and the sentence that explained the skip was the
    // only thing wrong. A skip justified by a product that is not in the skip is how a check stops being read.
    rows.push(`${name}: not checked - products.json says this tree is stamped at pack time, not in the tree`);
    continue;
  }
  /* The tree this product's id is derived over: its own checkout when one was supplied, this repository
     otherwise. EON's web/public lives in aethongroup/eon, so its descriptor's dir is relative to that. */
  const tree = supplied.get(name) || dir;
  if (!fs.existsSync(tree)) {
    unmeasured++;
    rows.push(`${name}: COULD-NOT-MEASURE - the web tree ${dir} is not in this checkout and no --tree ${name}=<dir> was given, so whether it carries its own id was not measured. A skip is not a pass: a tree nothing checks passes forever.`);
    continue;
  }
  if (SERVED && spec.site) {
    let out = '';
    let code = 0;
    try {
      out = execFileSync('node', [path.join(here, 'served-derives-its-stamp.mjs'), '--product', name, '--root', process.cwd()], { encoding: 'utf8' });
    } catch (e) {
      code = typeof e.status === 'number' ? e.status : 3;
      out = `${(e.stdout || '').toString()}${(e.stderr || '').toString()}`;
    }
    const line = out.split('\n').map((l) => l.trim()).filter((l) => l.startsWith(`${name}:`)).pop() || `${name}: COULD-NOT-RUN - the served check printed nothing`;
    if (code === 0) { agreed++; rows.push(line); continue; }
    if (code === 1) { failed++; console.log(line); rows.push(line); continue; }
    unmeasured++;
    rows.push(line);
    continue;
  }
  const idFile = path.join(tree, build.file || 'sw.js');
  if (!fs.existsSync(idFile)) {
    rows.push(`${name}: skipped, no ${build.file || 'sw.js'} in ${dir} to carry an id`);
    continue;
  }
  let derived;
  try {
    derived = execFileSync('python3', [path.join(here, 'build-id.py'), name, '--from-tree', tree], { encoding: 'utf8' }).trim();
  } catch (e) {
    console.log(`${name}: FAIL - the derivation could not run: ${(e.stderr || e.message || '').toString().trim().split('\n').slice(-1)[0]}`);
    failed++;
    continue;
  }
  /* THE RECORDED WIDTH FIRST, BEFORE THE SHAPE. The shape check below judges the derivation against the
     product's recorded width, so on a tree that widened its own id it fires first and reads as "the derivation
     is broken" - measured on lucid, whose record then said seven and whose bytes derived twelve. The finding is not a
     broken derivation, it is a tree carrying a width the record does not declare, and it has to say so. */
  const recordHex = widthFor(name);
  const widthFromDerivation = widthVerdict({ recorded: recordHex, derived, carried: derived });
  if (widthFromDerivation.code !== 0) {
    console.log(`${name}: FAIL - ${widthFromDerivation.message} (tools/release/content-id.json).`);
    console.log(`       ${name}: the derivation takes its width from the tree's own carriers; the record describes what is SERVED. So this is a product that widened without declaring it, and it stays red here until its site serves that width and the declaration is made (content-id.json, _width_change_sequence) - the red is the forcing function, the derivation is not.`);
    failed++;
    continue;
  }
  /* The shape is the product's own declaration, defaulting to the width tools/release/content-id.json declares.
     This line used to fall back to '^v[0-9a-f]{7}$' and its comment said "the fleet's 7 hex. eon publishes 8",
     which was false twice over: the fleet's width is twelve since 2026-12-27, and eon's ids carry no leading
     "v" at all (its prefix is empty), so eon passed this check only because its own products.json block
     declares a pattern. Measured at 58f446a with the step's own command: lucid vd9caa2172d5d, cortex
     v40a63627b78f, ident v4eeabd5e8d5f and datum-tv v29fc16a3ff4f were all refused as "not a content id"
     while tests/build-id-fleet.mjs passed at the same commit - the ids were right and only this reader was
     wrong. A product that declares id_pattern still wins; everything else reads the one declaration. */
  const idPattern = new RegExp((build && ((build.fingerprint && build.fingerprint.id_pattern) || build.id_pattern)) || `^v[0-9a-f]{${widthFor(name)}}$`);
  if (!idPattern.test(derived)) {
    console.log(`${name}: FAIL - the derivation gave ${JSON.stringify(derived)}, which is not a content id (expected ${idPattern})`);
    failed++;
    continue;
  }
  const text = fs.readFileSync(idFile, 'utf8');
  const re = new RegExp(build.regex || 'CACHE="prism-static-([^"]+)"');
  const m = re.exec(text);
  const carried = m ? m[1] : null;
  if (!carried) {
    console.log(`${name}: FAIL - ${idFile} carries no id (no match for ${re}). A tree that cannot say which build it is cannot be deployed or packed.`);
    failed++;
    continue;
  }
  /* The carrier's width, before its value: a tree that widened its own id has not "moved on since its last
     cut", it has changed the shape of an identity people already have, and the message has to say that rather
     than blame a missing restamp. */
  const widthFromCarrier = widthVerdict({ recorded: recordHex, derived, carried });
  if (widthFromCarrier.code !== 0) {
    console.log(`${name}: FAIL - ${widthFromCarrier.message} in ${idFile} (tools/release/content-id.json).`);
    console.log(`       ${name}: the record describes what is SERVED, not what the tree intends. A carrier at another width than the record is a product that widened without declaring it: it stays red until its site serves that width and the declaration is made, never as a side effect of a restamp.`);
    failed++;
    continue;
  }
  if (carried !== derived) {
    console.log(`${name}: FAIL - ${idFile} carries ${carried}, but the tree's own bytes derive ${derived}.`);
    console.log(`       ${name}: the tree was changed and never restamped, so a deploy refuses at step 1 and a payload refuses to pack.`);
    console.log(`       ${name}: fix with  node tools/release/stamp-build.mjs --src ${dir} --version-from <the package.json that owns its number>  (or --version-authority-is-this-tree when the tree is the only place the number lives) and commit the stamp.`);
    failed++;
    continue;
  }
  agreed++;
  rows.push(`${name}: ${derived}, carried by ${idFile} - agrees`);
}

for (const r of rows) console.log(r);

if (asked === 0) {
  console.log('\nPASS: this push touches none of the content-addressed web trees, so there was nothing to measure here. Every tree is named above as not asked.');
  process.exit(0);
}
if (failed) {
  console.log(`\nFAIL: ${failed} web tree(s) do not carry the id their own bytes derive.`);
  process.exit(1);
}
if (unmeasured) {
  console.log(`\nCOULD-NOT-RUN: ${unmeasured} content-addressed web tree(s) were not measured. Supply the tree with --tree <product>=<dir> (the workflow checks the owning repository out).`);
  process.exit(3);
}
/* The count, because "every tree carries its id" is a sentence a reader cannot check. A pass over two
 * trees and a pass over six read the same, and the difference is the whole question. */
console.log(`\nPASS: all ${asked} content-addressed web tree(s) this push touches carry the id their own bytes derive.`);
console.log(`      asked: ${asked} (${agreed} agree, ${failed} failed, ${unmeasured} could not be measured), not asked: ${notAsked}. A tree this push does not touch is named as not asked - not measured and not a pass.`);
