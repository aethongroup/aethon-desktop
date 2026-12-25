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
/* A LIFETIME IS NOT ENOUGH ON THIS LAYER. Measured 2026-12-25: /version/ident/windows answered 2.2.89 from
   a copy generated two days earlier, /version/lucid/windows 1.10.140 against a feed at 1.10.161, and
   /version/prism/windows 1.0.155 against 1.0.156 - all three carried max-age=60 at the time. An object the
   edge has already stored is not shortened by a smaller number, and a Pages hostname has no purge to name
   (dl-worker-deploy.yml says so in one sentence). So the row says no-store: an answer that cannot be stored
   cannot be inherited. */
assert.match(rowCc, /no-store/, `a version row must say no-store, not a lifetime: a stored copy outlives its max-age and there is no purge on a Pages hostname (found ${rowCc.trim()})`);

/* The extensionless form is what the parity gate settles 65 seconds against; it must stay at 60. */
const plain = block('/version/*');
assert.ok(plain, 'the generator has no rule block for /version/*');
const plainCc = cache(plain);
assert.match(plainCc, /no-store/, `/version/* must say no-store for the same reason as the row (found ${plainCc.trim()})`);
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
/* THE DIGEST DOCUMENT IS THE SAME DISEASE WITH A WORSE SYMPTOM. A version row that is stored hides an update;
   a digest document that is stored outlives a withdrawal. Measured 2026-12-25: /sha256/lucid/windows, whose
   stable key was removed on 2026-12-24 so that a withdrawal could not be outlived, answered 200 from an edge
   node with Age 176,442 s against a max-age of 60 while the origin answered 404 - a document we had stopped
   publishing, still being handed out. Its type must stay text/plain: the file is the sha256sum line a client
   checks its download with. */
const dig = block('/sha256/*');
assert.ok(dig, 'the generator has no rule block for /sha256/*, so the digest documents have no stated policy');
const digCc = cache(dig);
console.log(`/sha256/* -> ${digCc.trim()}`);
assert.match(digCc, /no-store/, `a digest document must say no-store: a stored path outlives a withdrawal and there is no purge on a Pages hostname (found ${digCc.trim()})`);
assert.equal(numbers(digCc).swr, 0, '/sha256/* must not carry stale-while-revalidate either');
assert.match(dig, /Content-Type: text\/plain; charset=utf-8/, 'a digest document must still be typed text/plain - a host cannot know that a file called "windows" is text');

console.log('PASS: the version row is not cached past the point where it would hide an update');
console.log('PASS: the digest document is not storable, so a withdrawn key cannot keep answering from an edge copy');

