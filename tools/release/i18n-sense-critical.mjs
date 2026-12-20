#!/usr/bin/env node
/* A pack can be grammatical, correctly spelled, and still name the wrong thing.
 *
 * The identical-cell gate catches a value left in English. The known-wrong list catches a cell somebody
 * already read and rejected. Neither catches the third shape, and it is the worst of the three: the pack
 * translated the English word into a real word of its own language that means something else. On
 * 2026-12-20 the PRISM packs rendered a discount badge ("SALE") as salt in German and Italian, a hall in
 * Spanish and Portuguese, salad in Indonesian, sand in Chinese, lard in Russian and Tuesday in Turkish.
 * Every one of those cells is translated, so every existing gate passed it.
 *
 * What this checks is not translation quality - nothing here can judge that - but agreement with a word
 * somebody approved. tools/release/i18n-sense-critical.json pins one word per sense-critical key per
 * language, with the sense that word has to carry. A pack that disagrees with the pinned word is a
 * failure; a key with no pinned word for a language whose pack carries that key is COULD-NOT-RUN, because
 * a checker that has no answer of its own cannot tell a wrong word from a right one and must not pretend
 * the pack is clean.
 *
 * Usage:
 *   node tools/release/i18n-sense-critical.mjs [--packs <dir>] [--report] [--json]
 * Exit: 0 when every pinned cell agrees (or --report), 1 when a pack disagrees with its pin,
 * 3 when it read nothing or a pin it needs is missing - an empty read is a failure, not a clean result.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const packsDir = flag('--packs') || 'prism/desk-src/app/i18n';
const report = argv.includes('--report');
const asJson = argv.includes('--json');
const SPEC = 'tools/release/i18n-sense-critical.json';

if (!fs.existsSync(SPEC)) {
  console.error(`COULD-NOT-RUN: the sense-critical list ${SPEC} was not read, so nothing knows which word is approved`);
  process.exit(3);
}
let spec;
try { spec = JSON.parse(fs.readFileSync(SPEC, 'utf8')); }
catch (e) { console.error(`COULD-NOT-RUN: ${SPEC} does not parse, so no pin was read`); process.exit(3); }
const enforced = Array.isArray(spec.enforced) ? spec.enforced : [];
const keys = Object.keys(spec.keys || {});
if (!enforced.length) { console.error('COULD-NOT-RUN: the list enforces no language, so every pack would pass by not being checked'); process.exit(3); }
if (!keys.length) { console.error('COULD-NOT-RUN: the list pins no key, so every cell would pass by not being asked'); process.exit(3); }
if (!fs.existsSync(packsDir)) { console.error(`COULD-NOT-RUN: ${packsDir} does not exist, so no pack was read`); process.exit(3); }

const misses = [], unpinned = [], absent = [], provenance = [], compositeMisses = [];
let read = 0, checked = 0;
for (const code of enforced) {
  const file = path.join(packsDir, `${code}.json`);
  if (!fs.existsSync(file)) { unpinned.push([code, '(the pack itself)', 'no pack file to read']); continue; }
  let pack;
  try { pack = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { console.error(`COULD-NOT-RUN: ${file} does not parse, so that pack was not read`); process.exit(3); }
  read += 1;
  for (const key of keys) {
    const pin = (spec.keys[key].pinned || {})[code];
    if (pin) {
      const lists = ['verified_native', 'verified_second_read', 'verified_desk', 'carried'].filter((l) => (spec.keys[key][l] || []).includes(code));
      if (lists.length !== 1) provenance.push([code, key, lists.length ? `in ${lists.length} provenance lists (${lists.join(', ')})` : 'in none of verified_native, verified_second_read, verified_desk, carried']);
    }
    const carries = Object.prototype.hasOwnProperty.call(pack, key);
    if (!pin) { if (carries) unpinned.push([code, key, 'the pack carries this key and no word is pinned for it']); continue; }
    if (!carries) { absent.push([code, key]); continue; }
    checked += 1;
    if (pack[key] !== pin) misses.push([code, key, pack[key], pin, spec.keys[key].sense]);
  }
}
if (!read) { console.error(`COULD-NOT-RUN: read 0 pack(s) in ${packsDir}, so nothing was checked`); process.exit(3); }
if (provenance.length) {
  for (const [code, key, why] of provenance) console.error(`COULD-NOT-RUN: ${code} ${JSON.stringify(key)}: ${why}, so where the word came from is unknown`);
  console.error(`COULD-NOT-RUN: ${provenance.length} pin(s) with no provenance; a pin copied from a pack is not the same claim as a pin checked against the sense`);
  process.exit(3);
}
if (unpinned.length) {
  for (const [code, key, why] of unpinned) console.error(`COULD-NOT-RUN: ${code} ${JSON.stringify(key)}: ${why}`);
  console.error(`COULD-NOT-RUN: ${unpinned.length} pin(s) missing; a checker with no approved word cannot judge one`);
  process.exit(3);
}

/* Carried pins are the ones that can freeze a mistake: the word was copied from the pack rather than
 * chosen for the sense. They are enforced like the rest, and counted here so the number that still needs
 * a reader is never invisible. */
const count = (key, list) => (spec.keys[key][list] || []).length;
const total = (list) => keys.reduce((n, k) => n + count(k, list), 0);
const nativeTotal = total('verified_native'), secondTotal = total('verified_second_read'), deskTotal = total('verified_desk'), carriedTotal = total('carried');
console.log(`read ${read} pack(s), ${keys.length} sense-critical key(s), ${checked} pinned cell(s) checked, ${misses.length} disagreeing, ${absent.length} key(s) not in the pack`);
console.log(`provenance: ${nativeTotal} verified by a native reader, ${secondTotal} agreed by a second reviewer, ${deskTotal} verified at this desk, ${carriedTotal} carried from the pack`);
/* Three claims, three strengths, never one number: a native review settles a word, a desk review is this
 * agent reading it against the sense, and a carried pin is a copy that freezes whatever the pack held. */
if (carriedTotal) console.log(`  a carried pin freezes the value it copied, so ${carriedTotal} cell(s) are the review queue`);
if (report) for (const k of keys) console.log(`  ${JSON.stringify(k)}  native ${count(k, 'verified_native')}, second ${count(k, 'verified_second_read')}, desk ${count(k, 'verified_desk')}, carried ${count(k, 'carried')}`);

/* A key built out of other keys has to use the words the pack uses for those keys. Reported, never
 * failed: a language may legitimately say "redo" one way alone and another inside a pair, and telling a
 * synonym from a mistake needs someone who reads it. */
for (const [composite, parts] of Object.entries(spec.composites || {})) {
  for (const code of enforced) {
    const file = path.join(packsDir, `${code}.json`);
    if (!fs.existsSync(file)) continue;
    let pack; try { pack = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
    if (!(composite in pack)) continue;
    const pieces = String(pack[composite]).split('/').map((x) => x.trim());
    if (pieces.length !== parts.length) { compositeMisses.push([code, composite, pack[composite], `splits into ${pieces.length} part(s), not ${parts.length}`]); continue; }
    parts.forEach((part, i) => {
      if (part in pack && pack[part] !== pieces[i]) compositeMisses.push([code, composite, pack[composite], `${part} alone is ${JSON.stringify(pack[part])}, here it is ${JSON.stringify(pieces[i])}`]);
    });
  }
}
if (compositeMisses.length) {
  console.log(`built-out-of-other-keys: ${compositeMisses.length} place(s) where the pair and the single key disagree (reported, not failed)`);
  for (const [code, composite, found, why] of compositeMisses) console.log(`  ${code}  ${JSON.stringify(composite)} is ${JSON.stringify(found)} - ${why}`);
}
for (const [code, key, found, pin, sense] of misses) {
  console.log(`  ${code}  ${JSON.stringify(key)}  is ${JSON.stringify(found)}, pinned ${JSON.stringify(pin)} - ${sense}`);
}
if (asJson) console.log(JSON.stringify({ read, keys: keys.length, checked, misses, absent }));
if (misses.length && !report) { console.error(`FAIL: ${misses.length} cell(s) name something other than the approved word`); process.exit(1); }
console.log(`VERDICT ${misses.length ? 'REPORT' : 'PASS'} [i18n sense-critical]`);
