// Round-trip the shipped scheduler with a known signal, offline, so no output device is involved.
//
// Why this exists: the streamed voice arrives as raw 16-bit PCM, so the app has to decode it and
// schedule it itself, and "it plays on my phone" is not a check anyone else can repeat. This takes
// the ttsSchedule function out of the app.js bytes the browser actually loaded, feeds it one second
// of a 1 kHz sine at 24 kHz mono, renders it through an OfflineAudioContext and compares the rendered
// samples to the input. Matching within Int16 rounding proves the decode, the buffer wrap and the
// scheduling; it says nothing about whether the device has a speaker.
//
// How to run: evaluate this file in the live page's console (or through any browser automation's
// evaluate step). It needs no network beyond the page's own app.js and no microphone.
//
// Last run, 2026-12-09, against build v6985474: peak 0.61 against an expected 0.61, mean absolute
// error 0.00001, offset 30 ms (the scheduler's own lead-in), 48000 samples rendered.
//
// Not covered here: the odd-byte carry in playStream, which is a code read rather than a proof.

const src = await (await fetch('/app.js?cb=' + Date.now())).text();
const start = src.indexOf('function ttsSchedule(');
if (start < 0) return { error: 'not found' };
let depth = 0, end = -1, seen = false;
for (let i = start; i < src.length; i++) {
  const ch = src[i];
  if (ch === '{') { depth++; seen = true; }
  else if (ch === '}') { depth--; if (seen && depth === 0) { end = i + 1; break; } }
}
const fnsrc = src.slice(start, end);
window.ttsNodes = [];
window.ttsNext = 0;
const expr = fnsrc.replace('function ttsSchedule', 'function');
const ttsSchedule = (0, eval)('(' + expr + ')');
const rate = 24000, n = rate;
const pcm = new Uint8Array(n * 2);
const dv = new DataView(pcm.buffer);
for (let i = 0; i < n; i++) dv.setInt16(i * 2, Math.round(Math.sin(2 * Math.PI * 1000 * i / rate) * 20000), true);
const ctx = new OfflineAudioContext(1, rate * 2, rate);
ttsSchedule(ctx, pcm, rate);
const out = await ctx.startRendering();
const d = out.getChannelData(0);
let peak = 0, peakAt = -1;
for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) { peak = a; peakAt = i; } }
let bestErr = 1, bestShift = -1;
for (let shift = 0; shift < 2000; shift++) {
  let err = 0;
  for (let i = 0; i < 4000; i++) {
    const want = Math.sin(2 * Math.PI * 1000 * (i + shift) / rate) * (20000 / 32768);
    err += Math.abs((d[i + shift] || 0) - want);
  }
  const e = err / 4000;
  if (e < bestErr) { bestErr = e; bestShift = shift; }
}
return { sourceChars: fnsrc.length, nodes: window.ttsNodes.length, peak: Math.round(peak * 1000) / 1000,
  expectedPeak: Math.round(20000 / 32768 * 1000) / 1000, offsetMs: Math.round(bestShift / rate * 1000 * 100) / 100,
  meanAbsError: Math.round(bestErr * 100000) / 100000, rendered: d.length };
