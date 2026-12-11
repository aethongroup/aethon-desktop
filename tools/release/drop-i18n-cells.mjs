#!/usr/bin/env node
/* Remove named keys from i18n packs, with the guard that a one-line pack needs.
 *
 * Why this exists: on 2026-12-11 a fill wrote 71 translations that had lost the {n} from
 * "Calls left today: {n}", and the removal that took them back out was a throwaway script that worked
 * per line. These packs are one line each - the Arabic pack is 42KB of a single line carrying the key -
 * so that removal deleted ar.js outright. The gate caught it; nothing else would have.
 *
 * So a per-line removal is only safe when the file has more lines than the cells being removed from it,
 * and that is the first thing this refuses. The second is a cell that is not there: a key named in the
 * list that no pack carries is a mistake in the list, and a tool that silently drops nothing reads as
 * "done" to whoever ran it.
 *
 *   node tools/release/drop-i18n-cells.mjs --dir web/public/i18n --keys-file /tmp/keys.json [--dry-run]
 *
 * The keys file is a JSON array of exact keys. Prints one line per file that changed, and a total.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const DIR = opt('dir', null);
const KEYS_FILE = opt('keys-file', null);
const DRY = args.includes('--dry-run');

if (!DIR || !KEYS_FILE) {
  console.error('usage: drop-i18n-cells.mjs --dir <i18n dir> --keys-file <json array> [--dry-run]');
  process.exit(2);
}
let keys;
try {
  keys = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'));
} catch (e) {
  console.error('FAIL: the keys file is not JSON: ' + e.message);
  process.exit(2);
}
if (!Array.isArray(keys) || !keys.length) {
  console.error('FAIL: the keys file is not a non-empty JSON array, so nothing was dropped');
  process.exit(2);
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.js') && f !== 'index.js' && f !== 'provenance.js');
const perKey = new Map(keys.map((k) => [k, 0]));
let changed = 0, dropped = 0, refused = 0;

for (const f of files) {
  const file = path.join(DIR, f);
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  const keep = [];
  let here = 0;
  const hit = new Set();
  for (const line of lines) {
    const key = keys.find((k) => line.includes(JSON.stringify(k) + ':'));
    if (key === undefined) { keep.push(line); continue; }
    hit.add(key);
    here++;
  }
  if (!here) continue;
  /* The guard. A removal that takes as many lines as the file has lines is a removal that empties the
     file, which is what happened to ar.js - one line, one key, nothing left. */
  /* Count the lines that carry anything: every pack ends with a newline, so a one-line pack splits into
     two elements and comparing against that let ar.js through - one cell, two "lines", nothing left. */
  const carrying = lines.filter((l) => l.trim()).length;
  if (here >= carrying) {
    console.error(`REFUSING ${f}: ${here} cell(s) to drop from a ${carrying}-line file - a per-line removal would empty it. This pack needs a key-level edit, not a line-level one.`);
    refused++;
    continue;
  }
  for (const k of hit) perKey.set(k, perKey.get(k) + 1);
  const out = keep.join('\n');
  if (!DRY) fs.writeFileSync(file, out);
  dropped += here;
  changed++;
  console.log(`${DRY ? 'would drop' : 'dropped'} ${String(here).padStart(3)} cell(s) from ${f}`);
}

for (const [k, n] of perKey) {
  if (!n) {
    console.error(`REFUSING ${JSON.stringify(k)}: no pack in ${DIR} carries it, so the list named a key nothing has. Check the key before running this again.`);
    refused++;
  }
}
console.log(`${DRY ? 'would drop' : 'dropped'} ${dropped} cell(s) across ${changed} file(s)${refused ? `, ${refused} refusal(s)` : ''}`);
process.exit(refused ? 1 : 0);
