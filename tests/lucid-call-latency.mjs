#!/usr/bin/env node
/* What a turn costs, in the only shape that matters: his last word to the first word back.
 *
 * Drives the three live endpoints the app itself calls, in order, and prints each leg plus the total:
 *   /api/stt  -> which recogniser answered (x-lucid-stt-via header, test-only, the app never sends it)
 *   /api/chat -> time to the first content delta of the stream
 *   /api/tts  -> time to the first byte of audio for the first sentence
 *
 *   node tests/lucid-call-latency.mjs [clip] [--trials N] [--via gemini|whisper]
 *
 * The clip is a real recording of a spoken sentence. It is uploaded as-is: the point is to time the
 * path, not to make the number look good.
 */
import fs from 'node:fs';

/* Default to a local copy, not production. On 2026-12-08 a harness and a day of probes used up the
   account's 100,000 free Worker requests by five in the afternoon, and every Function on every project
   stopped being served for the rest of the day. A measurement is not worth the product going dark:
   run `wrangler pages dev lucid-web` and point LUCID_BASE at it, and only touch production for a
   single turn when there is no other way. */
const BASE = process.env.LUCID_BASE || 'http://127.0.0.1:8788';
const PROD = 'https://lucid-aethon.pages.dev';
if (BASE === PROD && !process.env.LUCID_ALLOW_PROD) {
  console.log('refusing to run against production without LUCID_ALLOW_PROD=1: a harness is not worth the day\'s request budget');
  process.exit(2);
}
const args = process.argv.slice(2);
const clip = args.find((a) => !a.startsWith('--')) || '/tmp/p16.webm';
const trials = Number((args.find((a) => a.startsWith('--trials')) || '').split('=')[1] || 3);
const only = (args.find((a) => a.startsWith('--via')) || '').split('=')[1];

const mime = clip.endsWith('.webm') ? 'audio/webm' : 'audio/wav';
const b64 = fs.readFileSync(clip).toString('base64');
const kb = (fs.statSync(clip).size / 1024).toFixed(1);

async function stt(via) {
  const t0 = Date.now();
  const r = await fetch(BASE + '/api/stt', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(via ? { 'x-lucid-stt-via': via } : {}) },
    body: JSON.stringify({ audio: b64, mime })
  });
  const ms = Date.now() - t0;
  const j = await r.json().catch(() => ({}));
  return { ms, via: j.via || (via || 'default'), text: String(j.text || '').slice(0, 60), ok: r.ok && !!j.text };
}

async function chatFirstToken(text) {
  const t0 = Date.now();
  const r = await fetch(BASE + '/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: text }] })
  });
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '', first = 0, sample = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    /* The stream is SSE: each event is a line starting with `data:` and the reply arrives as
       choices[0].delta.content. Time the first line that carries content, not the first byte. */
    const lines = buf.split('\n');
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      if (!/"content"/.test(line)) continue;
      if (!first) { first = Date.now() - t0; sample = line.slice(0, 110); try { reader.cancel(); } catch (e) {} }
      break;
    }
    if (first) break;
  }
  return { ms: first || Date.now() - t0, sample };
}

async function ttsFirstByte(text) {
  const t0 = Date.now();
  const r = await fetch(BASE + '/api/tts?lang=ar&text=' + encodeURIComponent(text.slice(0, 120)));
  const reader = r.body.getReader();
  await reader.read();
  const ms = Date.now() - t0;
  try { reader.cancel(); } catch (e) {}
  return { ms, provider: r.headers.get('x-lucid-tts') || '?' };
}

const vias = only ? [only] : ['gemini', 'whisper'];
console.log('clip ' + clip + ' (' + kb + ' KB, ' + mime + '), ' + trials + ' trial(s) each, base ' + BASE);
const results = [];
const LOG = process.env.LUCID_LOG || '/tmp/lucid-turns.jsonl';
for (const via of vias) {
  const runs = [];
  for (let i = 0; i < trials; i++) runs.push(await stt(via));
  const good = runs.filter((r) => r.ok);
  const ms = good.map((r) => r.ms).sort((a, b) => a - b);
  const served = [...new Set(good.map((r) => r.via))].join('/') || 'none';
  console.log('\n' + via.padEnd(8) + ' stt ms: ' + (ms.length ? ms.join(', ') : 'all failed') + '   served by ' + served);
  if (good[0]) console.log('         text: ' + JSON.stringify(good[0].text));
  results.push({ via, best: ms[0] || Infinity, median: ms[Math.floor(ms.length / 2)] || Infinity, served, text: good[0] && good[0].text, runs: ms });
}

const text = (results.find((r) => r.text) || {}).text || 'السلام عليكم';
const model = await chatFirstToken(text);
console.log('model first content delta line: ' + model.sample);
const tts = await ttsFirstByte('أهلا بيك، إيه اللي تحب نعمله النهاردة؟');
console.log('\nmodel first token: ' + model.ms + ' ms');
console.log('tts first byte:    ' + tts.ms + ' ms  (' + tts.provider + ')');

/* One line per turn, so a run now and a run in three hours accumulate into the same sample. The
   number that describes his experience is the distribution, not the best case: p50 and p95. */
const row = { at: new Date().toISOString(), clip: kb + 'KB', stt: Object.fromEntries(results.map((r) => [r.via, r.runs])), model: model.ms, tts: tts.ms, ttsProvider: tts.provider };
for (const r of results) row['total_' + r.via] = (r.best === Infinity ? null : r.best) + model.ms + tts.ms;
fs.appendFileSync(LOG, JSON.stringify(row) + '\n');
const all = fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const pct = (arr, p) => { const a = arr.filter((x) => typeof x === 'number').sort((x, y) => x - y); if (!a.length) return null; const i = Math.min(a.length - 1, Math.ceil(p / 100 * a.length) - 1); return a[i]; };
const legs = { stt: [], model: [], tts: [], total: [] };
for (const r of all) {
  for (const v of Object.values(r.stt || {})) for (const ms of v || []) legs.stt.push(ms);
  legs.model.push(r.model); legs.tts.push(r.tts);
  for (const k of Object.keys(r)) if (k.startsWith('total_') && typeof r[k] === 'number') legs.total.push(r[k]);
}
console.log('\nrecorded turns: ' + all.length + ' (file ' + LOG + ')');
for (const [name, arr] of Object.entries(legs)) {
  if (!arr.length) continue;
  console.log('  ' + name.padEnd(6) + ' p50 ' + String(pct(arr, 50)).padStart(6) + ' ms   p95 ' + String(pct(arr, 95)).padStart(6) + ' ms   n=' + arr.length);
}

const best = results.slice().sort((a, b) => a.best - b.best)[0];
const total = (best.best === Infinity ? 0 : best.best) + model.ms + tts.ms;
console.log('\nlast word to first word back, best recogniser (' + best.via + '): ' + total + ' ms' +
  '  = ' + best.best + ' stt + ' + model.ms + ' model + ' + tts.ms + ' tts');
console.log('plus the end-of-turn wait, which is 450 ms in a quiet room and 1200 ms in a noisy one.');
