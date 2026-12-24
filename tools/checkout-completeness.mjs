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
    node tools/checkout-completeness.mjs --list-product-dirs   # one tree per line, for other gates
    node tools/checkout-completeness.mjs --selftest   # prove the refusal, on a repository built to fail

  Exit: 0 complete, 1 something declared is missing, 2 could not read the tree.
*/
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

function productDirs(root, rev) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  /* One ls-tree with modes, not one cat-file per entry: this runs before every gate invocation and a
     per-entry subprocess turned a 30-second review into a 60-second one. Mode 040000 is a tree. */
  const dirs = git('ls-tree', rev).split('\n').filter(Boolean)
    .map((line) => line.split('\t'))
    .filter(([meta, name]) => name && meta.startsWith('040000'))
    .map(([, name]) => name);
  return dirs.filter((d) => !NOT_PRODUCT.has(d) && !NOT_PRODUCT_PREFIX.some((re) => re.test(d)));
}

function inspect(root, rev) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const missing = [];
  for (const d of productDirs(root, rev)) {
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
  return missing;
}

if (argv.includes('--selftest')) {
  /* Prove the refusal on a repository built to fail: two product trees, one deleted from the disk.
     A guard that has only ever been seen passing is a guard nobody has tested. */
  const tmp = mkdtempSync(join(tmpdir(), 'checkout-completeness-'));
  const sh = (...a) => execFileSync('git', ['-C', tmp, ...a], { encoding: 'utf8' });
  try {
    sh('init', '-q'); sh('config', 'user.email', 't@t'); sh('config', 'user.name', 't');
    mkdirSync(join(tmp, 'alpha'), { recursive: true }); mkdirSync(join(tmp, 'beta'), { recursive: true });
    mkdirSync(join(tmp, 'docs'), { recursive: true });
    writeFileSync(join(tmp, 'alpha', 'page.html'), '<b>x</b>'); writeFileSync(join(tmp, 'beta', 'app.js'), 'var x=1;');
    writeFileSync(join(tmp, 'docs', 'note.md'), 'x');
    sh('add', '-A'); sh('commit', '-qm', 'two products, one docs tree');
    const complete = inspect(tmp, 'HEAD');
    rmSync(join(tmp, 'beta'), { recursive: true, force: true });
    const narrowed = inspect(tmp, 'HEAD');
    const ok = complete.length === 0 && narrowed.length === 1 && narrowed[0].dir === 'beta' && narrowed[0].files === 1;
    console.log(`selftest: complete repository -> ${complete.length} missing (expected 0)`);
    console.log(`selftest: one product tree removed -> ${narrowed.map((m) => m.dir + ' (' + m.files + ' file)').join(', ') || 'nothing'} (expected beta (1 file))`);
    console.log(`selftest: docs/ is not a product tree and is not reported`);
    console.log(ok ? 'selftest PASS' : 'selftest FAIL');
    process.exit(ok ? 0 : 1);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

if (argv.includes('--list-product-dirs')) {
  for (const d of productDirs(root, rev)) console.log(d);
  process.exit(0);
}

const missing = inspect(root, rev);

let sparse = '';
try { sparse = execFileSync('git', ['-C', root, 'config', '--get', 'core.sparseCheckout'], { encoding: 'utf8' }).trim(); } catch { sparse = ''; }

if (missing.length) {
  console.error(`checkout-completeness: ${missing.length} declared product tree(s) missing from ${root} at ${rev}`);
  if (sparse === 'true') console.error('  core.sparseCheckout is true - this checkout is narrowed and every count taken here is partial.');
  for (const m of missing.sort((a, b) => b.files - a.files)) {
    console.error(`  MISSING ${m.dir.padEnd(28)} ${String(m.files).padStart(5)} file(s) at ${rev}`);
  }
  console.error('  Run: git sparse-checkout disable   (or add the trees) before trusting any count.');
  process.exit(1);
}

if (!quiet) console.log(`checkout-completeness: ${productDirs(root, rev).length} product tree(s) present at ${rev}${sparse === 'true' ? ' (sparse checkout on, nothing missing today)' : ''}`);
process.exit(0);
