#!/usr/bin/env node
/* Does every product's build id actually name its content?
 *
 * The LUCID invariant (tests/build-id-invariant.mjs) proves the property for the one product whose id is
 * a hash of its tree. The same question applies to every product that calls the shared build-id script,
 * and the answer cannot be "we remembered to check": a product whose id is a value typed into its service
 * worker answers no, and that is worth knowing before someone ships it.
 *
 * For each product in tools/release/products.json with a web tree this asks two things of a copy:
 *   1. stamping the tree twice leaves it hashing the same (the stamp is idempotent, nothing accumulates)
 *   2. one byte changed in a file the page ships moves the product's id
 * A product that fails (2) carries an id that is not a function of its content.
 *
 *   node tests/build-id-fleet.mjs            every product
 *   node tests/build-id-fleet.mjs --product lucid
 *   node tests/build-id-fleet.mjs --tree eon=../eon
 *
 * A product whose web tree lives in another repository (products.json web.build.owner) is only measurable
 * when that repository is checked out somewhere this run can see, so --tree names the product and the
 * directory. Without it such a product is not silently skipped: if it claims a content-addressed id, this
 * exits 3 saying which product and which tree went unmeasured. EON was that product from 11 to 13 December
 * - the check printed "not tested here" and the workflow stayed green, which is a product nobody watches.
 */
import { execFileSync } from 'node:child_process';
import { whyFailed } from '../tools/ci/child-failure.mjs';
import { mkdtempSync, cpSync, rmSync, readFileSync, appendFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';

const here = dirname(new URL(import.meta.url).pathname);
const root = resolve(here, '..');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const products = JSON.parse(readFileSync(join(root, 'tools/release/products.json'), 'utf8'));
const only = opt('product');
/* product=dir, repeatable. A tree that is not in this checkout is supplied by the caller, which is the
   workflow's cross-repository checkout; the path is the checkout root of that product's own repository. */
const suppliedTrees = new Map();
for (let i = 0; i < argv.length; i++) {
  if (argv[i] !== '--tree') continue;
  const v = argv[i + 1] || '';
  const eq = v.indexOf('=');
  if (eq < 1 || eq === v.length - 1) { console.error(`COULD-NOT-RUN: --tree wants product=dir, got '${v}'`); process.exit(3); }
  suppliedTrees.set(v.slice(0, eq), resolve(v.slice(eq + 1)));
}

const idOf = (p, dir) => execFileSync('python3', [join(root, 'tools/release/build-id.py'), p, dir === 'URL' ? '' : dir], { encoding: 'utf8' }).trim();
const idFromFile = (p, file) => execFileSync('python3', [join(root, 'tools/release/build-id.py'), p, file], { encoding: 'utf8' }).trim();

/* Each product stamps its own way. LUCID's stamp takes the id; the others read it out of their service
   worker and write the meta, which is the thing this check is about. */
function stamp(p, dir, id) {
  /* A stamp that refuses is not the same finding as a stamp that ran and left the wrong bytes, and on
     2026-12-14 this check printed neither: the row said "Command failed: node .../stamp-build.mjs --src
     /tmp/...", which names the command and not one word of why. CORTEX was refusing because its committed
     manifest-files.json still carried vc59b36d while the tree derived ve2f85b8 - a real finding about the
     tree, invisible in the output, and read instead as a broken stamper. The stamper already says which
     carrier disagrees; this carries its sentence into the row. */
  try {
    return stampUnchecked(p, dir, id);
  } catch (e) {
    const text = String((e && (e.stderr || e.stdout)) || '');
    const fail = text.split('\n').map((l) => l.trim()).filter((l) => /^FAIL/.test(l))[0];
    /* The row names how the stamp ended as well as what it said. Taken from tools/ci/child-failure.mjs
       rather than re-worded here: the lint that keeps every catch in this tree from going silent
       (tools/ci/lint-child-failures.py) failed this line on run 49328672703 - the sentence carried the
       stamper's own FAIL line but never its exit status, and a stamp killed by a signal prints neither.
       The fix is the shared helper, so the rule and its wording live in one place. */
    throw new Error(fail ? `the stamp refused: ${fail} (${whyFailed(e)})` : `the stamp failed: ${whyFailed(e)}`);
  }
}

function stampUnchecked(p, dir, id) {
  if (p === 'lucid') return execFileSync('node', [join(root, 'tools/release/lucid-stamp.mjs'), '--dir', dir, '--build', id], { encoding: 'utf8', stdio: 'pipe' });
  /* --product, because this test copies each tree to a temp directory: stamp-build recognises a product by
     its web.dir inside the repo, and a copied tree is not at that path. The product is the one this check is
     already looping over, so it is named rather than guessed from a path that does not exist here. */
  /* --version-authority-is-this-tree, because this check measures the content id and not the number: the
     tree it copies is the only place the version it stamps can come from, and naming that is what the
     stamper now requires instead of preserving silently. Passing a product's package.json here would
     make the id check depend on a file it does not measure. */
  return execFileSync('node', [join(root, 'tools/release/stamp-build.mjs'), '--src', dir, '--product', p, '--version-authority-is-this-tree'], { encoding: 'utf8', stdio: 'pipe' });
}

function biggestShippedJs(dir) {
  const walk = (d, out = []) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.(js|css|html)$/.test(e.name) && !/sw\.js$/.test(e.name)) out.push([p, statSync(p).size]);
    }
    return out;
  };
  return walk(dir).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

const rows = [];
for (const [name, spec] of Object.entries(products)) {
  if (name.startsWith('_') || !spec || typeof spec !== 'object') continue;
  const web = spec.web || {};
  if (!web.dir || (only && only !== name)) continue;
  const src = join(root, web.dir);
  /* A product whose tree lives in another repository is not in this checkout, and this check cannot copy
     what it cannot see. Saying that is different from calling the product's id broken: the first is a fact
     about this run, the second is a claim about the product, and on 11 December EON's entry made this check
     report "claims a content-addressed id and does not have one" for a tree it had never looked at. So the
     tree's own repository decides it - products.json web.build.owner, and only when it names a repository
     other than this one. A tree that is supposed to be here and is not is still a failure. */
  const owner = String((spec.web && spec.web.build && spec.web.build.owner) || spec.owner || '');
  const elsewhere = owner && owner !== 'aethongroup/aethon-desktop';
  const supplied = suppliedTrees.get(name) || null;
  if (supplied && !existsSync(supplied)) {
    rows.push({ product: name, id: '', idempotent: 'not run', moves: 'not run', unmeasured: `--tree named ${supplied} for ${name} and there is nothing there`, why: '' });
    continue;
  }
  if (!existsSync(src) && elsewhere && !supplied) {
    /* Not tested, and whether that is acceptable depends on what the product claims. A product that does
       not claim a content-addressed id loses nothing here; one that does is a claim this run did not test,
       and a check that reports that as a line of prose is a check that quietly excludes a product. */
    const claims = !!(spec.web && spec.web.build && spec.web.build.content_addressed);
    rows.push({ product: name, id: '', idempotent: 'not run', moves: 'not run', away: `the tree ${web.dir} lives in ${owner}, which is not in this checkout`, unmeasured: claims ? `it claims a content-addressed id and nothing tested that claim; pass --tree ${name}=<checkout of ${owner}>` : '', why: '' });
    continue;
  }
  const work = mkdtempSync(join(tmpdir(), `fleet-id-${name}-`));
  let row = { product: name, id: '', idempotent: 'not run', moves: 'not run', why: '' };
  try {
    /* A git work tree, not a copy. The id is a hash of the files git tracks, so a plain copy has no git
       to ask and the derivation refuses - which is the fix working, not a broken check. A work tree also
       keeps each product's real layout (LUCID reads ../lucid-desk-src/package.json, the others
       ../package.json), because it is the repository at HEAD, checked out somewhere else. */
    /* Which repository this tree belongs to. In this checkout it is this one; a supplied tree is its own
       repository, and a work tree of the wrong repository is a measurement of the wrong commit. */
    const repoRoot = supplied
      ? execFileSync('git', ['-C', supplied, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
      : root;
    execFileSync('git', ['-C', repoRoot, 'worktree', 'add', '--detach', work, 'HEAD'], { stdio: 'pipe' });
    /* Tell the stamp which commit this work tree is, in the only way it can check: a ref in this clone that
       contains HEAD. Measured 2026-12-15 (run 49520213737): the checkout is a detached HEAD with no
       remote-tracking branch naming it, so the stamp asked whether HEAD exists upstream, could not tell, and
       exited 3 for four products - the harness not knowing which commit it measures, reported as four products
       that do not have an id. The ref lives only in this throwaway work tree, names the commit this run is
       measuring, and goes away with it. */
    execFileSync('git', ['-C', work, 'update-ref', `refs/remotes/origin/fleet-measured-${name}`, 'HEAD'], { stdio: 'pipe' });
    const tree = join(work, (web.derive_from || web.dir));
    /* The work tree must be clean before anything is stamped. A fresh work tree at HEAD is clean by
       construction, but saying so is what keeps this check about the commit rather than about the machine:
       if a step ever leaves a file behind, the next measurement is of that file. */
    const dirty = execFileSync('git', ['-C', work, 'status', '--porcelain'], { encoding: 'utf8' }).trim();
    if (dirty) throw new Error(`the work tree at ${work} is not clean before stamping, so what this measures is the machine and not the commit: ${dirty.split('\n')[0]}`);
    const idFile = join(tree, web.build.file);
    /* A carrier that the build writes rather than the tree carrying is not in this tree, and there is nothing
       here to stamp. The room's version/web.json is written by build.sh from the tree it derived - deploy/public
       is generated and gitignored - so reading a stamped file back would measure build.sh instead of the id.
       Its properties are measured on the derivation itself: derived twice is the same id, one byte of content
       moves it, and an untracked file does not. */
    const carrierInTree = existsSync(idFile);
    const readBack = () => (carrierInTree ? idFromFile(name, idFile) : derive());
    /* A product whose id is content-addressed is asked for the derivation, not for whatever value its
       service worker happens to hold: the value in the file is what the stamp wrote, so reading it back
       proves the stamp ran and proves nothing about whether the id follows the content. products.json's
       web.build.content_addressed is the signal, which is why LUCID stopped being a special case here. */
    const contentAddressed = !!(products[name]?.web?.build?.content_addressed);
    const derive = () => execFileSync('python3', [join(root, 'tools/release/build-id.py'), name, '--from-tree', tree], { encoding: 'utf8' }).trim();
    const derived = contentAddressed ? derive() : idFromFile(name, idFile);
    row.id = derived;

    if (carrierInTree) stamp(name, tree, row.id);
    const first = readBack();
    if (carrierInTree) stamp(name, tree, row.id);
    const second = readBack();
    row.idempotent = first === second && first === row.id ? 'yes' : `no (${row.id} -> ${first} -> ${second})`;
    if (!carrierInTree) row.carrier = `no carrier in ${web.derive_from || web.dir} (${web.build.file} is written by the build), so the id was measured by deriving it twice rather than by reading a stamp back`;

    const target = biggestShippedJs(tree);
    if (!target) row.why = 'no shipped .js/.css/.html to change';
    else {
      appendFileSync(target, '\n/* one byte, for the check */\n');
      const after = contentAddressed ? derive() : idFromFile(name, idFile);
      row.moves = after !== row.id ? 'yes' : 'no';
      if (row.moves === 'no') row.why = `the id ${row.id} is a value in ${web.build.file} and does not move with the content`;

      /* And the property FERRY found missing on 2026-12-13: an untracked file in the tree must not move the
         id. The id hashed whatever was on disk, so a build output sitting in the directory gave one commit
         three ids - v7bc421d locally, v96fad7b in CI and in a git-archive extraction. This case fails on a
         disk walk and passes on a list of tracked files, which is the difference being fixed. */
      appendFileSync(join(tree, 'untracked-build-output.txt'), 'not in git\n');
      const withJunk = contentAddressed ? derive() : idFromFile(name, idFile);
      row.untracked = withJunk === after ? 'yes' : `no (${after} -> ${withJunk})`;
      if (row.untracked !== 'yes') row.why = 'an untracked file in the tree moved the id, so the id is a hash of the disk rather than of the build';
    }
  } catch (e) {
    row.why = String(e.message || e).split('\n')[0];
  } finally {
    try { execFileSync('git', ['-C', (supplied || root), 'worktree', 'remove', '--force', work], { stdio: 'pipe' }); } catch (e) {}
    rmSync(work, { recursive: true, force: true });
  }
  rows.push(row);
}

/* products.json says which products claim a content-addressed id. The others are reported, not failed:
   a product whose id is typed into sw.js fails this check by construction, and a check that is red for a
   known reason every day stops being read. Flipping web.build.content_addressed is the migration. */
let failed = 0, typed = 0, away = 0, unmeasured = 0;
for (const r of rows) {
  if (r.away) {
    away++;
    console.log(`away  ${r.product.padEnd(10)} id ${''.padEnd(12)} not tested here: ${r.away}`);
    if (r.unmeasured) { unmeasured++; console.log(`      UNMEASURED: ${r.unmeasured}`); }
    continue;
  }
  if (r.unmeasured) {
    unmeasured++;
    console.log(`COULD-NOT-MEASURE  ${r.product.padEnd(10)} ${r.unmeasured}`);
    continue;
  }
  const claims = !!(products[r.product]?.web?.build?.content_addressed);
  const ok = r.idempotent === 'yes' && r.moves === 'yes' && (r.untracked === undefined || r.untracked === 'yes');
  if (!ok && claims) failed++;
  if (!ok && !claims) typed++;
  const label = ok ? 'ok  ' : (claims ? 'FAIL' : 'typed');
  console.log(`${label}  ${r.product.padEnd(10)} id ${String(r.id).padEnd(12)} stamp twice: ${r.idempotent}   id moves with content: ${r.moves}   untracked file leaves it: ${r.untracked === undefined ? 'not run' : r.untracked}${r.carrier ? '   ' + r.carrier : ''}${r.why ? '   ' + r.why : ''}`);
}
if (typed) console.log(`\n${typed} product(s) carry an id typed into their tree and are not yet content-addressed; see web.build.content_addressed in products.json`);
if (away) console.log(`\n${away} product(s) declare a web tree in another repository (products.json web.build.owner); this checkout cannot see them, so their id was not tested here`);
if (failed) console.log(`${failed} product(s) claim a content-addressed id and do not have one`);
if (unmeasured) console.log(`${unmeasured} product(s) claim a content-addressed id and were NOT MEASURED: a skip is not a pass, because a product nothing measures passes forever. Supply the tree with --tree <product>=<dir> (the workflow checks the owning repository out).`);

/* The report, as distinct from the exit code. Two products can fail this run for two different reasons that
   a reader of "exit 1" cannot tell apart: one carries an id that is not its content, and one could not be
   looked at at all. Measured 2026-12-14, the job said only "3 product(s) claim a content-addressed id and do
   not have one", which counted a product whose stamp refused because its tree had never been restamped -
   a finding about the tree, not a broken id, and a different lane's job to fix. The summary names every
   product in each group, and goes to the run's own summary page when GitHub asks for it. */
const measured = rows.filter((r) => !r.away && !r.unmeasured && r.idempotent !== 'not run').map((r) => r.product);
const refused = rows.filter((r) => !r.away && !r.unmeasured && r.idempotent === 'not run').map((r) => `${r.product} (${r.why || 'the stamp did not run'})`);
const notMeasured = rows.filter((r) => r.unmeasured).map((r) => `${r.product} (${r.unmeasured})`);
const report = [
  `MEASURED (${measured.length}): ${measured.join(', ') || 'none'}`,
  refused.length ? `NOT MEASURED, the stamp refused (${refused.length}): ${refused.join('; ')}` : 'NOT MEASURED, the stamp refused: none',
  notMeasured.length ? `NOT MEASURED, no tree in this checkout (${notMeasured.length}): ${notMeasured.join('; ')}` : 'NOT MEASURED, no tree in this checkout: none',
];
console.log('\n' + report.map((l) => 'REPORT: ' + l).join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) {
  try {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '\n### Build id: which products were measured\n\n' + report.map((l) => '- ' + l).join('\n') + '\n');
  } catch (e) { /* a missing summary file is not a finding about a product */ }
}
/* 1 is a finding about a product; 3 is a run that could not measure one. Different numbers because they
   route differently: a red goes to the product's lane, a 3 goes to whoever broke the checkout.
   A row whose stamp never ran is counted as failed when the product claims a content-addressed id, and that is
   what made run 49848230378 red on 2026-12-16 - the cause was this check being pointed at the generated
   deploy/public instead of app/, so the derivation refused and all three of the row's columns read "not run".
   For a product that does NOT claim one, a refusal used to be printed and passed, which is the same silence in
   a smaller place; counting refusals here closes it. */
const refusedRows = rows.filter((r) => !r.away && !r.unmeasured && r.idempotent === 'not run');
process.exit(failed ? 1 : (unmeasured || refusedRows.length ? 3 : 0));
