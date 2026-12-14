#!/usr/bin/env node
/* Are the vendored copies of two-press.js still the reference?
 *
 * The rule: one reference implementation, copied verbatim into each product that needs it, and a check
 * that the copies still match. Three implementations with three behaviours is the defect this replaces;
 * a cross-repo package would fail differently in each build system and cost more than it saves.
 *
 * The copies are listed in tools/ui/vendored.json, one per line of "path". A copy that has drifted is a
 * failure that names both hashes; a copy that is missing is a failure too, because a product that lost
 * its copy is running whatever it had before.
 *
 *   usage: node tools/ui/check-vendored.mjs            exit 0 all match, 1 drift or missing, 3 cannot tell
 */
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const ref = path.join(here, 'two-press.js');
if (!existsSync(ref)) { console.log('COULD-NOT-RUN: the reference tools/ui/two-press.js is missing'); process.exit(3); }
const manifestPath = path.join(here, 'vendored.json');
if (!existsSync(manifestPath)) { console.log('COULD-NOT-RUN: tools/ui/vendored.json is missing, so no copy can be located'); process.exit(3); }

const want = createHash('sha256').update(readFileSync(ref)).digest('hex');
const list = JSON.parse(readFileSync(manifestPath, 'utf8')).copies || [];
if (!list.length) { console.log('COULD-NOT-RUN: vendored.json lists no copies, so nothing was compared'); process.exit(3); }

let bad = 0, measured = 0;
for (const rel of list) {
  const p = path.join(repo, rel);
  if (!existsSync(p)) { console.log(`MISSING ${rel} - the product is running a copy nobody can see`); bad++; continue; }
  const got = createHash('sha256').update(readFileSync(p)).digest('hex');
  measured++;
  if (got !== want) { console.log(`DRIFT   ${rel}\n        reference ${want.slice(0, 16)}…\n        vendored  ${got.slice(0, 16)}…`); bad++; }
  else console.log(`ok      ${rel}`);
}
console.log(`reference ${want.slice(0, 16)}…, ${measured} of ${list.length} copies compared, ${bad} bad`);
process.exit(bad ? 1 : 0);
