#!/usr/bin/env node
/* The desktop shell keeps its own copy of the site at cortex/desk-src/app, and it had gone stale in silence.
 *
 * Measured 2026-12-15: that copy carried all six :has() rules in app.css and an app.js with no syncWinState,
 * i.e. it predated the fix that replaced them, and it was missing cortex-mix.css, vendor/two-press.js, the
 * Arabic font files and a third of the i18n packs - files the site's own index.html asks for. Nothing failed,
 * because nothing compared the two trees. A hand-kept copy of a generated tree is the same defect as a
 * reconstruction or a parity table that nobody re-derives.
 *
 * The copy records the site build it was synced from and stamps a separate desktop build from its own bytes.
 * --check verifies both; --sync preserves desktop-only files (including aethon-auth.js and i18n-origin.json)
 * and translations the site has not filled.
 *
 * Exit 0 in step, 1 out of step (named file by file), 3 could not look.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TOOLS = dirname(fileURLToPath(import.meta.url));

/* The root argument is the repository root, and a plausible wrong one used to turn this check into a
 * COULD-NOT-RUN that read like a pass: passing `cortex` joined cortex/cortex/site-src/public and the script
 * said "no site tree" instead of "you passed the wrong directory" (measured 2026-12-17). So both the
 * repository root and the cortex directory are accepted, and anything else is refused by name. */
let ROOT = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '.';
if (!existsSync(join(ROOT, 'cortex/site-src/public')) && existsSync(join(ROOT, 'site-src/public'))) ROOT = '.';
const MODE = process.argv.includes('--sync') ? 'sync' : 'check';
const SITE = join(ROOT, 'cortex/site-src/public');
if (!existsSync(SITE)) {
  console.error('REFUSING: no site tree at ' + SITE + ' - the argument is the repository root (or nothing). Got: ' + JSON.stringify(process.argv[2] || ''));
  process.exit(2);
}
const DESK = join(ROOT, 'cortex/desk-src/app');
const STAMP = join(DESK, 'PAYLOAD-STAMP.json');
/* Site-only metadata stays at the deploy; desktop generates its own version.json. */
/* build.json joined this list on 2026-12-15, when it stopped being committed: deploy-cortex.sh writes it
   into the output tree from GITHUB_SHA, so a copy that carried it would carry one deploy's stamp forever.
   version.json is here for the same reason - it is a build output now, not a source. */
const SITE_ONLY = new Set(['_routes.json', 'manifest-files.json', 'i18n-src.json', 'version.json', 'build.json']);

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

if (!existsSync(SITE)) { console.error(`COULD-NOT-RUN: no site tree at ${SITE}`); process.exit(3); }
if (!existsSync(DESK)) { console.error(`COULD-NOT-RUN: no desk copy at ${DESK}`); process.exit(3); }

let siteVersion = {};
try { siteVersion = JSON.parse(readFileSync(join(SITE, 'version.json'), 'utf8')); } catch { /* named below */ }
let siteBuild = siteVersion.build || '';
if (!siteBuild) {
  /* version.json is a build output and is not committed (2026-12-15), so on a fresh checkout it is not there.
     The page carries the same id and IS committed with the build, which is why it is read second rather than
     first: version.json wins when it exists, and the page is the fallback that always exists. */
  try {
    const m = readFileSync(join(SITE, 'index.html'), 'utf8').match(/<meta name="build" content="([^"]+)">/);
    if (m) siteBuild = m[1];
  } catch { /* named below */ }
}
if (!/^v[0-9a-f]{6,}$/i.test(siteBuild)) {
  console.error(`COULD-NOT-RUN: neither ${join(SITE, 'version.json')} nor the page's build meta names a build id, so there is nothing to compare the copy against`);
  process.exit(3);
}

/* The i18n packs are served by the site in two shapes: <code>.json, which is what the app fetches
   (`wm(t + ".json")` in app.js, and index.json for the language list), and <code>.js, each beginning
   window.__I18NPACK={ - the site's wire format, which no page in either tree asks for. The desk copy held
   the .json only before 2026-12-15 (106 packs and a README, no .js). Copying the .js in turned the i18n
   half-strings gate red on 103 packs it could not parse ("not a keyed object literal") - a red that reads
   like a translation defect to everyone who sees it later, and was not one. So the .js stays with the
   site and the desk copy takes the shape its app reads. */
const SITE_ONLY_FORMAT = /^i18n\/[^/]+\.js$/;
const files = walk(SITE).filter((f) => !SITE_ONLY.has(f) && !SITE_ONLY_FORMAT.test(f));
const carriers = new Map([
  ['index.html', /(<meta name="build" content=")([^"]+)(">)/],
  ['sw.js', /(const CACHE = 'cortex-)([^']+)(')/],
]);
const expected = new Map();
const en = JSON.parse(readFileSync(join(SITE, 'i18n/en.json'), 'utf8'));
const missing = [], differ = [];
const keptBecauseUnfilled = new Map();
for (const f of files) {
  const d = join(DESK, f);
  const source = readFileSync(join(SITE, f));
  expected.set(f, source);
  if (!existsSync(d)) { missing.push(f); continue; }
  const desk = readFileSync(d);
  if (source.equals(desk)) continue;
  if (carriers.has(f)) {
    const re = carriers.get(f);
    if (re.test(desk.toString()) && re.test(source.toString()) &&
        desk.toString().replace(re, '$1BUILD$3') === source.toString().replace(re, '$1BUILD$3')) continue;
  }
  // Desktop can finish translating an English key before the site. Keep only additive
  // translations for real source keys, never replace a translation present on the site.
  if (/^i18n\/[^/]+\.json$/.test(f) && !/^i18n\/(?:en|index|notice)\.json$/.test(f)) {
    try {
      const fromSite = JSON.parse(source);
      const fromDesk = JSON.parse(desk);
      /* A cell the site has no fill for is not a value: it is the site having no opinion. Keeping the
         desk's words there is the point - on 2026-12-15 a sync replaced nine translated cells in hy, lt,
         lv, si, su, sw and xh with the site's empty ones, because the rule only covered keys the site did
         not have at all, not keys it had and had left empty. */
      const isFill = (v) => typeof v === 'string' && v.trim() !== '' && v.trim().replace(/\{[^}]*\}/g, '').trim() !== '';
      const extra = Object.fromEntries(Object.entries(fromDesk).filter(([k, v]) =>
        Object.hasOwn(en, k) && isFill(v) && (!Object.hasOwn(fromSite, k) || !isFill(fromSite[k]))));
      for (const k of Object.keys(extra)) {
        if (Object.hasOwn(fromSite, k)) {
          const lang = f.slice('i18n/'.length, -'.json'.length);
          keptBecauseUnfilled.set(lang, (keptBecauseUnfilled.get(lang) || 0) + 1);
        }
      }
      if (Object.keys(extra).length) {
        const merged = { ...fromSite, ...extra };
        if (Object.keys(merged).length === Object.keys(fromDesk).length &&
            Object.entries(merged).every(([k, v]) => fromDesk[k] === v)) continue;
        expected.set(f, Buffer.from(JSON.stringify(merged, null, 1) + '\n'));
      }
    } catch { /* mismatch remains a finding */ }
  }
  differ.push(f);
}

/* A file that arrives in this directory by some other route is the thing this exclusion exists to
   prevent, so it is named here rather than left for a gate in another workflow to find. */
const strayJs = walk(join(DESK, 'i18n')).filter((f) => f.endsWith('.js'));
/* Named rather than deleted by the check, and removed by the sync: a file the desk app cannot read is not
   a desk-only file the no-delete rule protects, it is the site's serving format in the wrong tree. */
const strayFindings = strayJs.map((f) => `cortex/desk-src/app/i18n/${f} is a site serving-format pack (.js) in the tree the desk app reads as .json, so nothing loads it and the half-strings gate cannot parse it`);

if (MODE === 'sync') {
  for (const f of strayJs) { try { unlinkSync(join(DESK, 'i18n', f)); } catch { /* named below if it stays */ } }
  for (const f of [...missing, ...differ]) {
    const to = join(DESK, f);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, expected.get(f));
  }
  // Stable provenance: a re-sync with the same source must not change the desk ID.
  /* version.json is a build output and is not committed (2026-12-15), so on a clean checkout it carries no
     commit and this field came out empty. An empty provenance field is read as "no source" rather than
     "not recorded", which is the same class of defect as a count that prints zero when it could not read:
     the tree's own HEAD is the commit these bytes came from, so it is the fallback. */
  /* THE SITE TREE IS THE AUTHORITY FOR WHICH COMMIT ITS BYTES CAME FROM. This field is read as the tree the
     packaged web was built from - every desk leg hands it to desk-identity --commit, and publish-gate.sh
     refuses a release whose legs disagree about it - so the sync records what the tree it copied from says.
     The carry-forward below survives only as a fallback for a site tree that names none, because it was the
     thing that made the field wrong: measured 2027-01-01 on the 5.162.45 cut, the desk copy carried
     b7c268c0 while the payload it packaged named 689f0f536c, and the gate refused all three legs for
     disagreeing - the site build keeps its commit when its bytes do not move, so a copy that copies nothing
     is a copy whose bytes are still the ones that commit produced, and the site tree's value is that commit
     or it is stale. A record that keeps its own old value against the tree's is a record of nothing. */
  const copied = missing.length + differ.length;
  let recordedCommit = '';
  try { recordedCommit = JSON.parse(readFileSync(STAMP, 'utf8')).source_commit || ''; } catch { recordedCommit = ''; }
  const siteCommit = /^[0-9a-f]{40}$/.test(String(siteVersion.source_commit || '')) ? String(siteVersion.source_commit) : '';
  let sourceCommit = siteCommit;
  if (!sourceCommit && copied === 0 && /^[0-9a-f]{40}$/.test(recordedCommit)) {
    sourceCommit = recordedCommit;
    console.log(`nothing was copied from the site tree and it names no commit, so the record keeps the one these bytes came from: ${sourceCommit}`);
  } else if (!sourceCommit) {
    try { sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { sourceCommit = ''; }
  }
  if (siteCommit && siteCommit !== recordedCommit) {
    console.log(`the site tree names ${siteCommit} and this copy recorded ${recordedCommit || 'none'} for the same build; recording the tree's commit`);
  }
  writeFileSync(STAMP, JSON.stringify({
    what: 'the CORTEX site build this desk copy was synced from',
    site_build: siteBuild,
    source_commit: sourceCommit,
    files: files.length,
  }, null, 2) + '\n');

  /* THE VERSION THE STAMP WRITES MUST BE THE VERSION THE ID IS DERIVED UNDER, or --sync cannot converge.
     build-id.py mixes the product version into the tree's id and reads it from the tree's own version.json
     first; stamp-build treats the desk package.json as the authority and rewrites version.json from it. When
     the two disagree - the committed version.json said 5.162.18 while the desk package said 5.162.19 on
     2026-12-21 - the id is derived under 5.162.18, the stamp writes 5.162.19, and the id moves on the very
     write that was supposed to record it: v5d90811 stamped, v0f7b395 derived, and --check refused a tree the
     sync had just produced. Measured by reverting one file at a time: version.json was the file that moved it.
     So the authority is written first, then the derivation and the stamp read one number. */
  const deskPackageVersion = JSON.parse(readFileSync(join(dirname(DESK), 'package.json'), 'utf8')).version;
  let before = '';
  try { before = JSON.parse(readFileSync(join(DESK, 'version.json'), 'utf8')).version || ''; } catch { before = ''; }
  if (before && before !== deskPackageVersion) {
    const vp = join(DESK, 'version.json');
    const doc = JSON.parse(readFileSync(vp, 'utf8'));
    doc.version = deskPackageVersion;
    writeFileSync(vp, JSON.stringify(doc, null, 2) + '\n');
    console.log(`version.json said ${before} and the desk package says ${deskPackageVersion}; wrote the package's number before deriving, so the id and the stamp read one version`);
  }

  /* ONE VALUE, BOTH RECORDS. version.json's source_commit comes from the stamp rather than from this
     process's own HEAD, so the two documents that say which tree this copy came from cannot disagree. */
  execFileSync(process.execPath, [join(TOOLS, 'stamp-build.mjs'), '--src', DESK,
    '--version-from', join(dirname(DESK), 'package.json'), '--accept-version-change',
    '--source-commit', sourceCommit], { stdio: 'inherit' });

  /* The sync is only finished if the tree it wrote passes its own check. A sync that half-applies hands the
     next person a remedy that cannot work, so the last thing this does is derive again and refuse, by name,
     when the id it stamped is not the id the bytes have.

     This is not a hypothetical. Before the guard, EVERY run of --sync in the hour after the version authority
     split produced a tree its own gate refuses - the copy reverted by hand at 17:11 and the copy another lane
     committed at 17:14 (b818279d0) were both in that state, stamped one id and deriving another. It happened
     twice in one hour, to two different people, and both times the tool reported success. A warning would have
     been read as noise; the refusal is the only thing that stops the next person inheriting it. */
  try {
    const finalId = execFileSync('python3', [join(TOOLS, 'build-id.py'), 'cortex', '--from-tree', DESK], { encoding: 'utf8' }).trim();
    const stampedId = JSON.parse(readFileSync(join(DESK, 'version.json'), 'utf8')).build;
    if (finalId !== stampedId) {
      console.error(`FAIL: the sync stamped ${stampedId} and the tree it wrote derives ${finalId}, so this copy would fail its own check. Something the sync writes is inside the id: run --check to see which carrier, and fix the tool rather than the tree.`);
      process.exit(1);
    }
    /* ONE COPY, ONE ID, IN BOTH PLACES. Until 2026-12-22 the stamp named only the site build the copy came
       from, while the copy's own sw.js, index.html and version.json carried a different derived id - so anyone
       reading the two records had two answers and no way to tell which one the package contains. Measured on
       2026-12-22: cortex/desk-src/app/sw.js said v7677ddf while PAYLOAD-STAMP.json said site_build v8bb3cc8.
       The site build is still recorded, because desk-tree-matches-site.sh and desk-behind-fleet.sh compare
       against it; what is added here is the id the copy itself carries, written at copy time from the tree the
       sync just wrote, so the stamp and the sw.js can never name different builds. */
    const stampDoc = JSON.parse(readFileSync(STAMP, 'utf8'));
    const deskVersionDoc = JSON.parse(readFileSync(join(DESK, 'version.json'), 'utf8'));
    stampDoc.desk_build = finalId;
    stampDoc.desk_version = deskVersionDoc.version || '';
    writeFileSync(STAMP, JSON.stringify(stampDoc, null, 2) + '\n');
    console.log(`the tree this sync wrote derives the id it stamped: ${finalId} (recorded in ${STAMP} as desk_build)`);
  } catch (e) {
    console.error(`COULD-NOT-RUN: the sync could not re-derive the id of the tree it wrote (${String(e.message).split('\n')[0]}), so whether it converged is unknown and nothing here says it did.`);
    process.exit(3);
  }
  const keptLine = keptBecauseUnfilled.size
    ? `; kept ${[...keptBecauseUnfilled.entries()].map(([l, n]) => `${l}=${n}`).join(' ')} cell(s) the site has no fill for`
    : '';
  console.log(`synced ${missing.length + differ.length} file(s) from ${siteBuild}: ${missing.length} missing, ${differ.length} different; ${files.length} file(s) compared${keptLine}`);
  process.exit(0);
}

for (const m of strayFindings) { console.error('FAIL: ' + m); }
let stampBuild = '';
try { stampBuild = JSON.parse(readFileSync(STAMP, 'utf8')).site_build || ''; } catch { /* named below */ }
let bad = 0;
if (!stampBuild) {
  console.error(`FAIL: ${STAMP} is missing, so the copy records no build it was synced from and nobody can say how stale it is. Run: node tools/release/desk-copy.mjs . --sync`);
  bad += 1;
} else if (stampBuild !== siteBuild) {
  console.error(`FAIL: the copy says it was synced from ${stampBuild} and the site tree is ${siteBuild} - it is behind by at least one build`);
  bad += 1;
}
let deskBuild;
let uncomparable = 0;
try {
  deskBuild = execFileSync('python3', [join(TOOLS, 'build-id.py'), 'cortex', '--from-tree', DESK], { encoding: 'utf8' }).trim();
  const deskVersion = JSON.parse(readFileSync(join(DESK, 'version.json'), 'utf8'));
  const packageVersion = JSON.parse(readFileSync(join(dirname(DESK), 'package.json'), 'utf8')).version;
  if (deskVersion.build !== deskBuild || deskVersion.version !== packageVersion) {
    console.error(`FAIL: desktop version.json must say ${deskBuild}, version ${packageVersion}`); bad++;
  }
  /* THE TWO RECORDS NAME ONE COMMIT. The stamp and version.json both say which tree this copy came from; the
     sync writes both from one value so they cannot drift, and this asks. Two files that can disagree and are
     never compared is the shape that gave this tree two ids per commit before. Compared only when both carry
     a commit, so a record written before this change is not red for a field it predates. */
  let stampedSource = '';
  try { stampedSource = JSON.parse(readFileSync(STAMP, 'utf8')).source_commit || ''; } catch { stampedSource = ''; }
  const versionSource = deskVersion.source_commit || '';
  if (stampedSource && versionSource && stampedSource !== versionSource) {
    console.error(`FAIL [source-commit-disagrees]: ${STAMP} names ${stampedSource} and cortex/desk-src/app/version.json names ${versionSource}, so the two records of this copy name two commits. Run: node tools/release/desk-copy.mjs . --sync`);
    bad += 1;
  }
  for (const [f, re] of carriers) {
    if (readFileSync(join(DESK, f), 'utf8').match(re)?.[2] !== deskBuild) {
      console.error(`FAIL: desktop ${f} must carry derived build ${deskBuild}`); bad++;
    }
  }
  /* The copy's two records must name the same build. A stamp written before 2026-12-22 records only the site
     build, so this cannot compare and says so instead of passing: a copy that cannot be compared is the state
     that produced two answers in the first place. */
  let stampedDesk = '';
  try { stampedDesk = JSON.parse(readFileSync(STAMP, 'utf8')).desk_build || ''; } catch { stampedDesk = ''; }
  if (!stampedDesk) {
    console.error(`COULD-NOT-RUN [stamp-records-no-desk-build]: ${STAMP} names only the site build, so whether the copy's sw.js and its stamp name the same build was not compared. Run: node tools/release/desk-copy.mjs . --sync`);
    uncomparable += 1;
  } else if (stampedDesk !== deskBuild) {
    console.error(`FAIL [stamp-desk-build-differs]: ${STAMP} says desk_build ${stampedDesk} and the tree derives ${deskBuild}, so the copy and its record name two builds. Run: node tools/release/desk-copy.mjs . --sync`);
    bad += 1;
  }
} catch (e) { console.error(`FAIL: could not check the desktop stamp: ${e.message}`); bad++; }
for (const f of missing) { console.error(`FAIL: cortex/desk-src/app/${f} does not exist; the site build carries it`); bad += 1; }
for (const f of differ) { console.error(`FAIL: cortex/desk-src/app/${f} is not the bytes of the site build`); bad += 1; }
if (!bad && uncomparable) {
  console.error(`COULD-NOT-RUN: ${uncomparable} check(s) could not look. Nothing here says the copy is wrong; it says the record needed to judge it is not written.`);
  process.exit(3);
}
if (bad) {
  console.error(`FAIL: ${bad} finding(s). Desktop stamp or shared content is out of step. Fix with: node tools/release/desk-copy.mjs . --sync (desktop-only files and additive translations are preserved)`);
  process.exit(1);
}
if (strayFindings.length) { console.error(`FAIL: ${strayFindings.length} site serving-format pack(s) in the desk i18n directory; run: node tools/release/desk-copy.mjs . --sync`); process.exit(1); }
console.log(`PASS: desktop ${deskBuild} derives from the checked desktop tree; its shared content matches source site ${siteBuild} (${files.length} files checked)`);
