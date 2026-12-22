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
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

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

/* The invariant's own words are the only input this file has, so the matchers are the whole guard. They are
   tested against real lines and against the line they must NOT match: a matcher that matches the thing it was
   written to exclude is the defect this suite exists to catch, and it turned up in a rename checker this week
   in exactly this shape. */
function parseInvariant(text) {
  const lines = String(text || '').split('\n');
  return {
    measured: lines.filter((l) => /^\w+: [\w.-]+, carried by /.test(l)),
    stale: lines.filter((l) => /^\w+: FAIL - /.test(l)),
    unmeasured: lines.filter((l) => /^\w+: COULD-NOT-MEASURE/.test(l)),
  };
}
function selfTest() {
  let bad = 0;
  const st_case = (name, ok, why) => { if (ok) console.log(`PASS self-test case: ${name}`); else { bad++; console.log(`SELF-TEST FAIL ${name}: ${why}`); } };
  const clean = 'lucid: va0c9f06, carried by lucid-web/sw.js - agrees\n';
  const stale = 'lucid: FAIL - lucid-web/sw.js carries va0c9f06, but the tree\'s own bytes derive vc2fbf0f.\n';
  const skipped = 'eon: COULD-NOT-MEASURE - the web tree web/public is not in this checkout.\n';
  const a = parseInvariant(clean);
  st_case('an agreeing line is measured and not stale', a.measured.length === 1 && a.stale.length === 0, `measured ${a.measured.length}, stale ${a.stale.length}`);
  const b = parseInvariant(stale);
  st_case('a stale line is stale and not measured', b.stale.length === 1 && b.measured.length === 0, `measured ${b.measured.length}, stale ${b.stale.length}`);
  const c = parseInvariant(skipped);
  st_case('a skipped tree is unmeasured, neither stale nor measured', c.unmeasured.length === 1 && c.stale.length === 0 && c.measured.length === 0, `unmeasured ${c.unmeasured.length}`);
  const d = parseInvariant(clean + stale + skipped);
  st_case('a mixed report finds the one stale tree and counts the others', d.stale.length === 1 && d.measured.length === 1 && d.unmeasured.length === 1, `stale ${d.stale.length}, measured ${d.measured.length}, unmeasured ${d.unmeasured.length}`);
  st_case('empty input reads as nothing, not as clean', (() => { const e = parseInvariant(''); return e.measured.length === 0 && e.stale.length === 0 && e.unmeasured.length === 0; })(), 'empty text produced a line');
  if (bad) { console.log(`SELF-TEST FAIL: ${bad} case(s) did not hold`); return 1; }
  console.log('self-test passed: 5 cases - agree, stale, skipped, mixed, and empty; the stale matcher does not fire on an agreeing line and the measured matcher does not fire on a stale one');
  return 0;
}
if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());

const check = process.argv.includes('--check');
const before = run(['tools/release/tree-carries-its-id.mjs']);
if (before.ok) {
  console.log(before.out.trim().split('\n').slice(-1)[0]);
  process.exit(0);
}
if (check) {
  const { measured, stale, unmeasured } = parseInvariant(before.out);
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
/* parseInvariant returns the lines; the restamp loop needs the tree names, and the first version of this
   refactor passed whole lines here, so the guard could no longer find a directory for any stale tree. */
const stale = parseInvariant(before.out).stale.map((l) => l.split(':')[0]);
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
const stillStale = parseInvariant(after.out).stale;
/* WHAT THIS RUN WROTE TO IS WHAT THIS RUN ANSWERS FOR. The header says a stale tree you did not touch is
   reported and left alone, and the loop above does leave it alone - but this check then failed on it anyway,
   so a fill against one product went red for two other products' staleness. Measured 2026-12-18: an i18n fill
   for NUR failed on "lucid: FAIL ... cortex: FAIL ...", neither of which that run had touched. With no --only
   the default stays as it was: every stale tree is this run's business. */
const mine = (l) => {
  const name = l.split(':')[0];
  const src = dirs[name];
  if (!only.length) return true;
  return !!src && only.some((o) => src === o || src.startsWith(o) || o.startsWith(src));
};
const blocking = stillStale.filter(mine);
const others = stillStale.filter((l) => !blocking.includes(l));
for (const l of others) console.log(`finding, not a chore: ${l}`);
const stillStaleFiltered = blocking;
if (stillStaleFiltered.length) {
  for (const l of stillStaleFiltered) console.log(l);
  console.log('FAIL: a product tree still does not carry the id its own bytes derive. Do not commit.');
  process.exit(1);
}
if (!after.ok) console.log('the trees in this checkout are restamped; the ones it does not hold are the CI job\'s to prove');
console.log('the trees are restamped; commit the stamp with the write.');
