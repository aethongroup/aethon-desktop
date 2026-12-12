#!/usr/bin/env node
/* Hold one product to the native queue: every cell a person still has to settle must still be the value
 * that was queued, and the count may only shrink.
 *
 * Why this exists next to the served gate: that gate measures a product against the strings its app asks
 * for, and CORTEX keeps its app in a minified bundle with no machine-readable asked list, so the gate
 * cannot read it yet. This check does not need the asked list. It reads the packs the product actually
 * serves, compares each queued cell with the value recorded when it was queued, and fails when a queued
 * cell is still exactly as wrong as it was - or when the queue for this product has grown.
 *
 * Three outcomes per cell, and each is printed:
 *   pending  the pack still carries the value that was queued; a person has not settled it
 *   settled  the value changed; the cell comes out of the queue (run with --prune to rewrite the record)
 *   gone     the key is no longer in the pack; the string was removed or renamed, so the entry is stale
 *
 * Run: node tools/release/i18n_queue_check.mjs --product cortex --url https://cortex-datum.pages.dev
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);
const PRODUCT = String(opt('--product', '')).toLowerCase();
const URL_BASE = opt('--url', '');
const PRUNE = has('--prune');
const QUEUE_PATH = 'tools/release/i18n_native_review_queue.json';

if (!PRODUCT) { console.error('usage: --product <name> [--url <site>] [--prune]'); process.exit(2); }

const queue = JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8'));
const mine = (queue.queue || []).filter((e) => e.status === 'awaiting-native-check'
  && String(e.product || '').toLowerCase() === PRODUCT);
/* Per-product ceiling, because one product's queue is not another's. The keys in the record are upper
   case product names; a run names its product in lower case, so the lookup normalises rather than
   silently falling back to the shared total. */
const ceilingKey = Object.keys(queue.ceilings || {}).find((k) => k.toLowerCase() === PRODUCT);
const ceiling = Number(ceilingKey != null ? queue.ceilings[ceilingKey] : (queue.baseline || 0));

/* A pack is either JSON (CORTEX, PRISM) or a script that assigns an object (LUCID's window.LUCIDTR["xx"]),
   and a check that only understood one shape reported 65 LUCID cells as unreadable and then passed,
   which is the green-that-cannot-go-red this whole night is about. Both shapes are read here. */
function parseScript(src) {
  const anchor = /window\.[A-Za-z_$][\w$]*\s*\[\s*["'][^"']+["']\s*\]\s*=/.exec(src);
  const start = anchor ? src.indexOf('{', anchor.index + anchor[0].length) : -1;
  if (start < 0) return null;
  let end = -1, depth = 0, inStr = false, esc = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) return null;
  const map = {};
  const re = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(src.slice(start + 1, end)))) map[JSON.parse('"' + m[1] + '"')] = JSON.parse('"' + m[2] + '"');
  return map;
}
const DEFAULT_DIR = { lucid: 'lucid-web/i18n', cortex: 'cortex/desk-src/app/i18n', prism: 'prism/desk-src/app/i18n' };
const packs = new Map();
async function packFor(locale) {
  const code = String(locale);
  if (packs.has(code)) return packs.get(code);
  let pack = null;
  try {
    if (URL_BASE) {
      for (const ext of ['json', 'js']) {
        const r = await fetch(`${URL_BASE.replace(/\/$/, '')}/i18n/${code}.${ext}`, { cache: 'no-store' });
        if (!r.ok) continue;
        const text = await r.text();
        pack = ext === 'json' ? JSON.parse(text) : parseScript(text);
        if (pack) break;
      }
    } else {
      const dir = opt('--dir', DEFAULT_DIR[PRODUCT] || '');
      for (const ext of ['json', 'js']) {
        const f = `${dir}/${code}.${ext}`;
        if (!fs.existsSync(f)) continue;
        const text = fs.readFileSync(f, 'utf8');
        pack = ext === 'json' ? JSON.parse(text) : parseScript(text);
        if (pack) break;
      }
    }
  } catch (e) { pack = null; }
  packs.set(code, pack);
  return pack;
}

const rows = [];
for (const e of mine) {
  const pack = await packFor(e.locale);
  if (!pack) { rows.push({ e, state: 'unreadable' }); continue; }
  if (!(e.key in pack)) { rows.push({ e, state: 'gone' }); continue; }
  rows.push({ e, state: String(pack[e.key]) === String(e.carries) ? 'pending' : 'settled', now: String(pack[e.key]) });
}

const by = (s) => rows.filter((r) => r.state === s);
console.log(`native queue: ${PRODUCT} - ${mine.length} cell(s) queued, ceiling ${ceiling}`);
for (const r of rows) {
  const v = JSON.stringify(r.e.carries).slice(0, 40);
  console.log(`  ${r.state.padEnd(10)} ${String(r.e.locale).padEnd(6)} ${JSON.stringify(r.e.key).slice(0, 34).padEnd(36)} ${v}`
    + (r.state === 'settled' ? '  -> now ' + JSON.stringify(r.now).slice(0, 40) : ''));
}
const pending = by('pending').length;
console.log(`  pending ${pending}   settled ${by('settled').length}   gone ${by('gone').length}   unreadable ${by('unreadable').length}`);

if (PRUNE && (by('settled').length || by('gone').length)) {
  const drop = new Set([...by('settled'), ...by('gone')].map((r) => r.e.locale + '|' + r.e.key + '|' + r.e.carries));
  queue.queue = queue.queue.filter((x) => !drop.has(x.locale + '|' + x.key + '|' + x.carries));
  if (!queue.ceilings) queue.ceilings = {};
  queue.ceilings[ceilingKey || PRODUCT.toUpperCase()] = (queue.queue || []).filter((x) => x.status === 'awaiting-native-check'
    && String(x.product || '').toLowerCase() === PRODUCT).length;
  fs.writeFileSync(QUEUE_PATH, JSON.stringify(queue, null, 2) + '\n');
  console.log(`  pruned ${drop.size} settled/gone entr(ies); ceiling for ${PRODUCT} is now ${queue.ceilings[ceilingKey || PRODUCT.toUpperCase()]}`);
}

/* A cell this run could not read is not settled and not pending: it is unverified, and passing on it is
   how a queue looks healthy while nothing checks it. Gone cells are stale records and fail until pruned,
   so the record cannot quietly describe a string that no longer exists. */
const unreadable = by('unreadable').length;
const gone = by('gone').length;
if (unreadable || gone) {
  console.error(`FAIL [native queue ${PRODUCT}]: ${unreadable} cell(s) could not be read from the packs and ${gone} are no longer present - unverified is not settled, and a stale entry is not a fixed one (run with --prune for the gone ones)`);
  process.exit(1);
}
if (pending > ceiling) {
  console.error(`FAIL [native queue ${PRODUCT}]: ${pending} cell(s) still carry the value that was queued, above the ceiling of ${ceiling} - the queue may only shrink, so a new cell has to be settled or the ceiling raised on purpose`);
  process.exit(1);
}
console.log(`VERDICT PASS [native queue ${PRODUCT}]: ${pending} cell(s) waiting, ceiling ${ceiling}`);
