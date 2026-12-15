#!/usr/bin/env node
/* The desktop shell keeps its own copy of the site at cortex/desk-src/app, and it had gone stale in silence.
 *
 * Measured 2026-12-15: that copy carried all six :has() rules in app.css and an app.js with no syncWinState,
 * i.e. it predated the fix that replaced them, and it was missing cortex-mix.css, vendor/two-press.js, the
 * Arabic font files and a third of the i18n packs - files the site's own index.html asks for. Nothing failed,
 * because nothing compared the two trees. A hand-kept copy of a generated tree is the same defect as a
 * reconstruction or a parity table that nobody re-derives.
 *
 * So: the copy records the site build it was synced from, and this refuses when the two disagree. It is one
 * command either way - --check to judge, --sync to make it true - and --sync only ever adds or overwrites; a
 * file the desk copy has and the site does not is left alone, because two of them are the desk's own
 * (aethon-auth.js, i18n-origin.json) and deleting a file nobody asked about is not a sync.
 *
 * Exit 0 in step, 1 out of step (named file by file), 3 could not look.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';

const ROOT = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '.';
const MODE = process.argv.includes('--sync') ? 'sync' : 'check';
const SITE = join(ROOT, 'cortex/site-src/public');
const DESK = join(ROOT, 'cortex/desk-src/app');
const STAMP = join(DESK, 'PAYLOAD-STAMP.json');
/* Server-side and build-metadata files: they belong to the deploy, not to a page loaded from app://. */
const SITE_ONLY = new Set(['_routes.json', 'manifest-files.json', 'i18n-src.json']);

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
const siteBuild = siteVersion.build || '';
if (!/^v[0-9a-f]{6,}$/i.test(siteBuild)) {
  console.error(`COULD-NOT-RUN: ${join(SITE, 'version.json')} names no build id, so there is nothing to compare the copy against`);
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
const missing = [], differ = [];
for (const f of files) {
  const d = join(DESK, f);
  if (!existsSync(d)) { missing.push(f); continue; }
  if (!readFileSync(join(SITE, f)).equals(readFileSync(d))) differ.push(f);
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
    writeFileSync(to, readFileSync(join(SITE, f)));
  }
  writeFileSync(STAMP, JSON.stringify({
    what: 'the CORTEX site build this desk copy was synced from',
    build: siteBuild,
    source_commit: siteVersion.source_commit || '',
    files: files.length,
    synced_at: new Date().toISOString(),
  }, null, 2) + '\n');
  console.log(`synced ${missing.length + differ.length} file(s) from ${siteBuild}: ${missing.length} missing, ${differ.length} different; ${files.length} file(s) compared`);
  process.exit(0);
}

for (const m of strayFindings) { console.error('FAIL: ' + m); }
let stampBuild = '';
try { stampBuild = JSON.parse(readFileSync(STAMP, 'utf8')).build || ''; } catch { /* named below */ }
let bad = 0;
if (!stampBuild) {
  console.error(`FAIL: ${STAMP} is missing, so the copy records no build it was synced from and nobody can say how stale it is. Run: node tools/release/desk-copy.mjs . --sync`);
  bad += 1;
} else if (stampBuild !== siteBuild) {
  console.error(`FAIL: the copy says it was synced from ${stampBuild} and the site tree is ${siteBuild} - it is behind by at least one build`);
  bad += 1;
}
for (const f of missing) { console.error(`FAIL: cortex/desk-src/app/${f} does not exist; the site build carries it`); bad += 1; }
for (const f of differ) { console.error(`FAIL: cortex/desk-src/app/${f} is not the bytes of the site build`); bad += 1; }
if (bad) {
  console.error(`FAIL: ${bad} finding(s). The desk copy is not the site build. Fix with: node tools/release/desk-copy.mjs . --sync (it adds and overwrites only; the desk's own files are left alone)`);
  process.exit(1);
}
if (strayFindings.length) { console.error(`FAIL: ${strayFindings.length} site serving-format pack(s) in the desk i18n directory; run: node tools/release/desk-copy.mjs . --sync`); process.exit(1); }
console.log(`PASS: the desk copy is ${siteBuild}, ${files.length} file(s) compared and every one is the site build's bytes`);
