#!/usr/bin/env node
/* Two ways a translation record drifts from the app, counted apart because the fix is in a different lane
 * for each.
 *
 *   declaration drift  a hand-maintained key list describes strings the app no longer asks for. The list
 *                      is what people quote completeness from, so it flatters every number computed on it.
 *                      The fix is in the declaration.
 *   pack drift         an English pack carries strings the asked list does not ask for. The pack has grown
 *                      beyond the app. The fix is in the pack.
 *
 * Neither number is the other's check: on 2026-12-12 CORTEX had 105 keys of declaration drift against
 * 229 of pack drift, measured on different files, and quoting one as "the" drift figure would have been
 * wrong whichever one was quoted.
 *
 * The asked side is the list the app serves (/i18n-src.json), not a file about the app.
 *
 * Run: node tools/release/i18n_record_drift.mjs --product cortex \
 *        --asked https://cortex-datum.pages.dev/i18n-src.json \
 *        --declaration cortex/site-src/i18n-src.json \
 *        --pack cortex/desk-src/app/i18n/en.json
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const PRODUCT = String(opt('--product', 'cortex')).toLowerCase();
const ASKED = opt('--asked', '');
const DECL = opt('--declaration', '');
const PACK = opt('--pack', '');

const load = async (src) => {
  const text = /^https?:/.test(src) ? await (await fetch(src, { cache: 'no-store' })).text() : fs.readFileSync(src, 'utf8');
  const parsed = JSON.parse(text);
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray(parsed.keys)) return parsed.keys;
  return Object.keys(parsed);
};

if (!ASKED) { console.error('usage: --asked <url|path> [--declaration <path>] [--pack <path>]'); process.exit(2); }
const asked = new Set(await load(ASKED));

const out = { product: PRODUCT.toUpperCase(), measured_at: new Date().toISOString().slice(0, 10), asked: { source: ASKED, keys: asked.size } };

if (DECL) {
  const decl = await load(DECL);
  const unasked = decl.filter((k) => !asked.has(k));
  out.declaration = { source: DECL, keys: decl.length, describes_strings_the_app_does_not_ask: unasked.length, keys_list: unasked };
}
if (PACK) {
  const pack = await load(PACK);
  const unasked = pack.filter((k) => !asked.has(k));
  out.pack = { source: PACK, keys: pack.length, carries_strings_nothing_asks: unasked.length, keys_list: unasked };
}

console.log(`record drift: ${out.product}`);
console.log(`  asked side: ${ASKED} (${asked.size} strings, served by the app)`);
if (out.declaration) console.log(`  declaration drift: ${out.declaration.source} has ${out.declaration.keys} keys, of which ${out.declaration.describes_strings_the_app_does_not_ask} describe strings the app does not ask for - a declaration problem, fixed in that file`);
if (out.pack) console.log(`  pack drift: ${out.pack.source} has ${out.pack.keys} keys, of which ${out.pack.carries_strings_nothing_asks} are strings nothing asks for - a pack problem, fixed in that file`);

const recPath = `tools/release/${PRODUCT}-i18n-record-drift.json`;
fs.writeFileSync(recPath, JSON.stringify(out, null, 1) + '\n');
console.log(`  recorded in ${recPath}`);
