#!/usr/bin/env node
/* THE CLOCK THAT ASKS THE WRITER TO RUN, PROVED BEFORE IT CAN FIRE.

   Four cases, and each one is a way the clock could be wrong:
     - a fresh document is not due, and the age it reports is the age it saw;
     - a stale document is due, with the age;
     - a document that states no readable generated time is NOT due - an unreadable stamp is missing, not
       stale, and a clock that fired on it would dispatch every ten minutes forever;
     - the minute gate fires on 0/10/20/30/40/50 and nowhere else, which is the only thing standing between a
       stale document and sixty dispatches an hour.

   And one integration case, with a stubbed fetch and a stubbed dataset: a dispatch is recorded with the age it
   saw and the status GitHub answered, and a refusal is recorded as a refusal rather than as a dispatch. That
   case is why the age is in the row at all - a row without it cannot tell a correct fire from a bug.

   Run it against the worker as it stands: node tools/release/datum-dl-worker/feed-due-clock.test.mjs
*/
const { feedDueDecision, feedDueGate } = await import('./worker.js');

let bad = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { console.log(`FAIL: ${name} - got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); bad += 1; }
  else console.log(`PASS: ${name}`);
};

const now = Date.parse('2027-01-02T10:22:38.616Z');

check('a document four minutes old is not due', feedDueDecision('2027-01-02T10:18:00.000Z', now).due, false);
check('and it reports the age it saw', feedDueDecision('2027-01-02T10:18:00.000Z', now).ageMinutes, 5);
check('a document exactly at the line is not due yet', feedDueDecision('2027-01-02T09:52:38.616Z', now).due, false);
check('a document past the line is due', feedDueDecision('2027-01-02T09:34:31.897Z', now).due, true);
check('and carries the age that made it due', feedDueDecision('2027-01-02T09:34:31.897Z', now).ageMinutes, 48);
check('a document with no readable generated time is not due', feedDueDecision('', now).due, false);
check('and it says why rather than calling it fresh', /cannot be answered/.test(feedDueDecision(null, now).why), true);
check('the gate fires on the hour', feedDueGate(0), true);
check('the gate fires on ten', feedDueGate(10), true);
check('the gate does not fire on nine', feedDueGate(9), false);
check('the gate does not fire on fifty-nine', feedDueGate(59), false);
check('the gate refuses a minute that is not a minute', feedDueGate('x'), false);

/* THE INTEGRATION CASE: a document and an answer handed in, so the ROW can be read. Two runs: a stale document
   with a 204 is a dispatch recorded with the age it saw; a stale document with a 403 is a refusal recorded with
   the status, which is the measurement of whether the token can dispatch at all. */
const { askTheWriterIfDue } = await import('./worker.js');
const rows = [];
const env = { DL_ANALYTICS: { writeDataPoint: (p) => rows.push(p) } };
const staleDoc = { doc: { generated: '2027-01-02T09:34:31.897Z' } };
const at = Date.parse('2027-01-02T10:20:00.000Z');   /* minute 20: gated */

rows.length = 0;
await askTheWriterIfDue(env, at, { readDocument: async () => staleDoc, send: async () => ({ status: 204 }) });
check('a stale document with a 204 records a dispatch', rows.length === 1 ? rows[0].blobs[1] : 'no row', 'dispatched');
check('the row carries the age it saw', rows.length === 1 ? rows[0].blobs[3] : 'no row', '45');
check('the row carries the status', rows.length === 1 ? rows[0].blobs[2] : 'no row', '204');
check('the row is indexed apart from every client route', rows.length === 1 ? rows[0].indexes[0] : 'no row', '/feed-due');

rows.length = 0;
await askTheWriterIfDue(env, at, { readDocument: async () => staleDoc, send: async () => ({ status: 403 }) });
check('a 403 is recorded as a refusal, not a dispatch', rows.length === 1 ? rows[0].blobs[1] : 'no row', 'dispatch-refused');
check('and the sentence names the token', rows.length === 1 ? /actions:write/.test(rows[0].blobs[5]) : false, true);

rows.length = 0;
await askTheWriterIfDue(env, at, { readDocument: async () => ({ doc: { generated: new Date(at - 60000).toISOString() } }), send: async () => { throw new Error('must not send'); } });
check('a fresh document sends nothing and writes no row', rows.length, 0);

rows.length = 0;
await askTheWriterIfDue(env, at + 60000 * 9, { readDocument: async () => staleDoc, send: async () => { throw new Error('must not send on an ungated minute'); } });
check('an ungated minute sends nothing and writes no row', rows.length, 0);

console.log(bad ? `FAIL: feed-due clock: ${bad} case(s) did not behave` : `feed-due clock: ${13 + 8} cases, all as expected`);
process.exit(bad ? 1 : 0);
