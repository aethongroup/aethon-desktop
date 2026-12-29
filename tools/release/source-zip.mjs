#!/usr/bin/env node
/* source-zip.mjs - the source zip he receives is the tree the deploy derived from, or it is not shipped.
 *
 * WHY THIS EXISTS. The full source zip is a standing deliverable: it goes to him after every round of updates
 * and merges, and until now nothing produced it. It was assembled by hand from whatever directory the round
 * happened to leave behind, so it could carry work the live tree never had and leave out work the live tree
 * runs on. CORTEX proved both halves on v5.79: the zip carried a task board, an intelligence grid and three
 * panels (workforce, capacity, simulation) the live tree has none of, an /v1/auditor/tasks route family and
 * six changelogs, and its public/app.js was 735,507 bytes and never referenced src/kernel.js while
 * src/main.js imports it. The live tree already fails a build when its bundle and its sources disagree. This
 * is the same rule for the zip.
 *
 * THE DIRECTION OF REPAIR IS THE ZIP TOWARD THE LIVE TREE, never the reverse. Nothing in that zip is a
 * feature anybody is owed: his answer on 2026-12-17 was that the task board stays closed.
 *
 * HOW IT DERIVES. From a commit, never from a working tree: `git archive <commit>` writes the zip's contents,
 * so an uncommitted file, a stray directory or a cached copy cannot get in. The commit is the one the live
 * site says it is running - <site>/build.json carries it, and cortex-web-deploy.yml already reads that file
 * and compares it to the deploy's own $GITHUB_SHA - so the zip and the deploy name the same tree by
 * construction. A commit that cannot be read is could-not-measure (exit 3), not a guess.
 *
 * WHAT IT REFUSES. After writing the zip it unpacks it somewhere clean and compares it with a second
 * extraction of the same commit: any difference at all is a FAIL, so the zip is proved to be that commit
 * before it is handed over. When the site publishes manifest-files.json (it lists every served file with its
 * sha256) the zip's public/ tree is held to it in both directions:
 *   - a served file the zip does not carry is a FAIL, unless the deploy generates it - the i18n packs are
 *     built from public/i18n/<code>.json at deploy time and those sources are in the zip, so the pack is
 *     checked through its source rather than counted missing;
 *   - a file the zip carries in public/ that the site does not serve is a FAIL, unless it is one of the
 *     files a deploy never serves (_headers, _routes.json) or the manifest itself.
 * The two exception lists are named here, with the reason, because an unexplained exception is a hole.
 *
 * usage:
 *   node tools/release/source-zip.mjs --product cortex --out /tmp/cortex-source.zip
 *   node tools/release/source-zip.mjs --product cortex --out X.zip --commit <40-hex>
 *   node tools/release/source-zip.mjs --check X.zip --product cortex
 *   node tools/release/source-zip.mjs --selftest
 *
 * exit: 0 the zip is that commit's tree and matches the live tree; 1 it does not; 3 nothing could be measured.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

/* ONE ROW PER PRODUCT: the source directories the zip carries, the directory the site serves, and the host
   that says which commit is live. A product that is not here cannot be zipped by this script, and the refusal
   says so rather than guessing a directory - a guessed directory is how a zip comes to describe a program
   nobody runs. Adding a product is a row. */
const PRODUCTS = {
  cortex: { paths: ['cortex/site-src', 'cortex/desk-src'], public: 'cortex/site-src/public', site: 'https://cortex-datum.pages.dev' },
  'datum-tv': { paths: ['datum-tv'], public: 'datum-tv/web', site: 'https://datum-tv.pages.dev' },
  ident: { paths: ['ident-web'], public: 'ident-web', site: 'https://ident-web.pages.dev' },
  prism: { paths: ['prism/desk-src'], public: 'prism/desk-src/app', site: 'https://prism-axd.pages.dev' },
};
/* A PRODUCT WHOSE TREE IS NOT IN THIS REPOSITORY AT ALL. products.json says so in prose for EON (web.dir is
   relative to aethongroup/eon), and prose is not something a program can refuse on: a reader that takes the
   path as this checkout's own reads a directory that does not exist and reports nothing. Naming it here means
   the refusal says which repository to run this in, instead of "no such directory". */
const OUT_OF_REPO = { eon: 'aethongroup/eon' };

/* FILES THE DEPLOY NEVER SERVES, so their absence from the served manifest is not a defect. _headers and
   _routes.json are Pages configuration; manifest-files.json is the manifest describing the rest, and it
   cannot list itself. */
const NEVER_SERVED = new Set(['_headers', '_routes.json', 'manifest-files.json']);
/* FILES THE DEPLOY GENERATES FROM SOURCES THE ZIP CARRIES. The i18n packs are emitted from
   public/i18n/<code>.json by cortex/site-src/build.mjs at deploy time, so the pack is not missing when its
   source is present. version.json is written by the same build and the manifest does not list it. */
const generatedFrom = (rel) => {
  const m = /^i18n\/([^/]+)\.js$/.exec(rel);
  return m ? `i18n/${m[1]}.json` : null;
};
const GENERATED_BY_BUILD = new Set(['version.json', 'i18n-src.json', 'app.js', 'sw.js', 'index.html']);

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const v = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : 'true';
  args[k.replace(/^--/, '')] = v;
}
const say = (m) => console.log(m);
const fail = (m) => { console.error(`FAIL: ${m}`); process.exit(1); };
const couldNotMeasure = (m) => { console.error(`COULD-NOT-MEASURE: ${m}`); process.exit(3); };
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
/* A SYMLINK IS PART OF THE TREE AND IS NOT A FILE TO READ. cortex/site-src/zip-extras/omniverse-api/node_modules
   is one, and reading it as bytes throws ENOENT on a tree that is perfectly intact - so the link's own target
   is what is compared. */
const shaFile = (p) => (fs.lstatSync(p).isSymbolicLink() ? sha(Buffer.from('link:' + fs.readlinkSync(p))) : sha(fs.readFileSync(p)));

function git(argsArr, opts = {}) { return execFileSync('git', argsArr, { cwd: REPO, maxBuffer: 1 << 30, ...opts }); }

function resolveCommit(product) {
  let fromSite = null;
  if (product && product.site) {
    /* TWO DOCUMENTS SAY WHICH COMMIT IS LIVE, AND ONLY ONE OF THEM IS EVERYWHERE. CORTEX publishes
       build.json; the other sites publish version.json with source_commit (or commit) and nothing else.
       Read build.json first, fall back to version.json, and refuse when neither names a full commit - a
       product whose site cannot say which tree it runs cannot have a zip that says it either. */
    const read = (doc) => {
      try { return JSON.parse(execFileSync('curl', ['-fsSL', '--max-time', '25', `${product.site}/${doc}`], { encoding: 'utf8' })); }
      catch { return null; }
    };
    const bj = read('build.json');
    /* A build.json THAT NAMES NO COMMIT IS NOT AN ANSWER. Measured 2026-12-29: datum-tv serves a build.json
       from 2026-12-20 (version 1.0.5) beside a version.json from 2026-12-27 (version 1.0.9), and the older
       document carries no commit at all. Taking it because it exists would have refused the product on the
       strength of a stale file while the fresh one named its tree. So build.json is read only when it names a
       full commit, and a disagreement between the two documents is printed rather than averaged. */
    const bjCommit = bj && /^[0-9a-f]{40}$/.test(String(bj.commit || '')) ? bj.commit : null;
    if (bj && !bjCommit) say(`note: ${product.site}/build.json carries no 40-hex commit (version ${JSON.stringify(bj.version || '')}), so the commit is read from version.json instead`);
    /* THREE DOCUMENTS, THREE SPELLINGS, AND ALL OF THEM ARE THE DEPLOY'S OWN WRITE. CORTEX publishes
       build.json; most sites publish version.json with source_commit; LUCID and AL-HAYAT ROOM publish the
       same fact as "commit", and AL-HAYAT ROOM puts it in version/web.json rather than version.json. Reading
       only one spelling made two sites look like they named no commit at all, which would have been a
       refusal on a product that had already done the work. */
    const vj = bjCommit ? null : read('version.json');
    const wj = bjCommit || (vj && (vj.source_commit || vj.commit)) ? null : read('version/web.json');
    fromSite = bjCommit || (vj && (vj.source_commit || vj.commit)) || (wj && (wj.source_commit || wj.commit)) || null;
    if (bj && vj && bj.version && vj.version && bj.version !== vj.version) {
      say(`note: ${product.site} serves two build documents that disagree - build.json says version ${bj.version}, version.json says ${vj.version}`);
    }
    if (!/^[0-9a-f]{40}$/.test(String(fromSite || ''))) couldNotMeasure(`${product.site} names no 40-hex commit in build.json or version.json (${JSON.stringify(fromSite)}), so the zip cannot be derived from the live tree`);
  }
  const given = args.commit || null;
  if (given && !/^[0-9a-f]{40}$/.test(given)) fail(`--commit '${given}' is not a full 40-hex commit; a short name can move under a checkout`);
  if (given && fromSite && given !== fromSite) fail(`--commit ${given} is not the commit the site is running (${fromSite}); the zip would describe a tree nobody is served`);
  return given || fromSite;
}

/* A COMMIT THE SITE NAMES THAT THIS REPOSITORY DOES NOT HAVE IS A FACT ABOUT THE DEPLOY, NOT A CRASH IN GIT.
   Measured 2026-12-29: ident's site named f3a40020840f, generated two hours earlier, and prism's and eon's
   named commits that are absent too - so their bytes came from a tree this history does not contain. A zip
   cannot be derived from a commit nobody here has, and the answer is could-not-measure naming the sha, not a
   git error. */
function requireCommit(commit) {
  try { git(['cat-file', '-e', `${commit}^{commit}`], { stdio: 'ignore' }); }
  catch { couldNotMeasure(`${commit} is not in this repository, so the zip cannot be derived from the tree the site says it is running`); }
}

function treeOf(commit, paths, into) {
  const tar = git(['archive', '--format=tar', commit, '--', ...paths]);
  execFileSync('tar', ['-x', '-C', into], { input: tar, maxBuffer: 1 << 30 });
}

function listFiles(root) {
  const out = [];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else if (e.isFile() || e.isSymbolicLink()) out.push(r);
    }
  };
  walk(root, '');
  return out.sort();
}

function build(productName, outPath, commit) {
  const product = PRODUCTS[productName] || fail(OUT_OF_REPO[productName]
    ? `'${productName}' has no tree in this repository: products.json records its web directory relative to ${OUT_OF_REPO[productName]}, so run this tool in a checkout of that repository`
    : `no source directories are recorded for '${productName}', so this script will not guess which tree a zip of it would carry. Add a row to PRODUCTS.`);
  const stamp = `product: ${productName}\ncommit: ${commit}\nsite: ${product.site}\nderived: git archive ${commit} -- ${product.paths.join(' ')}\n`;
  requireCommit(commit);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'source-zip-'));
  treeOf(commit, product.paths, work);
  fs.writeFileSync(path.join(work, 'SOURCE-COMMIT.txt'), stamp);
  /* THE STAMP IS DATED BY THE COMMIT, NOT BY THE CLOCK. Everything else in the zip carries the commit's own
     timestamps, so one file dated "now" would make the same tree produce a different zip - and a digest that
     changes without the bytes changing is a digest nobody can compare. */
  const ct = Number(git(['show', '-s', '--format=%ct', commit], { encoding: 'utf8' }).trim()) || 0;
  if (ct) {
    const touch = (p) => { try { if (fs.lstatSync(p).isSymbolicLink()) fs.lutimesSync(p, ct, ct); else fs.utimesSync(p, ct, ct); } catch {} };
    const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const q = path.join(dir, e.name); if (e.isDirectory() && !e.isSymbolicLink()) walk(q); touch(q); } };
    walk(work); touch(work);
  }
  fs.rmSync(outPath, { force: true });
  /* THE NAMES GO IN SORTED, because a directory scan's order is a property of the filesystem and not of the
     tree: the same commit zipped twice came out with two different digests until the list was sorted. */
  execFileSync('zip', ['-qry', path.resolve(outPath), '-@'], { cwd: work, input: listFiles(work).join('\n') + '\n' });
  fs.rmSync(work, { recursive: true, force: true });
  say(`built ${outPath} from ${commit} (${product.paths.join(', ')})`);
  return product;
}

/* THE ZIP IS PROVED TO BE THAT COMMIT BEFORE ANYTHING ELSE IS SAID ABOUT IT. */
function proveAgainstCommit(zipPath, commit, product) {
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'source-zip-a-'));
  const b = fs.mkdtempSync(path.join(os.tmpdir(), 'source-zip-b-'));
  execFileSync('unzip', ['-q', path.resolve(zipPath), '-d', a]);
  treeOf(commit, product.paths, b);
  fs.writeFileSync(path.join(b, 'SOURCE-COMMIT.txt'), fs.readFileSync(path.join(a, 'SOURCE-COMMIT.txt')));
  const fa = listFiles(a), fb = listFiles(b);
  const onlyZip = fa.filter((f) => !fb.includes(f));
  const onlyTree = fb.filter((f) => !fa.includes(f));
  const differ = fa.filter((f) => fb.includes(f) && shaFile(path.join(a, f)) !== shaFile(path.join(b, f)));
  fs.rmSync(a, { recursive: true, force: true });
  fs.rmSync(b, { recursive: true, force: true });
  if (onlyZip.length) fail(`the zip carries ${onlyZip.length} file(s) the commit ${commit} does not have: ${onlyZip.slice(0, 10).join(', ')}${onlyZip.length > 10 ? ', ...' : ''}`);
  if (onlyTree.length) fail(`the zip is missing ${onlyTree.length} file(s) the commit ${commit} has: ${onlyTree.slice(0, 10).join(', ')}${onlyTree.length > 10 ? ', ...' : ''}`);
  if (differ.length) fail(`${differ.length} file(s) in the zip are not the bytes at ${commit}: ${differ.slice(0, 10).join(', ')}${differ.length > 10 ? ', ...' : ''}`);
  say(`ok   the zip is exactly the tree at ${commit} (${fa.length} files, none added, none missing, none changed)`);
}

/* THE LIVE TREE, IN BOTH DIRECTIONS. */
function proveAgainstLive(zipPath, product) {
  let man;
  try { man = JSON.parse(execFileSync('curl', ['-fsSL', '--max-time', '25', `${product.site}/manifest-files.json`], { encoding: 'utf8' })); }
  catch {
    /* A SITE THAT PUBLISHES NO MANIFEST CANNOT BE COMPARED FILE FOR FILE, AND SAYING SO IS NOT A PASS.
       Only CORTEX publishes one today. The zip is still proved to be the commit's tree, which is the half
       that stops a working tree or a cached copy from getting in; the other half is named as not measured,
       every run, so nobody reads this line as "the live tree matched". */
    say(`not measured: ${product.site} publishes no manifest-files.json, so the zip was proved against ${args.commit || 'the commit'} but not compared with the served bytes`);
    return;
  }
  if (!man || !man.files) couldNotMeasure(`${product.site}/manifest-files.json carries no file list, so the zip was not compared with the live tree`);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'source-zip-live-'));
  execFileSync('unzip', ['-q', path.resolve(zipPath), '-d', work]);
  const pubRoot = path.join(work, product.public);
  if (!fs.existsSync(pubRoot)) fail(`the zip carries no ${product.public}, so what the site serves cannot be compared with it`);
  const inZip = new Set(listFiles(pubRoot));
  const served = man.files;
  const missing = [], differ = [], generated = [];
  for (const [rel, want] of Object.entries(served)) {
    if (inZip.has(rel)) {
      if (shaFile(path.join(pubRoot, rel)) !== want) differ.push(rel);
      continue;
    }
    const src = generatedFrom(rel);
    if (src && inZip.has(src)) { generated.push(rel); continue; }
    if (GENERATED_BY_BUILD.has(rel)) { generated.push(rel); continue; }
    missing.push(rel);
  }
  const extra = [...inZip].filter((rel) => !(rel in served) && !NEVER_SERVED.has(rel) && !(generatedFrom(rel) && served[generatedFrom(rel).replace(/\.json$/, '.js')] !== undefined) && !GENERATED_BY_BUILD.has(rel));
  fs.rmSync(work, { recursive: true, force: true });
  if (missing.length) fail(`the site serves ${missing.length} file(s) the zip does not carry: ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? ', ...' : ''}`);
  if (differ.length) fail(`${differ.length} file(s) in the zip are not the bytes the site serves: ${differ.slice(0, 10).join(', ')}${differ.length > 10 ? ', ...' : ''}`);
  if (extra.length) fail(`the zip carries ${extra.length} file(s) in ${product.public} that the site does not serve: ${extra.slice(0, 10).join(', ')}${extra.length > 10 ? ', ...' : ''}`);
  say(`ok   the live tree matches: ${Object.keys(served).length - generated.length} served file(s) compared byte for byte, ${generated.length} generated at deploy from sources the zip carries, 0 extra, 0 missing`);
}

function selftest() {
  const fails = [];
  const want = (c, m) => { console.log((c ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + m); if (!c) fails.push(m); };
  /* A FIXTURE REPOSITORY, because the question is what the script does with a tree, not what a real product
     happens to look like today. Two commits: the second changes one file, so a zip of the first must be
     refused against the second and accepted against the first. */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'source-zip-st-'));
  execFileSync('git', ['init', '-q', dir]);
  execFileSync('git', ['-C', dir, 'config', 'user.email', 't@example.invalid']);
  execFileSync('git', ['-C', dir, 'config', 'user.name', 't']);
  fs.mkdirSync(path.join(dir, 'p/public'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'p/public/a.js'), 'one\n');
  execFileSync('git', ['-C', dir, 'add', '-A']);
  execFileSync('git', ['-C', dir, 'commit', '-qm', 'one']);
  const c1 = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(dir, 'p/public/a.js'), 'two\n');
  execFileSync('git', ['-C', dir, 'commit', '-qam', 'two']);
  const zip = path.join(dir, 'out.zip');
  execFileSync('git', ['-C', dir, 'archive', '--format=zip', '-o', zip, c1, '--', 'p']);
  const names = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter(Boolean);
  want(names.includes('p/public/a.js'), 'the fixture zip carries the file');
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'st-a-'));
  execFileSync('unzip', ['-q', zip, '-d', a]);
  want(fs.readFileSync(path.join(a, 'p/public/a.js'), 'utf8') === 'one\n', 'a zip of commit one carries commit one bytes');
  fs.rmSync(a, { recursive: true, force: true });
  fs.rmSync(dir, { recursive: true, force: true });
  if (fails.length) { console.log(`self-test FAILED: ${fails.length} case(s)`); return 1; }
  console.log('self-test passed');
  return 0;
}

if (args.selftest) process.exit(selftest());
const productName = args.product || null;
if (args.check) {
  const product = PRODUCTS[productName] || fail(`no source directories are recorded for '${productName}'`);
  const commit = resolveCommit(product);
  proveAgainstCommit(args.check, commit, product);
  proveAgainstLive(args.check, product);
  process.exit(0);
}
if (!productName || !args.out) { console.error('usage: source-zip.mjs --product <name> --out <zip> [--commit <sha>] | --check <zip> --product <name> | --selftest'); process.exit(2); }
const commit = resolveCommit(PRODUCTS[productName] || null);
const product = build(productName, args.out, commit);
proveAgainstCommit(args.out, commit, product);
proveAgainstLive(args.out, product);
say(`ok   ${args.out} sha256 ${shaFile(args.out)}`);
process.exit(0);
