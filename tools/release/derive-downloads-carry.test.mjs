// Planted cases for the two halves of the carried-note verdict. Run: node tools/release/derive-downloads-carry.test.mjs
//
// Why this file exists: on 2026-12-15 the generator stopped the router deploy with "ferry/linux-deb carried 150
// generations ... and the edge has not answered for /latest/ferry/linux-deb since", while a plain read of that
// route answered 302 to FERRY-0.1.13-amd64.deb. The sentence was produced by a loop that runs before the edge is
// asked, so the set it consulted was empty by construction and every carried note was attributed to the edge.
// These cases pin the two states apart so that cannot come back silently.
import { carryDisagreement, classifyCarriedLong } from './carry-verdict.mjs';

let fails = 0;
function ok(cond, what) {
  if (cond) { console.log(`PASS: ${what}`); return; }
  fails += 1;
  console.log(`FAIL: ${what}`);
}

const route = '/latest/ferry/linux-deb';
const prevRow = { disagreement: { carried_at: '2026-12-15T13:56:59.383Z', carried_count: 149 } };
const nextRow = {};

// 1. The route was asked and answered: the note is re-measured, not carried.
ok(
  carryDisagreement(prevRow, nextRow, route, new Set([route])) === false,
  'a route the edge answered does not carry the note - it is re-measured'
);

// 2. The route was never asked: the note is carried, and says so.
ok(
  carryDisagreement(prevRow, nextRow, route, new Set()) === true,
  'a route nobody asked carries the note'
);

// 3. A row that already disagrees this generation is not overwritten by the carried note.
ok(
  carryDisagreement(prevRow, { disagreement: { fresh: true } }, route, new Set()) === false,
  'a fresh disagreement this generation is not replaced by the carried one'
);

// 4. The planted case that failed the deploy: 150 generations, route never asked. Not the edge's fault, and
//    the generation is not stopped for it.
const long = [{ route, text: 'ferry/linux-deb: carried 150 generations, last measured 2026-12-15T13:56:59.383Z' }];
const a = classifyCarriedLong(long, new Set());
ok(a.unasked.length === 1 && a.unanswered.length === 0,
  'a note carried 150 generations on a route that was never asked is classified as not asked, and does not stop the run');

// 5. The same note, on a route the edge WAS asked for and did not answer: still a missing route, still red.
const b = classifyCarriedLong(long, new Set([route]));
ok(b.unanswered.length === 1 && b.unasked.length === 0,
  'the same note on a route the edge was asked for and did not answer is classified as unanswered, and stops the run');

// 6. Mixed: both states in one generation, each counted where it belongs.
const c = classifyCarriedLong(
  [{ route, text: 'a' }, { route: '/latest/eon/windows', text: 'b' }],
  new Set(['/latest/eon/windows'])
);
ok(c.unanswered.length === 1 && c.unasked.length === 1 && c.unanswered[0].text === 'b',
  'a generation with one of each puts each note in its own state');

// 7. No notes, no verdict.
const d = classifyCarriedLong([], new Set());
ok(d.unanswered.length === 0 && d.unasked.length === 0, 'no carried notes produce no verdict');

if (fails) { console.log(`FAIL: ${fails} planted case(s) went red`); process.exit(1); }
console.log('PASS: every planted case holds');
