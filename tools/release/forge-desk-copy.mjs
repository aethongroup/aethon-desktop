#!/usr/bin/env node
/* The FORGE desktop shell keeps its own copy of the site at forge-desk-src/app, and nothing kept it in step.
 *
 * Measured 2026-12-23: that copy carried `const C="forge-v57"` in its service worker while the live site served
 * forge-v5f7fd95, its index.html was 378,989 bytes against the site's 615,380, and it carried neither looks.css
 * nor look-picker.js. The desktop app loads it - forge-desk-src/main.js does
 * `win.view.webContents.loadURL('app://forge/index.html')` with ROOT = __dirname/app - so the shipped desktop
 * page was thirteen days of work behind and the update card, the look layer and everything after them were not
 * in it. This is the same defect tools/release/payload-freshness.sh describes in its own header ("FORGE's
 * forge-desk-src/app said forge-v57 in its sw.js while the site served v161"), and it sat because that checker
 * cannot see forge at all: products.json names forge's web tree as aethongroup/forge's public directory with no
 * local dir, so it answers COULD-NOT-RUN and nothing else looked.
 *
 * CORTEX has had the equivalent since 2026-12-15 (tools/release/desk-copy.mjs). This is the same shape for the
 * one product whose site lives in another repository: generated-to-vendored, a stamp recording the site build
 * the copy came from and the id the copy itself carries, and a check that refuses when the two disagree.
 *
 *   node tools/release/forge-desk-copy.mjs --site <checkout of aethongroup/forge>            check
 *   node tools/release/forge-desk-copy.mjs --site <checkout> --sync                          copy, stamp, restamp
 *   node tools/release/forge-desk-copy.mjs --self-test
 *
 * --site may be the repository root or its public directory; both are accepted, and anything else is refused by
 * name rather than turned into a COULD-NOT-RUN that reads like a pass.
 *
 * Exit: 0 in step, 1 out of step (named file by file), 3 could not look.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TOOLS = dirname(fileURLToPath(import.meta.url));
const ROOT = join(TOOLS, '..', '..');
const DESK = join(ROOT, 'forge-desk-src/app');
const PACKAGE = join(ROOT, 'forge-desk-src/package.json');
const STAMP = join(ROOT, 'forge-desk-src/PAYLOAD-STAMP.json');

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : ''; };
const MODE = argv.includes('--sync') ? 'sync' : 'check';

/* Site-only metadata stays at the deploy: it describes the deployment, not the page, and the desktop writes its
   own from its own bytes. Same list as cortex's, for the same reasons. */
const SITE_ONLY = new Set(['version.json', 'build.json', '_routes.json', 'manifest-files.json']);
/* The site serves its i18n packs from its own tree; the desktop app is given them by the packaging jobs, which
   copy the packs release into work/app/i18n. So the desk copy carries none of them, in either format. This
   rule used to exclude only the .js wire format, which left the .json packs to be copied on every sync - that
   is how forge-desk-src/app/i18n kept coming back after it was deleted on 9 Dec, 96 packs at 160 keys that
   nothing shipped. The whole directory is site-only now, and no-stray-packs keeps it that way. */
const SITE_ONLY_PREFIX = /^i18n\//;

/* The two carriers of the id in a tree, and the two places a tree can be read for it. */
const CARRIERS = new Map([
  ['sw.js', /(const C=")(forge-v[0-9a-z]+)(")/],
  ['index.html', /(<meta name="build" content=")(forge-v[0-9a-z]+)(")/],
]);

/* Two trees of the same page carry different ids on purpose, so the carrier line is blanked before the bytes
   are compared. The blanking is not a comparison by itself - two different ids blank to the same text - which is
   why the check derives the id as well. */
const blank = (text, f) => text.replace(CARRIERS.get(f), '$1BUILD$3');
/* The tree's carriers say forge-<id> and the derivation prints <id>. One comparison, one shape. */
const bare = (id) => String(id || '').replace(/^forge-/, '');

function walk(dir, base = dir, out = []) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(relative(base, p).split(sep).join('/'));
  }
  return out;
}

function siteDir() {
  const given = opt('site');
  if (!given) return '';
  if (existsSync(join(given, 'public/index.html'))) return join(given, 'public');
  if (existsSync(join(given, 'index.html'))) return given;
  return '';
}

function derive(dir) {
  return execFileSync('python3', [join(TOOLS, 'build-id.py'), 'forge', '--from-tree', dir], { encoding: 'utf8' }).trim();
}

/* ---------- self-test: the two decisions that keep this honest, offline ---------- */
if (argv.includes('--self-test')) {
  const bad = [];
  const ok = (c, m) => { if (!c) bad.push(m); };
  ok(blank('const C="forge-v1a2b3c4";', 'sw.js') === 'const C="BUILD";', 'a carrier line blanks to one value, so two trees can be compared without their ids counting as a difference');
  ok(blank('const C="forge-v1a2b3c4";', 'sw.js') === blank('const C="forge-v9z9z9z9";', 'sw.js'), 'two different ids blank to the same text, which is why the check derives the id as well as comparing bytes');
  ok(SITE_ONLY.has('version.json') && !SITE_ONLY.has('index.html'), 'the site-only list keeps the deployment documents and not the page');
  ok(SITE_ONLY_PREFIX.test('i18n/ar.json') && SITE_ONLY_PREFIX.test('i18n/ar.js') && !SITE_ONLY_PREFIX.test('i18n-notes.md'), 'both pack formats are site-only, and a file whose name merely starts with i18n is not');
  ok(/^forge-v[0-9a-z]+$/.test('forge-v5f7fd95'), 'the id shape this tool expects is the one the site publishes');
  if (bad.length) { bad.forEach((b) => console.error('self-test FAILED: ' + b)); process.exit(1); }
  console.log('self-test passed: the carrier blanks to one value, the site-only list and the serving-format rule name what they should, and the id shape is the site\'s');
  process.exit(0);
}

const SITE = siteDir();
if (!SITE) {
  console.error('COULD-NOT-RUN: --site must name a checkout of aethongroup/forge, either the repository root or its public directory. Got: ' + JSON.stringify(opt('site') || ''));
  process.exit(3);
}
if (!existsSync(DESK)) { console.error(`COULD-NOT-RUN: no desk copy at ${DESK}`); process.exit(3); }

let siteVersion = {};
try { siteVersion = JSON.parse(readFileSync(join(SITE, 'version.json'), 'utf8')); } catch { /* named below */ }
let siteBuild = siteVersion.build || '';
if (!siteBuild) {
  const m = readFileSync(join(SITE, 'index.html'), 'utf8').match(/<meta name="build" content="([^"]+)">/);
  if (m) siteBuild = m[1];
}
if (!/^forge-v[0-9a-z]+$/.test(siteBuild)) {
  console.error(`COULD-NOT-RUN: neither ${join(SITE, 'version.json')} nor the page's build meta names a forge build id, so there is nothing to compare the copy against`);
  process.exit(3);
}

const files = walk(SITE).filter((f) => !SITE_ONLY.has(f) && !SITE_ONLY_PREFIX.test(f));
const missing = [], differ = [], same = [];
for (const f of files) {
  const d = join(DESK, f);
  const source = readFileSync(join(SITE, f));
  if (!existsSync(d)) { missing.push(f); continue; }
  const desk = readFileSync(d);
  if (source.equals(desk)) { same.push(f); continue; }
  /* A carrier is expected to differ: the desk tree carries the id its own bytes derive, the site carries its
     own. Everything else has to be the same bytes. */
  if (CARRIERS.has(f) && blank(desk.toString(), f) === blank(source.toString(), f)) { same.push(f); continue; }
  differ.push(f);
}

/* A file the desk tree carries and the site does not is a desktop-only file and is preserved by the sync: it is
   never written, and it is named here so a reader can see what the copy keeps that the site does not have. */
const deskOnly = walk(DESK).filter((f) => !files.includes(f) && !SITE_ONLY.has(f) && !SITE_ONLY_PREFIX.test(f));

if (MODE === 'sync') {
  for (const f of [...missing, ...differ]) {
    const to = join(DESK, f);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, readFileSync(join(SITE, f)));
  }
  /* The number moves with the tree: the desktop package.json is what the cut publishes, and a copy whose page
     says one version while the package says another is the state this tool exists to end. */
  const pkg = JSON.parse(readFileSync(PACKAGE, 'utf8'));
  const siteVersionNumber = siteVersion.version || '';
  if (siteVersionNumber && pkg.version !== siteVersionNumber) {
    pkg.version = siteVersionNumber;
    writeFileSync(PACKAGE, JSON.stringify(pkg, null, 2) + '\n');
    console.log(`package.json version ${pkg.version} written from the site's own version.json`);
  }
  /* RESTAMP THE TREE THIS SYNC WROTE, FROM ITS OWN BYTES. stamp-build reads the id from the service worker's
     cache name and writes the meta from it, so a copy that arrived carrying the SITE's id in sw.js would be
     stamped with the site's id and would then disagree with the id its own bytes derive - measured on the first
     sync here: the tree derived v4d846a7 while stamp-build wrote forge-v5f7fd95, the site's number, because that
     is what the copied sw.js said. So the cache name is written from the derivation first, then the tool that
     owns the other carriers is run against it. */
  /* THE ID IS A FACT ABOUT THE COMMITTED BYTES, SO THE FILES MUST BE TRACKED BEFORE IT IS DERIVED. build-id.py
     reads the git file list and refuses to fall back to a disk walk for exactly this reason ("a disk walk would
     hash untracked files and give the same commit two ids"). Measured on the first real sync here: the copied
     files were still untracked, the tree derived v4d846a7, the carriers were stamped with it, and the moment
     they were committed the same bytes derived v735a457 - a copy that failed its own check one commit later.
     So the files this sync wrote are staged, by name, before the derivation runs. Staged, not committed: what
     lands is still a person's decision. */
  try {
    const written = [...missing, ...differ].map((f) => join(DESK, f));
    if (written.length) execFileSync('git', ['-C', ROOT, 'add', '--', ...written], { stdio: 'ignore' });
  } catch (e) {
    console.error('COULD-NOT-RUN: the files this sync wrote could not be staged (' + String(e.message).split('\n')[0] + '), so the id derived now would describe a tree that is not the one git will commit. Nothing was stamped.');
    process.exit(3);
  }
  const derivedFirst = derive(DESK);
  const swPath = join(DESK, 'sw.js');
  const swText = readFileSync(swPath, 'utf8');
  const swNext = swText.replace(CARRIERS.get('sw.js'), `$1forge-${derivedFirst}$3`);
  if (swNext !== swText) writeFileSync(swPath, swNext);
  execFileSync(process.execPath, [join(TOOLS, 'stamp-build.mjs'), '--src', DESK, '--product', 'forge', '--version-from', PACKAGE], { stdio: 'inherit' });
  const deskBuild = derive(DESK);
  let sourceCommit = siteVersion.source_commit || '';
  if (!sourceCommit) {
    try { sourceCommit = execFileSync('git', ['-C', SITE, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { sourceCommit = ''; }
  }
  const deskVersionDoc = JSON.parse(readFileSync(join(DESK, 'version.json'), 'utf8'));
  writeFileSync(STAMP, JSON.stringify({
    what: 'the FORGE site build this desk copy was synced from',
    site_build: siteBuild,
    site_version: siteVersionNumber || '',
    source_commit: sourceCommit,
    files: files.length,
    desk_build: deskBuild,
    desk_version: deskVersionDoc.version || pkg.version || '',
  }, null, 2) + '\n');
  /* THE SYNC IS ONLY FINISHED IF THE TREE IT WROTE PASSES ITS OWN CHECK. A half-applied sync hands the next
     person a remedy that cannot work, so this refuses by name when the id it stamped is not the id the bytes
     have - the failure cortex's tool produced on every run for an hour before it grew this guard. */
  const stamped = JSON.parse(readFileSync(join(DESK, 'version.json'), 'utf8')).build || '';
  if (bare(stamped) !== deskBuild) {
    console.error(`FAIL: the sync stamped ${stamped} and the tree it wrote derives ${deskBuild}, so this copy would fail its own check. Something the sync writes is inside the id: fix the tool rather than the tree.`);
    process.exit(1);
  }
  console.log(`synced ${missing.length + differ.length} file(s) from ${siteBuild}: ${missing.length} missing, ${differ.length} different; ${files.length} file(s) compared, ${deskOnly.length} desktop-only file(s) kept; the copy derives ${deskBuild}`);
  process.exit(0);
}

/* ---------- check ---------- */
let bad = 0, uncomparable = 0;
const fail = (m) => { console.error('FAIL: ' + m); bad += 1; };
for (const f of missing) fail(`forge-desk-src/app/${f} does not exist; the site build carries it`);
for (const f of differ) fail(`forge-desk-src/app/${f} is not the bytes of the site build`);

let stamp = {};
try { stamp = JSON.parse(readFileSync(STAMP, 'utf8')); } catch { stamp = {}; }
if (!stamp.site_build) fail(`${STAMP} is missing or records no site build, so nobody can say how stale this copy is. Run: node tools/release/forge-desk-copy.mjs --site <forge> --sync`);
else if (stamp.site_build !== siteBuild) fail(`the copy says it was synced from ${stamp.site_build} and the site tree is ${siteBuild} - it is behind by at least one build`);

let deskBuild = '';
try { deskBuild = derive(DESK); } catch (e) {
  console.error('COULD-NOT-RUN: the copy\'s own id could not be derived (' + String(e.message).split('\n')[0] + '), so whether the copy names the build it is was not checked');
  uncomparable += 1;
}
if (deskBuild) {
  const dv = (() => { try { return JSON.parse(readFileSync(join(DESK, 'version.json'), 'utf8')); } catch { return {}; } })();
  const pkgVersion = (() => { try { return JSON.parse(readFileSync(PACKAGE, 'utf8')).version || ''; } catch { return ''; } })();
  if (bare(dv.build) !== deskBuild) fail(`forge-desk-src/app/version.json says ${dv.build || '<nothing>'} and the copy derives ${deskBuild}`);
  if (pkgVersion && dv.version !== pkgVersion) fail(`forge-desk-src/package.json says ${pkgVersion} and the copy's version.json says ${dv.version || '<nothing>'}, so the cut would publish a number the page does not carry`);
  for (const [f, re] of CARRIERS) {
    const m = readFileSync(join(DESK, f), 'utf8').match(re);
    if (bare(m?.[2]) !== deskBuild) fail(`forge-desk-src/app/${f} carries ${m?.[2] || '<nothing>'} and the copy derives ${deskBuild}`);
  }
  if (!stamp.desk_build) {
    console.error(`COULD-NOT-RUN [stamp-records-no-desk-build]: ${STAMP} names no desk build, so whether the copy and its record name the same build was not compared. Run: node tools/release/forge-desk-copy.mjs --site <forge> --sync`);
    uncomparable += 1;
  } else if (bare(stamp.desk_build) !== deskBuild) {
    fail(`${STAMP} says desk_build ${stamp.desk_build} and the tree derives ${deskBuild}, so the copy and its record name two builds`);
  }
}
if (!bad && uncomparable) {
  console.error(`COULD-NOT-RUN: ${uncomparable} check(s) could not look. Nothing here says the copy is wrong; it says the record needed to judge it is not written.`);
  process.exit(3);
}
if (bad) {
  console.error(`FAIL: ${bad} finding(s). Fix with: node tools/release/forge-desk-copy.mjs --site <forge> --sync (desktop-only files are preserved)`);
  process.exit(1);
}
console.log(`PASS: forge-desk-src derives ${deskBuild}; its shared content matches site build ${siteBuild} (${files.length} files checked, ${deskOnly.length} desktop-only files kept)`);
