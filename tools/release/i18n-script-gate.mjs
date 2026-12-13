#!/usr/bin/env node
/* The first measurable half of a native check: is each translated value even in the target language's script?
 *
 * Why this exists. 48,306 values in PRISM's packs are machine-generated and no test has looked at any of
 * them. A person cannot read 48,000 strings, but a machine can prove one thing about every one of them
 * without knowing the language: a value in a pack for a script the language does not use is wrong, and it is
 * the failure mode that actually happened (2026-12-07: the fill returned another language's text and the
 * packs looked full). This gate measures that and nothing more - it is not a translation check, and it says
 * so in its own output, because a number that reads as "verified" when it only means "not in the wrong
 * alphabet" is worse than no number.
 *
 * What it cannot see: Latin-script locales. Czech and Polish and Turkish and Vietnamese are all Latin, and no
 * codepoint tells them apart, so those values are counted and handed to the part that needs a model or a
 * person. Every run prints that number so it stays in view instead of being read as covered.
 *
 * Run: node tools/release/i18n-script-gate.mjs [app dir] [--max-report N] [--json] [--gate]
 * Exit: 0 report mode, or --gate and no wrong-script value; 1 --gate and wrong-script values found; 3 could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const app = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--'))) || 'prism/desk-src/app';
const maxReport = Number(opt('max-report', 8));
const asJson = argv.includes('--json');

/* The script each language is written in. A language that legitimately spans two (Japanese: Han + Kana,
   Korean: Hangul + Han) lists both; a value in either counts as in-script. Latin-script languages are absent
   on purpose: this gate has nothing to say about them, and pretending otherwise is the failure it exists to
   avoid. */
const SCRIPT = {
  ar: 'Arabic', ur: 'Arabic', fa: 'Arabic', ps: 'Arabic', sd: 'Arabic',
  /* NOT ku: "ku" is Kurmanji, written in Latin. Sorani is ckb. The first run of this gate reported 637
     findings against ku and every one of them was this row being wrong. */
  he: 'Hebrew', yi: 'Hebrew',
  ru: 'Cyrillic', uk: 'Cyrillic', be: 'Cyrillic', bg: 'Cyrillic', sr: 'Cyrillic', mk: 'Cyrillic',
  kk: 'Cyrillic', ky: 'Cyrillic', tg: 'Cyrillic', mn: 'Cyrillic',
  el: 'Greek', ka: 'Georgian', hy: 'Armenian', am: 'Ethiopic',
  hi: 'Devanagari', mr: 'Devanagari', ne: 'Devanagari',
  bn: 'Bengali', pa: 'Gurmukhi', gu: 'Gujarati', ta: 'Tamil', te: 'Telugu', kn: 'Kannada',
  ml: 'Malayalam', si: 'Sinhala', th: 'Thai', lo: 'Lao', my: 'Myanmar', km: 'Khmer',
  zh: 'Han', ja: 'Han+Kana', ko: 'Hangul+Han',
};
const RANGES = {
  Arabic: [[0x0600, 0x06ff], [0x0750, 0x077f], [0xfb50, 0xfdff], [0xfe70, 0xfeff]],
  Hebrew: [[0x0590, 0x05ff]],
  Cyrillic: [[0x0400, 0x04ff], [0x0500, 0x052f]],
  Greek: [[0x0370, 0x03ff], [0x1f00, 0x1fff]],
  Georgian: [[0x10a0, 0x10ff], [0x2d00, 0x2d2f]],
  Armenian: [[0x0530, 0x058f]],
  Ethiopic: [[0x1200, 0x137f]],
  Devanagari: [[0x0900, 0x097f]],
  Bengali: [[0x0980, 0x09ff]],
  Gurmukhi: [[0x0a00, 0x0a7f]],
  Gujarati: [[0x0a80, 0x0aff]],
  Tamil: [[0x0b80, 0x0bff]],
  Telugu: [[0x0c00, 0x0c7f]],
  Kannada: [[0x0c80, 0x0cff]],
  Malayalam: [[0x0d00, 0x0d7f]],
  Sinhala: [[0x0d80, 0x0dff]],
  Thai: [[0x0e00, 0x0e7f]],
  Lao: [[0x0e80, 0x0eff]],
  Myanmar: [[0x1000, 0x109f]],
  Khmer: [[0x1780, 0x17ff]],
  Han: [[0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xf900, 0xfaff]],
  Kana: [[0x3040, 0x30ff]],
  Hangul: [[0xac00, 0xd7af], [0x1100, 0x11ff], [0x3130, 0x318f]],
};
const inScript = (s, names) => {
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    for (const n of names) for (const [a, b] of RANGES[n]) if (cp >= a && cp <= b) return true;
  }
  return false;
};
/* A value with no letters at all ("100%", "OK", "3:2") carries no language and is not evidence either way. */
const hasLetters = (s) => /\p{L}/u.test(s);

let dir;
try { dir = path.join(app, 'i18n'); if (!fs.existsSync(dir)) throw new Error(dir + ' is not here'); }
catch (e) { console.error('FAIL [i18n script]: ' + e.message); process.exit(3); }

/* A declared English fallback is not a wrong-script value: the product says, on the record, that this string
   stays English here. The served gate reads the same two sources, so both gates agree on what a declaration is.
   A language name is also not a wrong-script value: "العربية" belongs in the Amharic pack's row for Arabic,
   written in Arabic, because that is what the language is called. */
const provPath = 'tools/release/prism-i18n-provenance.json';
const legacyPath = 'tools/release/prism-i18n-legacy-english.json';
const namesPath = 'tools/i18n/lang-names.json';
let PROV = {}, LEGACY = new Set(), LANGNAMES = new Set();
try { PROV = JSON.parse(fs.readFileSync(provPath, 'utf8')); } catch (e) { console.error(`FAIL [i18n script]: ${provPath} unreadable - ${e.message}`); process.exit(3); }
try { LEGACY = new Set(JSON.parse(fs.readFileSync(legacyPath, 'utf8')).keys || []); } catch (e) { console.error(`FAIL [i18n script]: ${legacyPath} unreadable - ${e.message}`); process.exit(3); }
try { for (const v of Object.values(JSON.parse(fs.readFileSync(namesPath, 'utf8')).names || {})) if (v && v.en) LANGNAMES.add(v.en); } catch (e) { console.error(`FAIL [i18n script]: ${namesPath} unreadable - ${e.message}`); process.exit(3); }
const declared = (code, key) => {
  const rec = PROV[code] && PROV[code][key];
  if (rec && rec.source === 'fallback') return 'declared fallback';
  if (LEGACY.has(key)) return 'legacy English';
  if (LANGNAMES.has(key)) return 'language name';
  return null;
};

const packs = fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'index.json').sort();
if (!packs.length) { console.error('FAIL [i18n script]: no packs in ' + dir); process.exit(3); }

const wrong = [];              // {locale, script, value}
let checkedLocales = 0, checkedValues = 0, latinValues = 0, latinLocales = 0, letterless = 0, excluded = 0;
const perLocale = {};

for (const f of packs) {
  const code = f.replace(/\.json$/, '');
  const names = SCRIPT[code] ? SCRIPT[code].split('+') : null;
  let pack;
  try { pack = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
  catch (e) { console.error(`FAIL [i18n script]: ${f} is not JSON - ${e.message}`); process.exit(3); }
  const values = Object.values(pack).filter(v => typeof v === 'string');
  if (!names) { latinLocales++; latinValues += values.filter(hasLetters).length; continue; }
  checkedLocales++;
  let bad = 0;
  for (const [key, v] of Object.entries(pack)) {
    if (typeof v !== 'string') continue;
    if (!hasLetters(v)) { letterless++; continue; }
    if (declared(code, key)) { excluded++; continue; }
    checkedValues++;
    if (!inScript(v, names)) { bad++; if (wrong.length < 400) wrong.push({ locale: code, script: names.join('+'), key, value: v }); }
  }
  if (bad) perLocale[code] = bad;
}

const byLocale = Object.entries(perLocale).sort((a, b) => b[1] - a[1]);
if (asJson) {
  console.log(JSON.stringify({ checkedLocales, checkedValues, wrong: wrong.length, perLocale, latinLocales, latinValues, letterless }, null, 2));
} else {
  console.log(`packs: ${packs.length} | script-checkable locales: ${checkedLocales} | values checked: ${checkedValues}`);
  console.log(`wrong script: ${wrong.length} value(s) in ${byLocale.length} locale(s)` +
    (byLocale.length ? ' -> ' + byLocale.slice(0, maxReport).map(([c, n]) => `${c}:${n}`).join(' ') : ''));
  for (const w of wrong.slice(0, maxReport)) console.log(`  ${w.locale} [${w.script}] ${JSON.stringify(w.value.slice(0, 90))}`);
  console.log(`NOT COVERED HERE: ${latinValues} value(s) in ${latinLocales} Latin-script locale(s) - no codepoint can tell Czech from Polish, so those need a model or a person, not this gate`);
  console.log(`skipped as declared, legacy English or a language name: ${excluded} value(s)`);
  console.log(`letterless values skipped (no language to judge): ${letterless}`);
  console.log('This gate proves alphabet, not meaning. It is the first half of a native check, not the check.');
}
/* Report first, gate second. Without --gate this prints and exits 0: a number nobody has proved the exclusions
   of is a number to read, not a release to block. --gate is for after a fixture shows the exclusions are not
   hiding a real finding. */
process.exit(argv.includes('--gate') && wrong.length ? 1 : 0);
