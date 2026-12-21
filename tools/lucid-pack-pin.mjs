#!/usr/bin/env node
/* LUCID's positional pack pin: window.LUCID_SRC is a spine of English strings and every pack in
 * lucid-web/l/ is an array whose entry i translates entry i of that spine. Insert one string into the
 * spine and every pack after it shifts by one, every pack still reads a plausible length, and the
 * product ships with every label one sentence wrong - the interface still loads, the picker still
 * lists the language, and no test notices. That is the failure this exists to stop.
 *
 * This is the pin the header of lucid-web/i18n.js used to claim: it named `node i18nguard.mjs . --accept`
 * as the thing that watched the array, and no i18nguard.mjs is in the tree. Measured 2026-12-21, the
 * spine carries 253 entries and the 96 packs carry 253 each.
 *
 * It proves itself before it reads anything real: a pack with one entry too many and a pack with one
 * too few must both be refused by the same function that reads the real ones, and a correct-length
 * pack must pass it. A green run without those three controls proves only that the loop ran.
 *
 * Exit: 0 every pack matches the spine; 1 a pack does not, or the spine is malformed; 3 nothing was
 * read, which is COULD-NOT-RUN and never a pass.
 *
 * Usage: node tools/lucid-pack-pin.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPINE = 'lucid-web/i18n.js';
const PACK_DIR = 'lucid-web/l';

const readWindow = (file) => {
  const w = {};
  new Function('window', fs.readFileSync(file, 'utf8'))(w);
  return w;
};

/* A file that is not here is not an empty pack: it stops the run. The two ways this check could lie
 * are a missing spine (everything "matches" nothing) and a pack directory that is not where we looked
 * (no packs found, so no pack is wrong). Both exit 3. */
const spinePath = path.join(root, SPINE);
if (!fs.existsSync(spinePath)) { console.error(`COULD-NOT-RUN: ${SPINE} is not here, so there is no spine to measure against`); process.exit(3); }
const spine = readWindow(spinePath).LUCID_SRC;
if (!Array.isArray(spine) || !spine.length) { console.error(`COULD-NOT-RUN: ${SPINE} exports no LUCID_SRC array, so there is no spine to measure against`); process.exit(3); }

const packDir = path.join(root, PACK_DIR);
if (!fs.existsSync(packDir)) { console.error(`COULD-NOT-RUN: ${PACK_DIR} is not here, so no pack was read`); process.exit(3); }
const packFiles = fs.readdirSync(packDir).filter((f) => f.endsWith('.js')).sort();
if (!packFiles.length) { console.error(`COULD-NOT-RUN: ${PACK_DIR} holds no .js pack, so no pack was read`); process.exit(3); }

const fails = [];

/* The spine itself. A duplicate is a real defect and a quiet one: index.html looks a string up with
 * indexOf, which answers with the FIRST position, so the second entry can never be reached and its
 * translation is dead in every pack. A blank entry is a slot nothing can fill. */
const seen = new Map();
const dupes = [];
spine.forEach((s, i) => {
  if (typeof s !== 'string' || !s.trim()) fails.push(`the spine has a blank or non-string entry at position ${i}`);
  if (seen.has(s)) dupes.push(`${JSON.stringify(s)} at ${seen.get(s)} and ${i}`);
  else seen.set(s, i);
});
/* A duplicate is reported and not failed, and the reason is the design rather than mercy: a positional
 * spine is looked up by STRING (index.html does LUCID_SRC.indexOf(en)), so two slots holding the same
 * English string can never be told apart - only the first is ever answered and the second slot's
 * translation is unreachable. That cannot be fixed by editing the spine; it would take a keyed lookup.
 * It is worth printing every run because the harm appears the day the two contexts need different
 * words, and nothing else would say so. */
if (dupes.length) console.log(`warning: the spine holds ${dupes.length} repeated string(s): ${dupes.join('; ')} - looked up by string, so only the first is ever answered. The fix, when two contexts need different words in one language, is a keyed lookup and not an edit to this spine: changing one of the two strings renames a key every pack already carries.`);

/* The one comparison this file is for, written once and used on the planted packs as well as the real
 * ones: a pack matches when it has exactly one entry per spine entry. */
const mismatch = (len) => len - spine.length;

/* The planted controls, before any real pack is judged. */
const planted = {
  correct: new Array(spine.length).fill('x'),
  oneMore: new Array(spine.length + 1).fill('x'),
  oneFewer: new Array(spine.length - 1).fill('x'),
};
if (mismatch(planted.correct.length) !== 0) fails.push('the control that should pass a correct-length pack did not');
if (mismatch(planted.oneMore.length) === 0) fails.push('the control with one entry too many was NOT refused - the length test is broken, not the packs clean');
if (mismatch(planted.oneFewer.length) === 0) fails.push('the control with one entry too few was NOT refused - the length test is broken, not the packs clean');

/* The real packs. */
let read = 0;
for (const f of packFiles) {
  const w = readWindow(path.join(packDir, f));
  const pack = w.LUCID_PACK;
  if (!Array.isArray(pack)) { fails.push(`${PACK_DIR}/${f} exports no LUCID_PACK array`); continue; }
  read += 1;
  const d = mismatch(pack.length);
  if (d !== 0) fails.push(`${PACK_DIR}/${f} carries ${pack.length} entries against a spine of ${spine.length} (${d > 0 ? '+' : ''}${d}) - every entry after the shift is a different string's translation`);
}

console.log(`read ${read} pack(s) of ${packFiles.length} found in ${PACK_DIR}, against a spine of ${spine.length} entries in ${SPINE}`);
console.log(`control: correct-length pack passed, +1 refused ${mismatch(planted.oneMore.length) === 0 ? 'NO' : 'yes'}, -1 refused ${mismatch(planted.oneFewer.length) === 0 ? 'NO' : 'yes'}`);
if (fails.length) { for (const f of fails) console.log('FAIL ' + f); process.exit(1); }
console.log(`PASS: all ${read} pack(s) carry exactly ${spine.length} entries, and the length test was proven on three planted packs`);
