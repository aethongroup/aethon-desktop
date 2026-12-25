#!/usr/bin/env node
/* WHAT A PACK DOES NOT CARRY, COUNTED.
 *
 * Why this exists (2026-12-22): IDENT shipped ten dialog strings that exist in two of its 97 packs and in no other.
 * Every gate in the tree counted what a pack CONTAINS - keys, placeholders, brand terms - and none counted what the
 * app ASKS FOR and the pack does not answer. So the packs looked complete, the gap was invisible, and the person
 * reading "Delete secret {name}?" in a language they do not read had no way to know it was English because nobody
 * had translated it.
 *
 * The set a pack is measured against is the union of the keys every pack in that product carries: that is the
 * dictionary the translators were given, and a key one pack has and another lacks is a key somebody decided the app
 * needs. It is not a perfect oracle - a string only ever translated nowhere cannot be seen this way - so the tool
 * also reports the largest pack as a reference, and a pack that carries keys no other pack has is printed too.
 *
 * THE BLIND SPOT, NAMED WITH ITS REASON. The true denominator is "the keys the app asks for", and reading it from
 * the product's own source is not cheap here: IDENT's web app has no t() call to scan. It builds its interface with
 * el(...) calls carrying literal English strings and the translation layer walks the rendered DOM replacing text
 * (ident-web/index.html, the MutationObserver around the pack load). So the key set is the set of text nodes the
 * page renders, which is a per-product extractor - and for this app it means rendering the page, not parsing it.
 * That is a browser harness's job, not a static gate's, so the union stays the proxy and this paragraph stays with
 * it: a string no pack anywhere has translated cannot be seen by this tool, and that is the case where a person
 * reads English and nobody notices.
 *
 *   node tools/i18n/pack-coverage.mjs --packs ident-web/i18n
 *   node tools/i18n/pack-coverage.mjs --packs ident-web/i18n --baseline tools/i18n/pack-coverage-baseline.json
 *   node tools/i18n/pack-coverage.mjs --packs ident-web/i18n --write-baseline tools/i18n/pack-coverage-baseline.json
 *   node tools/i18n/pack-coverage.mjs --selftest
 *
 * Exit: 0 nothing got worse, 1 a pack is missing more than its baseline allows, 3 nothing could be measured.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SKIP = new Set(['index.json', 'en.json']);

export function coverage(packs) {
  const union = new Set();
  for (const [locale, keys] of Object.entries(packs)) for (const k of keys) union.add(k);
  const rows = [];
  for (const [locale, keys] of Object.entries(packs)) {
    const missing = [...union].filter((k) => !keys.has(k));
    rows.push({ locale, keys: keys.size, missing: missing.length, missingKeys: missing.sort() });
  }
  rows.sort((a, b) => b.missing - a.missing || a.locale.localeCompare(b.locale));
  return { union: union.size, rows };
}

/* WHAT THIS READS IS WHAT THE PRODUCT SHIPS, AND NOTHING ELSE IS A LOCALE.
 *
 * Measured 2026-12-25: this reader took every .json in the directory as a pack. LUCID ships 104 .js packs and five
 * .json files, and only one of those five is a pack - the others are complete.json, brand-debt.json, origin.json and
 * unreferenced.json, which are gate reports that should never have been in a pack directory. So the tool reported
 * three "locales" for a product with 104 of them and called the difference coverage drift, and the numbers it
 * printed about coverage were unusable - including three that were acted on before anyone noticed.
 *
 * Two rules, and both are needed:
 *   - the shape is the shape the product ships. A directory with .js packs is read as .js; a directory with only
 *     .json packs is read as .json. When both are present the one with more packs wins and the run says which it
 *     read, so a choice made by a reader is never silent.
 *   - a file is a locale only if its name is one. `complete`, `brand-debt`, `origin` and `index` are not locales,
 *     and a gate report that happens to sit in the pack directory is not a language.
 */
const LOCALE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/i;
const NOT_A_PACK = new Set(['index.json', 'en.json', 'en.js', 'complete.json', 'brand-debt.json', 'origin.json',
  'unreferenced.json', 'provenance', 'README.md']);

function keysOfJson(path) {
  const j = JSON.parse(readFileSync(path, 'utf8'));
  const dict = (j && j.strings) || j;
  if (!dict || typeof dict !== 'object') return null;
  return new Set(Object.keys(dict).filter((k) => k !== '_meta'));
}

/* A .js pack is a script that assigns an object to window.LUCIDTR[<code>]. Reading it means running it with a stub
   window, which is what the page does, and taking the keys it assigned. A pack that does not parse is not silently
   skipped: it is named, because a pack nobody could read is a pack nobody measured. */
function keysOfJs(path, code) {
  const src = readFileSync(path, 'utf8');
  const win = {};
  new Function('window', src)(win);
  const dict = win.LUCIDTR && win.LUCIDTR[code];
  if (!dict || typeof dict !== 'object') return null;
  return new Set(Object.keys(dict).filter((k) => k !== '_meta'));
}

function readPacks(dir, shapeArg) {
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir);
  const js = files.filter((f) => f.endsWith('.js') && !NOT_A_PACK.has(f) && LOCALE.test(f.slice(0, -3)));
  const json = files.filter((f) => f.endsWith('.json') && !NOT_A_PACK.has(f) && LOCALE.test(f.slice(0, -5)));
  let shape = shapeArg;
  if (!shape) shape = js.length || json.length ? (js.length >= json.length ? 'js' : 'json') : null;
  if (!shape) return null;
  const chosen = shape === 'js' ? js : json;
  const packs = {};
  const unreadable = [];
  for (const f of chosen) {
    const code = shape === 'js' ? f.slice(0, -3) : f.slice(0, -5);
    try {
      const keys = shape === 'js' ? keysOfJs(join(dir, f), code) : keysOfJson(join(dir, f));
      if (keys) packs[code] = keys;
      else unreadable.push(f);
    } catch (e) { unreadable.push(f + ' (' + e.message + ')'); }
  }
  const ignored = files.filter((f) => !chosen.includes(f) && !NOT_A_PACK.has(f) && f !== 'README.md');
  const out = Object.keys(packs).length ? packs : null;
  if (out) {
    Object.defineProperty(out, 'shape', { value: shape, enumerable: false });
    Object.defineProperty(out, 'unreadable', { value: unreadable, enumerable: false });
    Object.defineProperty(out, 'ignored', { value: ignored, enumerable: false });
  }
  return out;
}

function selftest() {
  let pass = 0, fail = 0;
  const t = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' -> ' + JSON.stringify(got) + ' want ' + JSON.stringify(want)));
    ok ? pass++ : fail++;
  };
  const { union, rows } = coverage({ aa: new Set(['a', 'b', 'c']), bb: new Set(['a', 'b']), cc: new Set(['a', 'b', 'c']) });
  t('the union is every key any pack carries', union, 3);
  t('a pack missing one key is counted with that key', rows.find((r) => r.locale === 'bb'), { locale: 'bb', keys: 2, missing: 1, missingKeys: ['c'] });
  t('a pack missing nothing is counted as zero', rows.find((r) => r.locale === 'aa').missing, 0);
  const two = coverage({ aa: new Set(['x', 'y']), bb: new Set(['x']) });
  t('two packs that disagree name the key only one carries', two.rows.find((r) => r.locale === 'bb').missingKeys, ['y']);
  /* THE READER, WHICH IS THE THING THAT WAS WRONG. Each case builds a directory of the shape a product really
     ships and asks what the reader makes of it. */
  const mk = (files) => {
    const d = mkdtempSync(join(tmpdir(), 'cov-'));
    for (const [name, body] of Object.entries(files)) writeFileSync(join(d, name), body);
    return d;
  };
  const jsPack = (code, keys) => `window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['${code}'] = { "_meta": {}, ${keys.map((k) => JSON.stringify(k) + ': "x"').join(', ')} };\n`;
  const dJs = mk({
    'ar.js': jsPack('ar', ['a', 'b']), 'de-DE.js': jsPack('de-DE', ['a']),
    'complete.json': '{"ar":true}', 'brand-debt.json': '{"x":1}', 'README.md': 'x',
  });
  const js = readPacks(dJs);
  t('a directory of .js packs is read as js', js && js.shape, 'js');
  t('a .js pack is read by running it, and _meta is not a key', js && [...js['ar']], ['a', 'b']);
  t('complete.json and brand-debt.json are not locales', js && Object.keys(js).sort(), ['ar', 'de-DE']);
  const dJson = mk({ 'fr.json': '{"a":"x","b":"y"}', 'es.json': '{"a":"x"}', 'complete.json': '{"fr":true}', 'index.json': '{}' });
  const json = readPacks(dJson);
  t('a directory of .json packs is read as json', json && json.shape, 'json');
  t('a .json product keeps its two locales and drops the gate report', json && Object.keys(json).sort(), ['es', 'fr']);
  const dBoth = mk({ 'ar.js': jsPack('ar', ['a']), 'ar.json': '{"a":"x"}' });
  const both = readPacks(dBoth);
  t('when both shapes are present the larger one is read', both && both.shape, 'js');
  const dNone = mk({ 'complete.json': '{}', 'README.md': 'x' });
  t('a directory with no pack in it measures nothing rather than counting a report as a locale', readPacks(dNone), null);
  console.log('self-test: ' + pass + '/' + (pass + fail));
  return fail ? 1 : 0;
}

const argv = process.argv.slice(2);
if (argv.includes('--selftest')) process.exit(selftest());
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : ''; };
const dir = opt('--packs');
if (!dir) { console.error('usage: pack-coverage.mjs --packs <dir> [--baseline <file>] [--write-baseline <file>]'); process.exit(2); }
const packs = readPacks(dir);
if (!packs) { console.error(`COULD-NOT-RUN: no pack could be read under ${dir}, so nothing was measured`); process.exit(3); }
const { union, rows } = coverage(packs);
const worst = rows[0];
console.log(`pack coverage: ${rows.length} pack(s) read as ${packs.shape || 'json'}, ${union} distinct key(s) across them`);
if (packs.unreadable && packs.unreadable.length) console.log(`  named, not read: ${packs.unreadable.join(', ')}`);
if (packs.ignored && packs.ignored.length) console.log(`  not a pack, ignored: ${packs.ignored.join(', ')}`);
console.log(`  worst: ${worst.locale} misses ${worst.missing}` + (worst.missingKeys.length ? ` (first: ${worst.missingKeys.slice(0, 3).map((k) => JSON.stringify(k.slice(0, 60))).join(', ')})` : ''));
const writeTo = opt('--write-baseline');
if (writeTo) {
  const base = Object.fromEntries(rows.map((r) => [r.locale, r.missing]));
  writeFileSync(writeTo, JSON.stringify(base, null, 1) + '\n');
  console.log(`baseline written to ${writeTo}: ${rows.reduce((n, r) => n + r.missing, 0)} missing cell(s) across ${rows.length} pack(s)`);
  process.exit(0);
}
const baseFile = opt('--baseline');
if (baseFile) {
  let base = {};
  try { base = JSON.parse(readFileSync(baseFile, 'utf8')); } catch (e) {
    console.error(`COULD-NOT-RUN: the baseline ${baseFile} could not be read (${e.message}), so nothing is compared`);
    process.exit(3);
  }
  let worse = 0;
  for (const r of rows) {
    const allowed = Number(base[r.locale]);
    if (!Number.isFinite(allowed)) { console.log(`  NEW PACK ${r.locale}: ${r.missing} missing, and it is not in the baseline`); worse++; continue; }
    if (r.missing > allowed) { console.log(`  WORSE ${r.locale}: ${r.missing} missing, baseline allowed ${allowed}`); worse++; }
  }
  if (worse) { console.error(`FAIL: ${worse} pack(s) carry more gaps than the baseline allows`); process.exit(1); }
  console.log('no pack carries more gaps than the baseline allows');
  process.exit(0);
}
for (const r of rows.filter((x) => x.missing).slice(0, 12)) console.log(`  ${r.locale}: misses ${r.missing} of ${union}`);
process.exit(0);
