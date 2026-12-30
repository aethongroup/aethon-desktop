#!/usr/bin/env node
/* The cells main gained after the name restore, where the writer translated Code Canvas.
 *
 * Two shapes, handled differently on purpose:
 *   - a case-only difference ("Code canvas") is typography: the sentence is right, the name is not written
 *     the way the company writes it, and a textual fix is exact.
 *   - an inflected or translated name ("koodilõuendil", "Kode-oihanean", "Koodikankaalla", "Kódvásznon")
 *     cannot be fixed by substitution: the name is carrying a case ending, and the sentence around it
 *     expects it. Those are re-asked from the source, proven by both readers, and deleted when unproven -
 *     English on that one cell is better than a name the reader will not recognise as the product.
 *
 *   node tools/release/i18n_lucid_name_cells.mjs [--write]
 */
import fs from 'node:fs';
import { verdictTwo } from './i18n_roundtrip_prover.mjs';

/* Arabic is hand-written, never machine. The full refusal (HAND_WRITTEN, and the reasons) lives in
   i18n_roundtrip_prover.mjs on refs/heads/lang/gates-and-tokens-kotb; this branch carries the one rule it
   needs, stated here so it cannot be missing by import. */
const machineWriteRefusal = (code) => (/^ar(-|$)/.test(code) ? 'arabic-is-hand-written' : null);

const WRITE = process.argv.includes('--write');
const CASE_ONLY = process.argv.includes('--case-only');
const DIR = 'lucid-web/i18n';
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'aethon-desktop' };
const BASE = 'https://datum-tr.aethongroup.workers.dev';
const NAMES = (() => {
  const d = JSON.parse(fs.readFileSync('tools/release/i18n-invariant-tokens.json', 'utf8'));
  return [...(d.tokens || []), ...(d.product_names || [])].sort((a, b) => b.length - a.length);
})();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* Present as a whole token, not merely as a substring. "Code Canvasis" contains "Code Canvas" and is not
   the product's name: it is the name with an Estonian case ending stuck to it, which is a different word on
   the screen. Substring matching cannot tell those apart, and it passed four of them before this existed. */
const namePresent = (name, out) => new RegExp('(?<![\\p{L}])' + esc(name) + '(?![\\p{L}])', 'u').test(String(out));
const lost = (src, out) => {
  for (const n of NAMES) {
    const re = new RegExp('(?<![\\p{L}])' + esc(n) + '(?![\\p{L}])', 'u');
    if (re.test(src) && !namePresent(n, String(out))) return n;
  }
  return null;
};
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
function parsePack(text) {
  const a = /window\.[A-Za-z_$][\w$]*\s*\[\s*["'][^"']+["']\s*\]\s*=/.exec(text);
  const st = a ? text.indexOf('{', a.index + a[0].length) : -1;
  if (st < 0) return null;
  let e = -1, d = 0, q = false, es = false;
  for (let i = st; i < text.length; i++) { const c = text[i]; if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (d === 0) { e = i; break; } } }
  try { return JSON.parse(text.slice(st, e + 1)); } catch (err) { return null; }
}
function replaceValue(text, key, value) {
  const q = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(' + q + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
  if (!re.test(text)) return null;
  const next = text.replace(re, (_m, pre) => pre + JSON.stringify(value));
  return parsePack(next) ? next : null;
}
function removeKey(text, key) {
  const K = '"' + esc(JSON.stringify(key).slice(1, -1)) + '"';
  for (const re of [new RegExp('\\s*' + K + '\\s*:\\s*"(?:[^"\\\\]|\\\\.)*"\\s*,'), new RegExp(',\\s*' + K + '\\s*:\\s*"(?:[^"\\\\]|\\\\.)*"'), new RegExp('\\s*' + K + '\\s*:\\s*"(?:[^"\\\\]|\\\\.)*"')]) {
    if (!re.test(text)) continue;
    const next = text.replace(re, '');
    if (parsePack(next)) return next;
  }
  return null;
}

const codes = fs.readdirSync(DIR).filter((f) => f.endsWith('.js') && f !== 'en.js').map((f) => f.replace('.js', ''));
const rows = [];
for (const code of codes) {
  const file = DIR + '/' + code + '.js';
  let text = fs.readFileSync(file, 'utf8');
  const map = parsePack(text);
  if (!map) { rows.push({ code, state: 'unreadable-pack' }); continue; }
  for (const [key, value] of Object.entries(map)) {
    if (typeof value !== 'string') continue;
    const name = lost(key, value);
    if (!name) continue;
    /* A case-only difference is the name written the way it is not written. Substituting it is exact. */
    const re = new RegExp(esc(name).replace(/ /g, '\\s+'), 'gi');
    const caseFixed = value.replace(re, name);
    if (caseFixed !== value) {
      const next = replaceValue(text, key, caseFixed);
      if (next) { text = next; if (WRITE) fs.writeFileSync(file, text); }
      rows.push({ code, name, key, state: WRITE ? 'case-fixed' : 'case-fix-dry', was: value, now: caseFixed });
      console.log(`  ${code.padEnd(7)} case-fixed ${JSON.stringify(caseFixed).slice(0, 60)}`);
      continue;
    }
    if (CASE_ONLY) { rows.push({ code, name, key, state: 'skipped-not-a-case-fix' }); continue; }
    const refusal = machineWriteRefusal(code);
    if (refusal) { rows.push({ code, name, key, state: 'held', why: refusal }); continue; }
    const lang = code.split('-')[0];
    const fi = await post('/translate-instruct', { source: 'en', target: lang, strings: [key], model: 'llama', max_tokens: 512 });
    const cand = fi && !fi.error ? ((fi.results || [])[0] || {}).out : null;
    if (!cand) { rows.push({ code, name, key, state: 'held', why: 'no-candidate' }); console.log(`  ${code.padEnd(7)} held: no candidate`); continue; }
    const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [cand], model: 'llama', max_tokens: 512 });
    const bm = await post('/translate', { source: lang, target: 'en', strings: [cand] });
    const v = verdictTwo(key, code, { out: cand }, { instruct: (bi && !bi.error ? (bi.results || [])[0] : null), m2m: (bm && !bm.error ? (bm.results || [])[0] : null) });
    if (v.state === 'proven' && namePresent(name, cand)) {
      const next = replaceValue(text, key, cand);
      if (next) { text = next; if (WRITE) fs.writeFileSync(file, text); }
      rows.push({ code, name, key, state: WRITE ? 'rewritten' : 'rewrite-dry', was: value, now: cand });
      console.log(`  ${code.padEnd(7)} rewritten ${JSON.stringify(cand).slice(0, 60)}`);
      continue;
    }
    const next = removeKey(text, key);
    if (next) { text = next; if (WRITE) fs.writeFileSync(file, text); }
    rows.push({ code, name, key, state: WRITE ? 'deleted' : 'delete-dry', why: v.state + (v.why ? ':' + v.why : ''), was: value, candidate: cand });
    console.log(`  ${code.padEnd(7)} deleted (${v.state}${v.why ? ':' + v.why : ''}) was ${JSON.stringify(value).slice(0, 40)}`);
  }
}
const by = {};
for (const r of rows) by[r.state] = (by[r.state] || 0) + 1;
fs.writeFileSync('tools/release/lucid-name-cells.json', JSON.stringify({
  why: 'Cells main gained after the name restore, where the writer translated Code Canvas. A case-only difference is fixed by substitution; a translated or inflected name is re-asked and proven, or deleted so the cell falls back to English.',
  measured: new Date().toISOString().slice(0, 10), write: WRITE, counts: by, cells: rows,
}, null, 1) + '\n');
console.log('\n' + JSON.stringify(by) + (WRITE ? '' : ' (dry run)'));
