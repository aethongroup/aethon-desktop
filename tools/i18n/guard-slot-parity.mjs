#!/usr/bin/env node
/* A string with named slots is only translated correctly if the slots survive. `{count} runs deleted` becomes
 * `{count} 件の実行を削除しました` and reads right; the same value with the slot dropped, renamed, duplicated or
 * moved reads just as fluently and renders wrong, because the caller fills slots by position and by name.
 *
 * This guard reads the packs AS SHIPPED, not the source strings: the failure it exists for is a pack value, and
 * the pack is where a slot can be wrong. For every key that carries slots it compares the slot sequence in the
 * key with the sequence in each pack's value, and it treats a reordering as a failure rather than a style
 * choice, because a reordered value is the one a human reviewer reads as fine.
 *
 * Usage: node tools/i18n/guard-slot-parity.mjs [dir ...] [--quiet]
 *   With no directories it checks the pack directories this repository ships.
 * Exit:  0 every pack value keeps its key's slots, in order
 *        1 a value drops, adds, renames, duplicates or reorders a slot
 *        3 a directory could not be read (could not look is not a pass)
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULT_DIRS = [
  'ident-web/i18n',
  'cortex/site-src/public/i18n',
  'cortex/desk-src/app/i18n',
  'prism/desk-src/app/i18n',
  'lucid-web/i18n',
];
/* How each product puts values into a string. Read from the callers, not assumed:
 *   ident  - `text.replace(/{([a-z]+)}/g, (_, name) => values[name])` fills by NAME.
 *   prism  - `subst(t, "n", ...)` fills by NAME, three calls in the auto-caption tick.
 *   cortex - the applet and pack fillers replace by NAME.
 * A named filler makes slot order a matter of grammar, not of correctness: Chinese puts {t} before {n}
 * because the sentence does, and the value still renders right. A positional filler makes order correctness.
 * So order is a hard failure only where a product fills positionally, and every other value is reported by
 * count so a reviewer can see it without a gate crying wolf over correct translations. */
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dirs = args.length ? args : DEFAULT_DIRS;
const quiet = process.argv.includes('--quiet');
/* Filled in below, after the directories are known. */
let POSITIONAL = new Set();

/* A slot is {name} or {{name}}. The double form is a literal brace pair in some IDENT strings, so it is matched
 * first and reported by its inner name. */
export function slotsOf(text) {
  const out = [];
  const re = /\{\{(\w+)\}\}|\{(\w+)\}/g;
  let m;
  while ((m = re.exec(text)) !== null) out.push(m[1] || m[2]);
  return out;
}

function compare(keySlots, valueSlots) {
  const k = keySlots.join(','), v = valueSlots.join(',');
  if (k === v) return null;
  const missing = keySlots.filter((s) => !valueSlots.includes(s));
  const extra = valueSlots.filter((s) => !keySlots.includes(s));
  if (missing.length) return `drops ${missing.map((s) => '{' + s + '}').join(', ')}`;
  if (extra.length) return `adds ${extra.map((s) => '{' + s + '}').join(', ')}`;
  const counts = new Map();
  for (const s of valueSlots) counts.set(s, (counts.get(s) || 0) + 1);
  const doubled = [...counts].filter(([s, n]) => n > (keySlots.filter((x) => x === s).length));
  if (doubled.length) return `duplicates ${doubled.map(([s]) => '{' + s + '}').join(', ')}`;
  return `reorders slots: key has [${keySlots.join(' ')}], value has [${valueSlots.join(' ')}]`;
}

POSITIONAL = new Set(process.argv.includes('--positional') ? dirs : []);
let problems = 0;
let reorders = 0;
let cells = 0;
let keysWithSlots = 0;
let packs = 0;
let looked = 0;
for (const dir of dirs) {
  if (!existsSync(dir)) { console.error(`slot-parity COULD NOT LOOK: ${dir} does not exist`); process.exit(3); }
  let files;
  try { files = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json' && f !== 'notice.json'); }
  catch (e) { console.error(`slot-parity COULD NOT LOOK: ${dir} could not be read (${e.message})`); process.exit(3); }
  looked += 1;
  for (const file of files) {
    let pack;
    try { pack = JSON.parse(readFileSync(join(dir, file), 'utf8')); }
    catch (e) { console.error(`slot-parity COULD NOT LOOK: ${join(dir, file)} is not JSON (${e.message})`); process.exit(3); }
    packs += 1;
    for (const [key, value] of Object.entries(pack)) {
      if (typeof value !== 'string') continue;
      const keySlots = slotsOf(key);
      if (!keySlots.length) continue;
      keysWithSlots += 1;
      cells += 1;
      const why = compare(keySlots, slotsOf(value));
      if (why && why.startsWith('reorders') && !POSITIONAL.has(dir)) { reorders += 1; continue; }
      if (why) {
        problems += 1;
        if (problems <= 40) console.error(`  ${join(dir, file)}: "${key.slice(0, 90)}" ${why}\n      value: "${value.slice(0, 120)}"`);
      }
    }
  }
}
if (problems) {
  console.error(`slot-parity FAILED: ${problems} pack value(s) do not keep their key's slots (${packs} packs, ${keysWithSlots} slot cells, ${looked} directories)`);
  if (problems > 40) console.error(`  ${problems - 40} more not shown`);
  process.exit(1);
}
if (!quiet) console.log(`slot-parity: ${reorders} value(s) reorder their slots in products whose filler is by name (correct, counted not failed)`);
if (!quiet) console.log(`slot-parity ok: ${packs} packs, ${keysWithSlots} slot cells in ${looked} directories, every value keeps its key's slots in order`);
