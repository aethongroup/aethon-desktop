/* One-shot: give derive-downloads.mjs a release read that is not capped at 1,000 results.
 *
 * The feed function read the releases list over REST by page number, and this repository has crossed
 * GitHub's ceiling for that endpoint, so every run died at page 11 with the API's own sentence. The
 * replacement reads the same list by GraphQL cursor, which has no ceiling. Its source is kept in
 * feed-graphql.snippet.txt rather than pasted into this file, so what lands in the generator is a
 * text this patcher read and printed a hash of, not something re-typed.
 *
 * Idempotent: a tree that already carries feedRest is left alone. Refuses when an anchor is missing
 * or is not unique, because a patch that quietly does half its job is worse than one that stops.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const TARGET = 'tools/release/derive-downloads.mjs';
const SNIPPET = 'tools/release/feed-graphql.snippet.txt';
const OLD_HEAD = 'async function feed(repo, stopBefore = null, cap = 50, allowCapHit = false) {';
const NEW_HEAD = 'async function feedRest(repo, stopBefore = null, cap = 50, allowCapHit = false) {';
const ANCHOR = 'const repos = new Set([REPO_DEFAULT]);';

const src = readFileSync(TARGET, 'utf8');
/* The web editor drops a file's trailing blank line, so the snippet arrives with one newline where the
   generator needs a blank line before the statement that follows it. Normalising here means the
   patched file does not depend on how the editor stored the snippet. */
const snippet = readFileSync(SNIPPET, 'utf8').replace(/\s*$/, '') + '\n\n';
if (src.includes('async function feedRest(')) {
  console.log('already patched: derive-downloads.mjs already defines feedRest, so nothing was written');
  process.exit(0);
}
const count = (hay, needle) => hay.split(needle).length - 1;
if (count(src, OLD_HEAD) !== 1) {
  console.error(`FAIL: expected exactly one "${OLD_HEAD}" in ${TARGET}, found ${count(src, OLD_HEAD)}`);
  process.exit(1);
}
if (count(src, ANCHOR) !== 1) {
  console.error(`FAIL: the insertion anchor is not unique in ${TARGET} (${count(src, ANCHOR)} occurrences)`);
  process.exit(1);
}
if (!snippet.includes('async function feed(repo, stopBefore = null, cap = 50, allowCapHit = false)')) {
  console.error(`FAIL: ${SNIPPET} does not carry the new feed() definition, so the read it replaces would vanish`);
  process.exit(1);
}
let out = src.replace(OLD_HEAD, NEW_HEAD);
out = out.replace(ANCHOR, snippet + ANCHOR);
if (!out.includes('async function feed(') || !out.includes('async function feedRest(')) {
  console.error('FAIL: the patched file does not carry both readers, so nothing was written');
  process.exit(1);
}
writeFileSync(TARGET, out);
console.log(`patched ${TARGET}: ${src.length} -> ${out.length} bytes`);
console.log(`sha256 of the patched file: ${createHash('sha256').update(out).digest('hex')}`);
