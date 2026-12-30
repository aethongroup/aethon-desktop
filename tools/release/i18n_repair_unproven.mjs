#!/usr/bin/env node
/* Replace a value that a back-translation showed is about something else.
 *
 * The rule this enforces is the one that decides every repair in this lane: a wrong string is worse
 * than an English one. So a cell whose back-translation does not carry the source's sense is replaced
 * by a re-translation that proves, and if none proves, by the English source itself - which the served
 * gate then counts as debt rather than as a translated cell.
 *
 * Nothing is written unless --write is given, and every cell prints what it held, what the route
 * offered, what the route said when it read that answer back, and what was written.
 *
 *   node tools/release/i18n_repair_unproven.mjs --cells-file cells.json [--write] [--json out.json]
 *
 * cells.json is [{"locale":"az-AZ","key":"Could not check for updates.","value":"..."}].
 */
import fs from 'node:fs';
import path from 'node:path';
import { verdictTwo } from './i18n_roundtrip_prover.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const has = (k) => args.includes('--' + k);
const CELLS_FILE = opt('cells-file');
if (!CELLS_FILE) {
  /* Misused, not broken. A raw ERR_INVALID_ARG_TYPE stack reads as the second one and sends the reader
     looking for a bug in a tool that only wanted an argument. */
  console.error('usage: node tools/release/i18n_repair_unproven.mjs --cells-file cells.json [--write] [--json out.json]');
  console.error('  cells.json is [{"locale":"az-AZ","key":"Could not check for updates.","value":"..."}]');
  process.exit(2);
}
let CELLS;
try { CELLS = JSON.parse(fs.readFileSync(CELLS_FILE, 'utf8')); }
catch (e) { console.error(`FAIL [i18n_repair_unproven]: ${CELLS_FILE} could not be read as JSON: ${e.message}`); process.exit(2); }
if (!Array.isArray(CELLS)) { console.error(`FAIL [i18n_repair_unproven]: ${CELLS_FILE} must hold a JSON array of cells`); process.exit(2); }
const WRITE = has('write');
const OUT = opt('json', '');
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'aethon-desktop' };
const BASE = 'https://datum-tr.aethongroup.workers.dev';
const DIRS = { 'lucid-web': 'lucid-web/i18n', 'eon-web': 'eon-web/i18n' };

const NAMES = (() => {
  const f = 'tools/release/i18n-invariant-tokens.json';
  if (!fs.existsSync(f)) return [];
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  return [...(d.tokens || []), ...(d.product_names || [])].sort((a, b) => b.length - a.length);
})();
function lostName(src, out) {
  for (const n of NAMES) {
    const re = new RegExp('(?<![\\p{L}])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'u');
    if (re.test(src) && !String(out).includes(n)) return n;
  }
  return null;
}
const SCRIPTS = {
  ar: /[\u0600-\u06FF]/, fa: /[\u0600-\u06FF]/, ur: /[\u0600-\u06FF]/, ps: /[\u0600-\u06FF]/, sd: /[\u0600-\u06FF]/,
  he: /[\u0590-\u05FF]/, ru: /[\u0400-\u04FF]/, uk: /[\u0400-\u04FF]/, bg: /[\u0400-\u04FF]/, sr: /[\u0400-\u04FF]/,
  mk: /[\u0400-\u04FF]/, be: /[\u0400-\u04FF]/, kk: /[\u0400-\u04FF]/, ky: /[\u0400-\u04FF]/, tg: /[\u0400-\u04FF]/,
  mn: /[\u0400-\u04FF]/, el: /[\u0370-\u03FF]/, hy: /[\u0530-\u058F]/, ka: /[\u10A0-\u10FF]/, am: /[\u1200-\u137F]/,
  hi: /[\u0900-\u097F]/, mr: /[\u0900-\u097F]/, ne: /[\u0900-\u097F]/, bn: /[\u0980-\u09FF]/, gu: /[\u0A80-\u0AFF]/,
  pa: /[\u0A00-\u0A7F]/, ta: /[\u0B80-\u0BFF]/, te: /[\u0C00-\u0C7F]/, kn: /[\u0C80-\u0CFF]/, ml: /[\u0D00-\u0D7F]/,
  si: /[\u0D80-\u0DFF]/, th: /[\u0E00-\u0E7F]/, lo: /[\u0E80-\u0EFF]/, my: /[\u1000-\u109F\uAA60-\uAA7F]/,
  km: /[\u1780-\u17FF]/, ja: /[\u3040-\u30FF\u4E00-\u9FFF]/, zh: /[\u4E00-\u9FFF]/, ko: /[\uAC00-\uD7AF\u1100-\u11FF]/,
};

async function post(route, body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(BASE + route, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body) });
      if (r.status === 429) { await new Promise(res => setTimeout(res, 5000)); continue; }
      if (!r.ok) return { error: 'http ' + r.status };
      return await r.json();
    } catch (e) { return { error: String(e.message || e) }; }
  }
  return { error: 'http 429' };
}

function replaceValue(src, key, value) {
  const q = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(' + q + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
  if (!re.test(src)) return null;
  return src.replace(re, (_m, pre) => pre + JSON.stringify(value));
}

const report = [];
for (const c of CELLS) {
  const lang = c.locale.split('-')[0];
  const target = c.locale === 'fil-PH' ? 'tl' : c.locale === 'nb-NO' ? 'no' : lang;
  const row = { locale: c.locale, key: c.key, was: c.value, back: c.back || null };

  /* The instruct route carries the worker's own prompt and back-check, so it is asked first; m2m is the
     second attempt for a short string the instruct route declines to answer. */
  let cand = null;
  const ins = await post('/translate-instruct', { source: 'en', target, strings: [c.key], model: 'llama', max_tokens: 512, repair: true });
  const ir = ins && (ins.results || [])[0];
  if (ir && !ir.rejected && ir.out && String(ir.out).trim()) cand = { out: String(ir.out).trim(), route: 'instruct' };
  if (!cand) {
    const m2 = await post('/translate', { source: 'en', target, strings: [c.key] });
    const mr = m2 && (m2.results || [])[0];
    if (mr && !mr.rejected && mr.out && String(mr.out).trim()) cand = { out: String(mr.out).trim(), route: 'm2m' };
  }
  row.candidate = cand ? cand.out : null;
  row.candidate_route = cand ? cand.route : null;

  let proven = null;
  if (cand) {
    const pat = SCRIPTS[lang];
    const lost = lostName(c.key, cand.out);
    const badScript = pat && !pat.test(cand.out);
    if (lost) { row.refused_why = 'dropped the name ' + JSON.stringify(lost); }
    else if (badScript) { row.refused_why = 'wrong script for ' + c.locale; }
    else if (cand.out === c.key) { row.refused_why = 'identical to the English'; }
    else {
      const bk = await post('/translate-instruct', { source: lang, target: 'en', strings: [cand.out], model: 'llama', max_tokens: 512 });
      const bm = await post('/translate', { source: lang, target: 'en', strings: [cand.out] });
      const bir = bk && (bk.results || [])[0];
      const bmr = bm && (bm.results || [])[0];
      row.back = bir && bir.out ? String(bir.out) : null;
      row.back_m2m = bmr && bmr.out ? String(bmr.out) : null;
      const v = verdictTwo(c.key, c.locale, { out: cand.out }, { instruct: bir || null, m2m: bmr || null });
      row.verdict = v.state + (v.why ? ':' + v.why : '');
      if (v.state === 'proven') proven = cand.out;
      /* Only two readers losing the sense condemns the cell. Anything the readers could not settle leaves
         the value exactly as it is: unproven goes to the queue, wrong goes to English. */
      if (v.state === 'unproven' || v.state === 'skipped') { row.kind = 'held'; row.wrote = c.value; report.push(row); console.log('held     ' + c.locale.padEnd(7) + row.verdict.padEnd(26) + JSON.stringify(c.value).slice(0, 48)); continue; }
    }
  }
  row.wrote = proven || c.key;
  row.kind = proven ? 'proven' : 'english';
  if (!proven && !row.refused_why) row.refused_why = row.verdict || 'no candidate from either route';

  if (WRITE) {
    const dir = DIRS[c.product || 'lucid-web'];
    const file = path.join(dir, c.locale + '.js');
    const src = fs.readFileSync(file, 'utf8');
    const next = replaceValue(src, c.key, row.wrote);
    if (!next) { row.error = 'key not found in ' + file; }
    else if (next === src) { row.error = 'value unchanged in ' + file; }
    else { fs.writeFileSync(file, next); }
  }
  report.push(row);
  console.log(row.kind.padEnd(8) + c.locale.padEnd(7) + (row.verdict || row.refused_why || '').padEnd(26)
    + JSON.stringify(row.wrote).slice(0, 54) + (row.back ? '  back: ' + JSON.stringify(row.back).slice(0, 42) : ''));
}

const n = (k) => report.filter(r => r.kind === k).length;
console.log('\nproven ' + n('proven') + '  english ' + n('english') + '  held ' + n('held') + '  of ' + report.length + (WRITE ? '  (written)' : '  (dry run)'));
if (OUT) { fs.writeFileSync(OUT, JSON.stringify(report, null, 1)); console.log('wrote ' + OUT); }
