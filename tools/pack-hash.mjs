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
import { spawnSync } from 'node:child_process';
import { join, relative } from 'node:path';

export function packFingerprint(dir) {
  /* WHICH FILES: the ones git tracks under i18n/, not the ones that happen to be on this disk.
   *
   * This walked the directory until 2026-12-14, and CORTEX's i18n/ holds tracked .json sources plus generated
   * .js packs that are gitignored - so the same commit produced one number on a machine that had run the
   * build and another on a fresh clone. That number ships in version.json as `packs` and is held against the
   * packs inside a built APK, so the freedom could make that readback pass or fail depending on which machine
   * ran it. A check that can be wrong in both directions is worse than one that is wrong one way.
   *
   * The algorithm above is unchanged - sorted relative names, NUL, bytes, first 16 hex - so this stays
   * identical to aethongroup/eon's packFingerprint, which is what the android readback compares against. EON's
   * i18n/ is 99 tracked .js packs and no generated files, so on EON's tree the tracked set and the walk are
   * the same set and its published value does not move. */
  const i18n = join(dir, 'i18n');
  const tracked = trackedUnder(i18n);
  const h = createHash('sha256');
  for (const rel of tracked.sort()) {
    h.update(rel);
    h.update('\0');
    h.update(readFileSync(join(i18n, rel)));
  }
  return h.digest('hex').slice(0, 16);
}


/* The files git tracks under this directory, relative to it. Refuses rather than walking: a walk is how the
   value came to depend on the machine, and a fallback would quietly restore that. */
function trackedUnder(dir) {
  const top = spawnSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  if (top.status !== 0) {
    /* A built payload is not a git tree, and there the walk is exact rather than a guess: its i18n/ holds the
       packs themselves and no .json sources, so there is no second set for a walk to disagree with. What is
       refused is the ambiguous case - sources and generated packs in one directory, outside git - because
       that is the one where the number depends on whether a build happened to have run. */
    const names = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
    if (names.some((n) => n.endsWith('.json'))) {
      throw new Error(`pack-hash: ${dir} is outside a git work tree and holds .json sources beside whatever packs are present, so the set is not the commit's. A directory walk here would describe this machine, and this number is compared against a built APK.`);
    }
    return names.sort();
  }
  /* -C dir with the pathspec '.' lists paths relative to dir, which is the shape this function hashes. */
  const ls = spawnSync('git', ['-C', dir, 'ls-files', '-z', '--', '.'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (ls.status !== 0) throw new Error(`pack-hash: git could not list ${dir}`);
  const out = ls.stdout.split('\0').filter(Boolean);
  if (!out.length) throw new Error(`pack-hash: git tracks no files under ${dir}, so there is nothing to hash`);
  return out;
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
