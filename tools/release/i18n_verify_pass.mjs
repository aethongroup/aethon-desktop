#!/usr/bin/env node
/* Check what a translated value says, one locale at a time, by translating it back.
 *
 * The gates answer "is it there" and "is it in the right script". Neither answers "does it mean the
 * English string", which is the only question that catches a plausible wrong sentence - the kk cell that
 * held the lyrics of Happy Birthday passed every guard in the repo.
 *
 * The unit of work is a locale, not a string: the worker takes many strings per request, so one call
 * back-translates a whole pack. Each value is then scored against its English source by word overlap,
 * and the lowest scores are the ones worth a reader's eyes. This is model-checking, never native: the
 * output says so, and a string it clears is "model-verified", not verified.
 *
 * Usage: node tools/release/i18n_verify_pass.mjs --packs <dir> --locales <a,b,c> [--out <file>] [--limit 40]
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const packsDir = opt('--packs');
const locales = (opt('--locales') || '').split(',').filter(Boolean);
const outFile = opt('--out') || '/tmp/verify-pass.json';
const limit = Number(opt('--limit') || 40);
/* A calibration run wants a handful of values, not a pack: --max caps how many values a locale is checked
   with, so the scorer can be tried against strings whose answer is already known. */
const maxPer = Number(opt('--max') || 0);
if (!packsDir || !locales.length) { console.error('verify: --packs <dir> and --locales a,b,c are required'); process.exit(2); }

const words = (s) => String(s).toLowerCase().normalize('NFC').match(/[\p{L}\p{N}']+/gu) || [];
const stop = new Set('a an the of to and or in on for with your you it is are be as at by from that this these those i we they he she not no do does'.split(' '));
const content = (s) => words(s).filter((w) => !stop.has(w) && w.length > 1);
/* Overlap of content words, symmetric: a value that keeps half the sentence scores around 0.5, a value
   that is a different sentence scores near 0 whatever its length. */
/* Word overlap by four-letter prefix, not exact match. Exact matching scored "Add captions" ->
   "Untertitel hinzufügen" -> back "Adding Subtitles" at zero, because "Add" is not "Adding"; a metric that
   fails a correct German value cannot judge anything in any language. Four letters keeps "adding"/"add"
   together and still separates "captions" from "subtitles". */
const stem = (w) => w.slice(0, 4);
function score(key, back) {
  const a = new Set(content(key).map(stem)), b = new Set(content(back).map(stem));
  if (!a.size || !b.size) return 1;
  let hit = 0;
  for (const w of a) if (b.has(w)) hit++;
  return hit / Math.max(a.size, b.size);
}

const results = [];
for (const code of locales) {
  const file = path.join(packsDir, `${code}.json`);
  if (!fs.existsSync(file)) { console.error('verify: no pack ' + file); continue; }
  const pack = JSON.parse(fs.readFileSync(file, 'utf8'));
  let entries = Object.entries(pack).filter(([k, v]) => typeof v === 'string' && v.trim() && v.trim() !== k.trim() && v.length < 300);
  /* The control set is the strings this route is most constrained on: those carrying a placeholder, where
     the value must keep {s} or {v} and the surrounding words are ordinary vocabulary. Its score says whether
     the route can read this language at all, so the per-cell threshold can be relative to it instead of a
     number picked by hand. A locale whose control set scores low gets no claim either way. */
  const control = entries.filter(([k]) => /\{\w+\}/.test(k)).slice(0, 20);
  if (maxPer) entries = entries.slice(0, maxPer);
  /* --longest keeps the prose: the longest values are the sentences a reader reads, and they are where a
     whole-sentence hallucination hides. A pass that only reaches short labels answers a different question. */
  const longest = Number(opt('--longest') || 0);
  if (longest) entries = entries.slice().sort((a, b) => b[1].length - a[1].length).slice(0, longest);
  const strings = [...control.map(([, v]) => v), ...entries.map(([, v]) => v)];
  const back = new Array(strings.length).fill('');
  const send = async (batch) => {
    const r = await fetch('https://datum-tr.aethongroup.workers.dev/translate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
      body: JSON.stringify({ strings: batch, source: code, target: 'en' }),
    });
    const j = await r.json().catch(() => ({}));
    const outs = (j.results || []).map((x) => x.out || '');
    while (outs.length < batch.length) outs.push('');
    return outs;
  };
  /* Eight at a time, then a second attempt one string at a time. The route drops strings from a large
     batch - not by length, which is why a length limit was the wrong first guess: the same 195-character
     value comes back alone and vanishes inside a batch of forty. A string that fails twice is recorded as
     unchecked with that fact, because "the route could not read it" and "the value is fine" must not look
     the same. */
  const idx = strings.map((_, i) => i);
  for (let i = 0; i < idx.length; i += 8) {
    const slice = idx.slice(i, i + 8);
    const outs = await send(slice.map((n) => strings[n]));
    slice.forEach((n, j) => { back[n] = outs[j] || ''; });
  }
  for (const n of idx.filter((n) => !back[n])) back[n] = (await send([strings[n]]))[0] || '';
  const controlScores = control.map(([k], i) => (back[i] ? score(k, back[i]) : null)).filter((x) => x !== null);
  const controlMean = controlScores.length ? controlScores.reduce((a, b) => a + b, 0) / controlScores.length : null;
  const floor = controlMean === null ? null : Math.max(0.2, controlMean - 0.45);
  const off = i => i + control.length;
  entries.forEach(([k, v], i) => {
    const b = back[off(i)] || '';
    const row = b ? { locale: code, key: k, value: v, back: b, score: Number(score(k, b).toFixed(2)) } : { locale: code, key: k, value: v, back: '', score: null, unchecked: 'the route returned nothing for this string' };
    row.control = controlMean === null ? null : Number(controlMean.toFixed(2));
    row.flagged = floor !== null && row.score !== null && row.score < floor;
    results.push(row);
  });
  const bad = results.filter((r) => r.locale === code && r.flagged).length;
  const skipped = results.filter((r) => r.locale === code && r.score === null).length;
  console.log(`${code}: ${entries.length} checked, control ${controlMean === null ? 'n/a' : controlMean.toFixed(2)}, floor ${floor === null ? 'n/a' : floor.toFixed(2)}, ${bad} below it, ${skipped} unchecked`);
}
results.sort((a, b) => (a.score === null ? 2 : a.score) - (b.score === null ? 2 : b.score));
fs.writeFileSync(outFile, JSON.stringify({ method: 'model-checked by back-translation, not native', checked_at: new Date().toISOString(), results }, null, 1));
console.log(`\nlowest ${limit} of ${results.length}:`);
for (const r of results.slice(0, limit)) console.log(`  ${r.score.toFixed(2)} ${r.locale} "${r.key.slice(0, 46)}" -> "${r.value.slice(0, 46)}" back: "${r.back.slice(0, 46)}"`);
