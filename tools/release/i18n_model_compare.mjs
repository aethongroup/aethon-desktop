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
 * The sample is chosen to break the small model, not to represent it. A representative sample of easy labels
 * agrees and tells you nothing; the cells that matter are the ones that already produced drift or identical
 * refusals, where a translator has to choose between a word and a loanword, plus the longest strings, where a
 * small model tends to drop a clause. --hard does that ranking from the table itself.
 *
 * The safe place to use a cheaper model is this table, because a native reader reviews every cell in it before
 * anything is written to a pack. A cell a cheaper model gets wrong is a cell the reader was going to read anyway.
 *
 *   node tools/release/i18n_model_compare.mjs --hard --model @cf/meta/llama-3.1-8b-instruct-fp8-fast \
 *     --locales de,fr,ar,hi,th,ru,my,ga --per-locale 30
 *
 *   # long strings, both models on the same source, from a pack's own source list
 *   node tools/release/i18n_model_compare.mjs --long-json forge-site/i18n/de.json --long-locales de,fr,ar,ja,my
 *
 * Never reports a cell the route refused as a disagreement: a route that was not there has not disagreed with
 * anything. 4006 (daily free allocation) aborts the run, the same way the matrix run aborts.
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const MODEL = opt('model', '@cf/meta/llama-3.1-8b-instruct-fp8-fast');
const MODEL_B = opt('model-b', 'llama');           // the route the table was measured with
const OUT = opt('out', 'tools/release/i18n-model-compare.json');
const MATRIX = opt('matrix', 'tools/release/i18n-label-matrix.json');
const PER = Number(opt('per-locale', '30'));
const HARD = argv.includes('--hard');
const LONG_JSON = opt('long-json', '');
const LONG_N = Number(opt('long-n', '3'));
const BUDGET = Number(opt('budget', '5')) * 60000;
const deadline = Date.now() + BUDGET;

const norm = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
const loose = (s) => norm(s).toLowerCase().replace(/[.!?。！？:;]+$/, '');

async function ask(strings, code, model) {
  const base = /^zh-TW$/i.test(code) ? 'zh-TW' : code.split('-')[0];
  const r = await fetch('https://datum-tr.aethongroup.workers.dev/translate-instruct', {
    method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
    body: JSON.stringify({ strings, source: 'en', target: base, model, max_tokens: 320, concurrency: 4 }),
  });
  const j = await r.json().catch(() => ({}));
  /* A REFUSAL IS NOT AN EMPTY SAMPLE. On 2026-12-22 the door answered 429 {code: "pool_cooling"} with no
     results key, this returned [], and the caller printed "0 same, 0 different of 0 compared" for three
     locales - which reads exactly like a run that found no hard cells to ask. Nothing had been measured. The
     door's own breaker says which refusal it is and until when, so carry it out to the caller instead of
     dropping it on the floor. */
  if (!Array.isArray(j.results)) {
    return { refusal: String(j.code || j.error || `http_${r.status}`), message: String(j.message || ''), until: j.until || null, status: r.status };
  }
  return { results: j.results };
}
const why = (x) => /4006|free allocation|neurons/i.test(String(x.message || '')) ? 'quota_exhausted' : (x.rejected || 'no output');

const res = { model: MODEL, model_b: MODEL_B, hard: HARD, per_locale: PER, label_cells: [], long_cells: [] };

/* ---- labels: the hard cells, compared against the value already in the table ---- */
if (!LONG_JSON) {
  const matrix = JSON.parse(fs.readFileSync(MATRIX, 'utf8'));
  const labels = matrix.labels;
  const withValue = (loc) => labels.filter((l) => matrix.rows[l] && matrix.rows[l][loc]);
  const allLocales = [...new Set(Object.values(matrix.rows).flatMap((o) => Object.keys(o)))].sort();
  const want = (opt('locales', 'de,fr,ar,hi,th,ru,my,ga') || '').split(',').filter(Boolean);
  const locales = want.length ? want : allLocales;

  /* Hardness is measured, not guessed: the share of a label's asks that came back as drift or identical is
     the share of times a translator could not settle it. Ties go to the label that produced more of them,
     then to the longer string, because a clause has more room to go missing than a word. */
  const hard = {}, asked = {};
  for (const l of labels) {
    for (const [, w] of Object.entries(matrix.refused[l] || {})) {
      asked[l] = (asked[l] || 0) + 1;
      if (w === 'back_translation_drift' || w === 'identical') hard[l] = (hard[l] || 0) + 1;
    }
  }
  const ranked = [...labels].sort((a, b) => ((hard[b] || 0) / (asked[b] || 1)) - ((hard[a] || 0) / (asked[a] || 1))
    || (hard[b] || 0) - (hard[a] || 0) || b.length - a.length);
  const pick = HARD ? new Set([...ranked.slice(0, 25), ...[...labels].sort((a, b) => b.length - a.length).slice(0, 5)]) : new Set(labels);
  res.hard_labels = [...pick];

  let same = 0, diff = 0, refused = 0, quota = 0;
  for (const code of locales) {
    if (Date.now() > deadline) { console.log('budget reached at ' + code); break; }
    const sample = withValue(code).filter((l) => pick.has(l)).slice(0, PER);
    if (!sample.length) continue;
    const got = await ask(sample, code, MODEL);
    if (got.refusal) {
      /* Nothing was asked, so nothing is counted: not a disagreement, not a refusal of any cell. The run
         reports the door's own word and its clear time, and a locale that was never measured is not a locale
         that agreed. */
      console.log(`${code}: COULD-NOT-RUN ${got.refusal}${got.until ? ' until ' + got.until : ''} - ${got.message || 'no message'}`);
      res.refused_requests = res.refused_requests || [];
      res.refused_requests.push({ locale: code, refusal: got.refusal, until: got.until, message: got.message, status: got.status });
      continue;
    }
    const results = got.results;
    let ls = 0, ld = 0, lr = 0, lq = 0;
    for (const x of results) {
      const big = matrix.rows[x.in] && matrix.rows[x.in][code] && matrix.rows[x.in][code].value;
      if (!big) continue;
      if (!x.out) {
        const w = why(x);
        if (w === 'quota_exhausted') { lq++; quota++; } else { lr++; refused++; }
        res.label_cells.push({ label: x.in, locale: code, big, small: null, verdict: w });
        continue;
      }
      /* Exact after whitespace and composition normalisation is the strict count. Loose ignores case and
         trailing punctuation, which separates typography from a different word. Neither is a judgement on
         which is better; both are here so a disagreement can be read rather than scored. */
      const v = norm(big) === norm(x.out) ? 'same' : (loose(big) === loose(x.out) ? 'same-loose' : 'different');
      if (v === 'different') { diff++; ld++; } else { same++; ls++; }
      res.label_cells.push({ label: x.in, locale: code, big, small: x.out, back: x.back || null, verdict: v });
    }
    console.log(`${code}: ${ls} same, ${ld} different, ${lr} refused, ${lq} quota`);
    if (lq === sample.length) {
      /* THE FILE HAS TO CARRY A SUMMARY TOO. The stop path wrote `res` before the summary was built, so a run that
         ended on 4006 produced a JSON with no summary key at all - a reader that asks for .summary.agreement gets a
         crash instead of "the pool was empty", which is the same refusal-becomes-nothing shape one layer out. */
      const askedN0 = same + diff;
      res.summary = { asked: askedN0, same, different: diff, refused, quota_exhausted: quota,
        agreement: askedN0 ? +(same / askedN0).toFixed(3) : null,
        stopped: 'the route is out of its daily free allocation (4006); nothing further was asked',
        note: 'agreement is the cheap model matching the 70b value after whitespace normalisation; refused and quota cells are not disagreements and are excluded from the denominator' };
      fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
      console.log('STOP: the route is out of its daily free allocation (4006). Rerun after the 00:00 UTC reset.');
      process.exit(2);
    }
    fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  }
  const askedN = same + diff;
  res.summary = { asked: askedN, same, different: diff, refused, quota_exhausted: quota,
    agreement: askedN ? +(same / askedN).toFixed(3) : null,
    note: 'agreement is the cheap model matching the 70b value after whitespace normalisation; refused and quota cells are not disagreements and are excluded from the denominator' };
  console.log(`${same} same, ${diff} different of ${askedN} compared (${res.summary.agreement}); ${refused} refused, ${quota} quota_exhausted`);
  for (const c of res.label_cells.filter((c) => c.verdict === 'different').slice(0, 25)) console.log(`  ${c.locale} ${c.label} | big: ${c.big} | small: ${c.small}`);
}

/* ---- long strings: both models on the same source, so the reference is the 70b and not a pack ---- */
if (LONG_JSON) {
  const pack = JSON.parse(fs.readFileSync(LONG_JSON, 'utf8'));
  /* The pack's own values are not the reference: they came from a different model on a different day. The
     reference is the 70b answering the same source now, which is what the pack fills would use. */
  const sources = Object.keys(pack).filter((k) => !k.startsWith('_') && k.length >= 40)
    .sort((a, b) => b.length - a.length).slice(0, LONG_N);
  const locales = (opt('long-locales', 'de,fr,ar,ja,my') || '').split(',').filter(Boolean);
  for (const code of locales) {
    if (Date.now() > deadline) { console.log('budget reached at ' + code); break; }
    const a = await ask(sources, code, MODEL_B);
    const b = await ask(sources, code, MODEL);
    if (a.refusal || b.refusal) {
      const g = a.refusal ? a : b;
      console.log(`${code}: COULD-NOT-RUN ${g.refusal}${g.until ? ' until ' + g.until : ''} - ${g.message || 'no message'}`);
      res.refused_requests = res.refused_requests || [];
      res.refused_requests.push({ locale: code, refusal: g.refusal, until: g.until, message: g.message, status: g.status });
      continue;
    }
    for (const src of sources) {
      const A = a.find((x) => x.in === src), B = b.find((x) => x.in === src);
      /* A length ratio against the English source cannot be read as a verdict: Arabic and Japanese expand and
         contract at different rates, so a correct target is routinely shorter or longer than its source. The
         comparison that holds across language pairs is one model's output against the other's on the same
         source: a dropped clause shows as one model much shorter than the other. The source-relative number
         stays as information and is never a pass or fail. */
      const toSrc = (x) => (x && x.out ? +(norm(x.out).length / src.length).toFixed(2) : null);
      const lA = A && A.out ? norm(A.out).length : null, lB = B && B.out ? norm(B.out).length : null;
      res.long_cells.push({ locale: code, source: src,
        big: A && A.out || null, small: B && B.out || null,
        big_len: lA, small_len: lB,
        len_vs_other: lA && lB ? +(lB / lA).toFixed(2) : null,   // small model against the 70b, same source
        short_vs_other: lA && lB ? (lB / lA) < 0.6 : null,        // read this one, it is a signal not a verdict
        big_ratio_to_source: toSrc(A), small_ratio_to_source: toSrc(B),  // information only, never a verdict
        verdict: !(A && A.out) || !(B && B.out) ? 'refused' : (norm(A.out) === norm(B.out) ? 'same' : 'different') });
    }
    console.log(`${code}: ${res.long_cells.filter((c) => c.locale === code && c.verdict === 'same').length} of ${sources.length} long strings identical`);
    fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  }
  for (const c of res.long_cells) console.log(`  ${c.locale} ${c.verdict} small/70b length ${c.len_vs_other}${c.short_vs_other ? '  <-- read this' : ''} | ${c.source.slice(0, 60)}`);
  res.long_summary = { compared: res.long_cells.length, same: res.long_cells.filter((c) => c.verdict === 'same').length,
    different: res.long_cells.filter((c) => c.verdict === 'different').length,
    short_against_other: res.long_cells.filter((c) => c.short_vs_other).length,
    note: 'len_vs_other is the cheap model against the 70b on the same source; the source-relative ratios are information and never a verdict' };
}

fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log('written ' + OUT);
