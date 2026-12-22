#!/usr/bin/env node
/* Every pack, every value, every run of letters: does the script of that run belong to the language?
 *
 * Why this is not a Cyrillic check. A guard that names one alphabet catches one alphabet. The class is
 * "a word in the wrong script inside a string", and Cyrillic typed inside a Kurdish sentence is one
 * instance of it. The others are Latin words left inside an Arabic or Hebrew pack, Arabic inside a
 * Latin pack, a Greek word inside a Cyrillic one. This walks the Unicode script of every letter run in
 * every value and asks one question: can this script belong to this language?
 *
 * What it does not judge: whether the words are right. It cannot. It answers only the script question,
 * and it reports a brand token or an acronym separately from a word, because "CORTEX" and "API" are
 * Latin in every language on purpose and a Latin word in a Kurdish pack is a leftover.
 *
 *   node tools/release/i18n_script_audit.mjs [--json /tmp/script-audit.json] [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { eonAndroidPacks, eonTreeDir } from './eon-tree.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const JSON_OUT = opt('--json', '');
const VERBOSE = argv.includes('--verbose');

const PRODUCTS = [
  ['PRISM', [['prism/desk-src/app/i18n', 'json']]],
  // cortex/site-src/public is the tree cortex-web-deploy.yml publishes. desk-src/app is a copy nothing
  // deploys, and an audit that reads it describes a tree no person receives.
  ['CORTEX', [['cortex/site-src/public/i18n', 'json']]],
  ['FORGE', [['forge-site/i18n', 'json'], ['forge-site/i18n/apps', 'json']]],
  ['EON', [['eon-web/i18n', 'js'], [eonAndroidPacks(), 'js']]],
  ['LUCID', [['lucid-web/i18n', 'js']]],
];

// The scripts a language writes with. A language absent from this table is reported, not skipped: an
// unknown locale is a gap in the audit, and a gap that prints as clean is the failure this file exists
// to prevent.
const LATIN = 'Latin', ARABIC = 'Arabic', HEBREW = 'Hebrew', CYRILLIC = 'Cyrillic', GREEK = 'Greek',
  DEVANAGARI = 'Devanagari', BENGALI = 'Bengali', GURMUKHI = 'Gurmukhi', GUJARATI = 'Gujarati',
  ORIYA = 'Oriya', TAMIL = 'Tamil', TELUGU = 'Telugu', KANNADA = 'Kannada', MALAYALAM = 'Malayalam',
  SINHALA = 'Sinhala', THAI = 'Thai', LAO = 'Lao', KHMER = 'Khmer', MYANMAR = 'Myanmar',
  GEORGIAN = 'Georgian', ARMENIAN = 'Armenian', ETHIOPIC = 'Ethiopic', THAANA = 'Thaana',
  HANGUL = 'Hangul', HAN = 'Han', HIRAGANA = 'Hiragana', KATAKANA = 'Katakana';

const LOCALE_SCRIPTS = {
  af: [LATIN], am: [ETHIOPIC], ar: [ARABIC], as: [BENGALI], az: [LATIN], be: [CYRILLIC],
  bg: [CYRILLIC], bn: [BENGALI], bs: [LATIN], ca: [LATIN], cs: [LATIN], cy: [LATIN], da: [LATIN],
  de: [LATIN], dv: [THAANA], el: [GREEK], eo: [LATIN], es: [LATIN], et: [LATIN], eu: [LATIN],
  fa: [ARABIC], fi: [LATIN], fil: [LATIN], fr: [LATIN], ga: [LATIN], gl: [LATIN], gu: [GUJARATI],
  ha: [LATIN], haw: [LATIN], he: [HEBREW], hi: [DEVANAGARI], hr: [LATIN], hu: [LATIN],
  hy: [ARMENIAN], id: [LATIN], ig: [LATIN], is: [LATIN], it: [LATIN], ja: [HAN, HIRAGANA, KATAKANA],
  jv: [LATIN], ka: [GEORGIAN], kk: [CYRILLIC], km: [KHMER], kn: [KANNADA], ko: [HANGUL],
  ku: [LATIN], ckb: [ARABIC], ky: [CYRILLIC], la: [LATIN], lb: [LATIN], lo: [LAO], lt: [LATIN],
  lv: [LATIN], mg: [LATIN], mi: [LATIN], mk: [CYRILLIC], ml: [MALAYALAM], mn: [CYRILLIC],
  mr: [DEVANAGARI], ms: [LATIN], mt: [LATIN], my: [MYANMAR], nb: [LATIN], ne: [DEVANAGARI],
  nl: [LATIN], no: [LATIN], ny: [LATIN], co: [LATIN], fy: [LATIN], gd: [LATIN], ht: [LATIN], or: [ORIYA], pa: [GURMUKHI], pl: [LATIN], ps: [ARABIC],
  pt: [LATIN], ro: [LATIN], ru: [CYRILLIC], rw: [LATIN], sd: [ARABIC], si: [SINHALA],
  sk: [LATIN], sl: [LATIN], sm: [LATIN], sn: [LATIN], so: [LATIN], sq: [LATIN], sr: [CYRILLIC],
  su: [LATIN], sv: [LATIN], sw: [LATIN], ta: [TAMIL], te: [TELUGU], tg: [CYRILLIC], th: [THAI],
  ti: [ETHIOPIC], tk: [LATIN], tl: [LATIN], tr: [LATIN], ug: [ARABIC], uk: [CYRILLIC],
  ur: [ARABIC], uz: [LATIN], vi: [LATIN], xh: [LATIN], yi: [HEBREW], yo: [LATIN], zh: [HAN],
  zu: [LATIN], 'zh-TW': [HAN], 'zh-CN': [HAN], ceb: [LATIN], ha: [LATIN], 'pt-BR': [LATIN],
  'en-GB': [LATIN], haw: [LATIN], la: [LATIN], fil: [LATIN],
};

// Product, company and technical tokens that are Latin in every language on purpose.
const BRANDS = new Set(['datum', 'aethon', 'prism', 'forge', 'cortex', 'lucid', 'eon', 'sentrix',
  'omniverse', 'redline', 'orion', 'nur', 'google', 'apple', 'ios', 'android', 'windows', 'macos',
  'linux', 'github', 'stripe', 'paypal', 'openai', 'chatgpt', 'whatsapp', 'telegram', 'slack',
  'notion', 'figma', 'youtube', 'twitter', 'facebook', 'instagram', 'tiktok', 'linkedin', 'zoom',
  'excel', 'word', 'powerpoint', 'pdf', 'csv', 'json', 'html', 'css', 'api', 'url', 'http', 'https',
  'sms', 'otp', 'pin', 'gps', 'qr', 'ai', 'ml', 'llm', 'gpt', 'cpu', 'gpu', 'ram', 'usb', 'wifi',
  'bluetooth', 'nfc', 'mp3', 'mp4', 'gb', 'mb', 'kb', 'tb', 'id', 'ok']);

const SCRIPT_RX = [
  [LATIN, /\p{Script=Latin}/u], [ARABIC, /\p{Script=Arabic}/u], [HEBREW, /\p{Script=Hebrew}/u],
  [CYRILLIC, /\p{Script=Cyrillic}/u], [GREEK, /\p{Script=Greek}/u], [DEVANAGARI, /\p{Script=Devanagari}/u],
  [BENGALI, /\p{Script=Bengali}/u], [GURMUKHI, /\p{Script=Gurmukhi}/u], [GUJARATI, /\p{Script=Gujarati}/u],
  [ORIYA, /\p{Script=Oriya}/u], [TAMIL, /\p{Script=Tamil}/u], [TELUGU, /\p{Script=Telugu}/u],
  [KANNADA, /\p{Script=Kannada}/u], [MALAYALAM, /\p{Script=Malayalam}/u], [SINHALA, /\p{Script=Sinhala}/u],
  [THAI, /\p{Script=Thai}/u], [LAO, /\p{Script=Lao}/u], [KHMER, /\p{Script=Khmer}/u],
  [MYANMAR, /\p{Script=Myanmar}/u], [GEORGIAN, /\p{Script=Georgian}/u], [ARMENIAN, /\p{Script=Armenian}/u],
  [ETHIOPIC, /\p{Script=Ethiopic}/u], [THAANA, /\p{Script=Thaana}/u], [HANGUL, /\p{Script=Hangul}/u],
  [HIRAGANA, /\p{Script=Hiragana}/u], [KATAKANA, /\p{Script=Katakana}/u], [HAN, /\p{Script=Han}/u],
];
const LETTER = /\p{L}/u;

function scriptOf(ch) {
  if (!LETTER.test(ch)) return null;
  // Common and Inherited letters are modifiers, not a language's script: the okina in Hawaiian, the
  // apostrophe in a contraction. Counting them as a foreign script buried the real findings under
  // four thousand false ones on the first run of this file.
  if (/\p{Script=Common}|\p{Script=Inherited}/u.test(ch)) return null;
  for (const [name, rx] of SCRIPT_RX) if (rx.test(ch)) return name;
  return 'Other';
}

// Runs of letters of one script, plus the combining marks that belong to them (a Kurdish or Devanagari
// word breaks into pieces without them and every piece then looks like a short foreign fragment).
function runsOf(text) {
  const runs = [];
  let cur = null;
  for (const ch of String(text)) {
    if (/\p{M}/u.test(ch) && cur) { cur.text += ch; continue; }
    const s = scriptOf(ch);
    if (!s) { cur = null; continue; }
    if (cur && cur.script === s) cur.text += ch;
    else { cur = { script: s, text: ch }; runs.push(cur); }
  }
  return runs;
}

const load = (file, kind) => {
  const src = fs.readFileSync(file, 'utf8');
  if (kind === 'json') { try { return JSON.parse(src); } catch (e) { return null; } }
  const ctx = { window: {} };
  vm.createContext(ctx);
  try { vm.runInContext(src, ctx); } catch (e) { return null; }
  const T = ctx.window.LUCIDTR || ctx.window.EONTR || ctx.window.LUCID_PACK || {};
  const k = Object.keys(T)[0];
  const v = k ? T[k] : null;
  return v && typeof v === 'object' ? v : null;
};

// Packs are named both ways: ku and ku-TR, ur and ur-PK. The region does not change the script, so the
// base subtag is what the table is keyed on; a handful of packs use a legacy or alternate code.
const ALIAS = { jw: 'jv', in: 'id', iw: 'he', mo: 'ro', 'zh-hant': 'zh-TW', 'zh-hans': 'zh' };
export function baseLocale(locale) {
  const low = String(locale).toLowerCase();
  const full = ALIAS[low] || low;
  const base = full.split('-')[0];
  return LOCALE_SCRIPTS[full] ? full : (ALIAS[base] || base);
}

export function auditValue(locale, value) {
  const allowed = LOCALE_SCRIPTS[baseLocale(locale)];
  const runs = runsOf(value);
  // A value that is entirely Latin is an untranslated cell, and the English-identical count owns that
  // question. A Latin word inside a value that is otherwise in the language is the case this audit is
  // for: a word someone left behind, which reads as a translation and is not one.
  const mixed = allowed && !allowed.includes(LATIN) && runs.some((r) => allowed.includes(r.script));
  const out = { wrong: [], latinLeftover: [], brand: 0, technical: 0, unknownLocale: !allowed };
  const leftIdx = [];
  for (let ri = 0; ri < runs.length; ri++) {
    const run = runs[ri];
    if (run.text.length < 2 && run.script !== 'Other') continue;
    if (allowed && allowed.includes(run.script)) continue;
    if (run.script === LATIN) {
      const low = run.text.toLowerCase();
      if (BRANDS.has(low)) { out.brand++; continue; }
      // A short all-capitals token is a technical acronym (API, PDF, USD); a lowercase or mixed-case
      // Latin word inside a non-Latin pack is a leftover, which is the case worth naming.
      if (run.text.length <= 6 && run.text === run.text.toUpperCase()) { out.technical++; continue; }
      if (mixed) { out.latinLeftover.push(run.text); leftIdx.push(ri); }
      else out.technical++;
      continue;
    }
    out.wrong.push({ script: run.script, text: run.text });
  }
  /* Group the leftover Latin words into phrases. runsOf breaks on every non-letter, so two leftover runs
     adjacent in the array are separated by nothing but spaces or punctuation - they are one phrase. A
     phrase of one to three words is plausibly a name, a brand or an acronym; four or more words inside a
     pack that is otherwise in another script is a sentence that was never translated. Counting the words
     alone cannot tell those apart, which is why the two numbers are reported apart. */
  out.phrases = [];
  let phrase = null;
  for (let ri = 0; ri < runs.length; ri++) {
    if (leftIdx.includes(ri)) { if (phrase) phrase.words.push(runs[ri].text); else phrase = { words: [runs[ri].text] }; }
    else if (phrase) { out.phrases.push(phrase); phrase = null; }
  }
  if (phrase) out.phrases.push(phrase);
  return out;
}

const report = {};
const longPhrases = [];
let shortPhrases = 0;
const findings = [];
const unknown = new Set();
for (const [product, sources] of PRODUCTS) {
  report[product] = { locales: 0, cells: 0, wrong: 0, latinLeftover: 0, perLocale: {} };
  const codes = new Set();
  for (const [dir, kind] of sources) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.' + kind)) continue;
      if (/^(index|notice|origin|provenance|folder-seeds|en)\./.test(f)) continue;
      codes.add(f.slice(0, -kind.length - 1));
    }
  }
  for (const code of codes) {
    let cells = 0, wrong = 0, leftover = 0;
    for (const [dir, kind] of sources) {
      const file = path.join(dir, `${code}.${kind}`);
      if (!fs.existsSync(file)) continue;
      const pack = load(file, kind);
      if (!pack) { findings.push({ product, locale: code, key: '(pack)', kind: 'unreadable', detail: file }); continue; }
      for (const [k, v] of Object.entries(pack)) {
        if (typeof v !== 'string') continue;
        cells++;
        // A cell that still reads its own key is the untranslated case, measured by the English-identical
        // count. It is not a wrong-script finding, and the picker's endonyms (العربية in every pack)
        // live here, which is where the first run's three thousand Arabic "errors" came from.
        if (v === k) continue;
        // The picker's own endonym cells: a pack carries the language's name in its own script, so
        // 'العربية' inside the ig pack is the Arabic name of Arabic, not Arabic left in Igbo. The cell
        // is the name rendering itself, so the value is part of the key it sits under.
        if (v.length > 1 && (k.includes(v) || v.includes(k))) continue;
        const r = auditValue(code, v);
        if (r.unknownLocale) unknown.add(code);
        for (const w of r.wrong) { wrong++; findings.push({ product, locale: code, key: k, kind: 'wrong-script', script: w.script, text: w.text, value: v }); }
        for (const t of r.latinLeftover) { leftover++; findings.push({ product, locale: code, key: k, kind: 'latin-word', text: t, value: v }); }
        for (const ph of r.phrases || []) {
          if (ph.words.length >= 4) { longPhrases.push({ product, locale: code, key: k, words: ph.words.length, text: ph.words.join(' '), value: v }); }
          else shortPhrases++;
        }
      }
    }
    report[product].locales++;
    report[product].cells += cells;
    report[product].wrong += wrong;
    report[product].latinLeftover += leftover;
    if (wrong || leftover) report[product].perLocale[code] = { wrong, leftover };
  }
}

for (const [product, r] of Object.entries(report)) {
  const bad = Object.entries(r.perLocale).sort((a, b) => (b[1].wrong + b[1].leftover) - (a[1].wrong + a[1].leftover));
  console.log(`${product}: ${r.locales} locales, ${r.cells} cells, wrong-script runs ${r.wrong}, Latin words in a non-Latin pack ${r.latinLeftover}, ${bad.length} locales affected`);
  for (const [code, c] of bad.slice(0, 12)) console.log(`   ${code.padEnd(7)} wrong-script ${String(c.wrong).padStart(3)}  latin ${String(c.leftover).padStart(3)}`);
  if (bad.length > 12) console.log(`   ... ${bad.length - 12} more locales`);
}
const byLocale = {};
for (const f of findings) { const k = f.locale + '|' + f.kind; byLocale[k] = (byLocale[k] || 0) + 1; }
const wrongTotal = findings.filter((f) => f.kind === 'wrong-script').length;
const latinTotal = findings.filter((f) => f.kind === 'latin-word').length;
console.log(`\ntotal: ${wrongTotal} wrong-script runs, ${latinTotal} Latin words in a non-Latin pack, across ${new Set(findings.map((f) => f.locale)).size} locales`);
if (unknown.size) console.log(`unknown locales (no script in the table, reported not skipped): ${[...unknown].sort().join(' ')}`);
if (VERBOSE) for (const f of findings.slice(0, 60)) console.log(' ', JSON.stringify(f));
if (JSON_OUT) { fs.writeFileSync(JSON_OUT, JSON.stringify({ report, findings }, null, 1)); console.log(`wrote ${JSON_OUT}`); }

/* The two numbers the residue question turns on, printed apart: a short Latin phrase inside a non-Latin
   pack is a name, a long one is a sentence someone never translated. */
console.log(`latin phrases: ${shortPhrases} of 1-3 words, ${longPhrases.length} of 4+ words`);
for (const f of longPhrases.slice(0, 40)) console.log(`  ${f.product}/${f.locale} [${f.words}w] ${f.key.slice(0, 40)} -> ${f.value.slice(0, 110)}`);
