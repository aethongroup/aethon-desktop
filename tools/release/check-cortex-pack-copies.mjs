#!/usr/bin/env node
/* THE TWO CORTEX PACK DIRECTORIES ARE ONE SET COMMITTED TWICE, AND NOTHING KEEPS THEM EQUAL.
 *
 * Measured 2026-12-24 on a fresh clone: cortex/site-src/public/i18n and cortex/desk-src/app/i18n hold 107 files
 * each, no symlink, different real paths, and all 107 are byte-identical. No script generates either from the
 * other. That is the generated-tree class before it fails: the day one copy is filled and the other is not, the
 * site and the desk app show different languages for the same product, and nothing in the tree says which is right.
 *
 * This is a comparison, not a rule about which copy is the source. When it fails, the fix is to change both in one
 * commit or to make one generated from the other, and that decision belongs to whoever owns CORTEX.
 *
 *   node tools/release/check-cortex-pack-copies.mjs            check, exit 1 on any difference
 *   node tools/release/check-cortex-pack-copies.mjs --self-test
 *
 * Exit: 0 equal / 1 they differ / 3 it could not look.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const A = 'cortex/site-src/public/i18n';
const B = 'cortex/desk-src/app/i18n';

/* THE TRACKED FILES, RECURSIVELY - not whatever the machine happens to hold.
 *
 * Two defects in the first version, both found by running it on a working clone rather than a fresh one:
 *
 * 1. readdirSync is one level deep. Both directories hold subdirectories (the app packs), so the check compared
 *    the top level of each and called the rest equal by never looking at it. That is the "a glob one level deep"
 *    shape this repository keeps paying for.
 * 2. It read the working tree, and cortex/site-src/public/i18n carries generated .js packs that are gitignored
 *    and emitted by the build. A clone that has built once therefore compares 211 files against 108 and reports
 *    104 differences that are a property of the machine, not of the commit - the same defect as the generated
 *    copies rule earlier the same day.
 *
 * So the file list comes from git, which is the committed set, and the bytes come from the working tree, which
 * is what would ship. Outside a git checkout it falls back to a recursive walk and says so, because a package
 * unpacked from an artifact has no index and the comparison is still worth making there.
 */
function tracked(dir) {
  try {
    const out = execFileSync('git', ['ls-files', '-z', '--', dir], { encoding: 'utf8', maxBuffer: 1 << 28 });
    return out.split('\0').filter(Boolean).map((f) => f.slice(dir.length + 1)).filter((f) => f && !f.endsWith('/'));
  } catch { return null; }
}

function walk(dir, base = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) {
    const rel = base ? base + '/' + e.name : e.name;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

function sig(dir) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return null;
  const listed = tracked(dir);
  const files = listed || walk(dir);
  const out = new Map();
  for (const f of files) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) continue;
    out.set(f, crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'));
  }
  return out.size ? { files: out, from: listed ? 'git ls-files' : 'a directory walk' } : null;
}

function compare(a, b) {
  const onlyA = [...a.keys()].filter((f) => !b.has(f));
  const onlyB = [...b.keys()].filter((f) => !a.has(f));
  const differ = [...a.keys()].filter((f) => b.has(f) && a.get(f) !== b.get(f));
  return { onlyA, onlyB, differ };
}

function check() {
  const a = sig(A), b = sig(B);
  /* A run that read nothing has not answered: either directory missing or empty is exit 3, never a pass. The first
     version of a rule like this reported "0 differences" against two directories it had not found. */
  if (!a) { console.error('COULD-NOT-RUN: ' + A + ' does not exist or holds no files, so nothing was compared'); process.exit(3); }
  if (!b) { console.error('COULD-NOT-RUN: ' + B + ' does not exist or holds no files, so nothing was compared'); process.exit(3); }
  const { onlyA, onlyB, differ } = compare(a.files, b.files);
  console.log('check-cortex-pack-copies: read ' + a.files.size + ' tracked file(s) in ' + A + ' and ' + b.files.size + ' in ' + B + ' (from ' + a.from + ' and ' + b.from + ')');
  if (!onlyA.length && !onlyB.length && !differ.length) {
    console.log('check-cortex-pack-copies: the two copies are identical, file for file - one set, committed twice; the gap figures count it once');
    return 0;
  }
  for (const f of onlyA.slice(0, 8)) console.error('  only in ' + A + ': ' + f);
  for (const f of onlyB.slice(0, 8)) console.error('  only in ' + B + ': ' + f);
  for (const f of differ.slice(0, 8)) console.error('  differs: ' + f);
  console.error('FAIL: ' + (onlyA.length + onlyB.length + differ.length) + ' difference(s) between the two copies - change both in one commit, or make one generated from the other');
  return 1;
}

function selftest() {
  const bad = [];
  const ok = (c, m) => { if (!c) bad.push(m); };
  const h = (v) => crypto.createHash('sha256').update(v).digest('hex');
  const one = new Map([['en.json', h('a')], ['ar.json', h('b')]]);
  ok(compare(one, new Map([['en.json', h('a')], ['ar.json', h('b')]])).differ.length === 0, 'two identical sets compare equal');
  ok(compare(one, new Map([['en.json', h('a')], ['ar.json', h('c')]])).differ.length === 1, 'one changed file is a difference');
  ok(compare(one, new Map([['en.json', h('a')]])).onlyA.length === 1, 'a file in one copy only is a difference');
  ok(compare(one, new Map([['en.json', h('a')], ['ar.json', h('b')], ['de.json', h('d')]])).onlyB.length === 1, 'a file added to one copy only is a difference');
  if (bad.length) { console.log('SELF-TEST FAILED: ' + bad.join('; ')); process.exit(1); }
  console.log('check-cortex-pack-copies self-test passed: equal, changed, missing and added files are all seen');
  return 0;
}

const argv = process.argv.slice(2);
process.exit(argv.includes('--self-test') ? selftest() : check());
