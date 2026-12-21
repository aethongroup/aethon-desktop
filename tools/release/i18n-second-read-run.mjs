#!/usr/bin/env node
/* Ask the translate-instruct route the second-read questions, and write the answers file the
 * second-read harness applies.
 *
 * Why this route: PRISM's own /api/captions is audio in, transcript out - it cannot answer a question
 * about a word, and bending it into one would mean shipping a route for a review. The route this uses
 * is the one i18n_model_compare.mjs and i18n-daily-fill.mjs already call: it takes source, target,
 * strings and a model, and returns results with in/out/back/rejected.
 *
 * What it can and cannot do, said plainly: it translates a string, it does not judge a given word. So a
 * pin "agrees" when the model, asked to render the key in that language, produces the same word - which
 * is a real blind read, because the model never sees the pin, the provenance or any earlier verdict.
 * For an English-identical cell the signal is the opposite: out null or out equal to the input means the
 * model also thinks the string needs no translation, which is agreement to keep it.
 *
 *   node tools/release/i18n-second-read-run.mjs --probe            one string, to prove the route answers
 *   node tools/release/i18n-second-read-run.mjs --run --confirm-spend   the whole list
 *   --model, --packs, --identical <csv>, --out <answers.json>
 * Exit: 0 answered, 3 nothing asked or the route did not answer, 4 the route refused for quota.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const MODEL = opt('model', '@cf/meta/llama-3.1-8b-instruct-fp8-fast');
const PACKS = opt('packs', 'prism/desk-src/app/i18n');
const SPEC = opt('spec', 'tools/release/i18n-sense-critical.json');
const IDENT = opt('identical', '');
const OUT = opt('out', 'tools/release/i18n-second-read-answers.json');
const URL = 'https://datum-tr.aethongroup.workers.dev/translate-instruct';
const SALE_CSV = opt('sale', '');
const SALE_OUT = opt('sale-out', 'tools/release/i18n-sale-proposals.csv');
const probe = argv.includes('--probe');
const run = argv.includes('--run');
const confirmed = argv.includes('--confirm-spend');

const spends = run || Boolean(SALE_CSV);
if (!probe && !spends) { console.error('usage: i18n-second-read-run.mjs --probe | --run --confirm-spend | --sale <worklist.csv> --confirm-spend'); process.exit(3); }
if (spends && !confirmed) { console.error('COULD-NOT-RUN: this mode spends the account\'s Workers AI allowance and needs --confirm-spend'); process.exit(3); }
if (!fs.existsSync(SPEC)) { console.error(`COULD-NOT-RUN: ${SPEC} was not read`); process.exit(3); }
const spec = JSON.parse(fs.readFileSync(SPEC, 'utf8'));

const base = (code) => (/^zh-TW$/i.test(code) ? 'zh-TW' : code.split('-')[0]);
const norm = (s) => String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim();
const same = (a, b) => norm(a).toLowerCase() === norm(b).toLowerCase();

async function ask(strings, code) {
  const r = await fetch(URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'aethon-i18n-second-read/1.0', 'x-aethon-product': 'aethon-desktop' },
    body: JSON.stringify({ strings, source: 'en', target: base(code), model: MODEL, max_tokens: 320, concurrency: 4 }),
  });
  const text = await r.text();
  let j = {}; try { j = JSON.parse(text); } catch (e) { /* keep the raw text for the error */ }
  if (r.status === 429 || /4006|free allocation|neurons/i.test(text)) {
    console.error(`QUOTA: the route refused at ${r.status}: ${text.slice(0, 200)}`);
    process.exit(4);
  }
  if (!r.ok) { console.error(`COULD-NOT-RUN: the route answered ${r.status}: ${text.slice(0, 200)}`); process.exit(3); }
  return j.results || [];
}

/* ---- the sale badge, asked as a convention and not as a translation ----------------------------
 * "sale" is the wrong key in this class of defect: a literal translation of the English word produced
 * psalm, accommodation and laundry. The question that a shop's own interface answers is different - what
 * does the badge say in this language - and this route translates strings, it does not answer questions.
 * So the closest honest thing it can do is render a small set of the phrasings a badge actually carries,
 * and let a reader see the range; every row is marked a proposal and the question asked is written into
 * the row, so nobody can mistake a translated phrasing for a survey of the local convention.
 */
if (SALE_CSV) {
  if (!fs.existsSync(SALE_CSV)) { console.error(`COULD-NOT-RUN: the worklist ${SALE_CSV} was not read`); process.exit(3); }
  const PHRASINGS = ['Sale', 'Discount', 'Offers', 'Reductions'];
  /* A quoted field can hold a comma - "a hall, a living room" is one of them - so the worklist is split
   * by a reader that honours quotes. Splitting on commas put every column after the first comma of a
   * reason in the wrong place, and the filter then found no SALE row at all. */
  const splitCsv = (line) => {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out;
  };
  /* The worklist is written on Windows as often as not, so a carriage return rides on the last column
   * and "question\r" is not "question". Strip it, or every row looks like it is not a question. */
  const rows = fs.readFileSync(SALE_CSV, 'utf8').split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim());
  const header = splitCsv(rows.shift());
  const ix = (name) => header.indexOf(name);
  const todo = rows.map(splitCsv).filter((c) => c[ix('key')] === 'SALE' && c[ix('status')] === 'question');
  if (!todo.length) { console.error('COULD-NOT-RUN: the worklist holds no SALE row still marked question'); process.exit(3); }
  const out = [];
  for (const cells of todo) {
    const code = cells[ix('locale')];
    const results = await ask(PHRASINGS, code);
    const got = PHRASINGS.map((p, i) => ({ p, v: results[i] && results[i].out != null ? norm(results[i].out) : null }));
    out.push({ locale: code, current: cells[ix('current_value')], means: cells[ix('what_it_means')],
      candidates: got.map((g) => g.v).filter(Boolean).join(' / ') || '(the route gave nothing)',
      asked: `the route was asked to translate the phrasings ${PHRASINGS.map((p) => JSON.stringify(p)).join(', ')} into ${base(code)}`,
      same_family: got.some((g) => g.v && g.v.toLowerCase().includes('sal')) ? 'yes - a candidate is in the same string family as the wrong word' : 'no',
      status: 'proposal' });
  }
  fs.writeFileSync(SALE_OUT, 'locale,current_value,what_it_means,candidates,asked,same_family_as_wrong_word,status\n' +
    out.map((r) => [r.locale, r.current, r.means, r.candidates, r.asked, r.same_family, r.status].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n') + '\n');
  console.log(`wrote ${out.length} proposal row(s) to ${SALE_OUT} - every row is a proposal, nothing was written to a pack`);
  process.exit(0);
}

if (probe) {
  const out = await ask(['SALE'], 'de');
  if (!out.length) { console.error('COULD-NOT-RUN: the route answered but returned no result'); process.exit(3); }
  console.log(`probe: ${JSON.stringify(out[0])}`);
  process.exit(0);
}

/* The questions, in the same shape the harness applies: one id per cell, and the reviewer sees only the
 * key and the language. The sense travels with the key text, never with the pin. */
const answers = [];
const questions = [];
for (const key of Object.keys(spec.keys || {})) {
  const k = spec.keys[key];
  for (const code of Object.keys(k.pinned || {})) questions.push({ id: `${code}::${key}`, kind: 'pin', code, key, pin: k.pinned[code] });
}
if (IDENT) {
  if (!fs.existsSync(IDENT)) { console.error(`COULD-NOT-RUN: the identical worklist ${IDENT} was not read`); process.exit(3); }
  for (const line of fs.readFileSync(IDENT, 'utf8').split('\n').slice(1)) {
    const m = line.match(/^("([^"]|"")*"|[^,]*),("([^"]|"")*"|[^,]*)/);
    if (!m) continue;
    const code = m[1].replace(/^"|"$/g, '');
    const key = m[3].replace(/^"|"$/g, '').replace(/""/g, '"');
    if (code && key) questions.push({ id: `${code}::${key}`, kind: 'identical', code, key, pin: key });
  }
}
if (!questions.length) { console.error('COULD-NOT-RUN: no question was built'); process.exit(3); }

const byCode = new Map();
for (const q of questions) { if (!byCode.has(q.code)) byCode.set(q.code, []); byCode.get(q.code).push(q); }
let asked = 0, answered = 0;
for (const [code, qs] of byCode) {
  const strings = qs.map((q) => q.key);
  const results = await ask(strings, code);
  asked += strings.length;
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    const r = results[i] || {};
    const out = r.out == null ? null : norm(r.out);
    if (r.rejected) continue;                       /* a refusal is not a disagreement */
    if (out == null) {
      /* "keep current": for an identical cell that is agreement to keep; for a pin it is no answer. */
      if (q.kind === 'identical') { answers.push({ id: q.id, verdict: 'agree', word: q.pin, note: 'the route also left it untranslated' }); answered += 1; }
      continue;
    }
    if (same(out, q.pin)) answers.push({ id: q.id, verdict: 'agree', word: out, note: 'independently produced the same word' });
    else answers.push({ id: q.id, verdict: 'differ', word: out, note: `the route renders "${q.key}" as ${JSON.stringify(out)}` });
    answered += 1;
  }
}
fs.writeFileSync(OUT, JSON.stringify({ reviewer: MODEL, route: URL, asked, answered, answers }, null, 1) + '\n');
console.log(`asked ${asked} string(s) in ${byCode.size} language(s), ${answered} answered, wrote ${OUT}`);
console.log('spend: this route does not report neurons per call; book it from the day total the ai-day-total workflow writes (before/after), or say the run cannot account for itself');
if (!answered) { console.error('COULD-NOT-RUN: the route answered nothing'); process.exit(3); }
