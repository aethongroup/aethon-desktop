#!/usr/bin/env node
/* A translated string may carry exactly the placeholders its English string carries.

   Why this is its own file: on 2026-12-13 FERRY's phase/Radar look added strings with {when}, {peer} and
   {where}, 84 of 98 packs were short of the keys, and the fill turned "{when}" into "{متى}" - so the pack
   carried the translated placeholder AND the English one that the old guard appended, and the page printed
   "{متى}" to the reader. The gate that existed checked one direction only: a placeholder the pack LOST. The
   other direction - a brace token the English string never had - was checked nowhere, in any product. This
   is that rule, in one place, so the next product to add a string gets the same refusal instead of a second
   copy of the idea.

     node tools/release/i18n-placeholders.mjs --packs <dir> --en-json <en.json>
     node tools/release/i18n-placeholders.mjs --packs <dir> --en-js <file> --en-start "var EN = {"
     node tools/release/i18n-placeholders.mjs --self-test
     node tools/release/i18n-placeholders.mjs --packs <dir> --en-json <en.json> --fault

   Two pack shapes, because products store packs differently and the rule is about strings, not files:
     - a directory of .json packs, each an object of key -> string (FERRY)
     - a directory of .js packs holding one object literal, e.g. window.XTR['en'] = { ... } (LUCID)

   Exit 0 clean, 1 problems found (each printed with the pack and the key), 3 nothing to check.
*/
import fs from 'node:fs';
import path from 'node:path';

const TOKEN = /[{][^{}]+[}]/g;

export function tokens(s) {
  return String(s == null ? '' : s).match(TOKEN) || [];
}

/* The rule. `en` is key -> English string, `pack` is key -> translated string. Returns problems as text,
 * each naming the key and the token, because "the pack is wrong" is not something a person can fix. */
export function placeholderProblems(en, pack) {
  const problems = [];
  for (const k of Object.keys(en)) {
    const want = tokens(en[k]);
    const have = tokens(pack[k]);
    for (const t of want) if (!have.includes(t)) problems.push(`placeholder ${t} lost in ${k}`);
    for (const t of have) if (!want.includes(t)) problems.push(`stray placeholder ${t} in ${k}`);
  }
  return problems;
}

function readJsonPacks(dir) {
  const packs = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    try { packs[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { packs[f.replace(/\.json$/, '')] = null; }
  }
  return packs;
}

function readJsPacks(dir) {
  const packs = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const i = src.indexOf('{');
    if (i < 0) { packs[f.replace(/\.js$/, '')] = null; continue; }
    let d = 0, j = i;
    while (j < src.length) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (!d) break; } j++; }
    try { packs[f.replace(/\.js$/, '')] = JSON.parse(src.slice(i, j + 1).replace(/,\s*}/g, '}')); } catch (e) { packs[f.replace(/\.js$/, '')] = null; }
  }
  return packs;
}

function englishFromJs(file, start) {
  const src = fs.readFileSync(file, 'utf8');
  const at = src.indexOf(start);
  if (at < 0) throw new Error('no "' + start + '" in ' + file);
  let i = src.indexOf('{', at), d = 0, j = i;
  while (j < src.length) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (!d) break; } j++; }
  const block = src.slice(i, j + 1), out = {};
  const re = /^\s{2,}([A-Za-z_][\w]*)\s*:\s*'((?:[^'\\]|\\.)*)'/gm;
  let m;
  while ((m = re.exec(block))) out[m[1]] = m[2].replace(/\\'/g, "'");
  return out;
}

// Imported by a product's own gate, this file must only lend the rule, not run a check of its own argv.
const invokedDirectly = process.argv[1] && /i18n-placeholders\.mjs$/.test(process.argv[1]);
if (!invokedDirectly) { /* rule only */ }
else if (process.argv.includes('--self-test')) {
  const en = { a: 'saved to {where}', b: 'paired with {peer}', c: 'plain' };
  const clean = { a: 'محفوظ في {where}', b: 'مقترن بـ {peer}', c: 'عادي' };
  const stray = { a: 'محفوظ في {أين} {where}', b: 'مقترن بـ {peer}', c: 'عادي' };
  const lost = { a: 'محفوظ في', b: 'مقترن بـ {peer}', c: 'عادي' };
  let bad = 0;
  const ok = (what, cond) => { if (cond) console.log('PASS self-test: ' + what); else { bad++; console.log('FAIL self-test: ' + what); } };
  ok('a pack that carries exactly the English placeholders is accepted', placeholderProblems(en, clean).length === 0);
  ok('a translated placeholder is refused and named', placeholderProblems(en, stray).some((p) => /stray placeholder \{أين\} in a/.test(p)));
  ok('a lost placeholder is refused and named', placeholderProblems(en, lost).some((p) => /placeholder \{where\} lost in a/.test(p)));
  ok('a string with no placeholder is not reported', placeholderProblems(en, { a: 'x {where}', b: 'y {peer}', c: 'z' }).length === 0);
  console.log(bad === 0 ? 'self-test: 4/4' : `self-test: ${4 - bad}/4`);
  process.exit(bad === 0 ? 0 : 1);
}

if (invokedDirectly) {
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const dir = opt('packs');
if (!dir || !fs.existsSync(dir)) { console.log('COULD-NOT-RUN: no --packs directory, so nothing was checked'); process.exit(3); }
const enJson = opt('en-json');
const enJs = opt('en-js');
let en = null;
if (enJson) en = JSON.parse(fs.readFileSync(enJson, 'utf8'));
else if (enJs) en = englishFromJs(enJs, opt('en-start', 'var EN = {'));
if (!en) { console.log('COULD-NOT-RUN: no --en-json or --en-js, so there is nothing to compare a pack against'); process.exit(3); }

const isJs = fs.readdirSync(dir).some((f) => f.endsWith('.js'));
let packs = isJs ? readJsPacks(dir) : readJsonPacks(dir);
if (argv.includes('--fault')) {
  // Plant the defect the rule exists for, so a green here is known to be able to be red.
  const first = Object.keys(packs).find((c) => packs[c] && Object.keys(en).every((k) => packs[c][k]));
  if (first) { const k = Object.keys(en)[0]; packs[first][k] = packs[first][k] + ' {fault}'; console.log('fault: planted a stray token in ' + first + '/' + k); }
}
let total = 0, badPacks = 0;
for (const code of Object.keys(packs)) {
  if (code === 'en' || code === 'index') continue;
  const pack = packs[code];
  if (!pack) { console.log(`FAIL ${code}: unreadable pack`); badPacks++; total++; continue; }
  const problems = placeholderProblems(en, pack);
  if (problems.length) { console.log(`FAIL ${code}: ${problems.slice(0, 4).join('; ')}`); badPacks++; total += problems.length; }
}
if (total) { console.log(`${badPacks} packs carry a placeholder their English string does not, ${total} problems`); process.exit(1); }
console.log(`every pack in ${dir} carries exactly the placeholders its English string carries (${Object.keys(packs).length} packs)`);
process.exit(0);
}
