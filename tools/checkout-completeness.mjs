#!/usr/bin/env node
/*
  checkout-completeness - fail loudly when a product tree is declared in the
  repository but absent from this checkout.

  Why this file exists. On 2026-12-24 a review of the fleet reported SENTRIX and
  IDENT as "not checked out / page code not in this repository". They are in this
  repository. The clone had core.sparseCheckout=true with a list that left out
  sentrix-desk-src, sentrix-engine, ident-web and ident-console, so `ls` was
  silent about four product trees and every count taken in that clone measured
  the products that happened to be listed. The report was honest in its wording
  and still left a third of the fleet unmeasured, which is the failure mode this
  tool removes: absence must be loud, not inferred from a directory listing.

  What it does. It reads the top-level trees of a git revision (HEAD by default),
  subtracts the trees that are not product source (docs, tests, tooling, build
  artifacts), and requires every remaining tree to exist on disk with at least
  one file. Missing trees are printed with their file counts at that revision so
  the size of the hole is visible, and the exit code is 1.

  Usage:
    node tools/checkout-completeness.mjs              # check HEAD against the disk
    node tools/checkout-completeness.mjs --rev origin/main
    node tools/checkout-completeness.mjs --quiet      # only print problems

  Exit: 0 complete, 1 something declared is missing, 2 could not read the tree.
*/
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const getFlag = (name, dflt) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt;
};
const rev = getFlag('--rev', 'HEAD');
const quiet = argv.includes('--quiet');

// Trees that are not product source. Everything else at the top level of the
// repository is treated as a product and must be present.
const NOT_PRODUCT = new Set([
  '.github', '.wrangler',
  'docs', 'tests', 'tools', 'brand', 'design-artifacts', 'qa',
  'gate-common', 'gate-input', 'shared',
]);
const NOT_PRODUCT_PREFIX = [/^ev\d+$/, /-gate$/];

const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });

// Work from the repository root, never from wherever the caller happens to be:
// run inside a subdirectory, `git ls-tree HEAD` lists that subdirectory's files
// and every check below would compare the wrong names.
let root;
try { root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(); }
catch (e) { console.error('checkout-completeness: not inside a git work tree'); process.exit(2); }

let dirs;
try {
  /* One ls-tree with modes, not one cat-file per entry: this runs before every gate invocation and a
     per-entry subprocess turned a 30-second review into a 60-second one. Mode 040000 is a tree. */
  dirs = git('ls-tree', rev).split('\n').filter(Boolean)
    .map((line) => line.split('\t'))
    .filter(([meta, name]) => name && meta.startsWith('040000'))
    .map(([, name]) => name);
} catch (e) {
  console.error(`checkout-completeness: cannot read ${rev}: ${e.message.split('\n')[0]}`);
  process.exit(2);
}

const product = dirs.filter((d) => !NOT_PRODUCT.has(d) && !NOT_PRODUCT_PREFIX.some((re) => re.test(d)));

let sparse = '';
try { sparse = git('config', '--get', 'core.sparseCheckout').trim(); } catch { sparse = ''; }

const missing = [];
for (const d of product) {
  const p = join(root, d);
  let present = false;
  if (existsSync(p) && statSync(p).isDirectory()) {
    try { present = readdirSync(p).length > 0; } catch { present = false; }
  }
  if (!present) {
    let files = '?';
    try { files = git('ls-tree', '-r', '--name-only', rev, '--', d).split('\n').filter(Boolean).length; }
    catch { files = '?'; }
    missing.push({ dir: d, files });
  }
}

if (missing.length) {
  console.error(`checkout-completeness: ${missing.length} declared product tree(s) missing from ${root} at ${rev}`);
  if (sparse === 'true') console.error('  core.sparseCheckout is true - this checkout is narrowed and every count taken here is partial.');
  for (const m of missing.sort((a, b) => b.files - a.files)) {
    console.error(`  MISSING ${m.dir.padEnd(28)} ${String(m.files).padStart(5)} file(s) at ${rev}`);
  }
  console.error('  Run: git sparse-checkout disable   (or add the trees) before trusting any count.');
  process.exit(1);
}

if (!quiet) console.log(`checkout-completeness: ${product.length} product tree(s) present at ${rev}${sparse === 'true' ? ' (sparse checkout on, nothing missing today)' : ''}`);
process.exit(0);
