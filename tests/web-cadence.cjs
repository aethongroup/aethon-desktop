#!/usr/bin/env node
/* The web apps' version cadence, proved in node and kept honest across the copies.
 *
 * The rule: ask at most once per four hours, keep the ETag, send it as If-None-Match so the first ask after the
 * window is a 304, remember a 429, and let a person asking always through. Every web app is served on its own, so
 * each carries a vendored copy - and a copy that has drifted is a second rule nobody reviewed.
 *
 *   node tests/web-cadence.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const SOURCE = path.join(ROOT, 'tools/web/version-check.js');

function load(file) {
  const store = {};
  const g = { localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } }, Promise, Date };
  vm.createContext(g);
  vm.runInContext(fs.readFileSync(file, 'utf8'), g);
  return { A: g.AethonVersionCheck, store };
}

const { A } = load(SOURCE);
let pass = 0, fail = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
const now = Date.now();
t('a fresh page asks', A.due({}, now, false) === true);
t('a page that asked a minute ago does not ask', A.due({ lastCheckAt: now - 60000 }, now, false) === false);
t('a page that asked five hours ago asks', A.due({ lastCheckAt: now - 5 * 3600e3 }, now, false) === true);
t('a person asking always gets through', A.due({ lastCheckAt: now }, now, true) === true);
t('a refusal a minute ago does not ask', A.due({ refusedAt: now - 60000 }, now, false) === false);
t('the window is four hours', A.FOUR_HOURS === 4 * 3600e3);

const digest = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const copies = [
  'lucid-web/version-check.js',
  'alhayat-room/app/version-check.js',
  'alhayat-room-android-src/app/src/main/assets/version-check.js',
].map((r) => path.join(ROOT, r)).filter((p) => fs.existsSync(p));
for (const p of copies) {
  const same = digest(p) === digest(SOURCE);
  console.log((same ? 'PASS ' : 'FAIL ') + 'vendored copy matches the source of truth: ' + path.relative(ROOT, p));
  if (!same) fail++;
}
if (!copies.length) { console.log('FAIL no vendored copy was found, so this proved nothing about the apps'); fail++; }

/* The store pages inline the helper rather than linking it, because the APK copies index.html as one file. So the
   comparison is against the block between the markers, not against a sibling file. */
for (const rel of ['almahdy-store-src/index.html', 'almahdy-store-src/index.src.html', 'almahdy-store-src/404.html']) {
  const f = path.join(ROOT, rel);
  if (!fs.existsSync(f)) continue;
  const page = fs.readFileSync(f, 'utf8');
  const m = page.match(/aethon:version-check:begin[\s\S]*?<script>\n([\s\S]*?)<\/script>/);
  const same = !!m && crypto.createHash('sha256').update(m[1]).digest('hex') === crypto.createHash('sha256').update(fs.readFileSync(SOURCE, 'utf8')).digest('hex');
  console.log((same ? 'PASS ' : 'FAIL ') + 'inlined block matches the source of truth: ' + rel);
  if (!same) fail++;
}

console.log('web cadence: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
