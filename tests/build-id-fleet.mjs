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
/* The self-test runs before anything is measured, and both functions it needs are declarations, so it costs
   nothing here and it is the thing that keeps the two verdicts apart on a day nobody is looking. */
if (argv.includes('--self-test')) selfTest();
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
    /* A carrier this product declares that the shared stamper does not write cannot be stamped here, and on
       2026-12-17 attempting it anyway turned a measurement gap into a red against the product: CORTEX's
       manifest-files.json is written by cortex/site-src/build.mjs (which hashes every served file), so
       stamp-build refuses rather than leave two carriers disagreeing. So the stamp is ATTEMPTED, and how it
       ends decides the verdict: a refusal that names a declared carrier is a named limitation (the id is still
       measured, by deriving it twice), and any other refusal throws into the catch and is COULD-NOT-RUN. */
    const stamperCannot = Object.entries(products[name]?.web?.build?.carriers_not_written_by_the_stamper || {});
    let stamped = false;
    /* One place where a stamp is attempted, so the two calls below cannot drift apart: if the first refused, the
       second must not try again and turn one named limitation into two. */
    const stampOrRecord = () => {
      if (!carrierInTree || row.stampNotMeasured) return;
      try {
        stamp(name, tree, row.id);
        stamped = true;
      } catch (e) {
        const why = String(e.message || e).split('\n')[0];
        const declared = stamperCannot.find(([f]) => why.includes(f) || why.includes(f.split('/').pop()));
        if (!declared) throw e;
        row.stampNotMeasured = `${declared[0]} is not written by the shared stamper: ${declared[1]}`;
      }
    };
    /* Read back what this run can trust: a stamped carrier when a stamp ran, otherwise the derivation. Reading
       the carrier after no stamp would compare the tree's previous id with itself and call an untouched carrier
       a failed measurement. */
    const readBack = () => (stamped ? idFromFile(name, idFile) : derive());
    /* A product whose id is content-addressed is asked for the derivation, not for whatever value its
       service worker happens to hold: the value in the file is what the stamp wrote, so reading it back
       proves the stamp ran and proves nothing about whether the id follows the content. products.json's
       web.build.content_addressed is the signal, which is why LUCID stopped being a special case here. */
    const contentAddressed = !!(products[name]?.web?.build?.content_addressed);
    const derive = () => execFileSync('python3', [join(root, 'tools/release/build-id.py'), name, '--from-tree', tree], { encoding: 'utf8' }).trim();
    const derived = contentAddressed ? derive() : idFromFile(name, idFile);
    row.id = derived;

    stampOrRecord();
    const first = readBack();
    stampOrRecord();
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
    /* The id was established and the properties were measured: from here a disagreement is a finding about the
       product. Everything that throws below or above this line is the instrument, not the product. */
    row.verdict = 'measured';
  } catch (e) {
    row.verdict = 'could-not-run';
    row.why = String(e.message || e).split('\n')[0];
  } finally {
    try { execFileSync('git', ['-C', (supplied || root), 'worktree', 'remove', '--force', work], { stdio: 'pipe' }); } catch (e) {}
    rmSync(work, { recursive: true, force: true });
  }
  rows.push(row);
}

/* THE TWO VERDICTS, kept apart everywhere in this check.
 *
 * A row can end in one of three ways, and two of them used to print as the same thing:
 *
 *   measured      the id was established, and then either agreed with the artefact or did not. A disagreement
 *                 is a finding about the product: FAIL, exit 1, the product's lane.
 *   could-not-run the id was never established - the stamp refused, the tool could not re-stamp, the derivation
 *                 could not run, the artefact carries no manifest. That is a fact about this run and not a claim
 *                 about the product: COULD-NOT-RUN, its own line with the reason, exit 3, the harness's lane.
 *   limitation    a carrier this product declares that the shared stamper does not write (products.json
 *                 web.build.carriers_not_written_by_the_stamper). The id is still measured by derivation; only
 *                 the stamp is not, and naming that once is honest where a red every run is noise.
 *
 * Measured 2026-12-17: a stamp that refused printed `FAIL  cortex  id v3573ce0 ... the stamp refused: FAIL
 * [stamp-build]: manifest-files.json carries build v82a32b5 and this tool cannot re-stamp`, and a reader of that
 * line concludes CORTEX is broken. What happened was that the instrument could not see. The summary below names
 * each group separately and the exit code routes them differently.
 */
function summarise(rows, products) {
  const lines = [];
  let failed = 0, typed = 0, away = 0, unmeasured = 0, refused = 0, limited = 0;
  const measuredNames = [], failedNames = [], refusedNames = [], unmeasuredNames = [], limitedNames = [];
  for (const r of rows) {
    const claims = !!(products[r.product]?.web?.build?.content_addressed);
    if (r.away) {
      away++;
      lines.push(`away  ${r.product.padEnd(10)} id ${''.padEnd(12)} not tested here: ${r.away}`);
      if (r.unmeasured) {
        unmeasured++;
        unmeasuredNames.push(`${r.product} (${r.unmeasured})`);
        lines.push(`      UNMEASURED: ${r.unmeasured}`);
      }
      continue;
    }
    if (r.unmeasured) {
      unmeasured++;
      unmeasuredNames.push(`${r.product} (${r.unmeasured})`);
      lines.push(`COULD-NOT-RUN  ${r.product.padEnd(10)} ${r.unmeasured}`);
      continue;
    }
    if (r.verdict === 'could-not-run') {
      refused++;
      refusedNames.push(`${r.product} (${r.why || 'the id was never established'})`);
      lines.push(`COULD-NOT-RUN  ${r.product.padEnd(10)} id ${String(r.id || '').padEnd(12)} the id was never established, so this is not a verdict about the product: ${r.why || 'the stamp did not run'}`);
      continue;
    }
    const ok = r.idempotent === 'yes' && r.moves === 'yes' && (r.untracked === undefined || r.untracked === 'yes');
    const idemLabel = r.stampNotMeasured ? 'derivation twice' : 'stamp twice';
    const row = `${r.product.padEnd(10)} id ${String(r.id).padEnd(12)} ${idemLabel}: ${r.idempotent}   id moves with content: ${r.moves}   untracked file leaves it: ${r.untracked === undefined ? 'not run' : r.untracked}${r.carrier ? '   ' + r.carrier : ''}${r.stampNotMeasured ? '   stamp: NOT MEASURED (' + r.stampNotMeasured + ')' : ''}${r.why ? '   ' + r.why : ''}`;
    if (ok) {
      measuredNames.push(r.product);
      if (r.stampNotMeasured) { limited++; limitedNames.push(`${r.product} (${r.stampNotMeasured})`); }
      lines.push(`ok    ${row}`);
      continue;
    }
    if (claims) {
      failed++;
      failedNames.push(`${r.product} (${r.why || 'the id does not follow the content'})`);
      lines.push(`FAIL  ${row}`);
    } else {
      typed++;
      lines.push(`typed ${row}`);
    }
  }
  if (typed) lines.push(`\n${typed} product(s) carry an id typed into their tree and are not yet content-addressed; see web.build.content_addressed in products.json`);
  if (away) lines.push(`\n${away} product(s) declare a web tree in another repository (products.json web.build.owner); this checkout cannot see them, so their id was not tested here`);
  const report = [
    `MEASURED (${measuredNames.length}): ${measuredNames.join(', ') || 'none'}`,
    failedNames.length ? `FAILED, measured and disagreed (${failedNames.length}): ${failedNames.join('; ')}` : 'FAILED, measured and disagreed: none',
    refusedNames.length ? `NOT MEASURED, the id was never established (${refusedNames.length}): ${refusedNames.join('; ')}` : 'NOT MEASURED, the id was never established: none',
    unmeasuredNames.length ? `NOT MEASURED, no tree in this checkout (${unmeasuredNames.length}): ${unmeasuredNames.join('; ')}` : 'NOT MEASURED, no tree in this checkout: none',
    limitedNames.length ? `LIMITATION, named and not failed (${limitedNames.length}): ${limitedNames.join('; ')}` : 'LIMITATION, named and not failed: none',
  ];
  lines.push('\n' + report.map((l) => 'REPORT: ' + l).join('\n'));
  return { lines, report, failed, refused, unmeasured, typed, limited, exitCode: failed ? 1 : (refused || unmeasured ? 3 : 0) };
}

/* Its own cases, planted, so the separation cannot quietly collapse back into one verdict. Each case asserts the
   exit code AND the shape of the output: a refusal must not print FAIL, and a disagreement must. */
function selfTest() {
  const fake = {
    p_claims: { web: { build: { content_addressed: true } } },
    p_typed: { web: { build: { content_addressed: false } } },
  };
  const cases = [
    ['a measured row that agrees is ok and exits 0',
      [{ product: 'p_claims', id: 'v1234567', idempotent: 'yes', moves: 'yes', untracked: 'yes', verdict: 'measured' }], 0,
      (o) => o.lines.some((l) => /^ok /.test(l)) && o.exitCode === 0],
    ['a measured row that disagrees is FAIL and exits 1',
      [{ product: 'p_claims', id: 'v1234567', idempotent: 'yes', moves: 'no', untracked: 'yes', verdict: 'measured', why: 'the id does not move with the content' }], 1,
      (o) => o.lines.some((l) => /^FAIL /.test(l)) && o.report.some((l) => /^FAILED, measured and disagreed \(1\)/.test(l))],
    ['a stamp that refused is COULD-NOT-RUN, never FAIL, and exits 3',
      [{ product: 'p_claims', id: 'v1234567', idempotent: 'not run', moves: 'not run', verdict: 'could-not-run',
        why: 'the stamp refused: FAIL [stamp-build]: manifest-files.json carries build v82a32b5 and this tool cannot re-stamp' }], 3,
      (o) => !o.lines.some((l) => /^FAIL /.test(l))
        && o.lines.some((l) => /^COULD-NOT-RUN /.test(l))
        && o.report.some((l) => /^NOT MEASURED, the id was never established \(1\)/.test(l))
        && o.report.some((l) => /^FAILED, measured and disagreed: none/.test(l))],
    ['a carrier the shared stamper does not write is named, not failed, and exits 0',
      [{ product: 'p_claims', id: 'v1234567', idempotent: 'yes', moves: 'yes', untracked: 'yes', verdict: 'measured',
        stampNotMeasured: 'public/manifest-files.json is not written by the shared stamper: written by build.mjs' }], 0,
      (o) => o.lines.some((l) => /^ok /.test(l) && /stamp: NOT MEASURED/.test(l))
        && o.report.some((l) => /^LIMITATION, named and not failed \(1\)/.test(l))],
    ['a tree this checkout cannot see exits 3 and is not a product failure',
      [{ product: 'p_claims', unmeasured: 'pass --tree p_claims=<checkout>', idempotent: 'not run', moves: 'not run' }], 3,
      (o) => o.lines.some((l) => /^COULD-NOT-RUN /.test(l)) && !o.lines.some((l) => /^FAIL /.test(l))],
    ['a product that does not claim a content id is typed, not failed, and exits 0',
      [{ product: 'p_typed', id: 'v1234567', idempotent: 'yes', moves: 'no', untracked: 'yes', verdict: 'measured' }], 0,
      (o) => o.lines.some((l) => /^typed /.test(l)) && o.report.some((l) => /^FAILED, measured and disagreed: none/.test(l))],
  ];
  let bad = 0;
  for (const [name, rows, wantExit, extra] of cases) {
    const out = summarise(rows, fake);
    const ok = out.exitCode === wantExit && extra(out);
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` (exit ${out.exitCode}, wanted ${wantExit})\n${out.lines.join('\n')}`}`);
    if (!ok) bad++;
  }
  console.log(`build-id-fleet self-test: ${bad === 0 ? 'PASS' : `${bad} FAILED`}`);
  process.exit(bad === 0 ? 0 : 1);
}

const out = summarise(rows, products);
for (const line of out.lines) console.log(line);
if (process.env.GITHUB_STEP_SUMMARY) {
  try {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '\n### Build id: which products were measured\n\n' + out.report.map((l) => '- ' + l).join('\n') + '\n');
  } catch (e) { /* a missing summary file is not a finding about a product */ }
}
/* 1 is a finding about a product; 3 is a run that could not measure one. Different numbers because they route
   differently: a red goes to the product's lane, a 3 goes to whoever owns the harness. A declared limitation is
   neither: it is named in the report and does not move the exit code, because a check that is red for a known
   reason every day is a check nobody reads. */
process.exit(out.exitCode);
