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
function score(key, back) {
  const a = new Set(content(key)), b = new Set(content(back));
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
  if (maxPer) entries = entries.slice(0, maxPer);
  const strings = entries.map(([, v]) => v);
  const back = [];
  for (let i = 0; i < strings.length; i += 40) {
    const batch = strings.slice(i, i + 40);
    const r = await fetch('https://datum-tr.aethongroup.workers.dev/translate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://aethongroup.com)' },
      body: JSON.stringify({ strings: batch, source: code, target: 'en' }),
    });
    const j = await r.json().catch(() => ({}));
    const outs = (j.results || []).map((x) => x.out || '');
    while (outs.length < batch.length) outs.push('');
    back.push(...outs);
  }
  /* An empty back-translation is not a match: it is a value this route could not read, so it is recorded
     as unchecked. Scoring it 1.0 made the longest strings - the ones a reader most needs - look clean. */
  entries.forEach(([k, v], i) => {
    const b = back[i] || '';
    results.push(b ? { locale: code, key: k, value: v, back: b, score: Number(score(k, b).toFixed(2)) } : { locale: code, key: k, value: v, back: '', score: null, unchecked: 'the route returned nothing for this string' });
  });
  const bad = results.filter((r) => r.locale === code && r.score !== null && r.score < 0.34).length;
  const skipped = results.filter((r) => r.locale === code && r.score === null).length;
  console.log(`${code}: ${entries.length} value(s) checked, ${bad} scoring under 0.34, ${skipped} unchecked`);
}
results.sort((a, b) => (a.score === null ? 2 : a.score) - (b.score === null ? 2 : b.score));
fs.writeFileSync(outFile, JSON.stringify({ method: 'model-checked by back-translation, not native', checked_at: new Date().toISOString(), results }, null, 1));
console.log(`\nlowest ${limit} of ${results.length}:`);
for (const r of results.slice(0, limit)) console.log(`  ${r.score.toFixed(2)} ${r.locale} "${r.key.slice(0, 46)}" -> "${r.value.slice(0, 46)}" back: "${r.back.slice(0, 46)}"`);
