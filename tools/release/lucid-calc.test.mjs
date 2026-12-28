#!/usr/bin/env node
/* The calculator LUCID answers with, driven from the bytes that ship.
 *
 * This does not import a copy. It reads lucid-web/_worker.js, appends one export line, imports the result,
 * and drives the functions the worker itself calls - so a case that passes here is a case the deployed
 * worker runs, and the two copies cannot drift because there is only one.
 *
 * Every case is an answer a model got wrong on 2026-12-25 or one the same shape would get wrong: a calendar
 * offset, a weekday, a unit conversion, and the refusals where the calculator must return null rather than
 * guess. The last block drives the real /api/chat route with no provider keys at all, so the only thing
 * that can answer is the calculator - and it reads back x-lucid-source to prove which did.
 */
import { readFileSync } from 'node:fs';

const NAMES = ['calcParseDate', 'calcFormatDate', 'calcWeekday', 'calcAddDays', 'calcDaysBetween',
  'calcConvert', 'answerDateQuestion', 'calcStatedDate', 'calcAnswer'];
const src = readFileSync(new URL('../../lucid-web/_worker.js', import.meta.url), 'utf8');
const mod = await import('data:text/javascript;base64,' +
  Buffer.from(src + '\nexport { ' + NAMES.join(', ') + ' };\n', 'utf8').toString('base64'));
const { calcParseDate, calcFormatDate, calcWeekday, calcAddDays, calcDaysBetween, calcConvert,
  answerDateQuestion, calcStatedDate, calcAnswer } = mod;

let bad = 0;
const ok = (c, name, got) => { console.log((c ? 'ok    ' : 'FAIL  ') + name + (c ? '' : ' -> ' + JSON.stringify(got))); if (!c) bad++; };

ok(calcWeekday(calcParseDate('2026-03-03')) === 'Tuesday', 'Tuesday 3 March 2026 is a Tuesday', calcWeekday(calcParseDate('2026-03-03')));
ok(calcFormatDate(calcAddDays(calcParseDate('2026-03-03'), 47)) === '2026-04-19', '47 days after 3 March 2026 is 2026-04-19', calcFormatDate(calcAddDays(calcParseDate('2026-03-03'), 47)));
ok(calcWeekday(calcAddDays(calcParseDate('2026-03-03'), 47)) === 'Sunday', 'and that date is a Sunday - the answer the model gave as Monday', calcWeekday(calcAddDays(calcParseDate('2026-03-03'), 47)));
ok(calcDaysBetween(calcParseDate('2026-03-03'), calcParseDate('2026-04-19')) === 47, 'daysBetween agrees with addDays', calcDaysBetween(calcParseDate('2026-03-03'), calcParseDate('2026-04-19')));
ok(calcParseDate('2026-02-30') === null, 'a date that does not exist is refused, not rolled forward', calcParseDate('2026-02-30'));
ok(calcParseDate('March 3 2026') === null, 'a date in prose is refused by the ISO parser rather than guessed', calcParseDate('March 3 2026'));
ok(calcConvert(100, 'km', 'mi').toFixed(2) === '62.14', '100 km is 62.14 miles', calcConvert(100, 'km', 'mi'));
ok(calcConvert(1, 'lb', 'kg') === 0.45359237, '1 lb is 0.45359237 kg exactly', calcConvert(1, 'lb', 'kg'));
ok(calcConvert(1, 'km', 'kg') === null, 'an unknown pair is refused', calcConvert(1, 'km', 'kg'));

/* The date the question states, in the two ways a person writes one. */
ok(calcStatedDate('Today is Tuesday 3 March 2026. What weekday and date is 47 days later?') === '2026-03-03', 'a stated "3 March 2026" is read as a date', calcStatedDate('Today is Tuesday 3 March 2026. What weekday and date is 47 days later?'));
ok(calcStatedDate('Today is March 3, 2026. What is 47 days later?') === '2026-03-03', 'a stated "March 3, 2026" is read as the same date', calcStatedDate('Today is March 3, 2026. What is 47 days later?'));
ok(calcStatedDate('How many apples are in a basket?') === undefined, 'a question that states no date says so, and is not read as today', calcStatedDate('How many apples are in a basket?'));
ok(calcStatedDate('Today is the last Friday of the month. What is 3 days later?') === null, 'a stated date this parser cannot read is refused, never replaced by the clock', calcStatedDate('Today is the last Friday of the month. What is 3 days later?'));

/* The chat questions themselves, through the function the worker calls. */
const a = answerDateQuestion('Today is Tuesday 3 March 2026. What weekday and date is 47 days later?', '2026-03-03');
ok(/Sunday 2026-04-19/.test(a || ''), 'the chat question is answered with Sunday 2026-04-19', a);
ok(/Sunday 2026-04-19/.test(calcAnswer('Today is Tuesday 3 March 2026. What weekday and date is 47 days later?') || ''), 'calcAnswer reads the stated date out of the question itself', calcAnswer('Today is Tuesday 3 March 2026. What weekday and date is 47 days later?'));
const b = answerDateQuestion('What weekday is 2026-12-25?', null);
ok(/Friday/.test(b || ''), 'weekday of a bare date', b);
ok(calcAnswer('How many apples are in a basket?') === null, 'a question with no date in it is left to the model', calcAnswer('How many apples are in a basket?'));
ok(calcAnswer('What did I do 3 days ago?') === null, 'a question about the past that carries no date is left to the model, not answered against the clock', calcAnswer('What did I do 3 days ago?'));
ok(calcAnswer('A recipe for 6 people needs 450 g of rice. For 14 people, how much rice?') === null, 'a ratio question the calculator does not cover is left to the model', calcAnswer('A recipe for 6 people needs 450 g of rice. For 14 people, how much rice?'));
const d = answerDateQuestion('5 days before 2026-01-02', null);
ok(/2025-12-28/.test(d || ''), 'a negative offset crosses the year boundary', d);

/* THE RATE QUESTION, WHICH IS THE ONE THAT WAS RIGHT TWO TIMES IN THREE. Measured 2026-12-25 on 1.10.165:
   the same question, three asks, 376 EGP, 376 EGP, 38 EGP. The right answer is 376. */
const RATEQ = 'A car uses 7.4 litres per 100 km. Fuel costs 13.2 EGP per litre. What does a 385 km trip cost, to the nearest pound?';
const r1 = calcAnswer(RATEQ);
ok(/376 EGP/.test(r1 || ''), 'the rate question is answered with 376 EGP', r1);
ok(!/\b38 EGP/.test(r1 || ''), 'and never with the 38 EGP a model produced one time in three', r1);
ok(/28\.49 litres/.test(r1 || ''), 'and it states the litres it used (7.4 x 3.85 = 28.49), so the arithmetic is readable', r1);
const three = [calcAnswer(RATEQ), calcAnswer(RATEQ), calcAnswer(RATEQ)];
ok(new Set(three).size === 1, 'three asks in a row return one sentence, not three answers', three);
ok(calcAnswer('A car uses 7.4 litres per 100 km. Fuel costs 13.2 EGP per litre.') === null, 'no distance is no answer', calcAnswer('A car uses 7.4 litres per 100 km. Fuel costs 13.2 EGP per litre.'));
ok(calcAnswer('Fuel costs 13.2 EGP per litre and the trip is 385 km.') === null, 'no consumption figure is no answer', calcAnswer('Fuel costs 13.2 EGP per litre and the trip is 385 km.'));
ok(/\$/.test(calcAnswer('A van uses 9 litres per 100 km. Diesel costs 4.5 $ per litre. How much for a 250 km trip?') || ''), 'another currency is carried through, not assumed to be EGP', calcAnswer('A van uses 9 litres per 100 km. Diesel costs 4.5 $ per litre. How much for a 250 km trip?'));

/* END TO END, WITH NO PROVIDER AT ALL. If the calculator does not answer, this route can only come back
   with a badge - so a 200 that says Sunday 2026-04-19 with x-lucid-source: calc is the calculator doing it,
   and nothing else could have. */
/* A counter that answers, and nothing else: this is the limit check the route runs before it thinks,
   and it is not what is being measured here. */
const db = {
  prepare: () => ({ bind: () => ({ first: async () => ({ n: 1 }), run: async () => ({ success: true }), all: async () => ({ results: [] }) }) }),
  exec: async () => ({ success: true }),
};
const env = { LUCID_DB: db, ASSETS: { fetch: async () => new Response('asset') } };
const ctx = { waitUntil: () => {}, passThroughOnException: () => {} };
const ask = async (content) => {
  const req = new Request('https://lucid-aethon.pages.dev/api/chat', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content }] }),
  });
  const res = await mod.default.fetch(req, env, ctx);
  const text = await res.text();
  let body = '';
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^data: (.*)$/);
    if (!m || m[1].trim() === '[DONE]') continue;
    try { const j = JSON.parse(m[1]); const d2 = j.choices && j.choices[0] && (j.choices[0].delta || j.choices[0].message); if (d2 && typeof d2.content === 'string') body += d2.content; } catch (e) {}
  }
  return { status: res.status, source: res.headers.get('x-lucid-source'), text: body };
};
const e2e = await ask('Today is Tuesday 3 March 2026. What weekday and date is 47 days later?');
ok(e2e.status === 200 && e2e.source === 'calc', 'the date question is answered with x-lucid-source: calc, with no keys configured', e2e);
ok(/Sunday 2026-04-19/.test(e2e.text), 'and the answer it sends says Sunday 2026-04-19', e2e.text);
const e2e2 = await ask('How many apples are in a basket?');
ok(e2e2.source !== 'calc', 'a non-date question does not come back stamped calc', e2e2.source);
const e2e3 = await ask(RATEQ);
ok(e2e3.source === 'calc' && /376 EGP/.test(e2e3.text), 'the rate question is answered by the calculator too, with 376 EGP', e2e3);
const e2e4 = await ask(RATEQ);
ok(e2e4.text === e2e3.text, 'and two requests through the route return the same sentence', [e2e3.text, e2e4.text]);

const expression = await ask('احسب (١٢٫٥ + ٧٫٥) × ٣؟');
ok(expression.source === 'calc' && / = 60$/.test(expression.text), 'Arabic arithmetic returns a sentence with the computed value and no provider', expression);
for (const input of ['Remind me at 3 + 4 tomorrow', 'calculate 1 / 0', '2026-12-27', '12-25']) {
  const result = await ask(input);
  ok(result.source !== 'calc', 'no-fire through /api/chat: ' + input, result);
}

const point = await ask('وريني على الخريطة ٣٠٫٠٤٤٤، ٣١٫٢٣٥٧');
ok(point.source === 'maps' && /mlat=30\.0444&mlon=31\.2357/.test(point.text), 'Arabic map request answers with the exact coordinate pin and OSM link', point);
const intlPoint = await ask('Map -33.8688, 151.2093');
ok(intlPoint.source === 'maps' && /latitude -33\.8688 and longitude 151\.2093/.test(intlPoint.text), 'a negative latitude stays negative in the English sentence', intlPoint);
for (const input of ['Map 88, 45', 'Map 0, 181', 'Do not map 30.0444, 31.2357', 'What city is at 30.0444, 31.2357?', 'Map Cairo']) {
  const result = await ask(input);
  ok(result.source !== 'maps', 'maps no-fire through /api/chat: ' + input, result);
}

console.log(bad ? `FAIL: ${bad} case(s)` : 'PASS: every calculator case landed');
process.exit(bad ? 1 : 0);
