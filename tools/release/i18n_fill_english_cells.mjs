#!/usr/bin/env node
/* Fill the named cells that read English, the ones the sweep counts as debt, using the proven path.
 *
 * These cells already exist in the pack and their value equals the English key, so the fill tool's
 * "add what is missing" does not touch them. This replaces a value only when the two readers prove the
 * replacement, and leaves the English exactly as it was otherwise - a wrong string is worse than an
 * English one, and an English cell is honest debt.
 *
 * An unsupported_language refusal is a fact about the language, not a failed attempt: those cells are
 * written to a named-gap record and never retried, because retrying turns a known fact into "nothing came
 * back" and loses it.
 *
 *   node tools/release/i18n_fill_english_cells.mjs --product lucid [--write] [--limit N]
 */
import fs from 'node:fs';
import path from 'node:path';
import { verdictTwo, machineWriteRefusal, tokenizeNames, restoreNames, namesKept } from './i18n_roundtrip_prover.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);
const PRODUCT = String(opt('--product', 'lucid')).toLowerCase();
const WRITE = has('--write');
const LIMIT = Number(opt('--limit', '0')) || 0;
const UA = 'aethon-translate-client/1.0 (+https://aethongroup.com)';
const BASE = 'https://datum-tr.aethongroup.workers.dev';

const DIRS = { lucid: 'lucid-web/i18n', prism: 'prism/desk-src/app/i18n', forge: 'forge-site/i18n' };
const DIR = DIRS[PRODUCT];
const EXT = PRODUCT === 'lucid' ? 'js' : 'json';
const DEBT = 'tools/release/i18n-named-english-debt.json';
const GAPS = `tools/release/${PRODUCT}-i18n-unsupported-languages.json`;

const ALIAS = { nb: 'no', fil: 'tl', iw: 'he', in: 'id', ji: 'yi', mo: 'ro' };
const langOf = (code) => { const short = String(code).split('-')[0]; return ALIAS[short] || short; };

async function post(route, body) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(BASE + route, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body) });
      if (r.status === 429) { await new Promise((s) => setTimeout(s, 4000)); continue; }
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { await new Promise((s) => setTimeout(s, 1200)); }
  }
  return null;
}

function parseScript(src) {
  const anchor = /window\.[A-Za-z_$][\w$]*\s*\[\s*["'][^"']+["']\s*\]\s*=/.exec(src);
  const start = anchor ? src.indexOf('{', anchor.index + anchor[0].length) : -1;
  if (start < 0) return null;
  let end = -1, depth = 0, inStr = false, esc = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) return null;
  const map = {};
  const re = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(src.slice(start + 1, end)))) map[JSON.parse('"' + m[1] + '"')] = JSON.parse('"' + m[2] + '"');
  return map;
}
function readPack(code) {
  const f = path.join(DIR, code + '.' + EXT);
  if (!fs.existsSync(f)) return null;
  const text = fs.readFileSync(f, 'utf8');
  return { file: f, text, map: EXT === 'js' ? parseScript(text) : JSON.parse(text) };
}
function writeValue(file, text, key, value, ext) {
  const q = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(' + q + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
  if (!re.test(text)) return null;
  return text.replace(re, (_m, pre) => pre + JSON.stringify(value));
}


/* A value that dropped an invariant name is not a translation of that string: it renamed the product on
   that person's screen. The fill tool has had this check since 205 cells in 71 packs came back without
   their name; these two did not, and one of them wrote "Web 1.0, boud út de nûmer." for a string about
   DATUM. The sweep caught it, which is the gate working, but the writer should never have produced it. */
const INVARIANT_NAMES = (() => {
  try {
    const d = JSON.parse(fs.readFileSync('tools/release/i18n-invariant-tokens.json', 'utf8'));
    return [...(d.tokens || []), ...(d.product_names || [])].sort((a, b) => b.length - a.length);
  } catch (e) { return []; }
})();
function lostName(src, out) {
  for (const n of INVARIANT_NAMES) {
    const re = new RegExp('(?<![\\p{L}])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'u');
    if (re.test(src) && !String(out).includes(n)) return n;
  }
  return null;
}

const debt = JSON.parse(fs.readFileSync(DEBT, 'utf8'));
const wanted = Object.entries(debt.cells || {})
  .filter(([id, v]) => v.reason === 'untranslated' && id.toLowerCase().startsWith(PRODUCT + '/'))
  .map(([id]) => { const [head, key] = id.split('|'); return { locale: head.split('/')[1], key }; });
console.log(`${PRODUCT}: ${wanted.length} English cell(s) to try`);

let proven = 0, held = 0, unsupported = [];
const gaps = [];
const byLocale = new Map();
for (const w of wanted) { if (!byLocale.has(w.locale)) byLocale.set(w.locale, []); byLocale.get(w.locale).push(w.key); }

let done = 0;
for (const [locale, keys] of byLocale) {
  if (LIMIT && done >= LIMIT) break;
  const refusal = machineWriteRefusal(locale);
  if (refusal) { console.log(`  skip ${locale}: ${refusal}`); continue; }
  const pack = readPack(locale);
  if (!pack || !pack.map) { console.log(`  ${locale}: pack unreadable`); continue; }
  const lang = langOf(locale);
  for (const key of keys) {
    if (pack.map[key] !== key) continue;                 /* already translated */
    /* The name travels as a token so the route never has one to inflect: "PRISMu" cannot come back from a
       string that said {NAME1}. A token that does not survive means the sentence was rebuilt without the
       name, and that cell is held rather than written with the name put back by guess. */
    const tok = tokenizeNames(key);
    const fwd = await post('/translate', { source: 'en', target: locale, strings: [tok.text] });
    const fr = fwd && (fwd.results || [])[0];
    done++;
    if (fr && fr.rejected === 'unsupported_language') { unsupported.push(locale); gaps.push({ locale, key, reason: 'unsupported_language' }); continue; }
    if (fr && fr.out && !namesKept(fr.out, tok.map)) { held++; console.log(`  held ${locale.padEnd(7)} the name token did not survive`); continue; }
    const cand = fr && fr.out ? restoreNames(String(fr.out).trim(), tok.map) : '';
    if (!cand) { held++; continue; }
    const lost = lostName(key, cand);
    if (lost) { held++; console.log(`  held ${locale.padEnd(7)} dropped the name ${JSON.stringify(lost)}`); continue; }
    const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [cand], model: 'llama', max_tokens: 512 });
    const bm = await post('/translate', { source: lang, target: 'en', strings: [cand] });
    const bir = bi && (bi.results || [])[0];
    const bmr = bm && (bm.results || [])[0];
    const v = verdictTwo(key, locale, { out: cand }, { instruct: bir || null, m2m: bmr || null });
    if (v.state !== 'proven') { held++; console.log(`  held ${locale.padEnd(7)} ${v.state}:${v.why || ''} ${JSON.stringify(key).slice(0, 34)}`); continue; }
    if (WRITE) {
      const next = writeValue(pack.file, pack.text, key, cand, EXT);
      if (!next) { console.log(`  ${locale}: could not write ${key.slice(0, 20)}`); continue; }
      fs.writeFileSync(pack.file, next);
      pack.text = next; pack.map[key] = cand;
    }
    proven++;
    console.log(`  ok   ${locale.padEnd(7)} ${JSON.stringify(key).slice(0, 34)} -> ${JSON.stringify(cand).slice(0, 40)}`);
  }
}

console.log(`\nproven ${proven}, held ${held}, unsupported-language cells ${gaps.length}${WRITE ? ' (written)' : ' (dry run)'}`);
if (gaps.length) {
  const langs = [...new Set(gaps.map((g) => g.locale))].sort();
  const rec = {
    why: 'Cells whose language the translation model does not have. The route refuses them by name (unsupported_language), which is a fact about the language and not a failed attempt: these are never retried, because retrying turns a known fact into "nothing came back" and loses it. They read English in the product, and the count of languages a product really has must match the count it claims.',
    product: PRODUCT.toUpperCase(), measured: new Date().toISOString().slice(0, 10),
    languages: langs, cells: gaps,
  };
  fs.writeFileSync(GAPS, JSON.stringify(rec, null, 1) + '\n');
  console.log(`named gap recorded in ${GAPS}: ${langs.length} language(s) - ${langs.join(' ')}`);
}
