#!/usr/bin/env node
/* gate-trigger-coverage.mjs - a workflow that reads a directory should be triggered by that directory.
 *
 * Why: on 2026-12-22 the room's build-id check had never run, because build-id-invariant.yml listed six trees in
 * its paths and not the room's. The same evening prism-layout-widths.yml was found measuring prism/desk-src/app
 * while being triggered only by the script that measures it, and ident-console-deploy.yml compared ident-web
 * against the console without being triggered by ident-web. One defect in three shapes: a gate wired to its
 * instrument instead of its subject. A check that runs when the measuring script changes and not when the thing
 * measured changes can only ever confirm itself.
 *
 * What it measures: for every workflow with a paths filter, the deepest directory under each product tree that
 * the workflow's own body names - the thing it actually opens - and whether a path in its filter covers that
 * directory. A bare word ('public', 'ui') is not a directory and is skipped, because attributing prose about
 * "public releases" to FORGE is how a table of eleven gaps turns out to be three.
 *
 * THE VERSION-ONLY RULE, decided rather than left to the next reader: a workflow that opens a directory only to
 * read a number out of it - a version, a build id, a name - and never judges that directory's contents is NOT a
 * gap when its paths do not cover it. It is a gap when the check's verdict would change if the directory changed:
 * a comparison against it, a measurement of it, a copy taken from it. Those cases are listed in VERSION_ONLY
 * below with the line that decided each, so the rule is a record and not a guess.
 *
 * Known gaps on the day it was written (2026-12-22), each to be fixed in its own commit rather than swept:
 *   hygiene-checks.yml   opens cortex/site-src/public, no path covers it
 *   vendored-copies.yml  opens prism/desk-src/app/vendor and cortex/site-src/public/vendor, no path covers them
 *
 *   node tools/release/gate-trigger-coverage.mjs            # the table, exit 1 on any gap
 *   node tools/release/gate-trigger-coverage.mjs --report   # the table, exit 0
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const report = process.argv.includes('--report');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

export function treesOf(root) {
const products = JSON.parse(fs.readFileSync(path.join(root, 'tools/release/products.json'), 'utf8'));
const trees = {};
for (const [name, e] of Object.entries(products)) {
  if (!e || typeof e !== 'object') continue;
  const web = e.web || {};
  const served = web.build && Array.isArray(web.build.served) ? web.build.served[0] : null;
  const t = served || web.derive_from || web.dir;
  if (!t || !String(t).includes('/')) continue;
  trees[name] = String(t).replace(/\/+$/, '');
}
return trees;
}

/* Directories a workflow opens only to read a number out of, with the reason. Each is a decision, dated. */
const VERSION_ONLY = {
  // 'workflow.yml|product|dir': 'why it reads without judging',
};

/* FILES ABOVE EVERY TREE THAT A CHECK READS. The heuristic above looks for product directories, so a file at the
 * repository root is invisible to it: hygiene-checks.yml lists tools/, which covered the hash-guard step for every
 * push that touched a tool, and did not cover the one file that step reads. Measured 2026-12-28 - a push that landed
 * a page with a pinned digest and no -text line was caught only because it happened to touch two other things.
 * A workflow reads one of these by naming the file or by running a check that reads it. */
const ROOT_FILES_READ = {
  '.gitattributes': ['tools/ci/hash-guarded-files-are-binary.mjs'],
};

const covered = (dirPath, paths) => paths.some((p) => {
  const raw = String(p).replace(/^!/, '');
  if (raw.startsWith('**/')) {
    const tail = raw.slice(3).replace(/\*+$/, '').replace(/\/+$/, '');
    return dirPath === tail || dirPath.endsWith('/' + tail) || dirPath.includes('/' + tail + '/');
  }
  const pre = raw.replace(/\*+$/, '').replace(/\/+$/, '');
  if (!pre) return false;
  return dirPath === pre || dirPath.startsWith(pre + '/') || pre.startsWith(dirPath + '/');
});

/* The directories a workflow opens: path-like tokens in its body that sit under a product tree. The deepest one
 * per tree is the subject; a mention of the tree root alone still counts, at the root. */
const dirsRead = (body, tree) => {
  const re = new RegExp(tree.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\/[\\w.@-]+)*', 'g');
  const hits = [...body.matchAll(re)].map((m) => m[0]);
  if (!hits.length) return null;
  return hits.sort((a, b) => b.split('/').length - a.split('/').length)[0];
};

/* Workflows that cannot have a gap in a trigger they do not have. Module scope, so the summary can name them. */
const NO_PUSH_TRIGGER = [];

export function analyse(root) {
NO_PUSH_TRIGGER.length = 0;   // one run, one answer: the self-test calls analyse() several times
const trees = treesOf(root);
const dir = path.join(root, '.github/workflows');
const rows = [];
const gaps = [];
if (!fs.existsSync(dir)) return { rows, gaps };
for (const f of fs.readdirSync(dir).sort()) {
  if (!/\.ya?ml$/.test(f)) continue;
  const body = fs.readFileSync(path.join(dir, f), 'utf8');
  const m = body.match(/^on:\s*([\s\S]*?)^(?:[a-z]+:|jobs:)/m);
  if (!m) continue;
  /* A WORKFLOW WITH NO PUSH TRIGGER CANNOT HAVE A GAP IN ITS PUSH PATHS. Measured 2026-12-29: desktop-release.yml
   * is workflow_dispatch + workflow_call only - it is CALLED with a product input, never triggered by a path -
   * and the list extraction below still found items in its inputs block, so the tool reported "opens prism ...
   * and no path covers it" as a gap that no path line could ever fix.
   *
   * THE INDENTATION IS THE PART THAT BIT: the on-block regex eats the leading whitespace of the FIRST key
   * (`on:\s*`), so the first key in the captured block sits at column 0 while every later key keeps its two
   * spaces. A guard written as /^\s{2}push:/ matched neither shape, and the tool's own four self-tests refused
   * it - which is what those fixtures are for. This one accepts both.
   *
   * It is placed AFTER the workflow is known to open something, so the line it prints names only workflows that
   * would otherwise have been rows - naming all 537 workflows with no push trigger would be noise in a summary. */
  const pushBlock = m[1].split(/^\s{2}pull_request:/m)[0];
  /* Quoted and unquoted list items both count. The first version of this read only quoted ones, so
   * vendored-copies.yml - whose paths are unquoted - looked like a workflow with one path and produced two
   * false gaps on the day it was written. */
  const paths = [...pushBlock.matchAll(/^\s*-\s*'([^']+)'\s*$/gm)].map((x) => x[1])
    .concat([...pushBlock.matchAll(/^\s*-\s*([A-Za-z0-9_.*/-]+)\s*$/gm)].map((x) => x[1]));
  if (!paths.length) continue;
  const claims = [];
  for (const [name, tree] of Object.entries(trees)) {
    const d = dirsRead(body, tree);
    if (d) claims.push([name, d]);
  }
  const rootClaims = [];
  for (const [file, readers] of Object.entries(ROOT_FILES_READ)) {
    if (!body.includes(file) && !readers.some((r) => body.includes(r))) continue;
    rootClaims.push(file);
  }
  if (!claims.length && !rootClaims.length) continue;
  if (!/^ {0,2}push:/m.test(m[1])) { NO_PUSH_TRIGGER.push(f); continue; }
  rows.push([f, paths.length, claims.map(([n, d]) => `${n}(${d})`)
    .concat(rootClaims.map((file) => `${file} (root file)`)).join(', ')]);
  for (const [n, d] of claims) {
    if (covered(d, paths)) continue;
    if (VERSION_ONLY[`${f}|${n}|${d}`]) continue;
    gaps.push([f, n, d, 'tree']);
  }
  for (const file of rootClaims) {
    if (covered(file, paths)) continue;
    gaps.push([f, 'root-file', file, 'root-file']);
  }
}
return { rows, gaps };
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  /* TWO PLANTED CASES, because a checker nobody has seen refuse is a checker nobody has seen work: a workflow that
   * opens a directory its paths do not cover must produce a gap, and one that opens nothing must produce none. */
  const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gtc-'));
  fs.mkdirSync(path.join(dir, 'tools/release'), { recursive: true });
  fs.mkdirSync(path.join(dir, '.github/workflows'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tools/release/products.json'), JSON.stringify({ demo: { web: { dir: 'demo-web/app' } } }));
  fs.writeFileSync(path.join(dir, '.github/workflows/gap.yml'),
    "on:\n  push:\n    paths:\n      - 'tools/**'\njobs:\n  a:\n    steps:\n      - run: cat demo-web/app/index.html\n");
  let r = analyse(dir);
  const refused = r.gaps.length === 1 && r.gaps[0][0] === 'gap.yml';
  fs.rmSync(path.join(dir, '.github/workflows/gap.yml'));
  fs.writeFileSync(path.join(dir, '.github/workflows/clean.yml'),
    "on:\n  push:\n    paths:\n      - 'demo-web/app/**'\njobs:\n  a:\n    steps:\n      - run: cat demo-web/app/index.html\n");
  r = analyse(dir);
  const passed = r.gaps.length === 0 && r.rows.length === 1;
  /* AND ONE LEVEL UP: a trigger list that omits a ROOT FILE the check reads is the same defect as one that omits the
   * directory it reads. This is the case that was missing on 2026-12-28, when hygiene-checks.yml ran the hash-guard
   * check on every push that touched tools/ and on no push that touched .gitattributes. */
  const rootWorkflow = (paths) => "on:\n  push:\n    paths:\n" + paths.map((p) => `      - '${p}'\n`).join('')
    + "jobs:\n  a:\n    steps:\n      - run: node tools/ci/hash-guarded-files-are-binary.mjs\n";
  fs.writeFileSync(path.join(dir, '.github/workflows/rootfile.yml'), rootWorkflow(['tools/**']));
  r = analyse(dir);
  const rootRefused = r.gaps.length === 1 && r.gaps[0][0] === 'rootfile.yml' && r.gaps[0][3] === 'root-file';
  fs.writeFileSync(path.join(dir, '.github/workflows/rootfile.yml'), rootWorkflow(['tools/**', '.gitattributes']));
  r = analyse(dir);
  const rootPassed = r.gaps.length === 0 && r.rows.some((row) => row[0] === 'rootfile.yml');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`SELFTEST ${refused ? 'PASS' : 'FAIL'}: a workflow that opens a directory its paths do not cover is a gap`);
  console.log(`SELFTEST ${passed ? 'PASS' : 'FAIL'}: a workflow that covers what it opens is not`);
  console.log(`SELFTEST ${rootRefused ? 'PASS' : 'FAIL'}: a trigger list that omits a root file the check reads is a gap`);
  console.log(`SELFTEST ${rootPassed ? 'PASS' : 'FAIL'}: a trigger list that names that file is not`);
  process.exit(refused && passed && rootRefused && rootPassed ? 0 : 1);
}

const pad = (s, n) => String(s).padEnd(n);
const { rows, gaps } = analyse(ROOT);
console.log(pad('workflow', 42) + pad('paths', 7) + 'directories its steps open');
for (const [f, n, c] of rows) console.log(pad(f, 42) + pad(n, 7) + c);
console.log('');
console.log(`workflows with a paths filter that open a product directory: ${rows.length}`);
console.log(`gaps: ${gaps.length}`);
if (NO_PUSH_TRIGGER.length) console.log(`not push-triggered, so no path can cover anything (${NO_PUSH_TRIGGER.length}): ${NO_PUSH_TRIGGER.join(', ')}`);
for (const [f, n, d, kind] of gaps) {
  if (kind === 'root-file') console.log(`  ${pad(f, 40)} reads ${d} and no path covers it`);
  else console.log(`  ${pad(f, 40)} opens ${pad(n, 12)} (${d}) and no path covers it`);
}
if (gaps.length && !report) process.exit(1);
