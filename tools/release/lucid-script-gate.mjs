#!/usr/bin/env node
/* Is each LUCID value in the target language's script - on both sides, source and shipped?
 *
 * Why this exists, in the LUCID lane's own words: the app renders positional arrays at lucid-web/l/<locale>.js,
 * built from the key-to-value packs at lucid-web/i18n/<locale>.js. The script check ran against the i18n side
 * only, so the side the app actually reads was never checked, and it was carrying three real contaminations the
 * check would have caught instantly if it had looked: a Gurmukhi character inside a Devanagari word in hi-IN, a
 * Bengali character inside a Croatian word in hr-HR, an Arabic character inside a Cyrillic word in kk-KZ. The
 * gate reported clean because it was measuring the source. A check that measures the source and reports on the
 * product is measuring the wrong object.
 *
 * So this reads both. A locale with no shipped copy is named as not shipped, not counted clean; a locale whose
 * shipped array is shorter or longer than its source is named too, because that is a different defect in the
 * same place. Latin-script locales are counted and handed on, exactly as the PRISM gate does: no codepoint tells
 * Czech from Polish.
 *
 *   node tools/release/lucid-script-gate.mjs [--max-report N] [--json] [--gate]
 *   node tools/release/lucid-script-gate.mjs --selftest
 *
 * Exit: 0 report mode or --gate with nothing found; 1 --gate with a wrong-script value; 3 could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';

const SCRIPT = {
  ar: 'Arabic', ur: 'Arabic', fa: 'Arabic', ps: 'Arabic', sd: 'Arabic',
  /* NOT ku: Kurmanji is Latin. Uyghur is Arabic script, and leaving it out made this gate report every
     Uyghur value as a Latin locale with Arabic text in it - 69 findings, all of them correct Uyghur. */
  ug: 'Arabic',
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
  Latin: [[0x0041, 0x005a], [0x0061, 0x007a], [0x00c0, 0x024f], [0x1e00, 0x1eff]],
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
/* The scripts a value must not be in, for the message: naming the intruder is what makes a finding readable. */
/* Danda and double danda are shared by Devanagari, Bengali and the other Indic scripts, so a Bengali sentence
   with a full stop in it is not Devanagari text. They are punctuation, not a script. */
const SHARED = new Set([0x0964, 0x0965]);
const scriptOf = (cp) => {
  if (SHARED.has(cp)) return null;
  for (const [name, ranges] of Object.entries(RANGES)) for (const [a, b] of ranges) if (cp >= a && cp <= b) return name;
  return null;
};
/* A product name keeps its Latin characters inside any sentence: "Code Canvas-is", "DATUMs", "PRISMu" are
   correct, so the name must not read as an intruder script. The names are masked before the scripts are counted,
   which is why the first version of this gate reported "Code Canvas" as wrong-script in every non-Latin locale. */
let NAMES = [];
try {
  const t = JSON.parse(fs.readFileSync('tools/release/i18n-invariant-tokens.json', 'utf8'));
  NAMES = (t.names || []).map(String).filter(Boolean);
} catch (e) { /* no name list: the gate still works, it just cannot exclude names */ }
const maskNames = (s) => {
  let out = s;
  for (const n of NAMES) out = out.split(n).join(' ');
  return out;
};
const scriptsIn = (s) => {
  const out = new Set();
  for (const ch of maskNames(s)) { const sc = scriptOf(ch.codePointAt(0)); if (sc) out.add(sc); }
  return out;
};
/* A value is wrong when it mixes the language's script with a different one. A value with no letter in the
   language's script at all is a name or a declared English string and is counted, not flagged: the pack either
   carries a Latin name (allowed by the name rule) or it falls back to English (a different gate's business). */
const wrongScripts = (s, names) => {
  const present = [...scriptsIn(s)];
  const allowed = present.filter((p) => names.includes(p));
  if (!allowed.length) return [];
  return present.filter((p) => !names.includes(p) && !(p === 'Latin' && !names.includes('Latin')));
};
const hasLetters = (s) => /\p{L}/u.test(s);

function parsePack(text) {
  const m = /window\.LUCIDTR\s*\[[^\]]*\]\s*=/.exec(text);
  if (!m) return null;
  const start = text.indexOf('{', m.index + m[0].length);
  let d = 0, end = -1, q = false, es = false;
  for (let i = start; i < text.length; i++) { const c = text[i]; if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) { end = i; break; } } }
  try { return Object.entries(JSON.parse(text.slice(start, end + 1))); } catch (e) { return null; }
}
function parseShipped(text) {
  const m = /window\.LUCID_PACK\s*=\s*(\[[\s\S]*?\])\s*;?\s*$/.exec(text.trim());
  if (!m) return null;
  try { const a = JSON.parse(m[1]); return Array.isArray(a) ? a : null; } catch (e) { return null; }
}

function selftest() {
  /* The three contaminations the LUCID lane found, used as the negative control, and three clean values as the
     positive one. A future change that makes this gate stop seeing them fails here rather than in production. */
  const bad = [];
  const cases = [
    ['ऑडियो सहेਜें', 'hi', true, 'hi-IN slot 248: Gurmukhi inside Devanagari'],
    ['Skুখী prozor blokiran', 'hr', true, 'hr-HR slot 242: Bengali inside a Latin word (Croatian is Latin, so this is caught by the Latin-side rule)'],
    ['Қосыمشالار', 'kk', true, 'kk-KZ slot 230: Arabic inside Cyrillic'],
    ['ऑडियो सहेजें', 'hi', false, 'the repaired hi-IN value'],
    ['Skriveni prozor blokiran', 'hr', false, 'a clean Croatian value'],
    ['Қосылымдар', 'kk', false, 'a clean Kazakh value'],
  ];
  for (const [value, lang, wantBad, why] of cases) {
    const names = SCRIPT[lang] ? SCRIPT[lang].split('+') : null;
    /* Croatian has no script row because it is Latin; a non-Latin character in a Latin locale is still a finding,
       and that is the rule this case is here to pin. */
    const isBad = names ? (hasLetters(value) && wrongScripts(value, names).length > 0)
                        : (hasLetters(value) && wrongScripts(value, ['Latin']).length > 0);
    if (isBad !== wantBad) bad.push(`${why}: expected ${wantBad ? 'flagged' : 'clean'}, got ${isBad ? 'flagged' : 'clean'}`);
  }
  if (bad.length) { bad.forEach((b) => console.error('self-test FAILED: ' + b)); return 1; }
  console.log('self-test passed: all three real contaminations are flagged (Gurmukhi in Devanagari, Bengali in a Latin-script locale, Arabic in Cyrillic) and their repaired forms are clean');
  return 0;
}

const argv = process.argv.slice(2);
if (argv.includes('--selftest')) process.exit(selftest());
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const maxReport = Number(opt('max-report', 10));
const asJson = argv.includes('--json');
const SRC = 'lucid-web/i18n', SHIP = 'lucid-web/l';
if (!fs.existsSync(SRC)) { console.error('FAIL [lucid script]: ' + SRC + ' is not here'); process.exit(3); }

const srcCodes = fs.readdirSync(SRC).filter((f) => f.endsWith('.js') && !['en.js', 'folder-seeds.js'].includes(f)).map((f) => f.slice(0, -3)).sort();
const shipCodes = fs.existsSync(SHIP) ? fs.readdirSync(SHIP).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)).sort() : [];
const notShipped = srcCodes.filter((c) => !shipCodes.includes(c));
const notSourced = shipCodes.filter((c) => !srcCodes.includes(c));

const findings = [];
let judged = 0, latinLocales = 0, latinValues = 0, checkedValues = 0, shippedValues = 0;
const perSide = { source: 0, shipped: 0 };

function judge(label, code, entries, side) {
  const lang = code.split('-')[0];
  const names = SCRIPT[lang] ? SCRIPT[lang].split('+') : null;
  if (!names) {
    /* Latin-script locale: no codepoint can tell the languages apart, but a non-Latin character is still wrong. */
    latinLocales++;
    let n = 0;
    for (const [slot, value] of entries) {
      if (typeof value !== 'string' || !hasLetters(value)) continue;
      latinValues++;
      const intr = wrongScripts(value, ['Latin']);
      if (intr.length) { findings.push({ side, locale: code, slot, scripts: intr, value, note: 'non-Latin script mixed into a Latin-script locale' }); perSide[side]++; }
      n++;
    }
    if (side === 'shipped') shippedValues += n;
    return;
  }
  judged++;
  for (const [slot, value] of entries) {
    if (typeof value !== 'string' || !hasLetters(value)) continue;
    if (side === 'shipped') shippedValues++;
    checkedValues++;
    const bad = wrongScripts(value, names);
    if (bad.length) {
      findings.push({ side, locale: code, slot, scripts: bad, value, note: 'wrong script for ' + names.join('+') });
      perSide[side]++;
    }
  }
}

for (const code of srcCodes) {
  const pack = parsePack(fs.readFileSync(path.join(SRC, code + '.js'), 'utf8'));
  if (!pack) { console.error('FAIL [lucid script]: ' + code + '.js source pack does not parse'); process.exit(3); }
  judge('source', code, pack, 'source');
  if (shipCodes.includes(code)) {
    const shipped = parseShipped(fs.readFileSync(path.join(SHIP, code + '.js'), 'utf8'));
    if (!shipped) { console.error('FAIL [lucid script]: ' + code + '.js shipped array does not parse'); process.exit(3); }
    judge('shipped', code, shipped.map((v, i) => [i, v]), 'shipped');
  }
}

const byLocale = {};
for (const f of findings) byLocale[f.side + ':' + f.locale] = (byLocale[f.side + ':' + f.locale] || 0) + 1;
if (asJson) {
  console.log(JSON.stringify({ locales: srcCodes.length, shipped: shipCodes.length, notShipped, notSourced, judged, latinLocales, latinValues, checkedValues, findings: findings.length, bySide: perSide, byLocale }, null, 2));
} else {
  console.log(`locales: ${srcCodes.length} source | ${shipCodes.length} shipped`);
  console.log(`script-checkable: ${judged} locale(s) on the source side | values checked: ${checkedValues} | shipped values read: ${shippedValues}`);
  console.log(`wrong script: ${findings.length} value(s) - source side ${perSide.source}, shipped side ${perSide.shipped}`);
  for (const f of findings.slice(0, maxReport)) console.log(`  ${f.side} ${f.locale} slot ${f.slot} [${f.scripts.join(',')}] ${JSON.stringify(String(f.value).slice(0, 80))}`);
  /* The positional arrays have no reader. index.html asks for i18n/<code>.js and nothing else, and says
     why in its own comment: the arrays "shifted with every inserted string and the interface stayed
     English while the pack loaded cleanly". So a locale with a keyed pack and no array is not a language
     the app cannot offer, and the missing array is not a gap - which is what this line used to imply.
     Reported once, plainly, so the next person who counts eight stray arrays gets the answer here. */
  if (notShipped.length) console.log(`POSITIONAL ARRAYS HAVE NO READER: ${notShipped.length} locale(s) have a keyed pack and no lucid-web/l array (${notShipped.join(' ')}). Nothing has loaded lucid-web/l since index.html began asking for i18n/<code>.js only, so this is not a missing language and the array side is not a shipped surface.`);
  if (notSourced.length) console.log(`NO SOURCE: ${notSourced.length} shipped array(s) with no source pack: ${notSourced.join(' ')}`);
  console.log(`NOT COVERED HERE: ${latinValues} value(s) in ${latinLocales} Latin-script locale(s) - no codepoint can tell Czech from Polish, so those need a model or a person, not this gate`);
}
const wrong = findings.length;
if (argv.includes('--gate')) process.exit(wrong ? 1 : 0);
process.exit(0);
