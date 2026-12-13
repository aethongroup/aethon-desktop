// A version row must not be cached in a way that lets a client be told "no update" while an update exists.
//
// The rule in the generated _headers used to say `max-age=300, stale-while-revalidate=86400` for
// /version/<product>/<os>.json, directly under a comment saying stale-while-revalidate is deliberately not
// used on a version row because it does not buy a delay - it lets a client answer from a document a day old
// while refreshing out of sight, which looks like an answer. That is the Al-Hayat failure: 16 against 20704,
// "up to date", no update offered. The comment and the rule disagreed and the rule is what shipped.
//
// Two properties, both of which go red if the rule comes back:
//   1. the block for that path carries no stale-while-revalidate, and its max-age is short (60);
//   2. read twice across the old window, the second read carries the new generation - modelled from the
//      rule's own numbers, so the fixture fails on the rule that shipped rather than on a copy of it.
import fs from 'node:fs';
import assert from 'node:assert/strict';

const SRC = 'tools/release/derive-downloads.mjs';
const src = fs.readFileSync(SRC, 'utf8');

/* The rules are a template literal in the generator, and the generated file is not in the repo - so the
   source is what is asserted on. A test against a committed _headers would pass while the generator wrote
   something else, which is the two-readers-of-one-fact fault this whole night was about. */
const block = (path) => {
  const re = new RegExp('^' + path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\n((?:  [^\\n]+\\n)+)', 'm');
  const m = src.match(re);
  return m ? m[1] : null;
};

const jsonRow = block('/version/*/*.json');
assert.ok(jsonRow, 'the generator has no rule block for /version/*/*.json, so the version rows have no stated policy at all');
const cache = (b) => (b.match(/Cache-Control:\s*([^\n]+)/) || [])[1] || '';
const numbers = (cc) => ({
  maxAge: Number((cc.match(/max-age=(\d+)/) || [])[1] ?? NaN),
  swr: Number((cc.match(/stale-while-revalidate=(\d+)/) || [])[1] ?? 0),
});

const rowCc = cache(jsonRow);
const row = numbers(rowCc);
console.log(`/version/*/*.json -> ${rowCc.trim()}`);

assert.equal(row.swr, 0, `a version row must not carry stale-while-revalidate (found ${row.swr}s): it lets a client answer from a day-old document while refreshing out of sight`);
assert.ok(Number.isFinite(row.maxAge) && row.maxAge <= 120, `a version row's max-age must be short enough that an update is offered within a minute or two (found ${row.maxAge}s)`);

/* The extensionless form is what the parity gate settles 65 seconds against; it must stay at 60. */
const plain = block('/version/*');
assert.ok(plain, 'the generator has no rule block for /version/*');
const plainCc = cache(plain);
assert.match(plainCc, /max-age=60\b/, `/version/* must keep max-age=60 - the parity gate measures against it (found ${plainCc.trim()})`);
assert.equal(numbers(plainCc).swr, 0, '/version/* must not carry stale-while-revalidate either');

/* The fixture: a client reads the row at t=0 (generation A) and again at t=180 (generation B published at
   t=120). Whether the second read sees B is decided by the rule's own numbers. */
const readAt = (t) => {
  const age = t;
  if (age <= row.maxAge) return 'A';                       // fresh: served from cache
  if (row.swr && age <= row.maxAge + row.swr) return 'A';  // stale-while-revalidate: old body, refresh in background
  return 'B';                                              // stale: revalidated before answering
};
const second = readAt(180);
assert.equal(second, 'B', `a client reading at 180s across a ${row.maxAge}s window${row.swr ? ` and ${row.swr}s stale-while-revalidate` : ''} was still told A, so an installed app would be told there is no update while one exists`);
console.log('the second read at 180s carries the new generation');
console.log('PASS: the version row is not cached past the point where it would hide an update');
