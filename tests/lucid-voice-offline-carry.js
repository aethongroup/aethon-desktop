// Does the streamed player survive a chunk that ends mid-sample?
//
// The network does not hand over whole samples. playStream keeps the leftover odd byte for the next
// chunk; if it did not, every odd-length chunk would shift the byte order by one and the audio would
// become a click you hear on every call and never see in a log. This feeds the shipped playStream and
// the shipped ttsSchedule (taken from the app.js bytes the page loaded) a 1 kHz sine in chunks of 999,
// 1, 4097, 333, 5001, 7 and 2047 bytes, renders through an OfflineAudioContext and compares.
//
// Last run, 2026-12-09, against build v6985474: 48000 bytes delivered, peak 0.61, mean absolute error
// 0.000008, worst single-sample error 0.000, offset 30 ms. A split sample would have shown as a large
// worst-sample error, which is the number to watch rather than the mean.
//
// Run it by evaluating this file in the live page (browser automation's evaluate step). It stubs fetch
// and the audio context, so it needs no microphone, no speaker and no voice request.

const src = await (await fetch('/app.js?cb=' + Date.now())).text();
function grab(name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) return null;
  const end = src.indexOf('\n}', start);
  if (end < 0) return null;
  /* the slice has to keep the async keyword, or the extracted function will not parse */
  const head = src.slice(Math.max(0, start - 6), start) === 'async ' ? start - 6 : start;
  return src.slice(head, end + 2);
}
const f1 = grab('ttsSchedule'), f2 = grab('playStream');
if (!f1 || !f2) return { error: 'could not extract', ttsSchedule: !!f1, playStream: !!f2 };
if (/await/.test(f1)) return { error: 'ttsSchedule slice swallowed an await', chars: f1.length };
const rate = 24000, n = rate;
const pcm = new Uint8Array(n * 2);
const dv = new DataView(pcm.buffer);
for (let i = 0; i < n; i++) dv.setInt16(i * 2, Math.round(Math.sin(2 * Math.PI * 1000 * i / rate) * 20000), true);
const OFF = new OfflineAudioContext(1, rate * 2, rate);
const realFetch = window.fetch;
window.ttsNodes = []; window.ttsNext = 0; window.ttsRun = 0; window.__tts = [];
window.apiUrl = (p) => p;
window.ttsAudioCtx = () => OFF;
window.ttsSchedule = (0, eval)('(' + f1.replace('function ttsSchedule', 'function') + ')');
const playStream = (0, eval)('(' + f2.replace('function playStream', 'function') + ')');
const sizes = [999, 1, 4097, 333, 5001, 7, 2047];
let delivered = 0;
window.fetch = async () => {
  let off = 0, k = 0;
  const stream = new ReadableStream({
    pull(c) {
      if (off >= pcm.length) { c.close(); return; }
      const size = sizes[k++ % sizes.length];
      const end = Math.min(off + size, pcm.length);
      c.enqueue(pcm.slice(off, end));
      delivered += end - off; off = end;
    }
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'audio/L16;rate=24000', 'x-lucid-tts': 'test harness' } });
};
const pr = playStream('tone', 'ar', 0);
await new Promise(r => setTimeout(r, 400));
window.ttsRun = 1;
let finished = null;
try { finished = await pr; } catch (e) { finished = 'threw: ' + String(e); }
window.fetch = realFetch;
const out = await OFF.startRendering();
const d = out.getChannelData(0);
let peak = 0;
for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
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
let worst = 0;
for (let i = 0; i < 4000; i++) {
  const want = Math.sin(2 * Math.PI * 1000 * (i + bestShift) / rate) * (20000 / 32768);
  const e = Math.abs((d[i + bestShift] || 0) - want);
  if (e > worst) worst = e;
}
return { chars: { ttsSchedule: f1.length, playStream: f2.length }, deliveredBytes: delivered, finished,
  nodesScheduled: window.ttsNodes.length, peak: Math.round(peak * 1000) / 1000,
  offsetMs: Math.round(bestShift / rate * 1000 * 100) / 100, meanAbsError: Math.round(bestErr * 1000000) / 1000000,
  worstSampleError: Math.round(worst * 1000) / 1000, chunkSizes: sizes };
