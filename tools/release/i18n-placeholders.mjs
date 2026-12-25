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
import vm from 'node:vm';
import { eonAndroidPacks } from './eon-tree.mjs';

/* Brace tokens and printf tokens, because a product may use either and a translated %s is the same defect as a
   translated {when}. The pattern is written against the grammar of a placeholder, not against the one example
   that turned up: the brace form is matched whole, so "{{templates}}" is one token rather than "{templates}". */
const TOKEN = /\{\{[^{}]*\}\}|\{[^{}]+\}|%[sd]|%\{\w+\}/g;

export function tokens(s) {
  return String(s == null ? '' : s).match(TOKEN) || [];
}

/* The rule. `en` is key -> English string, `pack` is key -> translated string. Returns problems as text,
 * each naming the key and the token, because "the pack is wrong" is not something a person can fix. */
/* A plural family is not a stray placeholder. EON and PRISM write one key per family and put the forms in the
   value ("عضو واحد|عضوان|{n} أعضاء|{n} عضواً" under the key "members"), so a value there carries {n} that the
   English key does not - by design, and flagging it would make the rule refuse correct work. The same shape is
   written {n2:members} when a family is referenced from inside another sentence. What is never right is a value
   that DROPS a placeholder its English string carries: that is a count or a name the reader does not see. */
const PLURAL_TOKEN = /^\{n\d*(:[^{}]*)?\}$/;

export function placeholderProblems(en, pack) {
  const problems = [];
  for (const k of Object.keys(en)) {
    if (!(k in pack)) continue;          /* a key the pack does not carry is a shortfall, measured elsewhere */
    const want = tokens(en[k]);
    const have = tokens(pack[k]);
    /* A positional count can be carried by a plural reference instead: EON's Arabic writes
       'squad "{0}" created with {n2:members}' where the English has {1}, because the family supplies the
       number. That is the same mechanism as above, one step further, and it shows the reader a count rather
       than dropping one - so a missing {N} is excused when the value carries a plural reference the English
       does not. Anything else that goes missing is a placeholder the reader loses, and that still fails. */
    const extraRefs = have.filter((t) => PLURAL_TOKEN.test(t) && !want.includes(t)).length;
    let refsAvailable = extraRefs;
    for (const t of want) {
      if (have.includes(t)) continue;
      if (/^\{\d+\}$/.test(t) && refsAvailable > 0) { refsAvailable--; continue; }
      problems.push(`placeholder ${t} lost in ${k}`);
    }
    for (const t of have) if (!want.includes(t) && !PLURAL_TOKEN.test(t)) problems.push(`stray placeholder ${t} in ${k}`);
  }
  return problems;
}

/* Which form a pack directory is in. It used to be "any .js file means this is a .js pack directory", and that
   is not the same question: stamping cortex/site-src/public writes 104 generated .js packs beside the .json
   ones (products.json excludes i18n/*.js from the build for exactly that reason), so one build output flipped
   the whole surface to .js and the rule answered "no pack could be read" - a gate reporting on a directory it
   had stopped being able to read, in a sentence shaped like a pass. The form is now the one that actually
   holds packs, and the count of each form is printed either way. */
function chooseForm(dir) {
  const names = fs.readdirSync(dir);
  const json = names.filter((f) => f.endsWith('.json'));
  const js = names.filter((f) => f.endsWith('.js'));
  const jsonPacks = readJsonPacks(dir);
  const jsonUsable = Object.values(jsonPacks).filter(Boolean).length;
  if (jsonUsable > 0) {
    if (js.length) console.log(`  ${dir}: ${jsonUsable} .json pack(s) read; ${js.length} .js file(s) present and not read, because this directory's packs are .json`);
    return { isJs: false, found: json.length, packs: jsonPacks };
  }
  const jsPacks = readJsPacks(dir);
  return { isJs: true, found: js.length, packs: jsPacks };
}

function readJsonPacks(dir) {
  const packs = {};
  const CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    if (!CODE.test(f.replace(/\.json$/, ''))) continue;
    try { packs[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { packs[f.replace(/\.json$/, '')] = null; }
  }
  return packs;
}

function readJsPacks(dir) {
  /* A .js pack is a statement, not JSON: it assigns an object literal to window.<SOMETHING>['code'], and the
     literal can hold braces inside its strings. The first version of this reader cut at the first "}" it met and
     called JSON.parse on the slice, so every real pack failed to parse, came back null, and the rule reported
     "0 findings" on a directory it had read nothing from. It is evaluated now, in a sandbox with only `window`
     in scope, and a file that throws is recorded as unreadable rather than as a pack with no problems. */
  const packs = {};
  const CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
    /* index.js and provenance.js sit in the same directory and assign small metadata objects to the same
       global. Read as packs they replace the real pack for every language with two keys, and the rule then
       reports a lost placeholder for every token in the product - 31 per pack on EON, which is how this was
       found. A pack file is named like a language, and nothing else is read. */
    if (!CODE.test(f.replace(/\.js$/, ''))) continue;
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const ctx = { window: {} };
    try { vm.createContext(ctx); vm.runInContext(src, ctx, { timeout: 2000 }); }
    catch (e) { packs[f.replace(/\.js$/, '')] = null; continue; }
    let found = 0;
    for (const g of Object.values(ctx.window)) {
      if (!g || typeof g !== 'object') continue;
      for (const [code, dict] of Object.entries(g)) {
        if (dict && typeof dict === 'object' && !Array.isArray(dict)) { packs[code] = dict; found++; }
      }
    }
    if (!found) packs[f.replace(/\.js$/, '')] = null;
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

/* The surfaces the rule has to run on. Each is a product's own pack set and its own English source, because
   "the packs" means a different file layout in every product: a directory of .json packs beside en.json
   (PRISM, CORTEX, FORGE), a directory of .js packs whose keys are the English strings (LUCID, EON), and one
   file holding every language at once (SENTRIX's console). A surface that is not on disk is COULD-NOT-RUN,
   never a pass: the first version of this rule printed "0 findings" against a repository whose packs it had
   never found, which is the failure it exists to prevent, in the checker itself. */
const SURFACES = {
  'lucid-web': { packs: 'lucid-web/i18n', keys: 'lucid-web/i18n-src.json' },
  'cortex-site': { packs: 'cortex/site-src/public/i18n', en: 'cortex/site-src/public/i18n/en.json' },
  'cortex-desk': { packs: 'cortex/desk-src/app/i18n', en: 'cortex/desk-src/app/i18n/en.json' },
  'prism': { packs: 'prism/desk-src/app/i18n', en: 'prism/desk-src/app/i18n/en.json' },
  'eon-web': { packs: 'eon-web/i18n', keys: null },
  'eon-android': { packs: eonAndroidPacks(), keys: null },
  'sentrix-console': { all: 'sentrix-desk-src/src/ui/i18n-all.json' },
  'forge': { packs: 'public/i18n', en: 'public/i18n/en.json' },
};

function keysFromJson(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const list = Array.isArray(j) ? j : (j.keys || []);
  const out = {};
  for (const k of list) out[k] = k;      /* keys are the English strings themselves */
  return out;
}

/* One file, every language. The keys are English strings, so each value is compared against its own key. */
function allJsonPacks(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  return { packs: j, en: keysFromJson(file.replace(/[^/]*$/, '') + 'i18n-all.keys.json') };
}

function runSurface(name, root) {
  const s = SURFACES[name];
  if (!s) return { name, status: 'unknown surface' };
  /* AN ABSOLUTE PACK DIRECTORY IS NOT A PATH UNDER root. eon-android's packs come from eonAndroidPacks(), which
     returns an absolute path to a clone of aethongroup/eon; path.join('.', '/tmp/x') drops the leading slash, so
     the surface looked for a relative path that does not exist and reported "no packs at /tmp/..." about a
     directory that was right there. Measured 2026-12-25 on run 51831916083: the whole i18n source gate was red on
     it, and every other surface was unaffected because all of theirs are relative. */
  const at = (rel) => (path.isAbsolute(rel) ? rel : path.join(root || '.', rel));
  if (s.all) {
    const file = at(s.all);
    if (!fs.existsSync(file)) return { name, status: 'no packs at ' + s.all };
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    let problems = 0; const packs = [];
    for (const [code, pack] of Object.entries(j)) {
      const en = {}; for (const k of Object.keys(pack)) en[k] = k;
      const p = placeholderProblems(en, pack);
      if (p.length) { problems += p.length; packs.push(code + ' ' + p.length); }
    }
    return { name, status: problems ? 'findings' : 'clean', languages: Object.keys(j).length, problems, packs };
  }
  const dir = at(s.packs);
  if (!fs.existsSync(dir)) return { name, status: 'no packs at ' + s.packs };
  const form = chooseForm(dir);
  const found = form.found;
  const packs = form.packs;
  let en;
  if (s.en) { const f = at(s.en); if (!fs.existsSync(f)) return { name, status: 'no English source at ' + s.en }; en = JSON.parse(fs.readFileSync(f, 'utf8')); }
  else if (s.keys) { const f = at(s.keys); if (!fs.existsSync(f)) return { name, status: 'no declared key list at ' + s.keys }; en = keysFromJson(f); }
  else {
    /* No declared list and no en pack: the union of the packs is the only source there is, and that is said
       in the output rather than left for a reader to assume the list is the product's own. */
    en = {};
    for (const p of Object.values(packs)) if (p) for (const k of Object.keys(p)) en[k] = k;
  }
  let problems = 0, read = 0; const bad = [];
  for (const [code, pack] of Object.entries(packs)) {
    if (code === 'en' || code === 'index') continue;
    if (!pack) { bad.push(code + ' unreadable'); problems++; continue; }
    read++;
    const p = placeholderProblems(en, pack);
    if (p.length) { problems += p.length; bad.push(code + ' ' + p.length); }
  }
  if (!read) return { name, status: 'no pack could be read' };
  return { name, status: problems ? 'findings' : 'clean', packsRead: read, filesFound: found, sourceKeys: Object.keys(en).length, problems, packs: bad };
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
  /* The forms the products actually use. A double-brace token is one token, not two, and the translated form of
     it has to be caught the same way: SENTRIX shipped "{{templates}}" as "{{шаблони}}" in 48 languages. */
  const dbl = { a: 'Fields ({{templates}} allowed)' };
  ok('a translated double-brace token is refused', placeholderProblems(dbl, { a: 'Полиња ({{шаблони}} дозволени)' }).some((p) => /stray placeholder/.test(p)));
  ok('a double-brace token that survives is accepted', placeholderProblems(dbl, { a: 'Polja ({{templates}} dozvoljena)' }).length === 0);
  ok('a percent token that is translated is refused', placeholderProblems({ a: 'saved %s of %s' }, { a: 'salvato %s di %d' }).some((p) => /stray placeholder %d/.test(p)));
  /* The two shapes the rule must NOT refuse, because refusing them would make it refuse correct work and the
     next person would switch it off: a plural family in the value, and a positional count carried by a plural
     reference. Both are pinned here so a later tightening fails a test instead of a language. */
  ok('a plural family under an English key with no token is accepted',
     placeholderProblems({ members: 'members' }, { members: 'عضو واحد|عضوان|{n} أعضاء|{n} عضواً' }).length === 0);
  ok('a count carried by a plural reference is accepted',
     placeholderProblems({ 'squad "{0}" created with {1} members': 'squad "{0}" created with {1} members' },
                         { 'squad "{0}" created with {1} members': 'أُنشئ فريق «{0}» بـ{n2:members}' }).length === 0);
  ok('a value that drops a count with no reference to carry it still fails',
     placeholderProblems({ 'squad "{0}" created with {1} members': 'squad "{0}" created with {1} members' },
                         { 'squad "{0}" created with {1} members': 'أُنشئ فريق «{0}»' }).length === 1);
  console.log(bad === 0 ? 'self-test: 10/10' : `self-test: ${10 - bad}/10`);
  process.exit(bad === 0 ? 0 : 1);
}

if (invokedDirectly) {
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const surfaceArg = opt('surface');
if (surfaceArg) {
  const root = opt('root', '.');
  const names = surfaceArg === 'all' ? Object.keys(SURFACES) : surfaceArg.split(',');
  let findings = 0, unread = 0;
  for (const n of names) {
    const r = runSurface(n, root);
    if (/^no |unknown/.test(r.status)) { console.log(`COULD-NOT-RUN ${n}: ${r.status}`); unread++; continue; }
    if (r.problems) { findings += r.problems; console.log(`FAIL ${n}: ${r.problems} value(s) in ${r.packs.length} pack(s) - ${r.packs.slice(0, 6).join(', ')}${r.packs.length > 6 ? ' ...' : ''}`); }
    else console.log(`ok   ${n}: read ${r.packsRead ?? r.languages} of ${r.filesFound ?? r.languages} pack file(s), source ${r.sourceKeys ?? 'own keys'}, no stray placeholder`);
  }
  if (unread) console.log(`${unread} surface(s) could not be read, so this run does not clear them`);
  if (findings) process.exit(1);
  /* Any surface named and not read is exit 3, not a pass: a check that skips a product because its packs were
     not where it looked reports a clean fleet it never measured. A lane that means to skip one names the
     others instead. */
  if (unread) process.exit(3);
  process.exit(0);
}
const dir = opt('packs');
if (!dir || !fs.existsSync(dir)) { console.log('COULD-NOT-RUN: no --packs directory, so nothing was checked'); process.exit(3); }
const enJson = opt('en-json');
const enJs = opt('en-js');
let en = null;
if (enJson) en = JSON.parse(fs.readFileSync(enJson, 'utf8'));
else if (enJs) en = englishFromJs(enJs, opt('en-start', 'var EN = {'));
if (!en) { console.log('COULD-NOT-RUN: no --en-json or --en-js, so there is nothing to compare a pack against'); process.exit(3); }

const form = chooseForm(dir);
let packs = form.packs;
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
