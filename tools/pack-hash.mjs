#!/usr/bin/env node
/* The hash of a tree's i18n directory, so the packs inside a built APK can be held against the packs the
   build was given.

   The same value is written into /version.json as `packs` by tools/sync-builds.mjs in aethongroup/eon, which
   is where the site publishes it. The algorithm is deliberately trivial and must stay identical to that one:
   sha256 over the sorted relative names under i18n/, each followed by a NUL and its bytes, first 16 hex digits.
   If the two ever disagree the android readback fails loudly rather than passing quietly, which is the right
   way round for a check that guards the thing that has actually been going wrong.

   This file is separate from tools/sync-builds.mjs because that one stamps the tree as a side effect of being
   loaded, and a readback must not rewrite what it is reading.

   node tools/pack-hash.mjs <dir>          # prints the hash of <dir>/i18n
*/
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

export function packFingerprint(dir) {
  const walk = (d, base = d, out = []) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const f = join(d, e.name);
      if (e.isDirectory()) walk(f, base, out);
      else out.push(relative(base, f));
    }
    return out;
  };
  const i18n = join(dir, 'i18n');
  const h = createHash('sha256');
  for (const rel of walk(i18n).sort()) {
    h.update(rel);
    h.update('\0');
    h.update(readFileSync(join(i18n, rel)));
  }
  return h.digest('hex').slice(0, 16);
}

const invoked = process.argv[1] && process.argv[1].endsWith('pack-hash.mjs');
if (invoked) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('usage: node tools/pack-hash.mjs <dir>');
    process.exit(2);
  }
  console.log(packFingerprint(dir));
}
