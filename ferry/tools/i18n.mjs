#!/usr/bin/env node
/* FERRY language packs.
 *
 * The page asks for 98 languages because the company site offers 98, and a language that is
 * offered but shows English is a lie in the picker. So every pack is a file in the product:
 * readable offline, provable against its own key list, and checked before it ships.
 *
 *   node tools/i18n.mjs [--locales de,fa] [--only-missing] [--limit 30] [--check-only]
 *
 * What it writes:
 *   page/i18n/<code>.json   one pack per language, with a _meta block that says where it came from
 *   page/i18n/index.json    the picker's list: code, native name, English name, direction
 *   tools/i18n-report.json  per-language verdict, so the count in the report is a measurement
 *
 * The translation is machine output from translate.googleapis.com. Every pack says so in its own
 * _meta block; nothing here claims a person read it. A pack that fails its checks is not written,
 * and the language is left out of index.json: a shorter honest list beats 98 rows of English.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const PAGE = path.join(ROOT, 'page');
const I18N = path.join(PAGE, 'i18n');

const argOf = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes('--' + n);

/* the same 98 the company site carries */
const LANGS = ('en ar es fr de pt it nl sv da no fi pl cs sk hu ro bg el hr sr sl uk ru be lt lv et tr az ka hy he fa ur ps ku hi bn pa gu mr ta te kn ml si ne '
  + 'zh-CN zh-TW ja ko th vi id ms tl my km lo mn kk uz ky tg sw am ha yo ig zu xh af so sn mg ny rw ht ceb haw sm la eo is ga cy mt sq mk bs ca eu gl lb fy yi sd').split(/\s+/).filter(Boolean);

const RTL = /^(ar|he|fa|ur|ps|sd|ug|yi|ckb)$/;

/* A language whose script is not Latin has to come back in that script, or the engine answered
 * with the wrong language - the failure the user hit before and the reason this gate exists. */
const SCRIPT = {
  ru: 'cyrillic', uk: 'cyrillic', be: 'cyrillic', bg: 'cyrillic', sr: 'cyrillic', mk: 'cyrillic',
  kk: 'cyrillic', ky: 'cyrillic', tg: 'cyrillic', mn: 'cyrillic',
  el: 'greek', he: 'hebrew', yi: 'hebrew',
  ar: 'arabic', fa: 'arabic', ur: 'arabic', ps: 'arabic', sd: 'arabic', ug: 'arabic',
  hi: 'devanagari', mr: 'devanagari', ne: 'devanagari',
  bn: 'bengali', pa: 'gurmukhi', gu: 'gujarati', ta: 'tamil', te: 'telugu', kn: 'kannada',
  ml: 'malayalam', si: 'sinhala', th: 'thai', lo: 'lao', km: 'khmer', my: 'myanmar',
  ka: 'georgian', hy: 'armenian', ko: 'hangul', 'zh-CN': 'han', 'zh-TW': 'han', ja: 'kana',
  am: 'ethiopic'
};

const SCRIPT_RE = {
  cyrillic: /[\u0400-\u04FF]/, greek: /[\u0370-\u03FF]/, hebrew: /[\u0590-\u05FF]/,
  arabic: /[\u0600-\u06FF\u0750-\u077F]/, devanagari: /[\u0900-\u097F]/, bengali: /[\u0980-\u09FF]/,
  gurmukhi: /[\u0A00-\u0A7F]/, gujarati: /[\u0A80-\u0AFF]/, tamil: /[\u0B80-\u0BFF]/,
  telugu: /[\u0C00-\u0C7F]/, kannada: /[\u0C80-\u0CFF]/, malayalam: /[\u0D00-\u0D7F]/,
  sinhala: /[\u0D80-\u0DFF]/, thai: /[\u0E00-\u0E7F]/, lao: /[\u0E80-\u0EFF]/,
  khmer: /[\u1780-\u17FF]/, myanmar: /[\u1000-\u109F]/, georgian: /[\u10A0-\u10FF]/,
  armenian: /[\u0530-\u058F]/, hangul: /[\uAC00-\uD7AF\u1100-\u11FF]/, han: /[\u4E00-\u9FFF]/,
  kana: /[\u3040-\u30FF]/, ethiopic: /[\u1200-\u137F]/
};

/* ---------------------------------------------------------------- the English source */

function englishKeys() {
  const src = fs.readFileSync(path.join(PAGE, 'ferry.js'), 'utf8');
  const start = src.indexOf('var EN = {');
  if (start < 0) throw new Error('ferry.js has no EN table');
  let i = src.indexOf('{', start);
  let depth = 0, end = -1;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') { depth--; if (!depth) { end = j + 1; break; } }
  }
  const block = src.slice(i, end);
  const out = {};
  const re = /^\s{4}([A-Za-z_][\w]*)\s*:\s*'((?:[^'\\]|\\.)*)'/gm;
  let m;
  while ((m = re.exec(block))) out[m[1]] = m[2].replace(/\\'/g, "'");
  // keys the markup asks for that the table also owns are the same keys; nothing to merge
  return out;
}

/* ---------------------------------------------------------------- translate */

const ENDPOINT = 'https://translate.googleapis.com/translate_a/single';

async function translateBatch(texts, target) {
  // The endpoint answers one q per request (repeated q returns only the first), so a batch goes
  // in as one q with the strings on their own lines: the engine keeps the line breaks, which is
  // what makes the answer splittable back into the same number of strings.
  const body = new URLSearchParams();
  body.set('client', 'gtx');
  body.set('sl', 'en');
  body.set('tl', target);
  body.set('dt', 't');
  body.set('q', texts.join('\n'));
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: body.toString()
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  const joined = (data[0] || []).map((seg) => (seg && seg[0]) || '').join('');
  const lines = joined.split('\n');
  if (lines.length === texts.length) return lines;
  // a translated line that itself wrapped breaks the alignment: ask one at a time instead
  const out = [];
  for (const t of texts) {
    const one = new URLSearchParams();
    one.set('client', 'gtx'); one.set('sl', 'en'); one.set('tl', target); one.set('dt', 't'); one.set('q', t);
    const r2 = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: one.toString() });
    if (!r2.ok) throw new Error('HTTP ' + r2.status);
    const d2 = await r2.json();
    out.push((d2[0] || []).map((seg) => (seg && seg[0]) || '').join('').replace(/\n/g, ' '));
  }
  return out;
}

/* keep placeholders and product names intact whatever the engine does with them */
function guard(original, translated) {
  let out = String(translated == null ? '' : translated).trim();
  const vars = original.match(/\{\w+\}/g) || [];
  for (const v of vars) if (out.indexOf(v) < 0) out += ' ' + v;
  if (/\bFERRY\b/.test(original) && !/\bFERRY\b/.test(out)) out = out.replace(/فيري|轮渡|フェリー/gi, 'FERRY');
  return out;
}

function checkPack(code, en, pack) {
  const problems = [];
  const keys = Object.keys(en);
  const missing = keys.filter((k) => !pack[k]);
  if (missing.length) problems.push('missing ' + missing.length + ' keys: ' + missing.slice(0, 4).join(','));
  const script = SCRIPT[code];
  if (script) {
    const re = SCRIPT_RE[script];
    let hit = 0, total = 0;
    for (const k of keys) {
      const v = pack[k] || '';
      if (!/[A-Za-z]{2}/.test(v) && !re.test(v)) continue; // pure numbers/placeholders prove nothing
      total++;
      if (re.test(v)) hit++;
    }
    if (total > 3 && hit / total < 0.6) problems.push('only ' + hit + '/' + total + ' strings are in ' + script);
  }
  // a pack that is the English table with a different name is not a translation
  let same = 0, comparable = 0;
  for (const k of keys) {
    if (!/[A-Za-z]{3}/.test(en[k])) continue;
    comparable++;
    if ((pack[k] || '').trim() === en[k].trim()) same++;
  }
  if (comparable > 5 && same / comparable > 0.5) problems.push(same + '/' + comparable + ' strings are still English');
  for (const k of keys) {
    const vars = (en[k].match(/[{][^{}]+[}]/g) || []);
    for (const v of vars) if ((pack[k] || '').indexOf(v) < 0) { problems.push('placeholder ' + v + ' lost in ' + k); break; }
    /* The other half of the same rule, and the half nothing checked: a translator turns "{when}" into
     * "{متى}", the pack then carries both the translated one and the English one that guard() appended, and
     * the page prints the stray token to the person reading it. A brace token the English string does not
     * have is a string that will show raw braces, so it fails here rather than in front of a reader. */
    const strays = ((pack[k] || '').match(/[{][^{}]+[}]/g) || []).filter((t) => !vars.includes(t));
    if (strays.length) { problems.push('stray placeholder ' + strays[0] + ' in ' + k); break; }
  }
  return problems;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function buildPack(code, en, names) {
  const keys = Object.keys(en);
  const pack = {};
  for (let i = 0; i < keys.length; i += 25) {
    const slice = keys.slice(i, i + 25);
    const texts = slice.map((k) => en[k]);
    let out;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { out = await translateBatch(texts, code); break; } catch (e) {
        if (attempt === 4) throw e;
        const limited = /429/.test(String(e.message));
        await sleep(limited ? 18000 * (attempt + 1) : 1200 * (attempt + 1));
      }
    }
    if (!out || out.length !== slice.length) throw new Error('short answer for ' + code);
    for (let j = 0; j < slice.length; j++) pack[slice[j]] = guard(en[slice[j]], out[j]);
  }
  return pack;
}

/* ---------------------------------------------------------------- main */

async function main() {
  const en = englishKeys();

  /* --check-only: gate the packs that are already on disk (including ones written by hand) and
   * rebuild index.json from what passed. No network. */
  if (has('check-only')) {
    const report = {};
    const listed = [];
    const names = JSON.parse(fs.readFileSync(path.join(here, 'lang-names.json'), 'utf8')).names;
    for (const code of LANGS) {
      if (code === 'en') { listed.push({ code: 'en', native: names.en.native, english: 'English', rtl: false }); continue; }
      const file = path.join(I18N, code + '.json');
      if (!fs.existsSync(file)) continue;
      let pack;
      try { pack = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { report[code] = { ok: false, problems: ['unreadable json'] }; continue; }
      const problems = checkPack(code, en, pack);
      if (problems.length) { report[code] = { ok: false, problems }; console.log('FAIL ' + code + ': ' + problems.join('; ')); continue; }
      report[code] = { ok: true, strings: Object.keys(en).length };
      const base = code.split('-')[0];
      const n = names[code] || names[base];
      listed.push({ code, native: n ? n.native : code, english: n ? n.en : code, rtl: RTL.test(base) });
      console.log('ok   ' + code);
    }
    fs.writeFileSync(path.join(I18N, 'index.json'), JSON.stringify({ count: listed.length, languages: listed }, null, 1) + '\n');
    fs.writeFileSync(path.join(here, 'i18n-report.json'), JSON.stringify(report, null, 1) + '\n');
    console.log('\nlisted ' + listed.length + ' of ' + LANGS.length);
    return;
  }
  const names = JSON.parse(fs.readFileSync(path.join(here, 'lang-names.json'), 'utf8')).names;
  fs.mkdirSync(I18N, { recursive: true });

  const only = argOf('locales', '');
  let todo = only ? only.split(',') : LANGS.slice();
  if (has('only-missing')) todo = todo.filter((c) => c !== 'en' && !fs.existsSync(path.join(I18N, c + '.json')));
  const limit = parseInt(argOf('limit', '0'), 10);
  if (limit > 0) todo = todo.slice(0, limit);
  todo = todo.filter((c) => c !== 'en');

  const report = fs.existsSync(path.join(here, 'i18n-report.json'))
    ? JSON.parse(fs.readFileSync(path.join(here, 'i18n-report.json'), 'utf8'))
    : {};

  for (const code of todo) {
    try {
      const pack = await buildPack(code, en, names);
      const problems = checkPack(code, en, pack);
      if (problems.length) {
        report[code] = { ok: false, problems };
        console.log('FAIL ' + code + ': ' + problems.join('; '));
        continue;
      }
      const out = { _meta: {
        source: 'translate.googleapis.com', machine: true, reviewed: false,
        date: new Date().toISOString().slice(0, 10),
        note: 'Machine translation, not reviewed by a person. Product names (FERRY, DATUM) stay as written.'
      } };
      for (const k of Object.keys(en)) out[k] = pack[k];
      fs.writeFileSync(path.join(I18N, code + '.json'), JSON.stringify(out, null, 1) + '\n');
      report[code] = { ok: true, strings: Object.keys(en).length };
      console.log('ok   ' + code + ' (' + Object.keys(en).length + ' strings)');
    } catch (e) {
      report[code] = { ok: false, problems: [String(e.message || e)] };
      console.log('ERR  ' + code + ': ' + e.message);
    }
    const gap = parseInt(argOf('sleep', '2500'), 10);
    if (gap > 0) await sleep(gap);
  }

  // index.json is built from what actually exists and passed, so the picker can never offer a
  // language the product does not have.
  const listed = [];
  for (const code of LANGS) {
    if (code === 'en') {
      listed.push({ code: 'en', native: names.en.native, english: 'English', rtl: false });
      continue;
    }
    const p = path.join(I18N, code + '.json');
    if (!fs.existsSync(p)) continue;
    if (report[code] && report[code].ok === false) continue;
    const base = code.split('-')[0];
    const n = names[code] || names[base];
    listed.push({
      code,
      native: n ? n.native : code,
      english: n ? n.en : code,
      rtl: RTL.test(base)
    });
  }
  fs.writeFileSync(path.join(I18N, 'index.json'), JSON.stringify({ count: listed.length, languages: listed }, null, 1) + '\n');
  fs.writeFileSync(path.join(here, 'i18n-report.json'), JSON.stringify(report, null, 1) + '\n');
  const ok = Object.keys(report).filter((c) => report[c].ok).length;
  console.log('\nlisted ' + listed.length + ' of ' + LANGS.length + ' languages; ' + ok + ' packs verified so far');
}

main().catch((e) => { console.error(e); process.exit(1); });
