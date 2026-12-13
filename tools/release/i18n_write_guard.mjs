#!/usr/bin/env node
/* Run this after anything writes into a product tree, before the commit.
 *
 * Why: the pack files are part of the bytes a content-addressed build id derives from. Writing a
 * translation changes the tree's id while the service worker still carries the old one, so the
 * product's id describes bytes it no longer has, the build-id invariant goes red, and the deploy
 * refuses at step 1. That is the failure this guard exists to make impossible to forget: it restamps
 * every content-addressed tree that is stale and then re-runs the invariant, failing the run if the
 * tree still does not carry its own id.
 *
 * Restamp only the trees you wrote to: pass --only <tree> (repeatable). A stale tree you did not
 * touch is reported and left alone, because another lane may be building from it right now and a
 * restamp landing under a concurrent build is how one lane's rebase eats another's fix.
 *
 * Usage: node tools/release/i18n_write_guard.mjs --only prism/desk-src/app
 */
import { execFileSync } from 'child_process';

const run = (args) => {
  try { return { ok: true, out: execFileSync('node', args, { encoding: 'utf8' }) }; }
  catch (e) { return { ok: false, out: (e.stdout || '') + (e.stderr || '') }; }
};

const only = process.argv.slice(2).reduce((acc, a, i, arr) => (a === '--only' ? acc.concat(arr[i + 1]) : acc), []);
const before = run(['tools/release/tree-carries-its-id.mjs']);
if (before.ok) {
  console.log(before.out.trim().split('\n').slice(-1)[0]);
  process.exit(0);
}
// A stale tree is named by the invariant itself; restamp each one it reports and check again.
const stale = [...before.out.matchAll(/^(\w+): FAIL - .*derive (\w+)\.$/gm)].map((m) => m[1]);
const dirs = { prism: 'prism/desk-src/app', lucid: 'lucid-web', cortex: 'cortex/desk-src/app' };
// The number has an authority or it does not: prism and lucid read theirs from the desk source, and
// cortex has no desk package.json, so its web tree is the only place the number lives. The stamper now
// refuses to guess, so each restamp here says which it is.
const authority = {
  prism: ['--version-from', 'prism/desk-src/package.json'],
  lucid: ['--version-authority-is-this-tree'],
  cortex: ['--version-authority-is-this-tree'],
};
for (const name of stale) {
  const src = dirs[name];
  if (!src) { console.log(`cannot restamp ${name}: no tree path known here`); continue; }
  if (only.length && !only.some((o) => src === o || src.startsWith(o) || o.startsWith(src))) {
    console.log(`finding, not a chore: ${name} (${src}) is stale and this run did not write to it - left alone for its owner`);
    continue;
  }
  const r = run(['tools/release/stamp-build.mjs', '--src', src, ...(authority[name] || [])]);
  console.log(r.out.trim().split('\n').slice(-1)[0]);
}
const after = run(['tools/release/tree-carries-its-id.mjs']);
console.log(after.out.trim().split('\n').slice(-1)[0]);
if (!after.ok) {
  console.log('FAIL: a product tree still does not carry the id its own bytes derive. Do not commit.');
  process.exit(1);
}
console.log('the trees are restamped; commit the stamp with the write.');
