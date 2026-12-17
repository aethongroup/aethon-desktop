#!/usr/bin/env node
/* No stale app tree inside the site tree.
 *
 * Measured 2026-12-14: cortex/site-src/zip-extras/android-app/assets held an app bundle - index.html, app.js,
 * i18n/ar.json - that nothing built and nothing packaged. A sweep looking for confirm() found it, read its
 * app.js as the bundle the phone runs, and correctly refused to hand-patch it: 685,710 bytes against the live
 * site's 927,821. The APK's web layer is pulled from the live site at build time, so the stale copy misled a
 * careful reader and would have misled the next one. It now lives in docs/legacy/android-5.16-wrapper.
 *
 * The rule here is the general shape rather than that one path: inside the site tree, an assets/index.html is an
 * app bundle the site does not serve. public/ is the served tree, so the only index.html allowed under a
 * directory called assets is one that lives inside public/ and is listed in public/manifest-files.json.
 *
 * Usage: node tools/check-no-stale-app-tree.mjs [siteDir] [--self-test]
 * Exit: 0 nothing stale, 1 a stale app tree, 3 could not measure.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const selfTest = args.includes('--self-test');
const siteArg = args.find((a) => !a.startsWith('--'));

/* A path is served when it is inside public/ and the manifest lists it relative to public/. The manifest is
   the site's own list of what it serves; a file that is in public/ but not in the list is not served either. */
function served(rel, manifest) {
  const m = rel.match(/^public\/(.+)$/);
  return !!(m && manifest.has(m[1]));
}

function staleTrees(site) {
  const manifestPath = path.join(site, 'public', 'manifest-files.json');
  let manifest = new Set();
  if (fs.existsSync(manifestPath)) {
    const doc = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const files = doc.files || doc;
    const keys = Array.isArray(files) ? files : Object.keys(files);
    for (const k of keys) manifest.add(String(typeof k === 'string' ? k : (k.path || k.name || '')).replace(/^\/+/, ''));
  } else {
    console.error('CANNOT MEASURE: ' + manifestPath + ' is not there, so what the site serves is unknown');
    process.exit(3);
  }
  const found = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      const rel = path.relative(site, p).split(path.sep).join('/');
      if (/(^|\/)assets\/index\.html$/.test(rel) && !served(rel, manifest)) found.push(rel);
    }
  };
  walk(site);
  return found;
}

if (selfTest) {
  let fails = 0;
  const say = (ok, msg) => { console.log((ok ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + msg); if (!ok) fails++; };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stale-app-'));
  const plant = (withStale) => {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(path.join(tmp, 'public'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'public', 'index.html'), '<!doctype html>');
    fs.writeFileSync(path.join(tmp, 'public', 'manifest-files.json'), JSON.stringify({ files: { 'index.html': 'x' } }));
    if (withStale) {
      fs.mkdirSync(path.join(tmp, 'zip-extras', 'android-app', 'assets'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'zip-extras', 'android-app', 'assets', 'index.html'), '<!doctype html>');
    }
  };
  plant(true);
  const caught = staleTrees(tmp);
  say(caught.length === 1 && caught[0] === 'zip-extras/android-app/assets/index.html',
    'an app tree the site does not serve is caught (' + JSON.stringify(caught) + ')');
  plant(false);
  say(staleTrees(tmp).length === 0, 'a tree with only the served page is clean');
  plant(true);
  fs.writeFileSync(path.join(tmp, 'public', 'manifest-files.json'), JSON.stringify({ files: { 'index.html': 'x', 'assets/index.html': 'y' } }));
  fs.mkdirSync(path.join(tmp, 'public', 'assets'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'public', 'assets', 'index.html'), '<!doctype html>');
  fs.rmSync(path.join(tmp, 'zip-extras'), { recursive: true, force: true });
  say(staleTrees(tmp).length === 0, 'a page under assets/ that the manifest lists is served, not stale');
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(fails ? 1 : 0);
}

const site = siteArg || path.join(here, '..');
const found = staleTrees(site);
if (!found.length) {
  console.log('no stale app tree: every assets/index.html in the site tree is one the site serves');
  process.exit(0);
}
for (const f of found) console.log('FAIL: ' + f + ' is an app bundle the site does not serve');
console.log('FAIL: ' + found.length + ' stale app tree(s) inside ' + site + '. The APK web layer comes from the live site pull, not from here; move it to docs/legacy/ and say in a README what it is.');
process.exit(1);
