// i18n coverage: every locale a product offers, in one of three states.
//   produced    - the pack carries values for that locale
//   declared    - the product declares it as an English fallback, with a reason
//   unreachable - the translation route has no vocabulary for the language at all
// The route vocabulary is checked in (translation-route-languages.json) with its provenance, because it
// comes from the provider, not from us. Anything not in it is reported, never assumed to work.
//
// READ THE "unreachable" COLUMN FOR WHAT IT IS: it means the route has no code for the language. It
// does not mean the pack is empty or English. EON's fourteen unreachable locales held 88 English
// values between them, not 590, because the Android packs already carry them. The honest measure of
// the gap is English-identical values per locale, which is a separate count; reading this column as
// "590 strings missing" is a mistake this comment exists to prevent.
import { fileURLToPath } from 'node:url';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { sourceCountDefects } from './i18n_plural_forms.mjs';

/* The repository, not a scratch copy of it. This read '/tmp/m15' - somebody's working directory on the day it
   was written - so the gate either crashed or, on a machine that had that path, measured a tree nobody ships.
   A gate that reads a stale copy is worse than one that cannot run: it answers about bytes that are not here. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ALIAS = { jw: 'jv', fil: 'tl', nb: 'no' };
const base = (c) => { const b = String(c).split('-')[0]; return ALIAS[b] || b; };

const ROUTE = new Set(JSON.parse(read('tools/release/translation-route-languages.json')).languages);

function jsonPacks(dir, skip = []) {
  const out = new Map();
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!f.endsWith('.json') || skip.includes(f)) continue;
    out.set(f.replace('.json', ''), JSON.parse(fs.readFileSync(path.join(ROOT, dir, f), 'utf8')));
  }
  return out;
}
function jsPacks(dir, g, skip = []) {
  const out = new Map();
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!f.endsWith('.js') || skip.includes(f)) continue;
    const c = { window: {} }; vm.createContext(c);
    try { vm.runInContext(fs.readFileSync(path.join(ROOT, dir, f), 'utf8'), c); } catch (e) { continue; }
    const T = c.window[g] || {}; const k = Object.keys(T)[0]; if (k) out.set(k, T[k]);
  }
  return out;
}
function declared(file) {
  try { const r = JSON.parse(read(file)); return new Set(((r.declared_english_fallback || {}).locales || []).map((x) => base(x.code))); } catch (e) { return new Set(); }
}

/* Each product's packs are read when its own row is built. A product whose packs are not here then becomes a
   NOT MEASURED row carrying the reason, instead of an exception thrown while the module loads - which is what
   FORGE site did: it read forge-site/i18n at the top of the file, so the census died before printing a single
   row and every other product's numbers went with it. A census that cannot name one product must still name the
   others. */
const PRODUCTS = [];
const notMeasured = [];
function measure(name, build, originFile) {
  try {
    const [codes, packs] = build();
    PRODUCTS.push([name, codes, packs, originFile]);
  } catch (e) {
    notMeasured.push([name, 'its packs could not be read here: ' + String((e && e.message) || e).slice(0, 100)]);
  }
}

measure('PRISM', () => {
  const idx = JSON.parse(read('prism/desk-src/app/i18n/index.json'));
  return [(idx.languages || []), jsonPacks('prism/desk-src/app/i18n', ['index.json'])];
}, 'tools/release/prism-i18n-origin.json');

measure('LUCID', () => {
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(read('lucid-web/i18n.js'), ctx);
  return [(ctx.window.LUCID_LANGS || []).map((x) => x[0]), jsPacks('lucid-web/i18n', 'LUCIDTR', ['folder-seeds.js', 'en.js'])];
}, 'tools/release/lucid-web-i18n-origin.json');

measure('EON', () => {
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(read('eon-web/i18n/index.js'), ctx);
  return [(ctx.window.EONLANGS || []).map((x) => x[0]), jsPacks('eon-web/i18n', 'EONTR', ['index.js', 'provenance.js'])];
}, 'tools/release/eon-web-i18n-origin.json');

measure('CORTEX desk', () => [
  fs.readdirSync(path.join(ROOT, 'cortex/desk-src/app/i18n')).filter((f) => f.endsWith('.json') && !['index.json', 'notice.json', 'origin.json'].includes(f)).map((f) => f.replace('.json', '')),
  jsonPacks('cortex/desk-src/app/i18n', ['index.json', 'notice.json', 'origin.json']),
], 'cortex/desk-src/app/i18n-origin.json');

/* A product whose packs are not in this tree is a row, not an absence. Leaving ORION out of this list made the
   census report five products' worth of coverage with nothing saying a sixth existed: a reader concludes the
   fleet is covered, which is a green about a tree this census never read. It answers NOT MEASURED, never 0,
   and carries the same reason tools/i18n/source-gate.py gives for the same product. */
const NOT_MEASURED = [
  ['ORION', 'packs live in aethongroup/orion-web, not in this tree'],
  /* FORGE site sat in the measured list and read forge-site/i18n at module load, so the whole census threw
     before printing a row. Its packs are not in this tree either; the same rule that keeps ORION a row keeps
     FORGE a row, rather than a crash that hides every other product's numbers. */
  ['FORGE site', 'packs live in aethongroup/forge-site; there is no forge-site/i18n in this tree'],
];

/* PRISM's ar and en live in the page's inline dictionaries, not in a file pack, so they are produced
   without a pack on disk. Named here rather than inferred from an absence. */
const INLINE = { PRISM: new Set(['ar', 'en', 'fx', 'kf']) };

/* Count strings are the one place where a full pack can still be wrong: a plural is one phrase in several
   states, and the states belong to the language. LUCID writes its counts into the sentences themselves
   ("0 tokens", "1 tokens", "3 files"), so no locale can show its own plural forms; ORION keys its form sets
   one/other/zero, so Arabic cannot say the dual or the few. Both are source defects, both are counted here
   rather than in a commit message, and the rule itself lives in i18n_plural_forms.mjs so the gate and this
   table cannot drift apart. The locale set used for the category comparison is the product's own, because a
   product that ships no three-category language has no such defect. */
const pluralRows = [];
const unionUnreachable = new Set();
console.log('locale state per product: produced / declared / unreachable\n');
for (const [name, codes, packs, originFile] of PRODUCTS) {
  const decl = declared(originFile);
  const rows = { produced: [], declared: [], unreachable: [] };
  for (const code of [...new Set(codes.map(base))].filter((c) => c !== 'en')) {
    const pack = [...packs.entries()].find(([k]) => base(k) === code)?.[1];
    const hasValues = (INLINE[name] && INLINE[name].has(code)) || (pack && Object.entries(pack).some(([k, v]) => typeof v === 'string' && v.trim() && v.trim() !== k.trim()));
    if (decl.has(code)) rows.declared.push(code);
    else if (!ROUTE.has(code)) { rows.unreachable.push(code); unionUnreachable.add(code); }
    else if (hasValues) rows.produced.push(code);
    else rows.unreachable.push(code);          // route claims it, nothing produced: still not reachable today
  }
  console.log(`${name.padEnd(12)} offered ${String(rows.produced.length + rows.declared.length + rows.unreachable.length).padStart(3)}  produced ${String(rows.produced.length).padStart(3)}  declared ${String(rows.declared.length).padStart(2)}  unreachable ${String(rows.unreachable.length).padStart(2)}`);
  if (rows.declared.length) console.log(`             declared: ${rows.declared.join(' ')}`);
  if (rows.unreachable.length) console.log(`             unreachable: ${rows.unreachable.join(' ')}`);
  /* The English key list is the product's own: these products key their packs by the English string, so the
     keys of the packs are the sentences the product asks for. A product with no English pack (EON) is measured
     from the union of its packs, which cannot see a key no pack carries yet - stated, not assumed. */
  const keySet = new Set();
  for (const pack of packs.values()) for (const k of Object.keys(pack || {})) if (typeof pack[k] === 'string' && /[A-Za-z]/.test(k)) keySet.add(k);
  const entries = [...keySet].map((k) => ({ key: k, value: k }));
  const allDefs = sourceCountDefects(entries, [...new Set(codes.map(base))], name);
  const defs = allDefs.filter((d) => !d.ruled);
  const ruledN = allDefs.filter((d) => d.ruled).length;
  const by = { 'literal-count-set': 0, 'bare-count-template': 0, 'form-set-missing-categories': 0, 'icu-missing-categories': 0 };
  for (const d of defs) by[d.kind] = (by[d.kind] || 0) + 1;
  const affected = new Set();
  for (const d of defs) if (d.kind === 'form-set-missing-categories') for (const x of d.strings) affected.add(x.split(' ')[0]);
  pluralRows.push([name, defs.length, by]);
  console.log(`             count strings that cannot carry a language's plural forms: ${String(defs.length).padStart(3)}`
    + `  (literal sets ${by['literal-count-set']}, bare templates ${by['bare-count-template']}, form sets missing categories ${by['form-set-missing-categories']}, ICU missing categories ${by['icu-missing-categories']})`
    + (affected.size ? `  locales affected: ${affected.size}` : '')
    + (ruledN ? `  (+${ruledN} ruled not-a-plural: tools/release/i18n-count-strings-ruled.json)` : ''));
}
for (const [name, why] of [...NOT_MEASURED, ...notMeasured]) console.log(`${name.padEnd(12)} NOT MEASURED: ${why}`);
{
  const tot = pluralRows.reduce((a, r) => a + r[1], 0);
  console.log(`\ncount strings that cannot carry plural forms: ${tot} across ${pluralRows.filter((r) => r[1]).length} of ${pluralRows.length} product(s) measured here`
    + (tot ? ' (' + pluralRows.filter((r) => r[1]).map(([n, c]) => n + ' ' + c).join(', ') + ')' : ''));
  console.log('  These are source shapes, not translations: a number written into a sentence, or a form set keyed one/other/zero. A locale cannot fix one, and no key count sees it.');
}
const allNot = [...NOT_MEASURED, ...notMeasured];
console.log(`\nproducts: ${PRODUCTS.length + allNot.length}  measured here: ${PRODUCTS.length}  not measured here: ${allNot.length}`
  + (allNot.length ? ' (' + allNot.map(([n]) => n).join(', ') + ')' : ''));
console.log('\nlanguages unreachable in at least one product: ' + [...unionUnreachable].sort().join(' '));
console.log(`route vocabulary: ${ROUTE.size} language codes (tools/release/translation-route-languages.json)`);
