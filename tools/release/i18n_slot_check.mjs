#!/usr/bin/env node
/* A declared key with no slot is harmless until the one file that resolves positionally asks for it.
 *
 * The product resolves strings two ways and they are not the same:
 *   - app.js:  t(k) reads the object pack keyed by the English source string, so a slot is irrelevant there.
 *              A key that is absent from the pack falls back to the English source and the interface works.
 *   - lucid-union.js:  t(ar, en) finds the English string's index in window.LUCID_SRC and reads
 *              window.LUCID_PACK[i] - positional. A key with no slot falls back to the literal English,
 *              however complete the object pack is, and it looks like a working string.
 *
 * On 2026-12-13, 78 of the 329 declared keys had no slot, including "Follow the phone" and "Could not check
 * for updates." - both used from app.js, where that is fine. The danger is the day one of them, or a new
 * string, is used from the union pack: it renders English silently. So this lists the slotless keys and fails
 * only on the ones the union pack actually asks for.
 *
 *   node tools/release/i18n_slot_check.mjs
 *   node tools/release/i18n_slot_check.mjs --plant "Follow the phone"   # prove the check can go red
 */
import fs from 'node:fs';
import path from 'node:path';

const WEB = 'lucid-web';
const argv = process.argv.slice(2);
const plantIdx = argv.indexOf('--plant');
const planted = plantIdx >= 0 ? argv[plantIdx + 1] : null;

const declared = JSON.parse(fs.readFileSync(path.join(WEB, 'i18n-src.json'), 'utf8')).keys;
const i18n = fs.readFileSync(path.join(WEB, 'i18n.js'), 'utf8');
const m = i18n.match(/window\.LUCID_SRC\s*=\s*(\[[\s\S]*?\]);/);
if (!m) { console.error('slot check: cannot find window.LUCID_SRC in i18n.js, so nothing here would mean anything'); process.exit(2); }
const SRC = JSON.parse(m[1]);
const srcSet = new Set(SRC);
const union = fs.readFileSync(path.join(WEB, 'lucid-union.js'), 'utf8');

/* Asked for by the union pack: the string appears as a literal in that file. That file passes the English
   string to t(ar, en), so a literal is how it asks. */
const askedByUnion = (k) => union.includes(JSON.stringify(k)) || union.includes("'" + k.replace(/'/g, "\\'") + "'");

const slotless = declared.filter((k) => !srcSet.has(k));
const dangerous = slotless.filter((k) => askedByUnion(k) || k === planted);

console.log(`slot check: ${declared.length} declared key(s), ${SRC.length} slot(s), ${slotless.length} declared without a slot`);
if (planted) console.log(`  planted: ${JSON.stringify(planted)} treated as asked for by lucid-union.js`);
if (!dangerous.length) {
  console.log('ok: no slotless key is asked for by the positional path, so none of them can fall back to English there');
  process.exit(0);
}
for (const k of dangerous) console.error(`  FAIL ${JSON.stringify(k)} is declared and has no slot in LUCID_SRC, and lucid-union.js asks for it by name - it will render the English literal in every language`);
console.error(`slot check: FAIL - ${dangerous.length} slotless key(s) reached by the positional path`);
process.exit(1);
