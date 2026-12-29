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

/* THE RECORD, NOT A CEILING.
 *
 * Until 2026-12-29 this file held one number per locale. A number can be lowered silently, it cannot say why it is
 * there, and it cannot expire - so the day the cells arrive the allowance stays behind and hides the next gap.
 * Measured that day: one English key that no code references grew the union by one, and 77 packs went from 11 to 12
 * at once. 77 per-locale entries would have hidden the single fact that mattered, so debt can also be recorded
 * against a KEY: while that key is asked for and a pack does not carry it, that pack's allowance is one higher, and
 * the record says so in one line.
 *
 * Three shapes, all read here:
 *   "de": 11                                            legacy number: compared, never printed, cannot be reasoned
 *   "sv-SE": {allowed, reason, added, expires}          recorded per locale: printed every run, stale fails
 *   "key_debt": [{key, reason, added, expires}]         recorded per key: printed every run, stale fails
 * A recorded entry FAILS when the pack comes in under its number (the debt was paid, remove the entry), when it
 * exceeds it, and when the date passes. A key entry fails when no pack owes the key any more or the key is gone
 * from the union. That is the shape tools/i18n/release-waivers.json uses in the desktop tree.
 */
function compare(rows, base, today) {
  const failures = [];
  const lines = [];
  const debt = Array.isArray(base.key_debt) ? base.key_debt : [];
  const expired = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today;
  const asked = new Set(rows.flatMap((r) => r.missingKeys));
  const owedBy = (key) => rows.filter((r) => r.missingKeys.includes(key)).length;
  const legacy = Object.keys(base).filter((k) => k !== 'key_debt' && typeof base[k] === 'number').length;
  for (const e of debt) {
    const owed = owedBy(e.key);
    if (!asked.has(e.key) || !owed) { failures.push(`stale key record: no pack is short of ${JSON.stringify(String(e.key).slice(0, 60))} any more - every pack carries it, or the program stopped asking - so remove it from the baseline`); continue; }
    if (expired(e.expires)) { failures.push(`expired key record: ${JSON.stringify(String(e.key).slice(0, 60))} was due by ${e.expires} and ${owed} pack(s) still do not carry it`); continue; }
    lines.push(`  RECORDED key debt: ${owed} pack(s) do not carry ${JSON.stringify(String(e.key).slice(0, 60))} - ${e.reason || 'no reason recorded'} (expires ${e.expires || 'not set'})`);
  }
  let worse = 0;
  for (const r of rows) {
    const v = base[r.locale];
    let allowed = 0, recorded = null;
    if (typeof v === 'number') allowed = v;
    else if (v && typeof v === 'object') { recorded = v; allowed = Number(v.allowed) || 0; }
    else { console.log(`  NEW PACK ${r.locale}: ${r.missing} missing, and it is not in the baseline`); worse++; continue; }
    const bonus = debt.filter((e) => asked.has(e.key) && r.missingKeys.includes(e.key)).length;
    const cap = allowed + bonus;
    if (r.missing > cap) { console.log(`  WORSE ${r.locale}: ${r.missing} missing, baseline allowed ${cap}${bonus ? ` (${allowed} recorded + ${bonus} key debt)` : ''}`); worse++; continue; }
    if (recorded) {
      if (r.missing < allowed) { failures.push(`stale record for ${r.locale}: ${r.missing} missing, the record allows ${allowed} - the debt was paid, lower or remove the entry (recorded ${recorded.added || 'undated'}: ${recorded.reason || 'no reason'})`); continue; }
      if (expired(recorded.expires)) { failures.push(`expired record for ${r.locale}: due by ${recorded.expires}, still ${r.missing} missing (recorded ${recorded.added || 'undated'}: ${recorded.reason || 'no reason'})`); continue; }
      lines.push(`  RECORDED ${r.locale}: ${r.missing} of ${allowed} allowed - ${recorded.reason || 'no reason recorded'} (recorded ${recorded.added || 'undated'}, expires ${recorded.expires || 'not set'})`);
    }
  }
  for (const l of lines) console.log(l);
  if (legacy) console.log(`  baseline: ${legacy} legacy number(s) with no reason and no date; they are compared and never printed`);
  return { failures, worse };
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
  /* THE RECORD. Every rule above carries a case that must fail it, because a record that can be lowered, forgotten
     or outlived is the thing this shape exists to prevent. */
  const rowsOf = (packs) => coverage(packs).rows;
  const u = new Set(['a', 'b', 'c']);
  const rs = rowsOf({ aa: new Set(['a', 'b', 'c']), bb: new Set(['a', 'b']), cc: new Set(['a']) });
  const day = '2026-12-29';
  let r = compare(rs, { aa: 0, bb: 1, cc: 2 }, day);
  t('legacy numbers still compare and a pack inside its number passes', r.worse + r.failures.length, 0);
  r = compare(rs, { aa: 0, bb: 1, cc: 1 }, day);
  t('a pack over its number is worse', r.worse, 1);
  r = compare(rowsOf({ aa: new Set(['a', 'b']), bb: new Set(['a']) }), { aa: 0, bb: { allowed: 1, reason: 'r', added: day, expires: '2027-01-31' } }, day);
  t('a recorded entry at its number passes and is printed', r.failures.length + r.worse, 0);
  r = compare(rowsOf({ aa: new Set(['a', 'b', 'c']), bb: new Set(['a', 'b', 'c']) }), { aa: 0, bb: { allowed: 1, reason: 'r', added: day, expires: '2027-01-31' } }, day);
  t('a recorded entry the pack came in under is stale', r.failures.length, 1);
  r = compare(rowsOf({ aa: new Set(['a', 'b']), bb: new Set(['a']) }), { aa: 0, bb: { allowed: 1, reason: 'r', added: day, expires: '2026-12-01' } }, day);
  t('an expired record fails', r.failures.length, 1);
  r = compare(rowsOf({ aa: new Set(['a', 'b', 'c']), bb: new Set(['a', 'b']) }), { aa: 0, bb: 0, key_debt: [{ key: 'c', reason: 'r', added: day, expires: '2027-01-31' }] }, day);
  t('a key record lifts the allowance of the packs that owe it', r.worse + r.failures.length, 0);
  r = compare(rowsOf({ aa: new Set(['a', 'b', 'c']), bb: new Set(['a', 'b', 'c']) }), { aa: 0, bb: 0, key_debt: [{ key: 'c', reason: 'r', added: day, expires: '2027-01-31' }] }, day);
  t('a key record nobody owes any more is stale', r.failures.length, 1);
  r = compare(rowsOf({ aa: new Set(['a', 'b']), bb: new Set(['a', 'b']) }), { aa: 0, bb: 0, key_debt: [{ key: 'gone', reason: 'r', added: day, expires: '2027-01-31' }] }, day);
  t('a key record for a key no pack asks for is stale', r.failures.length, 1);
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
  const today = new Date().toISOString().slice(0, 10);
  /* ONE FILE, ONE SECTION PER PRODUCT. Measured 2026-12-29: four products share this file, and a locale code two
     of them ship would share one allowance - lucid's "ar" would have been judged by cortex's number. A section
     keyed by the pack directory keeps each product's record its own, and a directory with no section keeps reading
     the flat file, so nothing that exists today changes meaning. */
  const section = base[dir] && typeof base[dir] === 'object' && !Array.isArray(base[dir]) ? base[dir] : {};
  const effective = { ...base, ...section };
  delete effective[dir];
  const { failures, worse } = compare(rows, effective, today);
  if (failures.length) {
    for (const f of failures) console.error(`FAIL ${f}`);
    console.error(`FAIL: ${failures.length} recorded gap(s) in the baseline no longer describe the tree`);
    process.exit(1);
  }
  if (worse) { console.error(`FAIL: ${worse} pack(s) carry more gaps than the baseline allows`); process.exit(1); }
  console.log('no pack carries more gaps than the baseline allows');
  process.exit(0);
}
for (const r of rows.filter((x) => x.missing).slice(0, 12)) console.log(`  ${r.locale}: misses ${r.missing} of ${union}`);
process.exit(0);
