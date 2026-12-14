#!/usr/bin/env node
/* A product name is not a translation decision: it stays exactly as written, in Latin, in every pack.
 *
 * Why: on 2026-12-14 nine values in three packs had translated a name into a different meaning. PRISM's
 * Arabic said "حساب التاريخ" for "DATUM account" - التاريخ is the ordinary word for date/history, so the
 * product had been renamed to a different word on that screen - and a CORTEX Serbian value carried the
 * name in Cyrillic (ЦОРТЕКС), which is a translation of a name, not a name.
 *
 * The check is mechanical and needs no judgment: if the English key names a product, the value must
 * contain the same Latin string. A cell that fails is not "untranslated"; it is a wrong value.
 *
 * Usage:
 *   node tools/release/i18n-product-names.mjs                 every product pack in this checkout
 *   node tools/release/i18n-product-names.mjs --fault         plant a violation and expect red
 *   node tools/release/i18n-product-names.mjs --debt <file>   read the recorded exceptions
 *
 * Endings: 0 every name survives, 1 a name did not, 3 nothing was read (a skip is not a pass).
 */
import fs from 'node:fs';
import vm from 'node:vm';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const NAMES = ['DATUM', 'PRISM', 'CORTEX', 'LUCID', 'EON', 'IDENT', 'FORGE', 'NUR', 'FERRY', 'STASH', 'REDLINE', 'ORION', 'ASTRA', 'BENCH', 'Kelmo', 'Code Canvas'];
const DIRS = [
  ['LUCID', 'lucid-web/i18n', 'js'],
  ['CORTEX site', 'cortex/site-src/public/i18n', 'json'],
  ['CORTEX desk', 'cortex/desk-src/app/i18n', 'json'],
  ['PRISM', 'prism/desk-src/app/i18n', 'json'],
  ['EON web', 'eon-web/i18n', 'js'],
  ['EON android', 'eon-android-src/www/i18n', 'js'],
  ['SENTRIX', 'sentrix-desk-src/public/i18n', 'json'],
];
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const namesIn = (key) => NAMES.filter((n) => new RegExp('(^|[^\\p{L}\\p{N}])' + escRe(n) + '($|[^\\p{L}\\p{N}])', 'u').test(key));
const readJson = (f) => { const d = JSON.parse(fs.readFileSync(f, 'utf8')); const o = {}; for (const [k, v] of Object.entries(d)) if (typeof v === 'string') o[k] = v; return o; };
/* LUCID nests one level deeper than EON: window.LUCIDTR["yi"] = { ... }, so a reader that stops at the
   window's own object reads no pack at all and reports clean on 104 packs it never opened. That is how the
   first run of this gate missed three Yiddish cells, so the walk goes to the strings wherever they sit. */
const readJs = (f) => {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
  const o = {};
  const walk = (v, depth) => {
    if (!v || typeof v !== 'object' || depth > 3) return;
    for (const [k, s] of Object.entries(v)) {
      if (typeof s === 'string') o[k] = s;
      else if (s && typeof s === 'object') walk(s, depth + 1);
    }
  };
  for (const v of Object.values(ctx.window)) walk(v, 0);
  return o;
};

const debtPath = opt('debt', 'tools/release/i18n-product-names-debt.json');
let debt = { cells: {} };
if (fs.existsSync(debtPath)) { try { debt = JSON.parse(fs.readFileSync(debtPath, 'utf8')); } catch (e) { console.log(`COULD-NOT-RUN: ${debtPath} is not valid JSON (${e.message})`); process.exit(3); } }
const debtCells = debt.cells || {};

let packsFound = 0, packsRead = 0, cellsWithName = 0, absent = 0;
const bad = [];
for (const [product, dir, kind] of DIRS) {
  if (!fs.existsSync(dir)) { absent++; continue; }
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(kind === 'json' ? '.json' : '.js') && !/^en\./.test(f));
  packsFound += files.length;
  for (const f of files) {
    const locale = f.replace(/\.(json|js)$/, '');
    let d; try { d = kind === 'json' ? readJson(dir + '/' + f) : readJs(dir + '/' + f); packsRead++; } catch { continue; }
    for (const [k, v] of Object.entries(d)) {
      const names = namesIn(k);
      if (!names.length) continue;
      cellsWithName++;
      const missing = names.filter((n) => !v.includes(n));
      if (!missing.length) continue;
      const id = `${product}|${locale}|${k}`;
      if (debtCells[id]) continue;
      bad.push({ product, locale, key: k, value: v, missing });
    }
  }
}
if (argv.includes('--fault')) {
  bad.push({ product: 'FAULT', locale: 'xx', key: 'Welcome to PRISM', value: 'ברוכים הבאים', missing: ['PRISM'] });
}
console.log(`product names: ${packsRead} of ${packsFound} pack(s) read across ${DIRS.length - absent} product(s)${absent ? `, ${absent} product tree(s) not in this checkout` : ''}; ${cellsWithName} cell(s) name a product`);
if (!packsRead) { console.log('COULD-NOT-RUN: no pack was read, so nothing was checked. A skip is not a pass.'); process.exit(3); }
const perProduct = {};
for (const b of bad) perProduct[b.product] = (perProduct[b.product] || 0) + 1;
if (bad.length) {
  console.log(`FAIL: ${bad.length} value(s) do not carry the product name they translate:`);
  for (const b of bad.slice(0, 40)) console.log(`  ${b.product} ${b.locale} ${JSON.stringify(b.key).slice(0, 60)} -> ${JSON.stringify(String(b.value).slice(0, 60))} (drops ${b.missing.join(', ')})`);
  if (bad.length > 40) console.log(`  ... and ${bad.length - 40} more`);
  console.log('  A name stays exactly as written, in Latin, in every language. Fix the value; do not add it to the debt.');
  process.exit(1);
}
console.log(`ok: every product name survives as written; ${Object.keys(debtCells).length} recorded exception(s) in ${debtPath}`);
process.exit(0);
