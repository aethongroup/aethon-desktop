/* The page's product list becomes a derivation from the feed, with an explicit order.
 *
 * It was a hand-kept array of ten names, and a product absent from it got no section however complete
 * its feed rows were: measured 2026-12-15, the feed carried alhayat-room with windows, linux, linux-deb
 * and android rows, and the page from the same generation carried the word "room" zero times. Four
 * products the feed already answered for were missing that way.
 *
 * Membership is derived now; the ORDER stays explicit, because a page that reshuffles under a reader
 * on every release is worse than one product missing from it. PAGE_ORDER pins the products a reader
 * expects at the top, everything else follows alphabetically, and a new product lands at the end on the
 * generation after its first published row without anyone editing a list.
 *
 * The rule for being on the page at all: at least one platform that RESOLVES. A product with no row and
 * only reasons stays off - a section of nothing but "no build published" is a section about a product
 * nobody can have. ORION-SIM is exactly that today and stays deliberately unrendered.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const TARGET = 'tools/release/derive-downloads.mjs';
const src = readFileSync(TARGET, 'utf8');
let out = src;
const must = (a, b, what) => {
  const n = out.split(a).length - 1;
  if (n !== 1) { console.error(`FAIL: expected exactly one ${what}, found ${n}`); process.exit(1); }
  out = out.replace(a, b);
};

must(
  "const LISTED = ['forge', 'eon', 'lucid', 'ident', 'prism', 'cortex', 'redline', 'almahdy', 'nur', 'alhayat', 'alhayat-room', 'stash', 'orion', 'ferry'];",
  `/* Membership is derived from the feed below; this array is the ORDER, and only the order. A product
   named here is pinned to that position on the page. A product that is not named here follows
   alphabetically, so a release cannot reshuffle the page under someone reading it, and a product
   published for the first time appears at the end without anyone editing this line. */
const PAGE_ORDER = ['forge', 'eon', 'lucid', 'ident', 'prism', 'cortex', 'redline', 'almahdy', 'nur', 'alhayat'];`,
  'the LISTED array');

must(
  '  const unknown = unknownStoreNames(LISTED, PRODUCTS);',
  '  const unknown = unknownStoreNames(PAGE_ORDER, PRODUCTS);',
  'the store-name check');

must(
  'const visible = LISTED.filter((p) => !UNLISTED.has(p));',
  `/* On the page: a product the router knows, not opted out, with at least one platform that resolves.
   That last clause is the one that keeps ORION-SIM off - it has no platform row and seven reasons, and
   a section of reasons alone would be a section about a product nobody can have. */
const hasARow = (p) => PAGE_PLATFORMS.some((os) => resolved[p] && resolved[p][os] && resolved[p][os].ok);
const visible = Array.from(new Set([
  ...PAGE_ORDER,
  ...Object.keys(PRODUCTS).filter((p) => !PAGE_ORDER.includes(p)).sort(),
])).filter((p) => Boolean(PRODUCTS[p]) && !UNLISTED.has(p) && hasARow(p));`,
  'the visible list');

if (out === src) { console.error('FAIL: nothing changed'); process.exit(1); }
writeFileSync(TARGET, out);
console.log(`patched ${TARGET}: ${src.length} -> ${out.length} bytes`);
console.log(`sha256: ${createHash('sha256').update(out).digest('hex')}`);
