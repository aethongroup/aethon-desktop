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
/* --check is the last step of a lane's edit rather than the early warning: it restamps nothing and only
   reports. An edit made after a filler ran (putting an English token back into a machine value, say) is a
   byte change the filler's own guard call never saw, so the tree is stale by the time the commit exists.
   Lanes here cannot use a git hook - core.hooksPath is /dev/null in these sandboxes - so the durable
   places are this mode run by hand and the build-id invariant in CI. */
const check = process.argv.includes('--check');
const before = run(['tools/release/tree-carries-its-id.mjs']);
if (before.ok) {
  console.log(before.out.trim().split('\n').slice(-1)[0]);
  process.exit(0);
}
if (check) {
  const lines = before.out.trim().split('\n');
  const measured = lines.filter((l) => /^\w+: [\w.-]+, carried by /.test(l));
  const stale = lines.filter((l) => /^\w+: FAIL - /.test(l));
  const unmeasured = lines.filter((l) => /^\w+: COULD-NOT-MEASURE/.test(l));
  console.log(`trees measured: ${measured.length} agree, ${stale.length} stale, ${unmeasured.length} not in this checkout (read ${measured.length + stale.length} of ${measured.length + stale.length + unmeasured.length})`);
  for (const l of stale) console.log(l);
  for (const l of unmeasured) console.log(l);
  if (stale.length) {
    console.log('FAIL: a product tree describes bytes it no longer has. Do not commit until it is restamped:');
    console.log('  node tools/release/i18n_write_guard.mjs --only <the tree that changed>');
    process.exit(1);
  }
  if (!measured.length) { console.log('COULD-NOT-RUN: no content-addressed tree was in this checkout, so nothing was measured. A skip is not a pass.'); process.exit(3); }
  console.log('the trees that are here carry the id their own bytes derive; the unmeasured ones are the CI job\'s to prove');
  process.exit(0);
}
// A stale tree is named by the invariant itself; restamp each one it reports and check again.
const stale = [...before.out.matchAll(/^(\w+): FAIL - .*derive (\w+)\.$/gm)].map((m) => m[1]);
// cortex's content-addressed web tree is the site, not the desk: the invariant names it as
// "cortex: <id>, carried by cortex/site-src/public/sw.js", and pointing this at the desk tree left the
// site stale with nothing able to restamp it (found 2026-12-14, when a CORTEX pack fill could not be
// committed because the guard tried the wrong directory).
const dirs = { prism: 'prism/desk-src/app', lucid: 'lucid-web', cortex: 'cortex/site-src/public' };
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
/* An unmeasured tree is not a stale tree. In a checkout that does not hold every product - the sparse
   checkout a lane works in, for instance - the invariant exits 3 because it could not measure eon or
   ident, and treating that as a failure made this guard unable to succeed at all. A tree that is still
   stale is the only thing that blocks a commit. */
const stillStale = [...after.out.matchAll(/^\w+: FAIL - .*derive (\w+)\.$/gm)].map((m) => m[0]);
if (stillStale.length) {
  for (const l of stillStale) console.log(l);
  console.log('FAIL: a product tree still does not carry the id its own bytes derive. Do not commit.');
  process.exit(1);
}
if (!after.ok) console.log('the trees in this checkout are restamped; the ones it does not hold are the CI job\'s to prove');
console.log('the trees are restamped; commit the stamp with the write.');
