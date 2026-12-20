#!/usr/bin/env node
/* A pack may show English, but it may not show English silently.
 *
 * The alternative to an unread translation is not a machine guess, it is the source string - and a
 * product must be able to ship while the readers work. So an English value in a pack is allowed when
 * the cell declares that is what it is: source-language fallback, with a reason and a date, in
 * i18n-source-fallback.json. Undeclared English is a failure, because it is indistinguishable from a
 * translation somebody forgot to do and from a machine guess nobody checked.
 *
 * This is the sense gate's principle one step earlier: silence is the failure, not English.
 *
 * Not a duplicate of check-english-keys.py in the ORBIT lane, which asks the running page for all 1,151
 * keys and fails on any that come back as a marker: that is the authority on whether a key renders at
 * all, and it should be cited rather than reimplemented. This gate answers the other half - whether a
 * value that renders is English, and whether the pack says so.
 *
 * One trap this checks mechanically, learned from ORBIT on 2026-12-20: a product may not read English
 * from lang/en.json at all, because langLoad() returns early for en and the English lives in inline
 * tables in index.html. A key added only to the json then falls through both lookups and renders as
 * [[key]]. So a pack key that is absent from the English source is counted and named here: the pack
 * value is what renders, and a reader would be checking a value nothing reads.
 *
 *   node tools/release/i18n-source-fallback.mjs --packs <dir> --en <en.json> [--declared <file>] [--report]
 * Exit: 0 when every English cell is declared (or --report), 1 when one is not,
 * 3 when it read nothing - an empty read is a failure, not a clean result.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const packsDir = flag('--packs');
const enFile = flag('--en');
const declaredFile = flag('--declared') || 'tools/release/i18n-source-fallback.json';
const report = argv.includes('--report');
const worklistOut = flag('--worklist-out');
const keyKind = flag('--kind') || 'fallback';

if (!packsDir || !enFile) { console.error('usage: i18n-source-fallback.mjs --packs <dir> --en <en.json> [--declared <file>] [--report]'); process.exit(3); }
if (!fs.existsSync(packsDir)) { console.error(`COULD-NOT-RUN: the pack directory ${packsDir} does not exist, so no pack was read`); process.exit(3); }
if (!fs.existsSync(enFile)) { console.error(`COULD-NOT-RUN: the English source ${enFile} does not exist, so nothing knows what English is`); process.exit(3); }
if (!fs.existsSync(declaredFile)) { console.error(`COULD-NOT-RUN: the declaration file ${declaredFile} was not read, so every fallback would look undeclared`); process.exit(3); }

let en, declared;
try { en = JSON.parse(fs.readFileSync(enFile, 'utf8')); } catch (e) { console.error(`COULD-NOT-RUN: ${enFile} does not parse`); process.exit(3); }
try { declared = JSON.parse(fs.readFileSync(declaredFile, 'utf8')); } catch (e) { console.error(`COULD-NOT-RUN: ${declaredFile} does not parse`); process.exit(3); }
const cells = declared.cells || {};
const enKeys = Object.keys(en);
if (!enKeys.length) { console.error(`COULD-NOT-RUN: ${enFile} carries no key, so every pack would pass by not being compared`); process.exit(3); }

const packs = fs.readdirSync(packsDir).filter((f) => f.endsWith('.json') && f !== path.basename(enFile));
if (!packs.length) { console.error(`COULD-NOT-RUN: ${packsDir} holds no pack, so nothing was checked`); process.exit(3); }

/* A declaration has to say something about the language, not about the release. Two honest shapes:
 * it names the reader queued for that language, or it says there is no reader yet. A reason that only
 * says the build needed it says nothing about the language and everything about the person who wanted
 * to ship, so it is refused. */
const CONTENT_FREE = /\b(needed for (the )?build|build blocker|unblock|blocking (the )?(build|release)|ship it|urgent|temporary|todo|fixme|n\/?a|asap)\b/i;
const NAMES_A_READER = /\breaders?\b|\bqueued\b|\bnobody\b|\bno one\b/i;
function reasonOk(d) {
  const reason = String((d && d.reason) || '').trim();
  if (!reason) return 'carries no reason';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String((d && d.marked) || ''))) return 'carries no date';
  if (CONTENT_FREE.test(reason)) return 'says why the build needed it, not who reads the language';
  if (!NAMES_A_READER.test(reason)) return 'names neither the reader queued for this language nor the absence of one';
  return null;
}

const english = [], undeclared = [], declaredOk = [], orphan = [], missing = [], badReason = [];
let read = 0, checked = 0;
for (const f of packs) {
  const code = f.slice(0, -5);
  let pack;
  try { pack = JSON.parse(fs.readFileSync(path.join(packsDir, f), 'utf8')); }
  catch (e) { console.error(`COULD-NOT-RUN: ${f} does not parse, so that pack was not read`); process.exit(3); }
  read += 1;
  for (const k of enKeys) {
    const has = Object.prototype.hasOwnProperty.call(pack, k);
    if (!has) { missing.push([code, k]); continue; }
    checked += 1;
    if (pack[k] !== en[k]) continue;                 /* translated, or different on purpose: not this gate's question */
    const id = `${code}::${k}`;
    const d = cells[id];
    english.push([code, k]);
    if (!d) { undeclared.push(id); continue; }
    const bad = reasonOk(d);
    if (bad) { badReason.push([id, bad]); undeclared.push(id); continue; }
    declaredOk.push(id);
  }
  for (const k of Object.keys(pack)) if (!(k in en)) orphan.push([code, k]);
}

/* The same run writes the worklist the reader needs, so the two can never disagree about which cells
 * are still questions. One row per English cell and per orphan key, with the column that says where the
 * English source actually lives - the ORBIT lesson: a key only in lang/en.json renders as [[key]]. */
if (worklistOut) {
  const rows = [['locale', 'key', 'kind', 'current_value', 'what_it_means', 'what_is_needed', 'english_lives_in', 'status']];
  const lives = (declared.english_lives_in || 'the English source pack named on the command line');
  for (const [code, k] of english) rows.push([code, k, keyKind, en[k], 'still the English source string',
    'a translation, or a declaration that this is source-language fallback', lives,
    cells[`${code}::${k}`] ? 'declared fallback' : 'question']);
  for (const [code, k] of orphan) rows.push([code, k, 'orphan', '', 'in a pack but not in the English source',
    'the English source must carry this key or the app renders [[key]] in English', lives, 'question']);
  fs.writeFileSync(worklistOut, rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n') + '\n');
  console.log(`wrote ${rows.length - 1} worklist row(s) to ${worklistOut}`);
}

console.log(`read ${read} pack(s), ${enKeys.length} English key(s), ${checked} cell(s) compared, ${english.length} carry the English source, ${declaredOk.length} declared, ${undeclared.length} undeclared, ${missing.length} key(s) missing from a pack`);
if (orphan.length) {
  const byKey = new Map();
  for (const [, k] of orphan) byKey.set(k, (byKey.get(k) || 0) + 1);
  console.log(`in a pack but not in the English source (${orphan.length} cell(s)): ${[...byKey].map(([k, n]) => `${k} x${n}`).join(', ')}`);
  console.log('  the pack value is what renders for these, so a reader checking them would be reading a value the app never asks for');
}
const langsOnFallback = new Set(declaredOk.map((id) => id.split('::')[0])).size;
console.log(`on the English source: ${declaredOk.length} cell(s) across ${langsOnFallback} language(s) run on fallback, declared and dated`);
for (const [id, why] of badReason) console.log(`  REFUSED  ${id}  ${why}`);
for (const id of undeclared) if (!badReason.some(([b]) => b === id)) console.log(`  UNDECLARED  ${id}`);
if (report) { console.log('VERDICT REPORT [i18n source-language fallback]'); process.exit(0); }
if (undeclared.length) { console.error(`FAIL: ${undeclared.length} cell(s) show English and do not say so`); process.exit(1); }
console.log('VERDICT PASS [i18n source-language fallback]');
