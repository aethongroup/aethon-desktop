/* Count the pins a downloads feed advertises, by reading the field rather than the text.

   The wait it serves asked whether the feed body contained the string "advertised". That is satisfied by
   a nested key, by "advertised": {} or {"pin": false}, and - measured 2026-12-14 - by nothing at all,
   because the live feed carries no such key while it is unpinned, so the loop exited on its first round
   every time and the wait it describes never happened. A count is the answer the caller means: zero pins
   is the state it is waiting for, and any other number is not.

   Usage: node feed-pin-count.mjs <feed.json>   prints the count, exits 0
          node feed-pin-count.mjs --self-test   prints PASS/FAIL per case, exits 0 or 1 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

export function countPins(doc) {
  let n = 0;
  const walk = (o) => {
    if (Array.isArray(o)) { for (const v of o) walk(v); return; }
    if (!o || typeof o !== 'object') return;
    const a = o.advertised;
    if (a && typeof a === 'object' && a.pin === true) n += 1;
    for (const v of Object.values(o)) walk(v);
  };
  walk(doc);
  return n;
}

function selfTest() {
  const cases = [
    ['a feed with no advertised key at all', { generated: 'x', products: {} }, 0],
    ['a product row advertising a pin', { products: { eon: { platforms: { android: { advertised: { pin: true, run_id: '1' } } } } } }, 1],
    ['a pin that was advertised and cleared', { advertised: { pin: false } }, 0],
    ['an advertised object with nothing in it', { advertised: {} }, 0],
    ['a body carrying the word in a string, not a field', { notes: 'advertised for its own update proof' }, 0],
    ['two pins in two products', { a: { advertised: { pin: true } }, b: [{ advertised: { pin: true } }] }, 2],
  ];
  let bad = 0;
  for (const [name, doc, want] of cases) {
    const got = countPins(doc);
    if (got === want) console.log(`PASS self-test: ${name} -> ${got}`);
    else { console.log(`FAIL self-test: ${name} -> ${got}, wanted ${want}`); bad += 1; }
  }
  console.log(bad === 0 ? `SELFTEST PASS (${cases.length} cases)` : `SELFTEST FAIL (${bad} of ${cases.length})`);
  return bad === 0 ? 0 : 1;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());
const file = process.argv[2];
if (!file) {
  console.error('COULD-NOT-RUN: feed-pin-count needs a feed document to read, and none was named');
  process.exit(3);
}
let doc;
try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
  console.error(`COULD-NOT-RUN: ${file} could not be read as JSON (${e.message}), so how many pins it advertises is unknown`);
  process.exit(3);
}
console.log(countPins(doc));
