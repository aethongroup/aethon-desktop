// The gate for streamed text to speech.
//
// What it is guarding: the one-shot voice returns the whole sentence before its first byte, so first
// byte and total time were the same number (2.146 s vs 2.158 s) and no tuning could make a finished
// artefact arrive sooner. The streamed path asks the same model with streamGenerateContent and forwards
// each chunk as it lands, which moved first byte to 0.6-0.8 s on the same sentence.
//
// Two rules, both learned the hard way in this repo:
//   - the median is not the gate. One request in twenty took 11.795 s while the median was 2.1 s, and
//     that one request is the one the person remembers. So the MAX is asserted, not only the median.
//   - the response tells you which model answered. The slow sample returned a different content type,
//     which is how the fall-through was found, so the content type and the x-lucid-tts header are
//     recorded per sample and a sample that does not say which model spoke fails the gate.
//
// Run against the deployed worker, single requests, spaced so the free tier's three-a-minute limit is
// not what is being measured. Nothing here runs at midday in a batch.
import process from 'node:process';

/* No default, and deliberately so: a default that points at the live site means a run with the
   variable unset measures production while looking like it measured whatever you were working on. */
const BASE = process.env.LUCID_BASE || '';
const ALLOW = process.env.LUCID_ALLOW_PROD === '1';
const TEXT = process.env.LUCID_TTS_TEXT || 'أهلاً، أنا لوسيد. قولي محتاج إيه وأنا أخلّصه.';
const VOICE = process.env.LUCID_TTS_VOICE || 'Kore';
const N = Number(process.env.LUCID_TTS_SAMPLES || 3);
const GAP_MS = Number(process.env.LUCID_TTS_GAP_MS || 21000);

if (!BASE) {
  console.error('set LUCID_BASE to the deployment under test (e.g. LUCID_BASE=https://lucid-aethon.pages.dev); there is no default');
  process.exit(2);
}
if (!ALLOW) {
  console.error('refusing to measure production without LUCID_ALLOW_PROD=1 (this spends the free voice quota)');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sample(stream) {
  const q = new URLSearchParams({ text: TEXT, lang: 'ar', voice: VOICE, cb: String(Date.now()) });
  if (stream) q.set('stream', '1');
  const t0 = Date.now();
  const r = await fetch(BASE + '/api/tts?' + q.toString());
  const ct = r.headers.get('content-type') || '';
  const model = r.headers.get('x-lucid-tts') || '';
  if (!r.ok || !r.body) throw new Error('http ' + r.status + ' ct ' + ct);
  const reader = r.body.getReader();
  let first = null, bytes = 0, reads = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (first === null && value && value.length) first = Date.now() - t0;
    bytes += value ? value.length : 0;
    reads++;
  }
  return { stream, first: first === null ? Infinity : first, total: Date.now() - t0, ct, model, bytes, reads };
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const rows = [];
for (const stream of [false, true]) {
  for (let i = 0; i < N; i++) {
    const s = await sample(stream);
    rows.push(s);
    console.log('%s %d: first %d ms, total %d ms, %d reads, %d bytes, model "%s", type "%s"',
      s.stream ? 'stream  ' : 'one-shot', i + 1, s.first, s.total, s.reads, s.bytes, s.model, s.ct);
    if (!(stream === true && i === N - 1)) await sleep(GAP_MS);
  }
}

/* Which model served a sample. The header is "gemini <model>" on the one-shot path and
   "gemini stream <model>" on the streamed one, so the model is the last word either way. */
const modelOf = (r) => String(r.model || '').trim().split(/\s+/).pop() || '';

/* The comparison is only about streaming, so both sides have to have been served by the same model.
   The first three-sample run had every streamed sample on the preview model because the chain was
   already there, which happened to be fair; the next run could put one-shot on the fast model and
   streamed on the slow one and report a large gain that is entirely the model. Samples are therefore
   grouped by serving model, and only a model that served both paths is compared. If no model served
   both, the gate fails rather than reporting a number that means something else. */
const byModel = new Map();
for (const r of rows) {
  const m = modelOf(r) || '(unnamed)';
  if (!byModel.has(m)) byModel.set(m, { one: [], str: [] });
  byModel.get(m)[r.stream ? 'str' : 'one'].push(r);
}
const comparable = [...byModel.entries()].filter(([, g]) => g.one.length && g.str.length)
  .sort((a, b) => (b[1].one.length + b[1].str.length) - (a[1].one.length + a[1].str.length));
console.log('models seen: ' + [...byModel.entries()].map(([m, g]) => m + ' (one-shot ' + g.one.length + ', streamed ' + g.str.length + ')').join(', '));
if (!comparable.length) {
  console.error('FAIL: no model served both paths, so a comparison would be measuring the model rather than the streaming');
  process.exit(1);
}
const [servedBy, group] = comparable[0];
console.log('comparing on ' + servedBy + ' only: one-shot ' + group.one.length + ' sample(s), streamed ' + group.str.length + ' sample(s)');
const one = group.one;
const str = group.str;
const summary = (label, set) => {
  const firsts = set.map((r) => r.first);
  console.log('%s: median first byte %d ms, max %d ms, min %d ms', label, Math.round(median(firsts)), Math.max(...firsts), Math.min(...firsts));
  return { med: median(firsts), max: Math.max(...firsts) };
};

const bad = [];
if (!one.length || !str.length) bad.push('one of the two paths produced no samples');
const modelSets = { one: new Set(one.map(modelOf)), str: new Set(str.map(modelOf)) };
if (modelSets.one.size !== 1 || modelSets.str.size !== 1 || [...modelSets.one][0] !== [...modelSets.str][0]) {
  bad.push('the two sides disagree on the serving model (' + [...modelSets.one].join('/') + ' against ' + [...modelSets.str].join('/') + ')');
}
const o = summary('one-shot', one);
const s = summary('stream  ', str);

// The stream has to be measurably earlier, not merely different: a quarter off the median is the
// smallest movement worth calling a result, and the tail must not be worse than the path it replaces.
if (!(s.med < o.med * 0.75)) bad.push('stream median first byte ' + Math.round(s.med) + ' ms is not at least 25% below one-shot ' + Math.round(o.med) + ' ms');
if (!(s.max <= o.max)) bad.push('stream worst case ' + s.max + ' ms is worse than one-shot worst case ' + o.max + ' ms');
for (const r of str) {
  if (!r.model) bad.push('a streamed sample did not say which model answered (no x-lucid-tts header)');
  if (!/L16|pcm|audio/i.test(r.ct)) bad.push('a streamed sample came back as "' + r.ct + '", which is not audio');
}

if (bad.length) {
  console.error('FAIL: ' + bad.join('; '));
  process.exit(1);
}
console.log('PASS on %s: streamed first byte %d ms median against %d ms one-shot, worst case %d ms against %d ms, same model both sides',
  servedBy, Math.round(s.med), Math.round(o.med), s.max, o.max);
