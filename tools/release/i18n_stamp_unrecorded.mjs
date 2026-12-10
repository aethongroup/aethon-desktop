#!/usr/bin/env node
/* Stamp the values that were written before the fill recorded where a value came from.
 *
 * A value with no record and no stated origin is the one state that cannot be sized: the served gate
 * reported 5,537 of them on PRISM, and every fill that did not write provenance made the number grow.
 * This writes one record per such value saying exactly what is true - that no origin was recorded when it
 * was written - rather than guessing "machine", which would be a claim about a value nobody watched.
 *
 * It never touches a value that already has a record: an existing record is evidence, and a stamp that
 * overwrote one would destroy the only account of where a value came from.
 *
 * Usage: node tools/release/i18n_stamp_unrecorded.mjs --packs <dir> --provenance <sidecar.json> [--origin <origin.json>] [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const packsDir = opt('--packs');
const provFile = opt('--provenance');
const originFile = opt('--origin');
const dry = argv.includes('--dry-run');
if (!packsDir || !provFile) { console.error('stamp: --packs <dir> and --provenance <sidecar> are required'); process.exit(2); }
if (!fs.existsSync(provFile)) { console.error('stamp: no sidecar at ' + provFile); process.exit(2); }
const prov = JSON.parse(fs.readFileSync(provFile, 'utf8'));
/* Same rule as the sidecar above: named means read, and a named file that is not there stops the run
   instead of becoming a null that every later count silently subtracts nothing from. */
let origin = null;
if (originFile) {
  if (!fs.existsSync(originFile)) { console.error('stamp: --origin was given but there is no file at ' + originFile + ', so nothing was read from it'); process.exit(2); }
  origin = JSON.parse(fs.readFileSync(originFile, 'utf8'));
}
const today = new Date().toISOString().slice(0, 10);
let stamped = 0, kept = 0;
const perLocale = {};
for (const f of fs.readdirSync(packsDir)) {
  if (!f.endsWith('.json') || ['index.json', 'notice.json', 'origin.json'].includes(f)) continue;
  const code = f.replace('.json', '');
  const pack = JSON.parse(fs.readFileSync(path.join(packsDir, f), 'utf8'));
  const rec = prov[code] || (prov[code] = {});
  const covered = Number((origin && origin.counts && origin.counts[code]) || 0);
  /* The origin file speaks for `covered` values in this locale; those already have a stated origin, so a
     per-value record for them would only repeat it. What it does not cover is what this stamps. */
  const need = [];
  for (const [k, v] of Object.entries(pack)) {
    if (typeof v !== 'string' || !v.trim() || v.trim() === k.trim()) continue;
    if (rec[k]) { kept++; continue; }
    need.push(k);
  }
  const over = Math.max(0, need.length - covered);
  for (const k of need.slice(covered)) {
    rec[k] = { source: 'unrecorded', stamped_at: today, note: 'no origin was recorded when this value was written; stamped after the fact, so this says what is unknown about it rather than guessing a route' };
    stamped++;
  }
  if (over) perLocale[code] = over;
}
if (!dry) fs.writeFileSync(provFile, JSON.stringify(prov, null, 1));
console.log(`stamped ${stamped} value(s) as unrecorded in ${Object.keys(perLocale).length} locale(s)${dry ? ' (dry run, nothing written)' : ''}; ${kept} already had a record and were left alone`);
const top = Object.entries(perLocale).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c, n]) => c + ' ' + n).join(', ');
if (top) console.log('worst: ' + top);
