#!/usr/bin/env node
/* The served-pack gate: the app's asked-key list against the pack the site actually serves.
 *
 * Why this exists, in the words of the release gate it implements: a count of keys proves nothing,
 * a comparison against a neighbouring pack proves nothing, and a checkout in the repo proves
 * nothing, because what the person's browser loads is the served file. Features get added after
 * packs are cut, and then a language we call finished silently falls back to English for the new
 * strings. So this fetches the live page's own i18n.js and app.js, builds the list of strings the
 * interface asks for, fetches each served pack, and fails naming the locale and the exact keys.
 *
 * What it reads is the site's own files, and the site is served from this checkout: the packs, i18n.js,
 * app.js and i18n-src.json are all static files under lucid-web/, so a local server over that directory
 * hands the gate exactly the bytes production hands a browser. Reading them from the live site instead
 * cost ten Function invocations per run against the shared free plan, which took every Function on this
 * project down once already. The live site is still reachable, on purpose and never by default.
 *
 * Usage:
 *   python3 -m http.server 8788 --directory lucid-web &     # the site, as the workflow serves it
 *   node tools/release/i18n-served-gate.mjs
 *   node tools/release/i18n-served-gate.mjs --base http://127.0.0.1:8790
 *   node tools/release/i18n-served-gate.mjs --base https://lucid-aethon.pages.dev --allow-remote
 *   node tools/release/i18n-served-gate.mjs --all            # report every served pack, not only the ones the picker offers
 *
 * "Every locale the app offers" is LUCID_HAVE plus LUCID_MACHINE: the picker lists both, so a machine pack that is
 * short is just as broken as a hand-written one, and it is the one nobody is reading.
 *   node tools/release/i18n-served-gate.mjs --selftest       # planted fault: one key removed, expect red
 *
 * Known gaps are carried in tools/release/served-i18n-known.json with a count and an owner, so the run line
 * says whether a red is old or new instead of leaving a reader to guess. The count may only shrink.
 */
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkKeyset, describeKeyset } from './i18n-keyset.mjs';
import { updateRecordLocked } from './record-write.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes('--' + k);
const BASE = opt('base', 'http://127.0.0.1:8788').replace(/\/+$/, '');

/* Known debt, carried rather than hidden. On 11 Dec 2026 this gate was red on every main commit for two
 * hours and nothing said whether that was 94 old gaps or a new one on top of them, which is the same as
 * saying nothing. The gaps are real (22 of the 332 asked strings missing from each SHORT pack) and they
 * belong to the language lane, so they are carried here with a count and an owner, and the count may only
 * shrink: a locale that is not listed, or one whose count grew by one, is red on the push that does it.
 * The entry is removed in the commit that fills the gap. */
/* --known exists for the selftest and for a lane trying a re-record on a scratch copy. The committed path is
   the default, and a run that passes a different file says so in its output. */
const KNOWN_PATH = opt('known', 'tools/release/served-i18n-known.json');
const knownDebt = () => { try { return JSON.parse(readFileSync(KNOWN_PATH, 'utf8')); } catch { return null; } };
/* One line per problem, reduced to what identifies it: the locale and the kind of gap, with the count kept
 * separately so that one more missing key in the same locale is a different number and not a known line. */
const classify = (f) => {
  let m = f.match(/^(\S+) is short by (\d+) asked string/);
  if (m) return { id: m[1] + ' short', count: Number(m[2]) };
  m = f.match(/^(\S+) carries (\d+) value\(s\) in a script/);
  if (m) return { id: m[1] + ' wrong-script', count: Number(m[2]) };
  m = f.match(/^(\S+) carries (\d+) value\(s\) that read as/);
  if (m) return { id: m[1] + ' wrong-language', count: Number(m[2]) };
  m = f.match(/^(\S+): could not be read/);
  if (m) return { id: m[1] + ' unreadable', count: 1 };
  return { id: 'unclassified: ' + f.slice(0, 60), count: 1 };
};

/* A gate that reads the live site spends the shared free quota on every run: the page, i18n.js, app.js,
 * i18n-src.json and ten packs. The free plan took every Function on this project down once already, so
 * the default is a local server over lucid-web/ and the live site has to be asked for by name. */
const LOCAL_BASE = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(BASE);
if (!LOCAL_BASE && !flag('allow-remote')) {
  console.error('REFUSING: --base ' + BASE + ' is not a local server.');
  console.error('This gate reads the page, two scripts, the key space and ten packs. Serve the checkout');
  console.error('instead:  python3 -m http.server 8788 --directory lucid-web &');
  console.error('If you really mean the live site, pass --allow-remote with the reason in the commit.');
  process.exit(2);
}


/* Which script a language must be written in, and which scripts mean the generator was handed the
 * wrong language. This is the check that caught an Amharic pack carrying Korean, Thai, Telugu and a
 * Persian/Hebrew mix while every key was present: presence proves nothing about the language. */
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
const PRIMARY = { 'yi': 'hebrew', ar: 'arabic', 'ar-SA': 'arabic', 'fa-IR': 'arabic', 'ur-PK': 'arabic', 'ps-AF': 'arabic', 'sd-PK': 'arabic', 'ug-CN': 'arabic',
  'he-IL': 'hebrew', 'el-GR': 'greek', 'ru-RU': 'cyrillic', 'uk-UA': 'cyrillic', 'bg-BG': 'cyrillic', 'sr-RS': 'cyrillic', 'mk-MK': 'cyrillic',
  'be-BY': 'cyrillic', 'kk-KZ': 'cyrillic', 'ky-KG': 'cyrillic', 'tg-TJ': 'cyrillic', 'mn-MN': 'cyrillic',
  'hi-IN': 'devanagari', 'mr-IN': 'devanagari', 'ne-NP': 'devanagari', 'bn-BD': 'bengali', 'pa-IN': 'gurmukhi', 'gu-IN': 'gujarati',
  'ta-IN': 'tamil', 'te-IN': 'telugu', 'kn-IN': 'kannada', 'ml-IN': 'malayalam', 'si-LK': 'sinhala', 'th-TH': 'thai', 'lo-LA': 'lao',
  'my-MM': 'myanmar', 'ka-GE': 'georgian', 'am-ET': 'ethiopic', 'km-KH': 'khmer', 'ja-JP': 'kana', 'zh-CN': 'han', 'zh-TW': 'han',
  'ko-KR': 'hangul', 'hy-AM': 'armenian' };
/* Yiddish is written in the Hebrew alphabet, so 'yi' belongs to hebrew, not to the latin default.
   Measured on the served pack on 11 Dec 2026: with no entry for it, all 219 of yi's Hebrew-script values
   were reported as text "in a script it does not use", which is this check failing a known-right value --
   the same failure mode as reading a rate-limited deploy as a broken product. The table says which script
   a language uses. It cannot say which language, which is the next table. */
const primaryOf = (code) => PRIMARY[code] || PRIMARY[String(code).split('-')[0]] || 'latin';
function wrongScriptIn(code, pack) {
  const primary = primaryOf(code);
  const out = [];
  for (const [key, val] of Object.entries(pack)) {
    /* The danda and double danda (U+0964, U+0965) are shared Indic punctuation that happen to sit
       inside the Devanagari block: Gurmukhi, Bengali, Gujarati, Tamil and others end a sentence with
       them. Testing them as Devanagari flagged 64 correct Gurmukhi values in pa-IN. Strip the shared
       punctuation and judge the letters. */
    const v = String(val).replace(/[\u0964\u0965]/g, '');
    for (const [name, re] of SCRIPTS) {
      if (name === primary) continue;
      if (primary === 'kana' && (name === 'han' || name === 'kana')) continue;
      if (primary === 'han' && name === 'kana') continue;
      if (primary === 'latin' && name === 'arabic') continue;
      if (re.test(v)) { out.push({ key, val: v, script: name }); break; }
    }
  }
  return out;
}

/* Two languages that share an alphabet cannot be told apart by script, and the case that matters here is a
 * Hebrew pack pasted into the Yiddish slot: right alphabet, wrong language, and a person who picks Yiddish
 * would read Hebrew. This is a word list, not a language check -- a value is suspect when it carries a
 * Hebrew-only function word and no Yiddish one -- so it convicts nothing on its own and names what it saw.
 * Calibrated against the served packs on 11 Dec 2026: it flags 1 of yi's 219 Hebrew-script values and 81 of
 * he-IL's, so it separates the pair instead of flagging both, which a broken rule would.
 * Same failure rule as the script check: a pack the picker offers is red, a pack it does not offer is a note. */
const SHARED_ALPHABET = {
  yi: {
    other: 'Hebrew',
    mine: ['און', 'אין', 'די', 'דער', 'דאָס', 'דאס', 'מיט', 'פֿאַר', 'פאר', 'אויף', 'נישט', 'ניט', 'וואס', 'איך',
      'צו', 'פון', 'פֿון', 'זיך', 'איר', 'מיר', 'עס', 'איז', 'זיין', 'האט', 'האָט', 'ווען', 'ווי', 'נאָך', 'אבער',
      'אָבער', 'קיין', 'יעדער', 'אַלע', 'אלע', 'דײַן', 'דיין', 'אונזער', 'נײַ', 'ניי'],
    theirs: ['של', 'את', 'הוא', 'היא', 'אתם', 'אבל', 'כל', 'עם', 'זה', 'זו', 'לא', 'כן', 'אני', 'יש', 'גם', 'כי',
      'מה', 'אז', 'עד', 'כאן', 'שם', 'אחרי', 'בלי', 'יותר', 'צריך', 'יכול', 'אותו', 'אלה']
  }
};
function readsAsOtherLanguage(code, pack) {
  const spec = SHARED_ALPHABET[code];
  if (!spec) return [];
  const mine = new Set(spec.mine), theirs = new Set(spec.theirs);
  const out = [];
  for (const [key, val] of Object.entries(pack)) {
    const words = String(val).split(/[^\u0590-\u05FF]+/).filter(Boolean);
    if (!words.length) continue;
    if (words.some(w => mine.has(w))) continue;
    if (words.some(w => theirs.has(w))) out.push({ key, val: String(val), other: spec.other });
  }
  return out;
}

/* What stays English on purpose, from tools/release/i18n-stays-english.json: a product name and an identifier
 * are exempt by rule, a ruling recorded in the identical allowlist is exempt by ruling, and everything else that
 * equals its English source is a hole. Reported as a note and never as a pass, because a cell holding the English
 * string is not translated and a count that only asks whether a key exists cannot see it: on ORION at 7383196 one
 * sentence was still English in all 97 locales, which is 97 cells no coverage number shows.
 * The instrument is the one that already exists (i18n_english_identical.mjs + its allowlist), pointed at the
 * served packs instead of a second list with the same question. */
const STAYS = (() => { try { return JSON.parse(readFileSync('tools/release/i18n-stays-english.json', 'utf8')); } catch { return null; } })();
/* Names, from both places the rule file names them: the product names in i18n-invariant-tokens.json (one list,
   not a second copy) and the feature names ruled in the rule file itself. */
const STAYS_NAMES = (() => {
  const out = new Set();
  if (!STAYS) return out;
  if (STAYS.brands && STAYS.brands.source) {
    try {
      const src = JSON.parse(readFileSync(STAYS.brands.source, 'utf8'));
      for (const k of (STAYS.brands.source_keys || [])) for (const v of (src[k] || [])) if (typeof v === 'string') out.add(v.toLowerCase());
    } catch { /* a missing brand list is reported by i18n-stays-english.mjs, not silently exempted here */ }
  }
  for (const v of ((STAYS.feature_names && STAYS.feature_names.names) || [])) if (typeof v === 'string') out.add(v.toLowerCase());
  return out;
})();
const STAYS_TOKENS = new Set(((STAYS && STAYS.identifiers && STAYS.identifiers.tokens) || []).map((t) => String(t).toLowerCase()));
const RULINGS = (() => { try { return JSON.parse(readFileSync('tools/release/i18n-identical-allowlist.json', 'utf8')); } catch { return {}; } })();
export function identicalCells(code, pack, asked) {
  const out = [];
  const base = String(code).split('-')[0];
  for (const k of asked) {
    if (!(k in pack)) continue;
    const v = String(pack[k]).trim();
    if (v !== String(k).trim()) continue;
    const lower = v.toLowerCase();
    const why = STAYS_NAMES.has(lower) ? 'name'
      : STAYS_TOKENS.has(lower) ? 'identifier'
        : (RULINGS[code + '::' + k] || RULINGS[base + '::' + k]) ? 'ruled'
          : null;
    out.push({ key: k, val: v, why });
  }
  return out;
}

async function getText(url) {
  const r = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(url + ' -> http ' + r.status);
  return await r.text();
}

/* Pull a balanced { ... } or [ ... ] literal that starts at `from`, honouring quotes and comments
   well enough for our own source files. */
function sliceLiteral(src, from) {
  const open = src[from];
  const close = open === '{' ? '}' : ']';
  let depth = 0, i = from, q = null;
  for (; i < src.length; i++) {
    const c = src[i], prev = src[i - 1];
    if (q) {
      if (c === '\\') { i++; continue; }
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '/' && src[i + 1] === '/') { const nl = src.indexOf('\n', i); i = nl < 0 ? src.length : nl; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 1; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return src.slice(from, i + 1); }
  }
  throw new Error('unbalanced literal starting at ' + from);
}

function evalLiteral(text) {
  /* our own source, a plain object/array literal: no functions, no references */
  return new Function('return (' + text + ');')();
}

function parseI18nJs(src) {
  const grab = (name) => {
    const m = src.match(new RegExp('window\\.' + name + '\\s*=\\s*([\\[{])'));
    if (!m) return null;
    const start = src.indexOf(m[1], m.index);
    return evalLiteral(sliceLiteral(src, start));
  };
  const SRC = grab('LUCID_SRC');
  const HAVE = grab('LUCID_HAVE');
  const MACHINE = grab('LUCID_MACHINE') || [];
  const LANGS = grab('LUCID_LANGS');
  if (!SRC || !HAVE) throw new Error('i18n.js did not yield LUCID_SRC and LUCID_HAVE');
  return { SRC, HAVE, MACHINE, LANGS };
}

function parseDictEn(src) {
  const at = src.search(/const\s+DICT\s*=\s*\{/);
  if (at < 0) throw new Error('app.js has no DICT');
  const objStart = src.indexOf('{', at);
  const obj = evalLiteral(sliceLiteral(src, objStart));
  if (!obj.en) throw new Error('DICT has no en map');
  return obj.en;
}

function parsePack(src) {
  /* window.LUCIDTR['xx-XX'] = { "English source": "translated", ... } */
  const m = src.match(/=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (!m) throw new Error('pack file is not a keyed object literal');
  return evalLiteral(m[1]);
}

function parseDataI18n(html) {
  /* markup the interface shows: data-i18n carries either a DICT id or the English string itself */
  const out = [];
  const re = /data-i18n="([^"]{2,300})"/g;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

async function servedAsked() {
  const [i18nSrc, appSrc, html, srcJson] = await Promise.all([
    getText(BASE + '/i18n.js'), getText(BASE + '/app.js'),
    getText(BASE + '/').catch(() => ''), getText(BASE + '/i18n-src.json').catch(() => '')
  ]);
  const { SRC, HAVE, MACHINE, LANGS } = parseI18nJs(i18nSrc);
  const dict = parseDictEn(appSrc);
  let declared = [];
  try { declared = (JSON.parse(srcJson).keys || []); } catch (e) { declared = []; }
  const markup = parseDataI18n(html);
  /* Read this before trusting a green: this gate measures the pack FILE, not the surface. The interface
     resolves a union string through window.LUCID_SRC by name and then reads the positional window.LUCID_PACK,
     so a string that is in the object pack but has no slot in LUCID_SRC is translated in a file and dead on
     screen. Filling the object packs alone turned this gate green on 2026-12-11 with nothing rendering;
     tools/release/i18n-key-parity.mjs is the check that asserts the slot direction. */
  /* The asked list is what the interface resolves: the strings in LUCID_SRC (what the DOM and the
     picker translate) plus every English string DICT hands to the pack for a symbolic id. A string
     the app asks for that LUCID_SRC never carried is its own failure: the pack key space cannot
     hold it, so no language can ever translate it. */
  /* The declared key space is i18n-src.json, the file every pack is generated against. A string the
     interface asks for that this file does not carry can never be translated in any language, so it
     is reported separately from a pack being short. */
  const declaredSet = new Set(declared);
  const asked = new Set([...declared, ...SRC]);
  const notInSrc = [];
  for (const [id, en] of Object.entries(dict)) {
    asked.add(en);
    if (!declaredSet.has(en)) notInSrc.push({ id, en, from: 'DICT.' + id });
  }
  for (const en of SRC) if (!declaredSet.has(en)) notInSrc.push({ id: '', en, from: 'LUCID_SRC' });
  for (const en of markup) {
    if (!/[A-Za-z]{2}/.test(en) || /^[a-z]+[A-Z]/.test(en)) continue; /* ids are not strings */
    asked.add(en);
    if (!declaredSet.has(en)) notInSrc.push({ id: '', en, from: 'data-i18n' });
  }
  return { SRC, HAVE, MACHINE, LANGS, dict, asked, notInSrc, declared };
}

/* The comparison itself, with no network in it: given a pack and the asked keys, what is missing, what is
   empty, what is in the wrong script. checkPack is this plus the fetch, so the self-check can exercise the
   comparison on a pack it plants rather than on one the site happens to serve. */
function comparePack(code, pack, asked) {
  const missing = [];
  const empty = [];
  for (const k of asked) {
    if (!(k in pack)) missing.push(k);
    else if (!String(pack[k] || '').trim()) empty.push(k);
  }
  return { code, count: Object.keys(pack).length, missing, empty, pack, wrong: wrongScriptIn(code, pack), reads: readsAsOtherLanguage(code, pack) };
}

async function checkPack(code, asked) {
  const src = await getText(BASE + '/i18n/' + code + '.js');
  return comparePack(code, parsePack(src), asked);
}

/* The line a short pack prints, built here so the self-check can assert on what a reader actually sees:
   the locale, how short it is, and which strings. A planted fault that fails for the wrong reason passes a
   self-test that only looks at the exit code. */
function shortLine(code, r, askedSize) {
  const bad = r.missing.length + r.empty.length;
  return code + ' is short by ' + bad + ' asked string(s) of ' + askedSize + ': '
    + r.missing.concat(r.empty).slice(0, 6).map(k => JSON.stringify(k)).join(', ')
    + (bad > 6 ? ' … (+' + (bad - 6) + ')' : '');
}

/* The self-check runs before a single pack is read, and its failure has its own exit code, because a gate
   that exits on its first finding before proving it can bite is a gate whose red tells you nothing about
   whether it still works - and it is red exactly when you most want to know. Exit 3 means the check is
   broken; exit 1 means the tree has findings. The two must not be confusable in a log. */
const EXIT_SELFTEST_BROKEN = 3;
async function selftest() {
  let bad = 0;
  const ok = (name, cond, detail) => {
    console.log('SELFTEST ' + (cond ? 'PASS' : 'FAIL') + ': ' + name + (detail ? ' (' + detail + ')' : ''));
    if (!cond) bad++;
  };
  /* Planted faults for the script check itself, needing no network: a Gurmukhi sentence that ends in the
     shared danda must NOT read as Devanagari, and a real Devanagari word inside the same Gurmukhi pack must
     still read as one. Without the first, correct packs go red; without the second, the check would pass
     anything. */
  const dandaClean = wrongScriptIn('pa-IN', { a: 'ਅਜੇ ਤੱਕ ਕੋਈ ਗੱਲਬਾਤ ਨਹੀਂ ਹੈ। ਇੱਕ ਸ਼ੁਰੂ ਕਰੋ.' });
  const dandaBites = wrongScriptIn('pa-IN', { a: 'ਇੱਕ ਸ਼ੁਰੂ ਕਰੋ नमस्ते' });
  ok('a Gurmukhi value ending in the shared danda does not read as Devanagari', dandaClean.length === 0, 'flagged ' + dandaClean.length);
  ok('a real Devanagari word inside a Gurmukhi pack still reads as one', dandaBites.length === 1 && dandaBites[0].script === 'devanagari', 'flagged ' + dandaBites.length);
  /* The pair that shares an alphabet, in both directions, each with a known-right value: a Yiddish sentence
     in yi must pass both checks; a Hebrew sentence in yi must pass the script check (the script cannot see
     it) and be caught by the language check; the same sentence in he-IL must pass both, so the rule aims at
     the slot and not at Hebrew; and Cyrillic in yi must stay a script fault. Without the first two the check
     is blind, without the third it convicts Hebrew everywhere. */
  const yiddish = 'דײַן מיק גייט צו אונזער פֿריי רעדע סערוויס און די ענטפֿער איז גערעדט צוריק.';
  const hebrew = "לא מקוון: אפשר לקרוא את הצ'אטים, אבל התשובות צריכות אינטרנט.";
  ok('Yiddish in yi is not reported as a foreign script', wrongScriptIn('yi', { a: yiddish }).length === 0);
  ok('Yiddish in yi is not reported as another language', readsAsOtherLanguage('yi', { a: yiddish }).length === 0);
  ok('a Hebrew sentence in yi is invisible to the script check', wrongScriptIn('yi', { a: hebrew }).length === 0);
  const heInYi = readsAsOtherLanguage('yi', { a: hebrew });
  ok('a Hebrew sentence in yi is caught as Hebrew by the language check', heInYi.length === 1 && heInYi[0].other === 'Hebrew');
  ok('the same Hebrew sentence in he-IL is clean', readsAsOtherLanguage('he-IL', { a: hebrew }).length === 0);
  ok('Cyrillic in a Yiddish pack is still a script fault', wrongScriptIn('yi', { a: 'Привет, как дела' }).length === 1);

  /* The value-level count, with one of each class in the same pack: a brand, an identifier, a ruled string and
     two holes. If the exempt classes were not subtracted the count would say four holes; if nothing were
     exempt it would say five. Both wrong answers are visible in the number, which is why the case asserts the
     number and not just that it ran. */
  const identSample = identicalCells('de-DE', {
    ORION: 'ORION', OK: 'OK', Block: 'Block', 'New chat': 'New chat', 'Battery is {v1}.': 'Battery is {v1}.', Files: 'Dateien'
  }, ['ORION', 'OK', 'Block', 'New chat', 'Battery is {v1}.', 'Files']);
  const idWhy = identSample.filter(x => x.why).map(x => x.why).sort().join(',');
  const idHoles = identSample.filter(x => !x.why).length;
  ok('an identical value is counted, with brands, identifiers and rulings exempt and the rest reported as holes',
    identSample.length === 5 && idWhy === 'identifier,name,ruled' && idHoles === 2,
    identSample.length + ' counted, exempt: ' + idWhy + ', holes: ' + idHoles);

  /* The keyset rule, all three ways, on the module itself. A rule that cannot refuse is decoration, and one
     that refuses a matching record is worse than none: it would teach the lane to pass --known. */
  const ksSame = checkKeyset('(selftest)', { asked_keys: describeKeyset(['a', 'b', 'c']) }, ['c', 'b', 'a', 'a'], 'key set', { quiet: true });
  const ksMoved = checkKeyset('(selftest)', { asked_keys: describeKeyset(['a', 'b']) }, ['a', 'b', 'c'], 'key set', { quiet: true });
  const ksNone = checkKeyset('(selftest)', { count: 3, deficit: 2068 }, ['a', 'b', 'c'], 'key set', { quiet: true });
  ok('a record taken against the same key set compares', ksSame.ok === true);
  ok('a record taken against a different key set refuses to compare, exit 3', ksMoved.ok === false && ksMoved.code === 3);
  ok('a record with counts and no key set refuses to compare, exit 3', ksNone.ok === false && ksNone.code === 3);
  /* The recorded transition, both ways: the far side of a named change compares and says so, and a key set
     that is neither the pinned one nor the expected one still refuses - a transition entry must not become a
     hole that accepts anything. */
  const ksAfter = checkKeyset('(selftest)', {
    asked_keys: Object.assign(describeKeyset(['a', 'b', 'c', 'd', 'e']), {
      also_expected: [Object.assign(describeKeyset(['a', 'b', 'c']), { for_build: 'the next build', why: 'two strings deleted' })]
    })
  }, ['a', 'b', 'c'], 'key set', { quiet: true });
  const ksStray = checkKeyset('(selftest)', {
    asked_keys: Object.assign(describeKeyset(['a', 'b', 'c', 'd', 'e']), {
      also_expected: [Object.assign(describeKeyset(['a', 'b', 'c']), { for_build: 'the next build' })]
    })
  }, ['a', 'b', 'x'], 'key set', { quiet: true });
  ok('a key set named as the expected far side of a recorded transition compares, and is labelled as a transition',
    ksAfter.ok === true && !!ksAfter.transition && ksAfter.transition.count === 3);
  ok('a key set that is neither the pinned one nor the expected one still refuses, exit 3',
    ksStray.ok === false && ksStray.code === 3);
  /* And the record this tree ships with has to state its own key set, or the rule above has nothing to check. */
  const recNow = knownDebt();
  if (recNow && recNow.entries && Object.keys(recNow.entries).length) {
    ok('the committed debt record states the key set its counts were taken against',
      !!(recNow.asked_keys && recNow.asked_keys.sha256), KNOWN_PATH + ' ' + (recNow.asked_keys ? recNow.asked_keys.count + ' strings' : 'no key set recorded'));
  }
  /* The gate must bite on the surface it measures: plant a pack, remove an asked key, and require the
     comparison to name that locale and that key in the line a reader sees. This used to fetch a served pack,
     which made the one self-check that proves the gate works depend on a served tree: the default base is
     http://127.0.0.1:8788 and nothing starts a server there outside CI, so by hand it died at its first fetch
     with "fetch failed" - one message covering three different states (nothing serving the base, the site did
     not answer, the check is broken) and naming none of them. The comparison is pure, so the pack is planted
     instead and this case runs anywhere. */
  const asked3 = ['New chat', 'Send', 'Settings'];
  const plantedPack = { 'New chat': 'Neuer Chat', 'Send': 'Senden', 'Settings': 'Einstellungen' };
  const victimCode = 'zz-ZZ';
  const goneKey = 'Send';
  const intact = comparePack(victimCode, plantedPack, asked3);
  const shorted = { ...plantedPack };
  delete shorted[goneKey];
  const bitten = comparePack(victimCode, shorted, asked3);
  const bittenLine = shortLine(victimCode, bitten, asked3.length);
  ok('a pack that answers every asked key reports nothing missing', intact.missing.length === 0 && intact.empty.length === 0,
    intact.missing.length + ' missing');
  ok('a removed asked key is reported, naming the locale and the key in the line a reader sees',
    bitten.missing.length === 1 && bitten.missing[0] === goneKey
      && bittenLine.includes(victimCode) && bittenLine.includes(JSON.stringify(goneKey))
      && /is short by 1 asked string\(s\) of 3/.test(bittenLine),
    bittenLine);
  /* And the served-tree read keeps its own case, because it is a different question: is anything serving the
     base at all. A base nothing is listening on is not a broken check and must not read as one - but only
     when that base is the local harness this script documents. A remote site that does not answer, or answers
     with something unreadable, is a real red. */
  try {
    const { asked, HAVE, MACHINE } = await servedAsked();
    const victim = [...new Set(HAVE.concat(MACHINE))].filter((c) => c !== 'en')[0];
    const pack = parsePack(await getText(BASE + '/i18n/' + victim + '.js'));
    const live = comparePack(victim, pack, asked);
    ok('the served tree answers and one of its packs parses', live.count > 0, victim + ', ' + live.count + ' keys');
  } catch (e) {
    const msg = String((e && e.message) || e);
    const code = String((e && e.cause && e.cause.code) || '');
    const noServer = /ECONNREFUSED|ECONNRESET|EAI_AGAIN|ENOTFOUND/i.test(msg + ' ' + code);
    if (LOCAL_BASE && noServer) {
      console.log('SELFTEST SKIP: the served-tree case was not run - nothing is serving ' + BASE + ' (' + msg + (code ? ', ' + code : '') + '). '
        + 'This case needs a served tree; CI starts one, a hand run needs: python3 -m http.server 8788 --directory lucid-web &  '
        + 'The comparison was proved on a planted pack above; the served read is not proved here.');
    } else {
      ok('the served tree answers', false, msg + (code ? ' (' + code + ')' : ''));
    }
  }
  if (bad) { console.log('SELFTEST FAILED: ' + bad + ' self-check(s) failed, so nothing this gate reports tonight can be trusted'); process.exit(EXIT_SELFTEST_BROKEN); }
  console.log('SELFTEST PASS: the script check discriminates, and the gate names a removed asked key');
  process.exit(0);
}

async function main() {
  if (flag('selftest')) await selftest();
  const t0 = Date.now();
  const { SRC, HAVE, MACHINE, LANGS, asked, notInSrc, declared } = await servedAsked();
  console.log('served asked-key list: ' + asked.size + ' strings (declared ' + declared.length
    + ', LUCID_SRC ' + SRC.length + ', ' + notInSrc.length + ' asked outside the declared space)');

  /* The record states what it counted, and this is where that claim is tested. --print-keyset and
     --record-keyset exist so recording is a deliberate act that prints what it wrote, never something the
     gate does to its own baseline on the way past: a guard that writes the file it then compares against
     can never fail. */
  const keyset = describeKeyset(asked);
  if (flag('print-keyset')) {
    console.log('keyset: ' + keyset.count + ' strings, sha256 ' + keyset.sha256 + ' (from ' + BASE + ')');
    process.exit(0);
  }
  if (flag('record-keyset')) {
    const was = (knownDebt() || {}).asked_keys || null;
    /* The lock covers the read as well as the write: two lanes recording at once would otherwise each write
       back its own stale copy and one of the two records would vanish. See tools/release/record-write.mjs. */
    updateRecordLocked(KNOWN_PATH, (cur) => {
      cur.asked_keys = { count: keyset.count, sha256: keyset.sha256, recorded_at: new Date().toISOString() };
      return cur;
    });
    console.log('recorded in ' + KNOWN_PATH + ': ' + keyset.count + ' strings, sha256 ' + keyset.sha256
      + (was ? ' (was ' + was.count + ' strings, sha256 ' + was.sha256 + ')' : ' (there was no key set recorded)'));
    console.log('this changes no entry and no count: the entries still describe the debt as it was measured.');
    process.exit(0);
  }
  const failures = [];
  const declaredOnly = [];
  let offeredCells = 0, declaredOnlyCells = 0, offeredShort = 0;
  if (notInSrc.length) {
    failures.push('the interface asks for ' + notInSrc.length + ' string(s) the declared key space (i18n-src.json) does not carry, so no language can translate them: '
      + notInSrc.slice(0, 8).map(x => JSON.stringify(x.en) + ' from ' + x.from).join(', ')
      + (notInSrc.length > 8 ? ' … (+' + (notInSrc.length - 8) + ')' : ''));
  }

  /* The picker offers both lists, so both are measured. A pack the picker does not offer is only
     reported by --all. */
  /* Two debts, and a reader who sees one will quote it as the whole. The picker offers HAVE+MACHINE;
     the tree also ships packs for languages it declares but does not offer. A pack in the tree that the
     picker does not list is still a pack that ships, so it is measured on every run and printed on its
     own line, and the exit code comes from the larger number rather than the smaller one. --all used to
     be the only way to see them, which is how a subset became "LUCID's gap" in someone else's report. */
  const offered = [...new Set(HAVE.concat(MACHINE))];
  const codes = (LANGS || []).map(l => l[0]).filter(c => c !== 'en' && c !== 'en-US');

  const results = [];
  let empty = 0;
  for (const code of codes) {
    try {
      const r = await checkPack(code, asked);
      results.push(r);
      if (!r.count) { empty++; continue; } /* a pack with no keys is not short, it was never cut */
      r.identical = identicalCells(code, r.pack, asked);
      const bad = r.missing.length + r.empty.length;
      console.log((bad ? 'SHORT ' : 'ok    ') + code + '  ' + r.count + ' keys, '
        + r.missing.length + ' missing, ' + r.empty.length + ' empty, '
        + r.wrong.length + ' wrong-script'
        + (r.wrong.length ? ' (' + [...new Set(r.wrong.map(w => w.script))].join(',') + ')' : '')
        + (r.reads.length ? ', ' + r.reads.length + ' wrong-language (' + [...new Set(r.reads.map(x => x.other))].join(',') + ')' : ''));
      if (r.wrong.length && offered.includes(code)) {
        failures.push(code + ' carries ' + r.wrong.length + ' value(s) in a script it does not use ('
          + [...new Set(r.wrong.map(w => w.script))].join(', ') + '): '
          + r.wrong.slice(0, 4).map(w => JSON.stringify(w.key.slice(0, 40)) + ' -> ' + JSON.stringify(w.val.slice(0, 30))).join(', '));
      }
      if (r.reads.length && offered.includes(code)) {
        failures.push(code + ' carries ' + r.reads.length + ' value(s) that read as '
          + [...new Set(r.reads.map(x => x.other))].join(', ') + ' rather than its own language: '
          + r.reads.slice(0, 4).map(x => JSON.stringify(x.key.slice(0, 40)) + ' -> ' + JSON.stringify(x.val.slice(0, 30))).join(', '));
      }
      if (bad) {
        const line = shortLine(code, r, asked.size);
        if (offered.includes(code)) { failures.push(line); offeredCells += bad; offeredShort++; }
        else { declaredOnly.push(line); declaredOnlyCells += bad; }
      }
    } catch (e) {
      console.log('ERROR ' + code + '  ' + e.message);
      failures.push(code + ': could not be read from the served site (' + e.message + ')');
    }
  }

  if (empty) console.log('(and ' + empty + ' pack(s) that carry no keys at all, so they were never cut)');
  const wrongLangs = results.filter(r => r.count && r.wrong.length);
  if (wrongLangs.length) {
    console.log('\nwrong-script values, by locale:');
    for (const r of wrongLangs.sort((a, b) => b.wrong.length - a.wrong.length)) {
      console.log('  ' + r.code + '  ' + r.wrong.length + ' value(s)  [' + [...new Set(r.wrong.map(w => w.script))].join(',') + ']  e.g. '
        + JSON.stringify(r.wrong[0].key.slice(0, 34)) + ' -> ' + JSON.stringify(r.wrong[0].val.slice(0, 26)));
    }
    console.log('  ' + wrongLangs.length + ' locale(s) carry text in a script they do not use');
  } else {
    console.log('\nno wrong-script values in any served pack that has content');
  }
  /* The value-level question, beside the key-level one. A note, not a failure: what it costs to leave a string
     English is a decision, and a decision needs the count in front of it rather than a red that says nothing
     about which string. The top repeats are printed because one sentence left English in every locale is 97
     cells, and the number alone does not show that it is one sentence. */
  const identOffered = results.filter(r => r.count && offered.includes(r.code)).flatMap(r => r.identical || []);
  const identDeclared = results.filter(r => r.count && !offered.includes(r.code)).flatMap(r => r.identical || []);
  const tally = (list) => ({ cells: list.length, exempt: list.filter(x => x.why).length, unruled: list.filter(x => !x.why).length });
  const io = tally(identOffered), id = tally(identDeclared);
  console.log('\nidentical, offered set : ' + io.cells + ' cell(s) equal their English source, ' + io.exempt + ' exempt by rule or ruling, ' + io.unruled + ' with no rule');
  if (id.cells) console.log('identical, whole tree  : ' + id.cells + ' cell(s), ' + id.exempt + ' exempt, ' + id.unruled + ' with no rule');
  const repeats = new Map();
  for (const x of identOffered.filter(y => !y.why)) repeats.set(x.key, (repeats.get(x.key) || 0) + 1);
  const top = [...repeats].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (top.length) {
    console.log('still English in the most locales (a note, not a failure):');
    for (const [k, n] of top) console.log('  ' + String(n).padStart(3) + ' locale(s)  ' + JSON.stringify(k.slice(0, 60)));
  }
  const readsLangs = results.filter(r => r.count && r.reads.length);
  if (readsLangs.length) {
    console.log('\nvalues that read as another language (a word list, not a language check):');
    for (const r of readsLangs.sort((a, b) => b.reads.length - a.reads.length)) {
      console.log('  ' + r.code + '  ' + r.reads.length + ' value(s)  [' + [...new Set(r.reads.map(x => x.other))].join(',') + ']  e.g. '
        + JSON.stringify(r.reads[0].key.slice(0, 34)) + ' -> ' + JSON.stringify(r.reads[0].val.slice(0, 30))
        + (offered.includes(r.code) ? '' : '  (the picker does not offer this pack: noted, not counted as a failure)'));
    }
  }

  /* The fill job for problems the record has never carried. Written as a file because a list that lives
     only in a message is a list somebody has to retype: one row per locale, the kind of repair, the count,
     and every key that needs it. Only the never_recorded entries are written - the recorded debt is already
     carried with a count and an owner, and a fill job is for what has no home yet. */
  const fillPath = opt('filljob', null);
  if (fillPath) {
    const nr = (knownDebt() && knownDebt().never_recorded) || {};
    const rows = [['locale', 'kind', 'count', 'repair', 'keys']];
    for (const id of Object.keys(nr)) {
      const [code, kind] = id.split(' ');
      const r = results.find((x) => x.code === code);
      if (!r) { rows.push([code, kind, String(nr[id]), 'pack not readable in this run', '']); continue; }
      if (kind === 'short') {
        const keys = r.missing.concat(r.empty);
        /* A key with a newline in it would split the row across lines in any reader that is not a CSV
           parser, and this file is meant to be read by a person as well as by a script. */
        rows.push([code, 'short', String(keys.length), 'translate the key into this locale',
          keys.map((k) => k.replace(/\n/g, '\\n')).join(' | ')]);
      } else if (kind === 'wrong-script') {
        rows.push([code, 'wrong-script', String(r.wrong.length),
          'replace the value with one in this locale\'s own script',
          r.wrong.map((w) => w.key + ' = ' + JSON.stringify(w.val) + ' [' + w.script + ']').join(' | ')]);
      }
    }
    const csv = rows.map((row) => row.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n') + '\n';
    writeFileSync(fillPath, csv);
    console.log('\nfill job written to ' + fillPath + ': ' + (rows.length - 1) + ' row(s), the problems no record entry carries');
  }

  const ms = Date.now() - t0;
  /* Both numbers, labelled. A count that prints a subset becomes the quoted number downstream, so the
     offered set and the whole tree are printed as separate lines and the exit code comes from the tree:
     a pack the picker does not offer is still a pack that ships. */
  const offeredList = offered.filter((c) => c !== 'en' && c !== 'en-US' && codes.includes(c));
  const notOffered = codes.filter((c) => !offeredList.includes(c));
  const treeCells = offeredCells + declaredOnlyCells;
  console.log('\ndebt, offered set   : ' + offeredCells + ' cell(s) short across ' + offeredShort + ' of ' + offeredList.length + ' locale(s) the picker offers');
  console.log('debt, whole tree    : ' + treeCells + ' cell(s) short across ' + (offeredShort + declaredOnly.length) + ' of ' + codes.length + ' declared locale(s), including ' + declaredOnlyCells + ' cells in ' + notOffered.length + ' pack(s) the picker does not offer');
  /* Named here, detailed once below. This block used to print the same lines the failure list prints
     again at the end, so a report carried every declared-only pack twice: a reader counting them counted
     `ar` as two locales, and two lanes could argue 61 against 62 without either being wrong about the
     packs. The count is what this block is for; the per-locale line belongs in the one list a reader
     greps. */
  if (declaredOnly.length) {
    console.log('\ndeclared but not offered, and still shipped (' + declaredOnly.length + '): '
      + notOffered.join(', ') + ' - each one appears once, in the list below.');
  }

  if (failures.length || declaredOnly.length) {
    const ks = checkKeyset(KNOWN_PATH, knownDebt(), asked);
    if (!ks.ok) process.exit(ks.code);
    const all = failures.concat(declaredOnly);
    const known = knownDebt();
    const entries = (known && known.entries) || {};
    const seen = new Map();
    for (const f of all) {
      const c = classify(f);
      seen.set(c.id, (seen.get(c.id) || 0) + c.count);
    }
    const deficit = [...seen.values()].reduce((a, b) => a + b, 0);
    const added = [...seen].filter(([id]) => !(id in entries));
    const grew = [...seen].filter(([id, n]) => id in entries && n > entries[id]);
    const shrank = [...seen].filter(([id, n]) => id in entries && n < entries[id]);
    const gone = Object.keys(entries).filter((id) => !seen.has(id));
    const recorded = Object.values(entries).reduce((a, b) => a + b, 0);

    if (known && known.count !== Object.keys(entries).length) {
      console.log('\nFAIL: ' + KNOWN_PATH + ' records count ' + known.count + ' but lists '
        + Object.keys(entries).length + ' entr(ies), so the record cannot be compared with anything');
      process.exit(1);
    }
    if (added.length || grew.length || shrank.length || gone.length) {
      console.log('\nFAIL: ' + all.length + ' problem(s) against the served site in ' + ms + 'ms, '
        + recorded + ' of them recorded as known debt carried by ' + (known ? known.owner : 'nobody')
        + '; measured ' + deficit + ' missing string(s) against ' + recorded + ' recorded');
      /* A locale the record does not carry is not folded into the known set and does not get a baseline
         invented for it: it is named, with its count, and it stays red until somebody fills it. The
         language lane owns the fill; this file only says what is known, and these are not. */
      for (const [id, n] of added) console.log('  NEW      ' + id + '  ' + n + ' problem(s), never recorded, no owner');
      if (added.length) {
        console.log('  UNRECORDED SET: ' + added.length + ' locale(s) short and never written down - '
          + added.map(([id, n]) => id.replace(' short', '') + ' ' + n).join(', ')
          + '. A fill job for the language lane, not an entry for this record: filling them makes this red go away by itself.');
      }
      for (const [id, n] of grew) console.log('  GREW     ' + id + '  ' + n + ' problem(s), recorded ' + entries[id]);
      for (const [id, n] of shrank) console.log('  SHRANK   ' + id + '  ' + n + ' problem(s), recorded ' + entries[id]
        + ' - lower that entry in the commit that filled part of it');
      for (const id of gone) console.log('  GONE     ' + id + '  no longer fails, and is still recorded - remove that entry');
      for (const f of all) console.log('  - ' + f);
      process.exit(1);
    }
    /* The per-entry comparison can pass while the total moved, if one locale fell and another rose by the
       same amount. Both numbers are printed and a disagreement is red, because the recorded total is the
       figure people quote. */
    if (deficit !== recorded) {
      console.log('\nFAIL: ' + deficit + ' missing string(s) measured, ' + recorded + ' recorded in ' + KNOWN_PATH
        + '. The per-entry comparison found no change, so one of the two numbers is not the other.');
      process.exit(1);
    }
    console.log('\nKNOWN DEBT: ' + all.length + ' problem(s) against the served site in ' + ms + 'ms, '
      + deficit + ' missing string(s), exactly as recorded in ' + KNOWN_PATH + ' and carried by '
      + (known ? known.owner : 'nobody') + '. The count may only shrink: one more missing string in any of these '
      + 'locales, or a locale not listed there, is red. This run is not green because the gap is filled; it is '
      + 'green because nothing new was found on top of it.');
    for (const f of all) console.log('  - ' + f);
    /* The count above says what is missing. This says what is complete, which is the number a person
       actually wants, and names the strings still outstanding with their owner and date - so a red cannot be
       read as "the language work is broken" when it is "two strings, one owner, one week". */
    const complete = codes.length - new Set(all.map((f) => String(f).split(' ')[0])).size;
    console.log('COMPLETE: ' + complete + ' of ' + codes.length + ' locale(s) carry every asked string.');
    if (known && known.outstanding) {
      const o = known.outstanding;
      console.log('OUTSTANDING: ' + o.strings.length + ' string(s), owner ' + o.owner + ', due ' + o.due + ':');
      for (const str of o.strings) console.log('  - ' + JSON.stringify(str));
      if (o.plan) console.log('  plan: ' + o.plan);
    }
    process.exit(0);
  }
  /* Green with a record that was taken against a different key set: the record still carries debt the tree no
     longer has, and nothing here can say which entries went stale. Same refusal as above. */
  const ksGreen = checkKeyset(KNOWN_PATH, knownDebt(), asked);
  if (!ksGreen.ok) process.exit(ksGreen.code);
  /* Two numbers, one result, and a reader who sees only one of them will think something is missing:
     this count is the locales the picker offers, while lucid-web/i18n holds 97 packs plus ar and en,
     which the picker does not list separately. "96 locales" and "97 packs" are the same tree. */
  console.log('\nPASS: every locale the app offers is complete against the ' + asked.size
    + ' strings it asks for, read from ' + BASE + ' (' + codes.length + ' locales, ' + ms + 'ms)');
}

main().catch(e => {
  /* Unreachable is not a translation defect and not a pass. A rate-limited deploy read as a product fault
     is how a gate teaches people to ignore it, and a blank reading read as green is worse. */
  console.log('COULD-NOT-RUN: ' + e.message + ' -- NOT MEASURED. Nothing is known about the served site from this run.');
  process.exit(3);
});
