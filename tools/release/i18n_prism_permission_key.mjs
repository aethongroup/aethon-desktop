#!/usr/bin/env node
/* The PRISM install-permission sentence shipped in 96 packs. Most are translations. Some are not: a
 * repeated syllable, a sentence about something else entirely, or the product's own name rewritten in
 * another alphabet ("Присм"), which a reader takes as a different product.
 *
 * For every pack that carries the key: if the value is defective, ask for a new one from the source entry
 * that now exists in en.json, prove it with both readers, and write it only if it passes. A value that
 * cannot be proven is deleted rather than replaced with a plausible sentence, so the pack falls back to
 * the English source and the gap is visible instead of silent.
 *
 *   node tools/release/i18n_prism_permission_key.mjs [--write]
 */
import fs from 'node:fs';
import { verdictTwo, machineWriteRefusal } from './i18n_roundtrip_prover.mjs';

const WRITE = process.argv.includes('--write');
const DIR = 'prism/desk-src/app/i18n';
const UA = 'aethon-translate-client/1.0 (+https://aethongroup.com)';
const BASE = 'https://datum-tr.aethongroup.workers.dev';
const NAMES = (() => {
  const d = JSON.parse(fs.readFileSync('tools/release/i18n-invariant-tokens.json', 'utf8'));
  return [...(d.tokens || []), ...(d.product_names || [])].sort((a, b) => b.length - a.length);
})();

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

function lostName(src, out) {
  for (const n of NAMES) {
    const re = new RegExp('(?<![\\p{L}])' + esc(n) + '(?![\\p{L}])', 'u');
    if (re.test(src) && !String(out).includes(n)) return n;
  }
  return null;
}
/* A repeated syllable is the cheapest garbage to detect: the same word four times, or three words twice
   in a row. It is not a style judgement, it is a loop. */
function repetition(out) {
  /* Only an adjacent repeat counts. Counting how often a word appears in the whole string flagged Welsh
     "yn" four times and Yoruba "awọn" four times as loops, and those are function words in a correct
     sentence: a metric that fails known-right values is broken, not strict. A loop repeats itself
     immediately, which is what a decoder falling over looks like. */
  const words = String(out).split(/\s+/).filter(Boolean);
  for (let n = 1; n <= 3; n++) {
    for (let i = 0; i + 2 * n <= words.length; i++) {
      if (words.slice(i, i + n).join(' ') === words.slice(i + n, i + 2 * n).join(' ')) {
        return 'repeats-itself:' + words.slice(i, i + n).join(' ').slice(0, 14);
      }
    }
  }
  return null;
}
function removeKey(text, key) {
  /* Removing the entry and its comma is only safe when another entry follows. When this is the last
     entry, the comma to remove is the one before it, and taking the wrong one leaves a file that does not
     parse - which is how a "clean" fix ships a broken pack. Each candidate is parsed before it is kept. */
  const K = '"' + esc(JSON.stringify(key).slice(1, -1)) + '"';
  const tries = [
    new RegExp('\\s*' + K + '\\s*:\\s*"(?:[^"\\\\]|\\\\.)*"\\s*,'),
    new RegExp(',\\s*' + K + '\\s*:\\s*"(?:[^"\\\\]|\\\\.)*"'),
    new RegExp('\\s*' + K + '\\s*:\\s*"(?:[^"\\\\]|\\\\.)*"'),
  ];
  for (const re of tries) {
    if (!re.test(text)) continue;
    const next = text.replace(re, '');
    try { JSON.parse(next); return next; } catch (e) { /* try the next shape */ }
  }
  return null;
}
function replaceValue(text, key, value) {
  const re = new RegExp('("' + esc(JSON.stringify(key).slice(1, -1)) + '"\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
  if (!re.test(text)) return null;
  return text.replace(re, (_m, pre) => pre + JSON.stringify(value));
}

const en = JSON.parse(fs.readFileSync(DIR + '/en.json', 'utf8'));
const KEY = Object.keys(en).find((k) => k.startsWith('PRISM asks the system when a feature needs access'));
if (!KEY) { console.log('the key is not in en.json - nothing to do'); process.exit(0); }
const SRC = en[KEY];
console.log('source entry: ' + JSON.stringify(SRC).slice(0, 90) + '…');

const codes = fs.readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'en.json').map((f) => f.replace('.json', ''));
const rows = [];
for (const code of codes) {
  const file = DIR + '/' + code + '.json';
  let text = fs.readFileSync(file, 'utf8');
  let map; try { map = JSON.parse(text); } catch (e) { rows.push({ code, state: 'unreadable-pack' }); continue; }
  if (!(KEY in map)) continue;
  const v = map[KEY];
  const reasons = [];
  const lost = lostName(KEY, v);
  if (lost) reasons.push('lost-the-name:' + lost);
  const rep = repetition(v);
  if (rep) reasons.push(rep);
  if (!reasons.length) { rows.push({ code, state: 'kept' }); continue; }
  const refusal = machineWriteRefusal(code);
  if (refusal) { rows.push({ code, state: 'held', why: refusal, reasons }); continue; }
  /* The candidate comes from the instruct reader first. m2m100 is the route that produced the defect in
     the first place, and on Uzbek it loops ("O'z o'z o'z…") no matter what it is asked, so asking it
     again is how a bad value gets a twin. */
  const lang = code.split('-')[0];
  let cand = null, candFrom = null;
  const fi = await post('/translate-instruct', { source: 'en', target: lang, strings: [SRC], model: 'llama', max_tokens: 512 });
  if (fi && !fi.error && (fi.results || [])[0]) { cand = (fi.results || [])[0].out || (fi.results || [])[0]; candFrom = 'instruct'; }
  if (!cand) {
    const fwd = await post('/translate', { source: 'en', target: code, strings: [SRC] });
    if (fwd && !fwd.error) { const r0 = (fwd.results || [])[0]; cand = r0 && (r0.out || r0); if (cand) candFrom = 'm2m'; }
  }
  if (!cand) { rows.push({ code, state: 'held', why: 'no-candidate', reasons }); continue; }
  if (typeof cand === 'string' && repetition(cand)) { rows.push({ code, state: 'deleted', why: 'candidate-loops', reasons, was: v, candidate: cand }); if (WRITE) { const nx = removeKey(text, KEY); if (nx) fs.writeFileSync(file, nx); } console.log(`  ${code.padEnd(6)} deleted (candidate loops) was ${JSON.stringify(v).slice(0,30)}`); continue; }
  const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [cand], model: 'llama', max_tokens: 512 });
  const bm = await post('/translate', { source: lang, target: 'en', strings: [cand] });
  const vv = verdictTwo(KEY, code, { out: cand }, { instruct: (bi && !bi.error ? (bi.results || [])[0] : null), m2m: (bm && !bm.error ? (bm.results || [])[0] : null) });
  if (vv.state !== 'proven') {
    if (WRITE) { const next = removeKey(text, KEY); if (next) fs.writeFileSync(file, next); }
    rows.push({ code, state: 'deleted', why: vv.state + (vv.why ? ':' + vv.why : ''), reasons, was: v, candidate: cand, candidateFrom: candFrom });
    console.log(`  ${code.padEnd(6)} deleted (${vv.state}${vv.why ? ':' + vv.why : ''}) was ${JSON.stringify(v).slice(0, 34)}`);
    continue;
  }
  if (WRITE) { const next = replaceValue(text, KEY, cand); if (next) fs.writeFileSync(file, next); }
  rows.push({ code, state: 'rewritten', reasons, was: v, now: cand, candidateFrom: candFrom });
  console.log(`  ${code.padEnd(6)} rewritten (${candFrom}) ${JSON.stringify(cand).slice(0, 60)}`);
}
const by = {};
for (const r of rows) by[r.state] = (by[r.state] || 0) + 1;
fs.writeFileSync('tools/release/prism-permission-key.json', JSON.stringify({
  why: 'The PRISM install-permission sentence: values that lost the name or looped were re-translated from the source entry and proven by both readers, or deleted so the pack falls back to English. A deleted value is a visible gap, not a silent guess.',
  key: KEY, source: SRC, measured: new Date().toISOString().slice(0, 10), write: WRITE, counts: by, packs: rows,
}, null, 1) + '\n');
console.log('\n' + JSON.stringify(by) + (WRITE ? '' : ' (dry run)'));
