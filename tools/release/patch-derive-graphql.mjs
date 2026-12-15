/* The page's product list was a hand-kept array of ten names, and a product that is not in it gets no
 * section however complete its feed rows are. Measured 2026-12-15: the feed at 20:56:14Z carried
 * alhayat-room with windows, linux, linux-deb and android rows plus three true reasons, and the page
 * from the same generation carried the word "room" zero times. Four products the feed already answers
 * for were absent from the array; ORION-SIM has no platform row at all, so it stays out rather than
 * rendering as an empty section.
 *
 * This is the repair, not the cure. The cure is deriving the list from the feed, which is a bigger
 * change than tonight should carry into a file this size.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const TARGET = 'tools/release/derive-downloads.mjs';
const OLD = "const LISTED = ['forge', 'eon', 'lucid', 'ident', 'prism', 'cortex', 'redline', 'almahdy', 'nur', 'alhayat'];";
const NEW = "const LISTED = ['forge', 'eon', 'lucid', 'ident', 'prism', 'cortex', 'redline', 'almahdy', 'nur', 'alhayat', 'alhayat-room', 'stash', 'orion', 'ferry'];";

const src = readFileSync(TARGET, 'utf8');
const count = src.split(OLD).length - 1;
if (count !== 1) {
  console.error(`FAIL: expected exactly one LISTED array matching the known line, found ${count}`);
  process.exit(1);
}
const out = src.replace(OLD, NEW);
if (out === src) { console.error('FAIL: the replacement changed nothing'); process.exit(1); }
writeFileSync(TARGET, out);
console.log(`patched ${TARGET}: LISTED now names ${NEW.split(',').length} products`);
console.log(`sha256: ${createHash('sha256').update(out).digest('hex')}`);
