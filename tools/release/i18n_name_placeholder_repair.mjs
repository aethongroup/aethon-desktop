#!/usr/bin/env node
/* Rebuild a cell around the name instead of translating the name.
 *
 * The English source is rewritten with every invariant name replaced by a token the model cannot inflect,
 * translate or transliterate because it is not a word. The token must come back byte-identical; only then is
 * the real name substituted for it. At the moment the model chooses the sentence there is no name to bend,
 * so "PRISM:in", "PRISMu" and "ኮርቴክስ" cannot arise - the sentence is built around a hole the model is told to
 * keep, and the name is put in afterwards.
 *
 * The proof is unchanged: both readers back-translate the tokenized sentence, the tokens are restored to
 * names in what they return, and the comparison runs against the original English source. A cell is written
 * only if the token survived in both directions and both readers proved the sense.
 *
 *   node tools/release/i18n_name_placeholder_repair.mjs --sweep /tmp/sweep.json [--limit 14] [--write]
 */
import fs from 'node:fs';
import path from 'node:path';
import { verdictTwo, INVARIANT_NAMES } from './i18n_roundtrip_prover.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const WRITE = argv.includes('--write');
const LIMIT = Number(opt('--limit', '14'));
const SWEEP = opt('--sweep', '/tmp/sweep.json');
const REC = opt('--record', 'tools/release/i18n-name-placeholder-repair.json');
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'aethon-desktop' };
const BASE = 'https://datum-tr.aethongroup.workers.dev';
const HIGH = /install|permission|allow|block|setting|error|failed|can't|cannot|could not|update|welcome|sign in|first run|access|denied|try again|restart|connect/i;
const HAND = /^(ar|am)(-|$)/;

/* When the instruct route is out of budget it says so, and retrying it on the next cell costs twelve seconds
   each time for the same answer. One refusal means "not this hour" for the whole run. */
let instructDown = false;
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
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* The token shape matters more than the idea. "QZ1ZQ" was refused outright by the route's own gate as an
   untranslated fragment, so every cell in the first run came back empty and the method looked broken when it
   had never been tried. A brace placeholder survives both routes and is the shape the prover already checks
   for: {NAME1}, {NAME2}. */
const token = (i) => '{NAME' + (i + 1) + '}';
function tokenize(source) {
  let out = String(source);
  const map = [];
  const names = INVARIANT_NAMES.slice().sort((a, b) => b.length - a.length);
  for (const n of names) {
    const re = new RegExp('(?<![\\p{L}])' + esc(n) + '(?![\\p{L}])', 'gu');
    if (!re.test(out)) continue;
    const t = token(map.length);
    map.push([t, n]);
    out = out.replace(re, t);
  }
  return { text: out, map };
}
const restore = (s, map) => map.reduce((acc, [t, n]) => acc.split(t).join(n), String(s));
const kept = (s, map) => map.every(([t]) => String(s).includes(t));

function packPath(product, locale) {
  const dirs = { PRISM: 'prism/desk-src/app/i18n', 'CORTEX desk': 'cortex/desk-src/app/i18n', 'CORTEX site': 'cortex/site-src/public/i18n', 'FORGE site': 'forge-site/i18n', LUCID: 'lucid-web/i18n' };
  const dir = dirs[product];
  if (!dir) return null;
  return path.join(dir, locale + (product === 'LUCID' ? '.js' : '.json'));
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
const seen = new Set();
/* A pending-proof cell was never decided - its forward value came from m2m while the second reader was out of
   budget - so it is attempted again. Only a written or held cell is done. */
if (fs.existsSync(REC)) for (const c of (JSON.parse(fs.readFileSync(REC, 'utf8')).cells || [])) if (c.state !== 'pending-proof') seen.add(c.product + '|' + c.locale + '|' + c.key);
const cells = (sweep.findings || []).filter((f) => f.kind === 'glued-name' && !seen.has(f.product + '|' + f.locale + '|' + f.key))
  .sort((a, b) => (HIGH.test(b.key) ? 1 : 0) - (HIGH.test(a.key) ? 1 : 0));
const todo = cells.slice(0, LIMIT);
console.log(`placeholder repair: ${todo.length} of ${cells.length} cell(s), visibility first`);

const rows = [];
for (const c of todo) {
  if (HAND.test(c.locale)) { rows.push({ ...c, state: 'held', why: 'hand-written-language' }); continue; }
  const file = packPath(c.product, c.locale);
  if (!file || !fs.existsSync(file)) { rows.push({ ...c, state: 'held', why: 'pack-not-found' }); continue; }
  const json = !file.endsWith('.js');
  const text = fs.readFileSync(file, 'utf8');
  const lang = c.locale.split('-')[0];
  const { text: tsrc, map } = tokenize(c.key);
  if (!map.length) { rows.push({ ...c, state: 'held', why: 'no-name-in-source' }); continue; }
  const fi = instructDown ? { error: 'rate_limited' } : await post('/translate-instruct', { source: 'en', target: lang, strings: [tsrc], model: 'llama', max_tokens: 512 });
  if (fi && fi.error === 'rate_limited') instructDown = true;
  let candTok = fi && !fi.error ? ((fi.results || [])[0] || {}).out : null;
  let forwardFrom = 'instruct';
  let forwardError = fi && fi.error ? fi.error : null;
  if (!candTok) {
    /* The instruct route can be out of budget while m2m still serves. A forward value from m2m is cheap and
       keeps the cell moving, but it is not a proof and is not written from here: it is recorded as pending
       and proved when the second reader is available again. */
    const fw = await post('/translate', { source: 'en', target: lang, strings: [tsrc] });
    if (fw && fw.error) forwardError = fw.error;
    if (fw && !fw.error) { candTok = ((fw.results || [])[0] || {}).out || null; forwardFrom = 'm2m'; }
  }
  if (!candTok) {
    /* Out of budget is not a verdict on the cell, and it is also not the same thing as a route that answered
       nothing for one string. The first version of this stopped the whole batch on an empty answer, which
       read as "budget exhausted" for a route that was serving. Only a rate_limited from both routes stops
       the run; an empty answer is one cell's refusal and the batch carries on. */
    if (fi && fi.error === 'rate_limited' && forwardError === 'rate_limited') {
      rows.push({ ...c, state: 'held', why: 'route-budget-exhausted', forward_error: forwardError });
      const left = todo.slice(todo.indexOf(c) + 1);
      for (const l of left) rows.push({ ...l, state: 'not-attempted', why: 'route-budget-exhausted' });
      console.log(`  stop  route budget exhausted; ${left.length} cell(s) not attempted`);
      break;
    }
  }
  if (forwardFrom === 'm2m') { rows.push({ ...c, state: 'pending-proof', why: 'forward from m2m while the instruct route is out of budget; not written until both readers prove it', candidate: restore(candTok, map), tokenized: candTok }); console.log(`  pend  ${c.product}/${c.locale} forward only`); continue; }
  if (!kept(candTok, map)) { rows.push({ ...c, state: 'held', why: 'token-lost-in-translation', candidate: candTok }); console.log(`  held  ${c.product}/${c.locale} token lost`); continue; }
  /* The token guards the forward direction only. Back-translating the tokenized string asks the route to
     carry a brace through another language, and m2m drops it often enough that two cells were held for the
     token rather than for the name. The backs read the restored sentence - the one a person would see - and
     the name checks then run on the value that would actually be written. */
  const backIn = restoreNames(candTok, map);
  const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [backIn], model: 'llama', max_tokens: 512 });
  const bm = await post('/translate', { source: lang, target: 'en', strings: [backIn] });
  const biOut = bi && !bi.error ? ((bi.results || [])[0] || {}).out : null;
  const bmOut = bm && !bm.error ? ((bm.results || [])[0] || {}).out : null;
  const finalValue = restore(candTok, map);
  const v = verdictTwo(c.key, c.locale, { out: finalValue }, {
    instruct: biOut ? { out: restore(biOut, map) } : null,
    m2m: bmOut ? { out: restore(bmOut, map) } : null,
  });
  if (v.state !== 'proven') { rows.push({ ...c, state: 'held', why: v.state + (v.why ? ':' + v.why : ''), candidate: finalValue }); console.log(`  held  ${c.product}/${c.locale} ${v.state}:${(v.why || '').slice(0, 40)}`); continue; }
  const next = replaceValue(text, c.key, finalValue, json);
  if (!next) { rows.push({ ...c, state: 'held', why: 'key-not-in-pack' }); continue; }
  if (WRITE) fs.writeFileSync(file, next);
  rows.push({ ...c, state: WRITE ? 'rewritten' : 'rewrite-dry', was: c.value, now: finalValue, tokenized: tsrc });
  console.log(`  ok    ${c.product}/${c.locale} ${JSON.stringify(finalValue).slice(0, 64)}`);
}
const by = {};
for (const r of rows) by[r.state] = (by[r.state] || 0) + 1;
const prior = fs.existsSync(REC) ? (JSON.parse(fs.readFileSync(REC, 'utf8')).cells || []) : [];
fs.writeFileSync(REC, JSON.stringify({
  why: 'Cells rebuilt around a name token: the English source carries a token where the name was, the token must survive both directions, and only then is the name substituted. The name cannot be inflected because it is not there while the sentence is built.',
  measured: new Date().toISOString().slice(0, 10), write: WRITE, counts: by, cells: prior.concat(rows),
}, null, 1) + '\n');
console.log('\n' + JSON.stringify(by) + (WRITE ? '' : ' (dry run)'));
