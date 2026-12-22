#!/usr/bin/env node
/* A product name that appears only inside a translated value is invisible to i18n-product-names.mjs: that
 * gate looks at a cell when the ENGLISH KEY names a product, so a name transliterated into Arabic or Cyrillic
 * while the English text never mentions it is never examined. This file scans every value for the spellings we
 * know, which is a bounded claim: a green here means none of the listed spellings appear, not that no
 * transliteration exists anywhere.
 *
 * The list is data (tools/release/i18n-product-transliterations.json), one line per spelling, so adding one is
 * a readable diff rather than a change to a matcher.
 *
 * Endings: 0 no listed spelling found, 1 one was found, 3 nothing was read.
 */
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { eonAndroidPacks } from './eon-tree.mjs';
const require = createRequire(import.meta.url);

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const LIST = opt('list', 'tools/release/i18n-product-transliterations.json');
const ROOT = opt('root', '.');
const at = (rel) => (ROOT === '.' ? rel : `${ROOT}/${rel}`);
const DIRS = [
  /* Both of LUCID's copies. The keyed pack is what a person edits; the positional array at lucid-web/l is what the
     app renders, and on 2026-12-14 it still carried a transliterated name after the pack had been repaired. A check
     that reads only the source reports clean on the product. */
  ['LUCID', 'lucid-web/i18n', 'js'],
  ['LUCID shipped', 'lucid-web/l', 'js'],
  ['CORTEX site', 'cortex/site-src/public/i18n', 'json'],
  ['CORTEX desk', 'cortex/desk-src/app/i18n', 'json'],
  ['PRISM', 'prism/desk-src/app/i18n', 'json'],
  ['EON web', 'eon-web/i18n', 'js'],
  ['EON android', eonAndroidPacks(), 'js'],
  ['SENTRIX', 'sentrix-desk-src/public/i18n', 'json'],
];
const readJson = (f) => { const d = JSON.parse(fs.readFileSync(f, 'utf8')); const o = {}; for (const [k, v] of Object.entries(d)) if (typeof v === 'string') o[k] = v; return o; };
const readJs = (f) => {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
  const o = {};
  const walk = (v, d) => { if (!v || typeof v !== 'object' || d > 3) return; for (const [k, s] of Object.entries(v)) { if (typeof s === 'string') o[k] = s; else if (s && typeof s === 'object') walk(s, d + 1); } };
  for (const v of Object.values(ctx.window)) walk(v, 0);
  return o;
};

function selfTest() {
  const base = `/tmp/translit-selftest-${process.pid}`;
  fs.mkdirSync(base, { recursive: true });
  const mk = (root, locale, body) => {
    const dir = `${base}/${root}/prism/desk-src/app/i18n`;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/${locale}.json`, JSON.stringify(body));
  };
  fs.writeFileSync(`${base}/list.json`, JSON.stringify({ entries: [{ product: 'PRISM', spelling: 'بريزم', script: 'Arabic', seen: 'fixture' }] }));
  const run = (args) => require('node:child_process').spawnSync(process.execPath, [process.argv[1], ...args], { encoding: 'utf8' });
  let bad = 0;
  const st_case = (name, ok, why) => { if (ok) console.log(`PASS self-test case: ${name}`); else { bad++; console.log(`SELF-TEST FAIL ${name}: ${why}`); } };
  try {
    mk('clean', 'ar', { 'Welcome to PRISM': 'مرحبا بكم في PRISM' });
    const clean = run(['--root', `${base}/clean`, '--list', `${base}/list.json`]);
    st_case('a value that keeps the Latin name passes', clean.status === 0 && /no listed spelling/.test(clean.stdout), `exit ${clean.status}`);
    mk('bad', 'ar', { 'مرحبا': 'مرحبا بكم في بريزم' });
    const badRun = run(['--root', `${base}/bad`, '--list', `${base}/list.json`]);
    st_case('a planted transliteration is refused, and names product, locale and key', badRun.status === 1 && /PRISM ar/.test(badRun.stdout) && /بريزم/.test(badRun.stdout), `exit ${badRun.status}: ${badRun.stdout.slice(0, 120)}`);
    for (const l of ['ar', 'de', 'fr', 'es', 'it']) mk('rep', l, { 'a': 'PRISM opens', 'b': 'LUCID opens' });
    mk('rep', 'fi', { 'a': 'avautuu', 'b': 'avautuu' });
    const rep = run(['--root', `${base}/rep`, '--list', `${base}/list.json`, '--report']);
    st_case('the report ranks a locale below the median and exits 0', rep.status === 0 && /lowest share of values keeping a Latin product name/.test(rep.stdout) && /fi\s+PRISM\s+0\.0%/.test(rep.stdout), `exit ${rep.status}: ${rep.stdout.slice(-160)}`);
    fs.mkdirSync(`${base}/empty`, { recursive: true });
    const empty = run(['--root', `${base}/empty`, '--list', `${base}/list.json`]);
    st_case('no pack read exits 3 rather than passing', empty.status === 3 && /COULD-NOT-RUN/.test(empty.stdout), `exit ${empty.status}`);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
  if (bad) { console.log(`SELF-TEST FAIL: ${bad} case(s) did not hold`); return 1; }
  console.log('self-test passed: 4 cases - a kept Latin name passes, a planted transliteration is refused with product, locale and key, the report ranks a low locale and exits 0, and an empty read exits 3');
  return 0;
}
if (argv.includes('--self-test')) process.exit(selfTest());

/* An absolute path is already absolute: prefixing it with --root produced a path that could not exist, and the
   self-test caught that as a run with no list rather than as a pass. */
const listPath = LIST.startsWith('/') ? LIST : at(LIST);
if (!fs.existsSync(listPath)) { console.log(`COULD-NOT-RUN: no transliteration list at ${LIST}`); process.exit(3); }
const list = JSON.parse(fs.readFileSync(listPath, 'utf8')).entries || [];
if (!list.length) { console.log(`COULD-NOT-RUN: ${LIST} has no entries, so nothing could be looked for`); process.exit(3); }
let packsFound = 0, packsRead = 0, cellsRead = 0;
const hits = [];
for (const [product, dir, kind] of DIRS) {
  if (!fs.existsSync(at(dir))) continue;
  const files = fs.readdirSync(at(dir)).filter((f) => f.endsWith(kind === 'json' ? '.json' : '.js') && !/^en\./.test(f));
  packsFound += files.length;
  for (const f of files) {
    const locale = f.replace(/\.(json|js)$/, '');
    let d; try { d = kind === 'json' ? readJson(at(dir) + '/' + f) : readJs(at(dir) + '/' + f); packsRead++; } catch { continue; }
    for (const [k, v] of Object.entries(d)) {
      cellsRead++;
      for (const e of list) {
        if (!v.includes(e.spelling)) continue;
        hits.push({ product: e.product, pack: product, locale, key: k, value: v, spelling: e.spelling, script: e.script });
      }
    }
  }
}
console.log(`transliterations: ${packsRead} of ${packsFound} pack(s) read, ${cellsRead} value(s), ${list.length} listed spelling(s) across ${new Set(list.map((e) => e.product)).size} product(s)`);
if (!packsRead) { console.log('COULD-NOT-RUN: no pack was read, so nothing was checked. A skip is not a pass.'); process.exit(3); }
if (hits.length) {
  console.log(`FAIL: ${hits.length} value(s) carry a listed spelling of a product name:`);
  for (const h of hits.slice(0, 40)) console.log(`  ${h.pack} ${h.locale} ${JSON.stringify(h.key).slice(0, 50)} -> ${JSON.stringify(h.value.slice(0, 50))} (carries ${h.product}'s ${h.script} spelling ${h.spelling})`);
  console.log('  A product name stays Latin. Fix the value, or remove the spelling from the list if it is a word in that language.');
  process.exit(1);
}
console.log('ok: no listed spelling of a product name appears in any value. That is a claim about the list, not about every transliteration that could exist.');

/* The list can only catch a spelling somebody wrote down, and the next language pack will bring a seventh
   nobody has listed. This is the chance of noticing: for each locale, how many values carry a Latin product
   name at all, and which locales sit furthest below the median. A language where someone transliterated the
   name throughout sits at the bottom and a person can look. It never fails, because a locale that legitimately
   barely mentions a product would fail for no reason, and a noisy gate is one people learn to ignore. */
const NAMES = ['DATUM', 'PRISM', 'CORTEX', 'LUCID', 'EON', 'IDENT', 'FORGE', 'NUR', 'FERRY', 'STASH', 'REDLINE', 'ORION', 'ASTRA', 'BENCH', 'Kelmo'];
const isLocaleCode = (n) => /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(n);
if (argv.includes('--report')) {
  /* Two wrong objects were measured before this one, and both looked plausible enough to report.

     First: counting values per locale. That measures how many packs a locale sits in, not how it translates, so
     ca-ES and cs-CZ came out at the bottom of the list beside haw-US - mature locales flagged because they
     happen to sit in one small product.

     Second: dividing by the values read. That fixes the pack count and leaves the other half of the same
     mistake, because products differ in how often they say their own name at all. Every locale of a small
     product then sat below the fleet median: ar-EG at 2.4% against a 4.9% median read as a finding, and its
     siblings in that product were all at 2.4% too.

     What the question actually asks is "does this locale mention the name less than its siblings in the same
     product", so each pack is compared with the median of that product's own packs. A report full of false
     findings is worse than none: someone chases ca-ES and learns the report is noise. */
  const perProduct = {};
  const skipped = [];
  let reportPacks = 0;
  for (const [product, dir, kind] of DIRS) {
    if (!fs.existsSync(at(dir))) continue;
    for (const f of fs.readdirSync(at(dir)).filter((x) => x.endsWith(kind === 'json' ? '.json' : '.js'))) {
      const locale = f.replace(/\.(json|js)$/, '');
      if (!isLocaleCode(locale)) { skipped.push(`${product}:${f}`); continue; }   // i18n/ also holds index, notice, provenance, folder-seeds
      let d; try { d = kind === 'json' ? readJson(at(dir) + '/' + f) : readJs(at(dir) + '/' + f); } catch { continue; }
      const values = Object.values(d);
      if (!values.length) continue;
      reportPacks++;
      let named = 0;
      for (const v of values) { for (const name of NAMES) if (v.includes(name)) { named++; break; } }
      (perProduct[product] ||= []).push({ locale, named, values: values.length, share: named / values.length });
    }
  }
  if (!reportPacks) { console.log('COULD-NOT-RUN: no locale pack read, so nothing could be ranked'); process.exit(3); }
  const rows = [];
  for (const [product, packs] of Object.entries(perProduct)) {
    if (packs.length < 5) continue;                       // too few siblings for a median to mean anything
    const shares = packs.map((p) => p.share).sort((a, b) => a - b);
    const base = shares[Math.floor(shares.length / 2)];
    for (const p of packs) rows.push({ ...p, product, base, ratio: base ? p.share / base : 1 });
  }
  rows.sort((a, b) => a.ratio - b.ratio || a.locale.localeCompare(b.locale));
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  console.log(`name coverage by locale (a report, not a verdict): ${reportPacks} pack(s) in ${Object.keys(perProduct).length} product(s), each locale compared with the median of its own product`);
  if (skipped.length) console.log(`  ${skipped.length} file(s) in those directories are not locale packs and were not ranked: ${skipped.slice(0, 6).join(', ')}`);
  console.log('lowest share of values keeping a Latin product name, relative to the same product, worth a person looking at:');
  for (const r of rows.slice(0, 12)) console.log(`  ${r.locale.padEnd(8)} ${r.product.padEnd(12)} ${pct(r.share).padStart(6)} vs ${pct(r.base)} for its product (${r.named} of ${r.values})`);
  const total = rows.length;
  console.log(`ranked ${total} locale pack(s). A locale that barely mentions a product scores low and is not a defect, and a low share is a place to look, not a finding. Nothing here fails.`);
  process.exit(0);
}

process.exit(0);
