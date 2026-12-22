/* THE PUBLISHED COPY MUST BE THE SOURCE, BYTE FOR BYTE, AND ITS SOURCE MUST BE KNOWN.
 *
 * wrangler's entry is deploy/src/index.js, and that file imports "../maktab/worker/worker.mjs" - which is
 * deploy/maktab/worker/worker.mjs, a copy build.sh makes from maktab/worker/. The copy is gitignored, so
 * nothing in the repository can be stale; but a working tree that was built before a change keeps the old
 * bytes, and a deploy that skips build.sh would ship them. On 2026-12-22 a tree was found holding the old
 * worker.mjs with `x-room-user || 'u1'` in it while the source carried the fix - the live host was right,
 * and the copy was poison waiting for the next deploy from that tree.
 *
 * Three endings, and they are not the same news:
 *   0  every published file is byte-identical to its source
 *   1  a published file differs from its source, or the source is missing - the deploy must not run
 *   3  COULD-NOT-RUN: there is no published tree to compare (nothing was built), so nothing was established
 *
 * Run: node check/maktab-copy-identity.mjs [--self-test]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC = ['maktab/worker', 'maktab/server'];
const DST = 'deploy/maktab';

function filesUnder(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) filesUnder(p, base, out);
    else out.push(path.relative(base, p));
  }
  return out;
}

export function compare(srcRoot, dstRoot, srcDirs) {
  const missingSrc = srcDirs.filter((d) => !fs.existsSync(path.join(srcRoot, d)));
  if (missingSrc.length) return { code: 3, why: `no source at ${missingSrc.join(', ')}` };
  if (!fs.existsSync(dstRoot)) return { code: 3, why: `no published tree at ${dstRoot}` };
  const pairs = [];   // { src, dst, rel }
  for (const d of srcDirs) {
    const base = path.basename(d);
    for (const f of filesUnder(path.join(srcRoot, d))) {
      pairs.push({ src: path.join(srcRoot, d, f), dst: path.join(dstRoot, base, f), rel: path.join(base, f) });
    }
  }
  if (!pairs.length) return { code: 3, why: 'the source tree is empty, so nothing establishes what should be published' };
  const bad = [];
  for (const p of pairs) {
    if (!fs.existsSync(p.dst)) { bad.push(`${p.rel}: the published tree does not carry it`); continue; }
    if (!fs.readFileSync(p.src).equals(fs.readFileSync(p.dst))) bad.push(`${p.rel}: the published copy differs from its source`);
  }
  // the other direction: a published file no source accounts for would be bundled as surely as a stale one
  const known = new Set(pairs.map((p) => p.rel));
  for (const rel of filesUnder(dstRoot)) {
    if (!known.has(rel)) bad.push(`${rel}: the published tree carries it and no source accounts for it`);
  }
  if (bad.length) return { code: 1, why: bad.join('; ') };
  return { code: 0, checked: pairs.length };
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) {
  const os = fs.mkdtempSync(path.join(root, '.copyid-'));
  let fails = 0;
  try {
    fs.mkdirSync(path.join(os, 'src/a'), { recursive: true });
    fs.mkdirSync(path.join(os, 'dst/a'), { recursive: true });
    fs.writeFileSync(path.join(os, 'src/a/x.mjs'), 'same\n');
    fs.writeFileSync(path.join(os, 'dst/a/x.mjs'), 'same\n');
    let r = compare(path.join(os, 'src'), path.join(os, 'dst'), ['a']);
    if (r.code !== 0) { console.error('self-test FAILED: identical trees did not pass'); fails++; }

    fs.writeFileSync(path.join(os, 'dst/a/x.mjs'), 'stale\n');
    r = compare(path.join(os, 'src'), path.join(os, 'dst'), ['a']);
    if (r.code !== 1) { console.error(`self-test FAILED: a differing copy passed (code ${r.code})`); fails++; }
    if (!/differs/.test(r.why)) { console.error('self-test FAILED: the refusal does not say it differs'); fails++; }

    // a published file whose source is gone, with the source tree otherwise alive: refused, not passed
    fs.writeFileSync(path.join(os, 'dst/a/x.mjs'), 'same\n');
    fs.rmSync(path.join(os, 'src/a/x.mjs'));
    fs.writeFileSync(path.join(os, 'src/a/y.mjs'), 'kept\n');
    fs.writeFileSync(path.join(os, 'dst/a/y.mjs'), 'kept\n');
    r = compare(path.join(os, 'src'), path.join(os, 'dst'), ['a']);
    if (r.code !== 1) { console.error(`self-test FAILED: a published file with no source passed (code ${r.code})`); fails++; }
    if (!/no source accounts/.test(r.why)) { console.error('self-test FAILED: the refusal does not say no source accounts for it'); fails++; }
    // and an empty source tree is could-not-run, because nothing establishes what should be published
    fs.rmSync(path.join(os, 'src/a'), { recursive: true });
    fs.mkdirSync(path.join(os, 'src/a'));
    r = compare(path.join(os, 'src'), path.join(os, 'dst'), ['a']);
    if (r.code !== 3) { console.error(`self-test FAILED: an empty source tree was not could-not-run (code ${r.code})`); fails++; }

    r = compare(path.join(os, 'nope'), path.join(os, 'dst'), ['a']);
    if (r.code !== 3) { console.error(`self-test FAILED: no source tree was not could-not-run (code ${r.code})`); fails++; }
    if (!/^no source/.test(r.why)) { console.error('self-test FAILED: could-not-run does not say why'); fails++; }

    fs.rmSync(path.join(os, 'dst'), { recursive: true });
    r = compare(path.join(os, 'src'), path.join(os, 'dst'), ['a']);
    if (r.code !== 3) { console.error(`self-test FAILED: no published tree was not could-not-run (code ${r.code})`); fails++; }
  } finally {
    fs.rmSync(os, { recursive: true, force: true });
  }
  if (fails) { console.error(`maktab-copy-identity: self-test FAILED (${fails})`); process.exit(1); }
  console.log('maktab-copy-identity: self-test passed (identical, differing, sourceless copy, no source, no published tree)');
  process.exit(0);
}

const r = compare(root, path.join(root, DST), SRC);
if (r.code === 0) { console.log(`ok  the published inbox is byte-identical to its source (${r.checked} files)`); process.exit(0); }
if (r.code === 3) { console.log(`COULD-NOT-RUN: the published inbox cannot be compared with a source: ${r.why}`); process.exit(3); }
console.error(`FAIL: ${r.why}`);
process.exit(1);
