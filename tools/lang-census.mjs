#!/usr/bin/env node
/* lang-census.mjs - how much of LUCID each language actually has.
 *
 * A language is complete only when every key in i18n-src.json is present in its file. Nothing else
 * counts: not the file existing, not a length check, not a spot check of one string. A missing key
 * falls back to the English text, which is why a partial language still works - and why a partial
 * language must never be reported as done.
 *
 * Usage
 *   node tools/lang-census.mjs                  table, every language file
 *   node tools/lang-census.mjs --json           machine-readable
 *   node tools/lang-census.mjs --lang de        one language
 *   node tools/lang-census.mjs --gate           exit 1 on anything that would make the census lie:
 *                                               an unparseable pack, a key that is not in the source
 *                                               list, a language marked complete in
 *                                               i18n/complete.json that is not, or a corpus smaller
 *                                               than the floor (a scan that walked nothing must fail)
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import vm from 'node:vm';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);
const ROOT = arg('root', 'lucid-web');
const FLOOR = Number(arg('floor', '200'));

const src = JSON.parse(readFileSync(join(ROOT, 'i18n-src.json'), 'utf8'));
const KEYS = src.keys;
const KEY_SET = new Set(KEYS);
const TOTAL = KEYS.length;
if (!TOTAL) { console.log('FAIL: i18n-src.json has no keys - a census of nothing is not a clean census'); process.exit(1); }
if (TOTAL < FLOOR) { console.log(`FAIL: ${TOTAL} keys is under the floor of ${FLOOR} - the source list is not what it should be`); process.exit(1); }

const dir = join(ROOT, 'i18n');
const files = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.js')).sort() : [];
const rows = [];
for (const f of files) {
  const code = basename(f, '.js');
  const sandbox = { window: {} };
  let err = '';
  try { vm.runInNewContext(readFileSync(join(dir, f), 'utf8'), sandbox, { timeout: 1000 }); }
  catch (e) { err = e.message; }
  const pack = (sandbox.window.LUCIDTR && sandbox.window.LUCIDTR[code]) || {};
  /* English is the source: every key IS the English text, so it is complete by definition and there
     is nothing to translate into it. Any other language has to carry every key to count. */
  const present = code === 'en' ? TOTAL : KEYS.filter(k => typeof pack[k] === 'string' && pack[k].trim() !== '').length;
  const extra = Object.keys(pack).filter(k => !KEY_SET.has(k));
  /* pack travels with the row: the gate's value checks read it, and a check that iterates an absent
     object passes everything while looking like it ran. */
  rows.push({ code, present, total: TOTAL, missing: TOTAL - present, complete: present === TOTAL, extra, err, pack });
}

const want = arg('lang', null);
const shown = want ? rows.filter(r => r.code === want) : rows;
const completeFile = join(dir, 'complete.json');
/* Two sources of "this language is claimed complete", because either one alone leaves the gate
   checking nothing: complete.json, and window.LUCID_HAVE in i18n.js - the list the picker actually
   offers. complete.json said ["en"] while the picker was offering ar-EG and ar-SA as complete, so
   the completeness check covered English and nothing else; emptying every pack still passed. */
function haveList() {
  const t = readFileSync(join(ROOT, 'i18n.js'), 'utf8');
  const m = t.match(/window\.LUCID_HAVE\s*=\s*\[([^\]]*)\]/s);
  return m ? m[1].split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean) : [];
}
let fromFile = [];
if (existsSync(completeFile)) fromFile = JSON.parse(readFileSync(completeFile, 'utf8')).languages || [];
else console.log(`note: ${completeFile} does not exist, so this run counts only the languages i18n.js offers`);
const declared = [...new Set([...fromFile, ...haveList()])];
if (has('gate') && declared.filter(c => c !== 'en').length === 0) {
  console.log('FAIL: nothing is claimed complete and no pack is offered - this gate would pass on an empty reading');
  process.exit(1);
}

if (has('json')) {
  console.log(JSON.stringify({ total: TOTAL, floor: FLOOR, languages: shown, declared, declaredIncomplete: declared.filter(c => !(rows.find(r => r.code === c) || {}).complete) }, null, 1));
} else {
  console.log(`keys: ${TOTAL}   languages: ${rows.length}   floor: ${FLOOR}`);
  for (const r of shown) {
    const state = r.err ? 'ERROR ' + r.err : (r.complete ? 'complete' : `${r.present}/${r.total}`);
    console.log(`  ${r.code.padEnd(8)} ${state}${r.extra.length ? `   (+${r.extra.length} keys not in the source list)` : ''}`);
  }
  const done = rows.filter(r => r.complete).length;
  console.log(`${done} of ${rows.length} languages complete; ${rows.length - done} fall back to English key by key`);
}

if (has('gate')) {
  let bad = 0;
  for (const r of rows) {
    if (r.err) { console.log(`FAIL ${r.code}: the pack does not parse - ${r.err}`); bad++; }
    if (r.extra.length) { console.log(`FAIL ${r.code}: ${r.extra.length} key(s) not in i18n-src.json, so no census can see them`); bad++; }
  }
  for (const c of declared) {
    const r = rows.find(x => x.code === c);
    if (!r) { console.log(`FAIL ${c} is declared complete but has no file`); bad++; }
    else if (!r.complete) { console.log(`FAIL ${c} is declared complete with ${r.present}/${r.total} keys`); bad++; }
  }
  for (const c of arg('require-complete', '').split(',').filter(Boolean)) {
    const r = rows.find(x => x.code === c);
    if (!r || !r.complete) { console.log(`FAIL ${c} is required to be complete and is not (${r ? r.present + '/' + r.total : 'no file'})`); bad++; }
  }
  /* Product names stay Latin in every language. Where the English source names a product, the pack
     value must carry that same Latin name: a transliteration into Cyrillic, Devanagari, Han or Arabic
     is a fault, however natural it reads to whoever wrote it. The words around it translate. */
  const BRANDS = ['CORTEX', 'PRISM', 'EON', 'ORION', 'SENTRIX', 'LUCID', 'FORGE', 'REDLINE', 'DATUM'];
  let brandBad = 0;
  for (const r of rows) {
    for (const [key, val] of Object.entries(r.pack || {})) {
      for (const b of BRANDS) {
        const re = new RegExp('\\b' + b + '\\b', 'i');
        if (re.test(key) && !re.test(String(val))) { console.log(`FAIL ${r.code}: ${b} is not Latin in "${key.slice(0, 40)}"`); brandBad++; }
      }
    }
  }
  /* The old company name must not survive in a translated value after the English was renamed. The
     English is what gets edited; the translations are what nobody reads, so the stale name lives on
     there for months. */
  for (const r of rows) {
    for (const [key, val] of Object.entries(r.pack || {})) {
      if (/\bAETHON\b/i.test(String(val))) { console.log(`FAIL ${r.code}: the old company name is still in "${key.slice(0, 40)}"`); brandBad++; }
    }
  }
  if (!brandBad) console.log('  product names stay Latin in every pack, and the old company name is gone');
  bad += brandBad;
  /* ---- the faults that make a translated file look finished when it is not ----
     Three classes, each found on a sibling product today:
     1. placeholder junk left where a word should be (U+FFFD, runs of ?, box glyphs, %s, {0}, TODO...);
     2. a string in the wrong script for that language (Telugu in a Gujarati file), with the exemptions
        that make the check usable: Latin is always allowed, ZWNJ/ZWJ are ordinary letters in Indic
        text, and U+0964/U+0965 DANDA is the shared full stop of Punjabi and Bengali, not Devanagari;
     3. a value byte-identical to its English key, which on a non-Latin language is untranslated text
        sitting in plain sight. Brand-only and single-word keys are exempt. */
  const SCRIPTS = [
    ['arabic', /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/],
    ['hebrew', /[\u0590-\u05FF]/], ['greek', /[\u0370-\u03FF]/], ['cyrillic', /[\u0400-\u04FF]/],
    ['devanagari', /[\u0900-\u097F]/], ['bengali', /[\u0980-\u09FF]/], ['gurmukhi', /[\u0A00-\u0A7F]/],
    ['gujarati', /[\u0A80-\u0AFF]/], ['tamil', /[\u0B80-\u0BFF]/], ['telugu', /[\u0C00-\u0C7F]/],
    ['kannada', /[\u0C80-\u0CFF]/], ['malayalam', /[\u0D00-\u0D7F]/], ['sinhala', /[\u0D80-\u0DFF]/],
    ['thai', /[\u0E00-\u0E7F]/], ['lao', /[\u0E80-\u0EFF]/], ['myanmar', /[\u1000-\u109F]/],
    ['georgian', /[\u10A0-\u10FF]/], ['ethiopic', /[\u1200-\u137F]/], ['khmer', /[\u1780-\u17FF]/],
    ['kana', /[\u3040-\u30FF]/], ['han', /[\u4E00-\u9FFF\u3400-\u4DBF]/], ['hangul', /[\uAC00-\uD7AF\u1100-\u11FF]/],
    ['armenian', /[\u0530-\u058F]/]
  ];
  const PRIMARY = { ar: 'arabic', 'ar-SA': 'arabic', 'fa-IR': 'arabic', 'ur-PK': 'arabic', 'ps-AF': 'arabic', 'sd-PK': 'arabic', 'ug-CN': 'arabic',
    'he-IL': 'hebrew', 'el-GR': 'greek', 'ru-RU': 'cyrillic', 'uk-UA': 'cyrillic', 'bg-BG': 'cyrillic', 'sr-RS': 'cyrillic', 'mk-MK': 'cyrillic',
    'be-BY': 'cyrillic', 'kk-KZ': 'cyrillic', 'ky-KG': 'cyrillic', 'tg-TJ': 'cyrillic', 'mn-MN': 'cyrillic',
    'hi-IN': 'devanagari', 'mr-IN': 'devanagari', 'ne-NP': 'devanagari', 'bn-BD': 'bengali', 'pa-IN': 'gurmukhi', 'gu-IN': 'gujarati',
    'ta-IN': 'tamil', 'te-IN': 'telugu', 'kn-IN': 'kannada', 'ml-IN': 'malayalam', 'si-LK': 'sinhala', 'th-TH': 'thai', 'lo-LA': 'lao',
    'my-MM': 'myanmar', 'ka-GE': 'georgian', 'am-ET': 'ethiopic', 'km-KH': 'khmer', 'ja-JP': 'kana', 'zh-CN': 'han', 'zh-TW': 'han',
    'ko-KR': 'hangul', 'hy-AM': 'armenian' };
  const ALLOWED_EXTRA = /[\u200C\u200D\u0964\u0965]/;   /* ZWNJ, ZWJ, danda, double danda */
  const PLACE = [/\uFFFD/, /[\u25A1\u25A0\u25AF]/, /\?{3,}/, /\{\{|\}\}|\{\d+\}/, /%[sd](?![a-z])/];
  const PLACE_WORDS = /\b(TODO|TBD|XXX|undefined|lorem ipsum)\b/;   /* case-sensitive on purpose: Spanish and Galician "todo" */
  const brandOnly = (k) => { const w = String(k).trim().split(/\s+/); return w.length <= 2 && /^[A-Z0-9][\w.+-]*$/.test(w[0] || ''); };
  let fault = 0;
  const perLang = new Map();
  for (const r of rows) {
    if (r.code === 'en') continue;
    /* The script table is keyed by language, so a regional code it does not list falls through to
       latin and then flags every value in the pack as wrong-script. ar-EG did exactly that: 226
       failures, all of them correct Arabic. Resolve the base language before giving up. */
    const primary = PRIMARY[r.code] || PRIMARY[String(r.code).split('-')[0]] || 'latin';
    for (const [key, val] of Object.entries(r.pack || {})) {
      const v = String(val);
      const add = (kind) => { fault++; perLang.set(r.code, (perLang.get(r.code) || 0) + 1); if (perLang.size <= 3 && (perLang.get(r.code) || 0) <= 1) console.log(`FAIL ${r.code} [${kind}] "${key.slice(0, 36)}"`); };
      if (PLACE.some(re => re.test(v)) || PLACE_WORDS.test(v)) { add('placeholder'); continue; }
      const stripped = v.replace(/[A-Za-z\u00C0-\u024F]/g, '').replace(ALLOWED_EXTRA, '');
      let wrong = false;
      for (const [name, re] of SCRIPTS) {
        if (name === primary) continue;
        if (name === 'han' && primary === 'kana') continue;      /* Japanese mixes kanji and kana */
        if (primary === 'han' && name === 'kana') continue;
        if (re.test(stripped)) { wrong = true; break; }
      }
      if (wrong) { add('wrong-script'); continue; }
      if (primary !== 'latin' && v.trim() === String(key).trim() && !brandOnly(key) && String(key).trim().length >= 12) add('untranslated');
    }
  }
  if (!fault) console.log('  no placeholder runs, no wrong-script strings, no untranslated copies');
  else console.log(`  worst: ${[...perLang.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => c + ' ' + n).join(', ')}`);
  bad += fault;
  if (bad) { console.log(`${bad} census gate failure(s)`); process.exit(1); }
  console.log('PASS: every pack parses, every key is in the source list, and no language is called complete without every key');
}
