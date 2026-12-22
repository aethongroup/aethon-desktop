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
import { mkdtempSync, cpSync, rmSync, existsSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, basename } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const dir = resolve(opt('dir', 'lucid-web'));
const pkgDir = join(dirname(dir), 'lucid-desk-src');
const here = dirname(new URL(import.meta.url).pathname);

/* This is LUCID's invariant and not the fleet's: it stamps with lucid-stamp.mjs, it reads lucid-desk-src
   beside the tree for the version, and until 13 December it derived with the product name 'lucid' typed into
   the call whatever --dir it was handed. Run over PRISM's tree it printed "the id is a function of the
   content" three times and every one of those numbers was LUCID's descriptor over PRISM's bytes - a green
   about a tree it never looked at. The workflow only ever passes lucid-web, so nothing was wrong in CI; the
   next person to point it somewhere else would have been told the invariant held. It refuses that now, and
   names the check that does cover the other products. */
/* LUCID's tree is identified by what it says it is, not by where it sits. The path test this replaces
   refused the payload chain on 2026-12-22: release-payload.yml materialises the tree the site serves at
   /tmp/served-tree/lucid-web and runs this check there, and "/tmp/served-tree/lucid-web is not LUCID's tree"
   stopped the pack of a tree that was LUCID's own bytes, byte for byte. The refusal was written to stop the
   check being pointed at another PRODUCT's tree - a real defect, measured on PRISM - and a copy of LUCID's
   tree at another path is not that. So: the directory must be named lucid-web and its version.json must name
   the product lucid. A tree that cannot say which product it is still refuses, which is the case the guard
   was for. */
{
  const base = basename(dir);
  let product = null;
  try { product = JSON.parse(readFileSync(join(dir, 'version.json'), 'utf8')).product || null; } catch (e) { product = null; }
  if (base !== 'lucid-web' || product !== 'lucid') {
    console.error(`COULD-NOT-RUN: --dir ${dir} is not LUCID's tree (directory name ${JSON.stringify(base)}, version.json names ${JSON.stringify(product)}). This check derives with LUCID's descriptor and stamps with lucid-stamp.mjs, so pointing it at another product would measure LUCID over that tree's bytes and report that the invariant holds. For any other product: node tests/build-id-fleet.mjs --product <name>.`);
    process.exit(3);
  }
}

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
  /* A git work tree, not a copy: the id is a hash of the files git tracks, so a plain copy has no git to
     ask and the derivation refuses - which is the fix working. A work tree also keeps the layout the stamp
     expects (../lucid-desk-src/package.json beside lucid-web), because it is the repository at HEAD. */
  execFileSync('git', ['-C', join(here, '..'), 'worktree', 'add', '--detach', join(work, 'repo'), 'HEAD'], { stdio: 'pipe' });
  const tree = join(work, 'repo', 'lucid-web');
  if (!existsSync(tree)) throw new Error(`the work tree has no ${tree}, so there is nothing to check`);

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
  try { execFileSync('git', ['-C', join(here, '..'), 'worktree', 'remove', '--force', join(work, 'repo')], { stdio: 'pipe' }); } catch (e) {}
  rmSync(work, { recursive: true, force: true });
}
console.log(failed ? `build id invariant FAILED: ${failed} case(s)` : 'build id invariant holds: the id is a function of the content');
process.exit(failed ? 1 : 0);
