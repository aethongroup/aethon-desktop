/* Second pass on the cursor read: the field a Release carries its files on is releaseAssets, not
 * assets. The first pass asked for assets(first:100) and every run died on it - "undefinedField,
 * typeName Release, fieldName assets" - before reading a single release. This renames the three
 * places the cursor read touches it, and refuses unless each one is found exactly once, so a tree
 * that has drifted cannot be half-fixed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const TARGET = 'tools/release/derive-downloads.mjs';
const swaps = [
  ['assets(first:100){ pageInfo{hasNextPage} nodes{ name size digest } }',
   'releaseAssets(first:100){ pageInfo{hasNextPage} nodes{ name size digest } }'],
  ['const assets = (n.assets && n.assets.nodes) || [];',
   'const assets = (n.releaseAssets && n.releaseAssets.nodes) || [];'],
  ['if (n.assets && n.assets.pageInfo && n.assets.pageInfo.hasNextPage) {',
   'if (n.releaseAssets && n.releaseAssets.pageInfo && n.releaseAssets.pageInfo.hasNextPage) {'],
];
let s = readFileSync(TARGET, 'utf8');
const before = s.length;
for (const [a, b] of swaps) {
  const c = s.split(a).length - 1;
  if (c !== 1) {
    console.error(`FAIL: expected exactly one occurrence of "${a.slice(0, 60)}", found ${c}`);
    process.exit(1);
  }
  s = s.replace(a, b);
}
if (/[^e]assets\(first:100\)/.test(s) || s.includes('n.assets')) {
  console.error('FAIL: a reference to the old field survived, so nothing was written');
  process.exit(1);
}
writeFileSync(TARGET, s);
console.log(`patched ${TARGET}: ${before} -> ${s.length} bytes`);
console.log(`sha256: ${createHash('sha256').update(s).digest('hex')}`);
