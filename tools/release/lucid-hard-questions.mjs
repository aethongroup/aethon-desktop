#!/usr/bin/env node
/* Six hard questions, one at a time, against the live LUCID worker - and a record of who answered each.
 *
 * Why this exists: on 2026-12-25 the only answering hop was flash-lite, marked thinking:false, and the count
 * of hard questions answered well stood at zero of six. A demo that shows one good answer proves nothing;
 * six questions with the model named for each, and the answer quoted, is a measurement.
 *
 * It is deliberately not a unit test: it spends real provider quota and it measures the deployed worker,
 * because the question is whether a person asking a hard question at 4pm gets an answer.
 *
 * usage: node tools/release/lucid-hard-questions.mjs [--base https://lucid-aethon.pages.dev] [--out /tmp/hard.json]
 * exit: 0 all six answered, 1 at least one refused or errored, 3 could not measure (no base, no network).
 */
import { writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const BASE = (opt('base', 'https://lucid-aethon.pages.dev') || '').replace(/\/$/, '');
const OUT = opt('out', '/tmp/lucid-hard-questions.json');

/* SIX QUESTIONS THAT A NON-THINKING MODEL GETS WRONG. Each one has an answer that can be checked by reading
   it: arithmetic with units, a date calculation, a two-step ratio, a negation, a constraint problem and a
   question whose obvious answer is the wrong one. */
const QUESTIONS = [
  { id: 'units', q: 'A car uses 7.4 litres per 100 km. Fuel costs 13.2 EGP per litre. What does a 385 km trip cost, to the nearest pound?' },
  { id: 'dates', q: 'Today is Tuesday 3 March 2026. What weekday and date is 47 days later?' },
  { id: 'ratio', q: 'A recipe for 6 people needs 450 g of rice. For 14 people, how much rice, and what is the percentage increase?' },
  { id: 'negation', q: 'Which of these is NOT a prime number: 91, 97, 101, 103? Say which and why in one line.' },
  { id: 'constraint', q: 'I have 12 coins, some 5 EGP and some 10 EGP, worth 85 EGP in total. How many of each?' },
  { id: 'trap', q: 'A bat and a ball cost 110 EGP together. The bat costs 100 EGP more than the ball. How much is the ball?' },
];

const asked = [];
let failures = 0;
for (const item of QUESTIONS) {
  const started = Date.now();
  let row = { id: item.id, question: item.q, ok: false };
  try {
    const r = await fetch(BASE + '/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: item.q }], hard: true }),
    });
    const text = await r.text();
    let body = null;
    try { body = JSON.parse(text); } catch (e) { body = null; }
    /* THE ANSWER MAY ARRIVE AS A STREAM. Measured 2026-12-25: /api/chat answers in SSE, so the body is a run of
       `data: {"choices":[{"delta":{"content":"..."}}]}` lines. Reading that as prose would quote the envelope
       instead of the answer, which is how a measurement turns into noise. */
    let streamed = '';
    if (!body && /^data: /m.test(text)) {
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^data: (.*)$/);
        if (!m || m[1].trim() === '[DONE]') continue;
        try {
          const j = JSON.parse(m[1]);
          const d = j.choices && j.choices[0] && (j.choices[0].delta || j.choices[0].message);
          if (d && typeof d.content === 'string') streamed += d.content;
          if (j.model && !body) body = { model: j.model };
        } catch (e) { /* a partial line is not an answer */ }
      }
    }
    /* WHO ANSWERED, read from whatever the worker actually reports rather than assumed: a header first, then
       the body's own fields. A row that names no model is recorded as unnamed, not guessed. */
    /* WHO ANSWERED. Every x- header the worker sets is recorded, because the provider name has moved once
       already and a reader should see what the response actually carried rather than what this script hoped. */
    const hdrs = {};
    r.headers.forEach((v, k) => { if (k.startsWith('x-')) hdrs[k] = v; });
    /* x-lucid-source is where this worker says which hop answered and which were skipped, and it is the only
       field that names the model: measured 2026-12-25, the other x- headers carry only the rate limit. */
    const model = hdrs['x-lucid-source'] || hdrs['x-lucid-model'] || hdrs['x-model'] || hdrs['x-provider']
      || (body && (body.model || body.provider)) || '';
    const answer = streamed || (body && (body.text || body.answer || body.message)) || (body ? '' : text.slice(0, 400));
    row = { ...row, status: r.status, model: String(model || 'unnamed'), answer: String(answer).slice(0, 600),
            refused: /took too long|something went wrong|please try again/i.test(String(answer)),
            headers: hdrs, ms: Date.now() - started };
    row.ok = r.ok && !row.refused && String(answer).trim().length > 0;
  } catch (e) {
    row = { ...row, error: String(e && e.message || e), ms: Date.now() - started };
  }
  if (!row.ok) failures += 1;
  asked.push(row);
  console.log(`${row.ok ? 'ANSWERED' : 'REFUSED '} ${item.id.padEnd(11)} model=${row.model || '-'} ${row.ms}ms`);
  console.log(`          q: ${item.q}`);
  console.log(`          a: ${(row.answer || row.error || '').replace(/\s+/g, ' ').slice(0, 300)}`);
}
const models = [...new Set(asked.map(r => r.model))];
console.log(`\n${asked.length - failures} of ${asked.length} answered. models: ${models.join(', ') || 'none'}`);
writeFileSync(OUT, JSON.stringify({ base: BASE, at: new Date().toISOString(), asked, answered: asked.length - failures, models }, null, 2));
console.log(`record: ${OUT}`);
process.exit(failures === 0 ? 0 : 1);
