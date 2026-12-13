#!/usr/bin/env node
/* Every string the interface asks for must have a slot and a pack entry.

   Why this exists, and the night's lesson in its purest form: filling the object packs would have turned
   the gate green while nothing on screen changed, because t() resolves through a positional tree that never
   carried the key. A gate that measures the file instead of the surface. On 2026-12-10 the union bundle added
   22 strings and nothing failed. They were not in
   i18n-src.json's packs and not in window.LUCID_SRC either, so no language could ever have translated
   them: the release gate found the packs short a night later, and the positional tree had no slot for
   them at all. Two lists can drift from each other and from the packs in three directions, and this
   checks all three on every commit that touches either:

     1. a declared key (i18n-src.json) that a pack does not carry        -> that language shows English
     2. a slot (window.LUCID_SRC) that the declared list does not carry   -> no pack can ever hold it
     3. a slot that no pack carries                                       -> the interface asks, nothing answers

   It is deliberately this narrow: the wider pack gate is red on packs that predate it for reasons that
   belong to other lanes, and a check that ships red is a check nobody reads. This one is green the day
   the packs carry every key, and it goes red on the 23rd key in the same commit that adds it.

     node tools/release/i18n-key-parity.mjs
     node tools/release/i18n-key-parity.mjs --web lucid-web
     node tools/release/i18n-key-parity.mjs --fault     # plant a missing key and prove the check fails
*/
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const WEB = opt('web', 'lucid-web');
const dir = path.join(WEB, 'i18n');

function loadPack(code) {
  const t = fs.readFileSync(path.join(dir, code + '.js'), 'utf8');
  const m = t.indexOf('window.LUCIDTR[');
  if (m < 0) return null;
  let i = t.indexOf('=', m); i = t.indexOf('{', i);
  let d = 0, j = i;
  while (j < t.length) { if (t[j] === '{') d++; else if (t[j] === '}') { d--; if (!d) break; } j++; }
  try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; }
}
const declared = JSON.parse(fs.readFileSync(path.join(WEB, 'i18n-src.json'), 'utf8')).keys;
const ij = fs.readFileSync(path.join(WEB, 'i18n.js'), 'utf8');
const m = ij.match(/window\.LUCID_SRC\s*=\s*(\[[\s\S]*?\]);/);
const SRC = m ? JSON.parse(m[1]) : [];
const codes = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3))
  .filter((c) => c !== 'en' && fs.readFileSync(path.join(dir, c + '.js'), 'utf8').includes('window.LUCIDTR[')).sort();

const fails = [];
const declaredSet = new Set(declared), srcSet = new Set(SRC);
for (const k of SRC) if (!declaredSet.has(k)) fails.push('slot with no declared key: ' + JSON.stringify(k).slice(0, 90) + ' - no pack can ever hold it, because packs are generated from i18n-src.json');
if (argv.includes('--fault')) declared.push('A key nothing carries, planted to prove the check goes red');

/* The shortfall is counted per key and compared with the declared debt, not with zero.
   Zero was the wrong target: it made the gate red for a gap the whole fleet already knows about,
   and a gate that stays red for a known reason stops being read - so it cannot report the accidental
   gap it exists to catch. The debt record is the count, so an accident still fails and a fix moves
   the number in the same commit that moves the packs. */
const DEBT_PATH = path.join('tools', 'release', 'i18n-key-parity-debt.json');
let debt = { entries: {} };
try { debt = JSON.parse(fs.readFileSync(DEBT_PATH, 'utf8')); }
catch (e) { fails.push('debt record unreadable at ' + DEBT_PATH + ': ' + e.message); }
const recorded = debt.entries || {};

const measured = {};
let checked = 0;
for (const code of codes) {
  const pack = loadPack(code);
  if (!pack) { fails.push(code + ': pack does not parse'); continue; }
  checked++;
  const missing = declared.filter((k) => !(k in pack));
  for (const k of missing) measured[k] = (measured[k] || 0) + 1;
}

const grown = [], shrunk = [], added = [];
for (const [k, n] of Object.entries(measured)) {
  const was = recorded[k] ? recorded[k].packs : 0;
  if (n > was) (was === 0 ? added : grown).push({ k, n, was });
}
for (const [k, v] of Object.entries(recorded)) {
  const now = measured[k] || 0;
  if (now < v.packs) shrunk.push({ k, n: now, was: v.packs });
}
for (const a of added) fails.push('key short in ' + a.n + ' pack(s) and absent from the debt record: ' + JSON.stringify(a.k).slice(0, 90) + ' - either the key is new and its packs must land with it, or a pack lost it');
for (const g of grown) fails.push('key short in ' + g.n + ' pack(s), the record says ' + g.was + ': ' + JSON.stringify(g.k).slice(0, 90) + ' - a pack lost a key it had');

const cls = (k) => (recorded[k] ? recorded[k].class : 'unrecorded');
const sumBy = (pred) => Object.entries(measured).filter(([k]) => pred(k)).reduce((n, [, v]) => n + v, 0);
const decisionCells = sumBy((k) => cls(k) === 'decision');
const driftCells = sumBy((k) => cls(k) === 'keyset_drift');

/* A green has to name its coverage, or "0 problems" and "0 packs checked" read the same. */
console.log('asked ' + declared.length + ' declared key(s) and ' + SRC.length + ' slot(s) of ' + checked + ' pack(s) in ' + dir);
if (!checked) { console.log('FAIL: no pack was checked, so a green here would mean nothing'); process.exit(2); }
console.log('known debt, counted: ' + decisionCells + ' cell(s) on ' + new Set(Object.keys(measured).filter((k) => cls(k) === 'decision')).size + ' untranslated string(s) that need a person, and ' + driftCells + ' cell(s) of keyset drift on ' + new Set(Object.keys(measured).filter((k) => cls(k) === 'keyset_drift')).size + ' string(s) that older packs never received (mechanical top-up)');
if (shrunk.length) {
  for (const s of shrunk.slice(0, 10)) console.log('STALE ' + JSON.stringify(s.k).slice(0, 80) + ': the record says ' + s.was + ' pack(s) short, measured ' + s.n);
  if (shrunk.length > 10) console.log('... and ' + (shrunk.length - 10) + ' more');
  fails.push('the debt record is stale in ' + shrunk.length + ' key(s): the shortfall got smaller, so rebuild tools/release/i18n-key-parity-debt.json in this same commit. A stale count that is too high would hide the next regression.');
}
if (fails.length) {
  for (const f of fails.slice(0, 40)) console.log('FAIL ' + f);
  if (fails.length > 40) console.log('... and ' + (fails.length - 40) + ' more');
  console.log('FAIL: ' + fails.length + ' problem(s) beyond the declared debt');
  process.exit(1);
}
console.log('ok: every declared key and every slot is accounted for across all ' + checked + ' packs, and the shortfall is exactly the declared debt (' + (decisionCells + driftCells) + ' cell(s))');
