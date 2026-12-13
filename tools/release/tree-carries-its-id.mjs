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

const here = path.dirname(new URL(import.meta.url).pathname);
const products = JSON.parse(fs.readFileSync(path.join(here, 'products.json'), 'utf8'));

const rows = [];
let failed = 0;

for (const [name, spec] of Object.entries(products)) {
  if (name.startsWith('_') || !spec || typeof spec !== 'object') continue;
  const web = spec.web || {};
  const dir = web.dir;
  const build = web.build || {};
  if (!dir) continue;
  if (build.content_addressed !== true) {
    rows.push(`${name}: skipped, products.json does not claim a content-addressed id for this tree`);
    continue;
  }
  if (build.stamped_in_tree !== true) {
    // LUCID keeps a placeholder in its source tree and is stamped in the runner when it is packed, so
    // its committed tree is not supposed to carry the id. A check that demanded one would be red on
    // every push for a rule the product never agreed to, which is how a check stops being read.
    rows.push(`${name}: not checked - products.json says this tree is stamped at pack time, not in the tree`);
    continue;
  }
  if (!fs.existsSync(dir)) {
    rows.push(`${name}: skipped, the web tree ${dir} is not in this checkout`);
    continue;
  }
  const idFile = path.join(dir, build.file || 'sw.js');
  if (!fs.existsSync(idFile)) {
    rows.push(`${name}: skipped, no ${build.file || 'sw.js'} in ${dir} to carry an id`);
    continue;
  }
  let derived;
  try {
    derived = execFileSync('python3', [path.join(here, 'build-id.py'), name, '--from-tree', dir], { encoding: 'utf8' }).trim();
  } catch (e) {
    console.log(`${name}: FAIL - the derivation could not run: ${(e.stderr || e.message || '').toString().trim().split('\n').slice(-1)[0]}`);
    failed++;
    continue;
  }
  /* The shape is the product's own declaration, defaulting to the fleet's 7 hex. eon publishes 8. */
  const idPattern = new RegExp((build && ((build.fingerprint && build.fingerprint.id_pattern) || build.id_pattern)) || '^v[0-9a-f]{7}$');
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
  if (carried !== derived) {
    console.log(`${name}: FAIL - ${idFile} carries ${carried}, but the tree's own bytes derive ${derived}.`);
    console.log(`       ${name}: the tree was changed and never restamped, so a deploy refuses at step 1 and a payload refuses to pack.`);
    console.log(`       ${name}: fix with  node tools/release/stamp-build.mjs --src ${dir} --version-from <the package.json that owns its number>  (or --version-authority-is-this-tree when the tree is the only place the number lives) and commit the stamp.`);
    failed++;
    continue;
  }
  rows.push(`${name}: ${derived}, carried by ${idFile} - agrees`);
}

for (const r of rows) console.log(r);

if (failed) {
  console.log(`\nFAIL: ${failed} web tree(s) do not carry the id their own bytes derive.`);
  process.exit(1);
}
console.log('\nPASS: every content-addressed web tree carries the id its own bytes derive.');
