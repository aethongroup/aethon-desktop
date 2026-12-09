#!/usr/bin/env node
/* The id must be a function of the content, and the blanking list must not be able to break that.
 *
 * build-id.py --from-tree hashes the web tree with the id-bearing fields blanked. That list is a list
 * someone has to remember to extend, and the day a fourth place carries the id and is not blanked, the
 * hash starts depending on itself and the only symptom is a deploy failing for a reason that looks like
 * something else. So the property is tested instead of remembered:
 *
 *   stamp a tree with id X -> the tree must hash to X
 *   stamp it again with X  -> it must still hash to X (a missed field would move on the second write)
 *   stamp it with Y, then X again -> it must be back to X
 *
 * A field the stamp writes but the blanking list does not know about makes the first or the second
 * comparison fail, which is exactly when this should go red. Runs before the deploy, not after.
 *
 *   node tests/build-id-invariant.mjs [--dir lucid-web]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const dir = resolve(opt('dir', 'lucid-web'));
const pkgDir = join(dirname(dir), 'lucid-desk-src');
const here = dirname(new URL(import.meta.url).pathname);

const idOf = (d) => execFileSync('python3', [join(here, '..', 'tools', 'release', 'build-id.py'), 'lucid', '--from-tree', d], { encoding: 'utf8' }).trim();
const stamp = (d, id) => execFileSync('node', [join(here, '..', 'tools', 'release', 'lucid-stamp.mjs'), '--dir', d, '--build', id], { encoding: 'utf8', stdio: 'pipe' });

const work = mkdtempSync(join(tmpdir(), 'lucid-id-'));
let failed = 0;
const check = (name, got, want) => {
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}: ${got}${ok ? '' : ' (expected ' + want + ')'}`);
};
try {
  cpSync(dir, join(work, 'lucid-web'), { recursive: true });
  cpSync(pkgDir, join(work, 'lucid-desk-src'), { recursive: true });
  const tree = join(work, 'lucid-web');

  const x = idOf(tree);
  console.log(`the tree as committed hashes to ${x}`);

  stamp(tree, x);
  check('stamped with its own id, the tree still hashes to it', idOf(tree), x);

  stamp(tree, x);
  check('stamping it again with the same id changes nothing', idOf(tree), x);

  /* A foreign id is not the tree's id, so it must not become one: the id names the content, and the
     content has not changed. What matters is that the tree comes back to its own id afterwards, which
     it cannot do if some field the stamp writes is missing from the blanking list. */
  stamp(tree, 'vdeadbee');
  stamp(tree, x);
  check('after a foreign id and back, the tree still hashes to its own id', idOf(tree), x);
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(failed ? `build id invariant FAILED: ${failed} case(s)` : 'build id invariant holds: the id is a function of the content');
process.exit(failed ? 1 : 0);
