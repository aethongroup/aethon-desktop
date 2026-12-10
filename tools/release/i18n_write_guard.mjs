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
 * Usage: node tools/release/i18n_write_guard.mjs
 */
import { execFileSync } from 'child_process';

const run = (args) => {
  try { return { ok: true, out: execFileSync('node', args, { encoding: 'utf8' }) }; }
  catch (e) { return { ok: false, out: (e.stdout || '') + (e.stderr || '') }; }
};

const before = run(['tools/release/tree-carries-its-id.mjs']);
if (before.ok) {
  console.log(before.out.trim().split('\n').slice(-1)[0]);
  process.exit(0);
}
// A stale tree is named by the invariant itself; restamp each one it reports and check again.
const stale = [...before.out.matchAll(/^(\w+): FAIL - .*derive (\w+)\.$/gm)].map((m) => m[1]);
const dirs = { prism: 'prism/desk-src/app', lucid: 'lucid-web', cortex: 'cortex/desk-src/app' };
for (const name of stale) {
  const src = dirs[name];
  if (!src) { console.log(`cannot restamp ${name}: no tree path known here`); continue; }
  const r = run(['tools/release/stamp-build.mjs', '--src', src]);
  console.log(r.out.trim().split('\n').slice(-1)[0]);
}
const after = run(['tools/release/tree-carries-its-id.mjs']);
console.log(after.out.trim().split('\n').slice(-1)[0]);
if (!after.ok) {
  console.log('FAIL: a product tree still does not carry the id its own bytes derive. Do not commit.');
  process.exit(1);
}
console.log('the trees are restamped; commit the stamp with the write.');
