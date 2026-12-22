#!/usr/bin/env node
/* Stamp a product's build id, then prove the tree can reproduce it.
 *
 * The build id derives from the tree's bytes, and one of the bytes it derives from is the version label
 * in version.json. So the label is an INPUT to the id and also a document the stamp writes: derive
 * before writing the label and the id you stamp is not the id the stamped tree derives. That happened
 * to LUCID on 2026-12-22 - the tree derived ve5c8729 with the old label in place and vfa9d58a once the
 * label said 1.10.123 - and the only reason it did not ship is that the invariant caught it afterwards.
 * Catching it afterwards is the wrong end: the carrier had already been written, the commit had already
 * been made, and the next gate went red for a reason that looks like a gate problem.
 *
 * Every tree with a version.json has this circularity, so the order lives here rather than in one
 * product's stamper:
 *
 *   1. bump the package's version
 *   2. write the label (version.json's version) from it
 *   3. derive the id from the tree
 *   4. stamp the carriers with that id
 *   5. derive AGAIN - and refuse unless it is the same id
 *
 * Usage:
 *   node tools/release/stamp-id.mjs --product lucid --dir lucid-web \
 *        --stamp 'node tools/release/lucid-stamp.mjs --dir lucid-web --build {build}'
 *
 * --files-out writes the carriers the stamp touched, for the commit step to read.
 * Exit 0 with "fixed point <id>"; exit 1 naming which of the five steps was out of order.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, dflt = '') => {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? (argv[i + 1] ?? '') : dflt;
};
const flag = (name) => argv.includes('--' + name);

/* THE DECISION AS A FUNCTION, so --self-test drives the code the real path runs rather than a copy. */
function orderVerdict({ label, packageVersion, before, after }) {
  if (!before) return { code: 'derive', message: 'the tree derived no id at all, so there is nothing to stamp' };
  if (label && packageVersion && label !== packageVersion) {
    return {
      code: 'label',
      message: `version.json says ${label} and the package says ${packageVersion}. The label is an input to the id, so it is written BEFORE the derivation: bump the package, write the label, derive, stamp, derive again.`
    };
  }
  if (after !== before) {
    return {
      code: 'fixed-point',
      message: `the tree derived ${before} before the stamp and ${after} after it. The carriers are written with an id the stamped tree does not reproduce, which is the failure the build-id invariant reports later. Nothing was committed; fix the input that moved (usually the label) and run the five steps again.`
    };
  }
  return { code: 'ok', message: before };
}

async function selfTest() {
  const cases = [
    [{ label: '1.10.122', packageVersion: '1.10.123', before: 've5c8729', after: 'vfa9d58a' }, 'label',
      'the label was not written from the bumped package - the exact LUCID case on 2026-12-22'],
    [{ label: '1.10.123', packageVersion: '1.10.123', before: 've5c8729', after: 'vfa9d58a' }, 'fixed-point',
      'label agrees and the stamp still moved the id: some other carrier is not blanked'],
    [{ label: '1.10.123', packageVersion: '1.10.123', before: 'vfa9d58a', after: 'vfa9d58a' }, 'ok',
      'the quiet case: nothing is wrong and the guard must say nothing'],
    [{ label: '', packageVersion: '', before: 'vfa9d58a', after: 'vfa9d58a' }, 'ok',
      'a product with no version.json is not made to fail a check about one'],
    [{ label: '1.10.123', packageVersion: '1.10.123', before: '', after: '' }, 'derive',
      'no derivation at all is its own refusal, not a pass'],
    [{ label: '1.10.123', packageVersion: '1.10.123', before: 'vfa9d58a', after: 'vfa9d58b' }, 'fixed-point',
      'one character of difference is still not a fixed point']
  ];
  let pass = 0;
  for (const [input, want, why] of cases) {
    const got = orderVerdict(input).code;
    if (got === want) { pass++; console.log(`  ok   ${got} (${why})`); }
    else { console.log(`  FAIL got ${got}, wanted ${want} (${why})`); }
  }
  console.log(`selftest: ${pass}/${cases.length} case(s) behaved`);
  process.exit(pass === cases.length ? 0 : 1);
}

if (flag('self-test')) await selfTest();

const product = opt('product');
const dir = opt('dir');
const stampCmd = opt('stamp');
if (!product || !dir || !stampCmd) {
  console.error('usage: stamp-id.mjs --product <p> --dir <webdir> --stamp "<command with {build}>" [--files-out F] [--package <package.json>]');
  process.exit(2);
}

const repoRoot = process.cwd();
const derive = () => {
  const out = execFileSync('python3', [path.join('tools', 'release', 'build-id.py'), product, '--from-tree', dir], { encoding: 'utf8' }).trim();
  return out.split('\n').pop().trim();
};

/* The label the tree carries, and the package's version beside it. Both are read from the tree as it is
   now, before anything is written. */
let label = '';
let packageVersion = '';
try { label = JSON.parse(fs.readFileSync(path.join(dir, 'version.json'), 'utf8')).version || ''; } catch (e) { label = ''; }
const pkgPath = opt('package', '');
let pkgFile = pkgPath;
if (!pkgFile) {
  try {
    const products = JSON.parse(fs.readFileSync(path.join('tools', 'release', 'products.json'), 'utf8'));
    const deskDir = ((products[product] || {}).desktop || {}).dir;
    if (deskDir) pkgFile = path.join(deskDir, 'package.json');
  } catch (e) { /* no products.json: no package to compare */ }
}
if (pkgFile) {
  try { packageVersion = JSON.parse(fs.readFileSync(path.join(repoRoot, pkgFile), 'utf8')).version || ''; } catch (e) { packageVersion = ''; }
}

/* STEP 2 IS A WRITE, NOT A REFUSAL. The label belongs to the package: the cut bumps the package and the
   label follows it. Refusing here would stop every cut at the same wall, which teaches nobody anything -
   what must be refused is the opposite direction, a label AHEAD of the package, because writing the older
   number over it would publish newer bytes under an older name (the 1.10.29 shape). */
function cmpVersion(a, b) {
  const pa = String(a).split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}
if (label && packageVersion && label !== packageVersion) {
  if (cmpVersion(label, packageVersion) < 0) {
    const vjPath = path.join(dir, 'version.json');
    const vj = JSON.parse(fs.readFileSync(vjPath, 'utf8'));
    vj.version = packageVersion;
    fs.writeFileSync(vjPath, JSON.stringify(vj, null, 2) + '\n');
    label = packageVersion;
    console.log(`wrote the label: version.json now says ${packageVersion}, from the package beside the tree`);
  } else {
    const pre = orderVerdict({ label, packageVersion, before: 'x', after: 'x' });
    console.error(`REFUSED (${pre.code}): ${pre.message}`);
    process.exit(1);
  }
}

const before = derive();
const pre = orderVerdict({ label, packageVersion, before, after: before });
if (pre.code === 'label' || pre.code === 'derive') {
  console.error(`REFUSED (${pre.code}): ${pre.message}`);
  process.exit(1);
}

const cmd = stampCmd.replace(/\{build\}/g, before);
execFileSync('bash', ['-lc', cmd], { stdio: 'inherit' });

const after = derive();
const verdict = orderVerdict({ label, packageVersion, before, after });
if (verdict.code !== 'ok') {
  console.error(`REFUSED (${verdict.code}): ${verdict.message}`);
  process.exit(1);
}
console.log(`fixed point ${verdict.message}: the stamped tree derives the id it carries`);
