#!/usr/bin/env node
/* Does a cheaper model say the same thing as the one the table was measured with?
 *
 * The free Workers AI allocation is 10,000 neurons a day, and the daily cost of a label cell is set by the
 * model, not by the label: llama-3.3-70b is 26,668 neurons per million input tokens and 204,805 per million
 * output, while llama-3.1-8b-instruct-fp8-fast is 4,119 and 34,868. So the question that decides the plan is
 * not how long to wait, it is whether the cheap model produces the same label. That is measurable against the
 * cells already in the table, which were all produced by the 70b: re-ask the same label in the same locale and
 * compare. Agreement is evidence; disagreement is evidence too, and either way it is one measurement instead of
 * a week of guessing.
 *
 * The safe place to use a cheaper model is this table, because a native reader reviews every cell in it before
 * anything is written to a pack. A cell a cheaper model gets wrong is a cell the reader was going to read anyway.
 *
 *   node tools/release/i18n_model_compare.mjs --model @cf/meta/llama-3.1-8b-instruct-fp8-fast \
 *     --locales de,fr,ar,hi,th,ru,my,ga --per-locale 40 --out tools/release/i18n-model-compare.json
 *
 * Never reports a cell the route refused as a disagreement: a route that was not there has not disagreed with
 * anything. 4006 (daily free allocation) aborts the run, the same way the matrix run aborts.
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const MODEL = opt('model', '@cf/meta/llama-3.1-8b-instruct-fp8-fast');
const OUT = opt('out', 'tools/release/i18n-model-compare.json');
const MATRIX = opt('matrix', 'tools/release/i18n-label-matrix.json');
const PER = Number(opt('per-locale', '40'));
const BUDGET = Number(opt('budget', '5')) * 60000;
const deadline = Date.now() + BUDGET;

const matrix = JSON.parse(fs.readFileSync(MATRIX, 'utf8'));
const labels = matrix.labels;
const withValue = (loc) => labels.filter((l) => matrix.rows[l] && matrix.rows[l][loc]);
const allLocales = [...new Set(Object.values(matrix.rows).flatMap((o) => Object.keys(o)))].sort();
/* A default sample across scripts, so the answer is not 'the cheap model agrees in French'. */
const want = (opt('locales', 'de,fr,ar,hi,th,ru,my,ga') || '').split(',').filter(Boolean);
const locales = want.length ? want : allLocales;
const stride = (arr, n) => arr.length <= n ? arr : arr.filter((_, i) => i % Math.ceil(arr.length / n) === 0).slice(0, n);

const norm = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
const res = { model: MODEL, against: 'the values already in ' + MATRIX + ' (produced by llama-3.3-70b)', per_locale: PER, cells: [] };
let same = 0, diff = 0, refused = 0, quota = 0;

for (const code of locales) {
  if (Date.now() > deadline) { console.log('budget reached at ' + code); break; }
  const base = /^zh-TW$/i.test(code) ? 'zh-TW' : code.split('-')[0];
  const sample = stride(withValue(code), PER);
  if (!sample.length) continue;
  const r = await fetch('https://datum-tr.aethongroup.workers.dev/translate-instruct', {
    method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://aethongroup.com)' },
    body: JSON.stringify({ strings: sample, source: 'en', target: base, model: MODEL, max_tokens: 320, concurrency: 4 }),
  });
  const j = await r.json().catch(() => ({}));
  let ls = 0, ld = 0, lr = 0, lq = 0;
  for (const x of j.results || []) {
    const big = matrix.rows[x.in] && matrix.rows[x.in][code] && matrix.rows[x.in][code].value;
    if (!big) continue;
    if (!x.out) {
      const why = /4006|free allocation|neurons/i.test(String(x.message || '')) ? 'quota_exhausted' : (x.rejected || 'no output');
      if (why === 'quota_exhausted') { lq++; quota++; }
      else { lr++; refused++; }
      res.cells.push({ label: x.in, locale: code, big, small: null, verdict: why });
      continue;
    }
    /* Exact after whitespace and composition normalisation is the strict count. Loose ignores case and
       trailing punctuation, which separates typography from a different word. Neither is a judgement on
       which is better; both are here so a disagreement can be read rather than scored. */
    const a = norm(big), b = norm(x.out);
    const loose = a.toLowerCase().replace(/[.!?。！？]+$/, '') === b.toLowerCase().replace(/[.!?。！？]+$/, '');
    const verdict = a === b ? 'same' : (loose ? 'same-loose' : 'different');
    if (verdict === 'same' || verdict === 'same-loose') { same++; ls++; } else { diff++; ld++; }
    res.cells.push({ label: x.in, locale: code, big, small: x.out, back: x.back || null, verdict });
  }
  console.log(`${code}: ${ls} same, ${ld} different, ${lr} refused, ${lq} quota`);
  if (lq === sample.length) {
    fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
    console.log('STOP: the route is out of its daily free allocation (4006). Rerun after the 00:00 UTC reset.');
    process.exit(2);
  }
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
}

const asked = same + diff;
res.summary = { asked, same, different: diff, refused, quota_exhausted: quota,
  agreement: asked ? +(same / asked).toFixed(3) : null,
  note: 'agreement is the cheap model matching the 70b value after whitespace normalisation; refused and quota cells are not disagreements and are excluded from the denominator' };
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(`${same} same, ${diff} different of ${asked} compared (${res.summary.agreement}); ${refused} refused, ${quota} quota_exhausted`);
for (const c of res.cells.filter((c) => c.verdict === 'different').slice(0, 25)) console.log(`  ${c.locale} ${c.label} | big: ${c.big} | small: ${c.small}`);
console.log('written ' + OUT);
