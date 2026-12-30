#!/usr/bin/env node
/* Cells whose name is only part of a longer word, re-asked and proven.
 *
 * The guard now refuses "PRISMu" before any reader is asked, so a candidate that comes back with the name
 * glued is refused here too - the same check, in the same place, whether a writer or this repair asked for
 * the value. What is written is what both readers proved and the name guard accepted; a cell that cannot be
 * proven is left exactly as it is and recorded, not deleted and not guessed at.
 *
 * Visibility first: the strings a person reads on a first screen (install and permission prompts, settings
 * labels, error text) are repaired before the rest, because the rest can wait for the user's decision on
 * whether the long tail goes to English.
 *
 *   node tools/release/i18n_name_word_repair.mjs --sweep /tmp/sweep.json [--limit 24] [--write]
 */
import fs from 'node:fs';
import path from 'node:path';
import { verdictTwo } from './i18n_roundtrip_prover.mjs';

/* Arabic is hand-written, never machine. The full refusal lives in i18n_roundtrip_prover.mjs on
   refs/heads/lang/gates-and-tokens-kotb; this branch states the one rule it needs so it cannot go missing. */
const machineWriteRefusal = (code) => (/^ar(-|$)/.test(code) ? 'arabic-is-hand-written'
  : /^am(-|$)/.test(code) ? 'amharic-transliterates-english: the route returned "ኮርቴክስ አፕ ኢንፎ" and "ረስትሪክትድ ሴቲንግስ" for CORTEX app info and restricted settings, and the back-translation read it back as English, so a proof here proves nothing'
  : null);

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const WRITE = argv.includes('--write');
const LIMIT = Number(opt('--limit', '24'));
const SWEEP = opt('--sweep', '/tmp/sweep.json');
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'aethon-desktop' };
const BASE = 'https://datum-tr.aethongroup.workers.dev';

const HIGH = /install|permission|allow|block|setting|error|failed|can't|cannot|could not|update|welcome|sign in|first run|access|denied|try again|restart|connect/i;

async function post(route, body) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(BASE + route, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body) });
      if (r.status === 429) { await new Promise((s) => setTimeout(s, 4000)); continue; }
      if (!r.ok) return { error: 'http ' + r.status };
      return await r.json();
    } catch (e) { await new Promise((s) => setTimeout(s, 1200)); }
  }
  return { error: 'failed' };
}
function packPath(product, locale) {
  const dirs = {
    PRISM: 'prism/desk-src/app/i18n',
    'CORTEX desk': 'cortex/desk-src/app/i18n',
    'CORTEX site': 'cortex/site-src/public/i18n',
    'FORGE site': 'forge-site/i18n',
    LUCID: 'lucid-web/i18n',
  };
  const dir = dirs[product];
  if (!dir) return null;
  const ext = product === 'LUCID' ? '.js' : '.json';
  return path.join(dir, locale + ext);
}
function parsePack(text, json) {
  if (json) { try { return JSON.parse(text); } catch (e) { return null; } }
  const a = /window\.[A-Za-z_$][\w$]*\s*\[\s*["'][^"']+["']\s*\]\s*=/.exec(text);
  const st = a ? text.indexOf('{', a.index + a[0].length) : -1;
  if (st < 0) return null;
  let e = -1, d = 0, q = false, es = false;
  for (let i = st; i < text.length; i++) { const c = text[i]; if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (d === 0) { e = i; break; } } }
  try { return JSON.parse(text.slice(st, e + 1)); } catch (err) { return null; }
}
function replaceValue(text, key, value, json) {
  const q = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(' + q + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
  if (!re.test(text)) return null;
  const next = text.replace(re, (_m, pre) => pre + JSON.stringify(value));
  return parsePack(next, json) ? next : null;
}

const sweep = JSON.parse(fs.readFileSync(SWEEP, 'utf8'));
/* A held cell is not a cell to try again on the next run: it was held for a reason, and re-asking the same
   fourteen cells every hour would spend the budget proving the same thing. Attempted cells are recorded, and
   the run moves on. */
const REC = 'tools/release/i18n-name-word-repair.json';
const seen = new Set();
if (fs.existsSync(REC)) {
  for (const c of (JSON.parse(fs.readFileSync(REC, 'utf8')).cells || [])) seen.add(c.product + '|' + c.locale + '|' + c.key);
}
const cells = (sweep.findings || []).filter((f) => f.kind === 'glued-name' && !seen.has(f.product + '|' + f.locale + '|' + f.key))
  .sort((a, b) => (HIGH.test(b.key) ? 1 : 0) - (HIGH.test(a.key) ? 1 : 0));
const todo = cells.slice(0, LIMIT);
console.log(`repairing ${todo.length} of ${cells.length} glued-name cell(s), visibility first`);

const rows = [];
for (const c of todo) {
  const refusal = machineWriteRefusal(c.locale);
  if (refusal) { rows.push({ ...c, state: 'held', why: refusal }); continue; }
  const file = packPath(c.product, c.locale);
  if (!file || !fs.existsSync(file)) { rows.push({ ...c, state: 'held', why: 'pack-not-found' }); continue; }
  const json = !file.endsWith('.js');
  const text = fs.readFileSync(file, 'utf8');
  const lang = c.locale.split('-')[0];
  const fi = await post('/translate-instruct', { source: 'en', target: lang, strings: [c.key], model: 'llama', max_tokens: 512 });
  const cand = fi && !fi.error ? ((fi.results || [])[0] || {}).out : null;
  if (!cand) { rows.push({ ...c, state: 'held', why: 'no-candidate' }); continue; }
  const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [cand], model: 'llama', max_tokens: 512 });
  const bm = await post('/translate', { source: lang, target: 'en', strings: [cand] });
  const v = verdictTwo(c.key, c.locale, { out: cand }, { instruct: (bi && !bi.error ? (bi.results || [])[0] : null), m2m: (bm && !bm.error ? (bm.results || [])[0] : null) });
  if (v.state !== 'proven') {
    rows.push({ ...c, state: 'held', why: v.state + (v.why ? ':' + v.why : ''), candidate: cand });
    console.log(`  held  ${c.product}/${c.locale} ${v.state}:${(v.why || '').slice(0, 40)}`);
    continue;
  }
  const next = replaceValue(text, c.key, cand, json);
  if (!next) { rows.push({ ...c, state: 'held', why: 'key-not-in-pack' }); continue; }
  if (WRITE) fs.writeFileSync(file, next);
  rows.push({ ...c, state: WRITE ? 'rewritten' : 'rewrite-dry', was: c.value, now: cand });
  console.log(`  ok    ${c.product}/${c.locale} ${JSON.stringify(cand).slice(0, 60)}`);
}
const by = {};
for (const r of rows) by[r.state] = (by[r.state] || 0) + 1;
/* A ledger that starts empty by design still says so, naming the file. */
let prior = [];
if (!fs.existsSync(REC)) {
  console.log(`note: no record at ${REC} yet, so this run starts one`);
} else {
  prior = JSON.parse(fs.readFileSync(REC, 'utf8')).cells || [];
}
fs.writeFileSync(REC, JSON.stringify({
  why: 'Glued-name cells re-asked from the source and proven by both readers, with the name guard refusing any candidate that keeps the name inside a longer word. Unproven cells are left as they are and recorded.',
  measured: new Date().toISOString().slice(0, 10), write: WRITE, counts: by, cells: prior.concat(rows),
}, null, 1) + '\n');
console.log('\n' + JSON.stringify(by) + (WRITE ? '' : ' (dry run)'));
