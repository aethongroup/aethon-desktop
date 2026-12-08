#!/usr/bin/env node
/* Every Arabic phrase inside the three game pages must be in lucid-union.js's LOC table.
 *
 * Those pages are built as one srcdoc string, so their labels cannot go through t() one at a time;
 * loc() rewrites the built page instead. A phrase that is missing from the table stays Arabic in
 * every language, which is the defect this gate exists to stop: it reads the phrases actually present
 * in the pages, not the table, so adding a game page with new Arabic text fails here.
 *
 *   node tools/release/lucid-union-literal-gate.mjs          # check
 *   node tools/release/lucid-union-literal-gate.mjs --fault  # plant a phrase and prove it fails
 */
import fs from 'node:fs';

const FILE = 'lucid-web/lucid-union.js';
const ARABIC = /[\u0600-\u06FF]/;

const read = () => fs.readFileSync(FILE, 'utf8');

function tables(src) {
  /* Read the table as code, not as text: it is a plain array literal, and a regex over the rows
     silently mis-parsed an apostrophe and a trailing quote the first time this was written. */
  const m = src.match(/var LOC = \[([\s\S]*?)\n {2}\];/);
  if (!m) return new Map();
  const rows = JSON.parse('[' + m[1].trim().replace(/,$/, '') + ']');
  return new Map(rows);
}

function pagePhrases(src) {
  /* The pages are single long strings, so a phrase is never a literal of its own. The honest check is
     the one the app performs: apply the LOC table to each literal and see whether Arabic survives. */
  const found = [];
  const start = src.indexOf('var GAMES = [');
  if (start < 0) return found;
  const end = src.indexOf('\n  ];', start);
  const block = src.slice(start, end < 0 ? src.length : end);
  for (const m of block.matchAll(/'((?:[^'\\]|\\.)*)'/g)) {
    const v = m[1].replace(/\\(.)/g, '$1');
    if (!ARABIC.test(v)) continue;
    /* An `ar:` property is a title or shape name that the panel picks with an isAr() ternary, not a
       string inside a page, so it is not loc()'s to rewrite. */
    if (/\bar:\s*$/.test(block.slice(0, m.index))) continue;
    found.push(v);
  }
  return found;
}

const fault = process.argv.includes('--fault');
if (fault) {
  const keep = read();
  const at = keep.indexOf("'<div class=\"big\" id=\"ms\">—</div>");
  if (at < 0) { console.log('could not find an insertion point for the fault'); process.exit(1); }
  fs.writeFileSync(FILE, keep.slice(0, at) + "'عبارة جديدة غير مترجمة' + " + keep.slice(at));
  let red = false;
  try {
    const { spawnSync } = await import('node:child_process');
    const r = spawnSync(process.execPath, [process.argv[1]], { encoding: 'utf8' });
    red = r.status === 1 && /RED/.test(r.stdout || '');
    console.log((r.stdout || '').trim().split('\n').slice(0, 3).join('\n'));
  } finally {
    fs.writeFileSync(FILE, keep);
  }
  console.log(red ? 'fault detected: the gate can fail' : 'NO FAULT DETECTED: do not trust its pass');
  process.exit(red ? 0 : 1);
}

const src = read();
const loc = tables(src);
const literals = pagePhrases(src);
const apply = (h) => { let out = h; for (const [k, v] of loc) out = out.split(k).join(v); return out; };
const missing = literals.map(apply).filter(v => ARABIC.test(v));
const leftovers = new Set();
for (const v of missing) for (const r of v.match(/[\u0600-\u06FF][\u0600-\u06FF\s\u060C\u061F\u064B-\u0652!\u2026]*/g) || []) leftovers.add(r.trim());
const stale = [...loc.keys()].filter(k => !literals.some(l => l.includes(k)));

console.log('game pages carry ' + literals.length + ' Arabic literal(s); LOC has ' + loc.size + ' phrase(s)');
for (const k of leftovers) console.log('  not translated: ' + k.slice(0, 70));
if (stale.length) console.log('  in LOC but not in any page (drop it): ' + stale.join(' | '));
if (missing.length) {
  console.log('RED: ' + leftovers.size + ' Arabic phrase(s) survive loc() inside the game pages');
  process.exit(1);
}
console.log('ok: no Arabic survives loc() in the game pages, so every phrase there is rewritten for non-Arabic languages');
