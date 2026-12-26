#!/usr/bin/env node
/* Write a product's English source pack from the keys its packs already carry.
 *
 * WHY THIS EXISTS (2026-12-24). Three products shipped with no English pack at all: nur 1.0.20 and ident
 * 2.2.86 and ferry 0.1.25 each carry every language but the one their strings are written in. Their packs are
 * flat maps whose KEY is the English sentence the page hands to its translator, so the product's English is
 * already in the tree - it is the key space. Without an en.json, every "N% translated" figure for those
 * products is a ratio with no denominator: the missing and echoed counts are computed against a key set, and
 * no percentage against English can be stated at all.
 *
 * English is one of the languages, not the absence of one. A product with 97 packs plus en.json offers 98, and
 * that is the claim to make in a report - not "97 of 98, missing English".
 *
 * WHAT IT DOES. Reads every pack in the directory, takes the union of their keys, and writes en.json in the
 * same flat shape: key to English. A key that is the English sentence maps to itself. A key that is an
 * identifier rather than a sentence (it carries an underscore, or camelCase) is NOT written as its own English
 * - that would put "account_disabled" in front of a reader - it is looked up in the page if --page is given,
 * and otherwise held and named in the output.
 *
 *   node tools/i18n/en-pack.mjs --packs android/sentrix/assets/i18n --page android/sentrix/assets/index.html [--write]
 *
 * Exit 0 when every key resolved, 1 when some were held (they are named and left out), 3 when it read no packs.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const argv = process.argv.slice(2);
const arg = (n, d = null) => { const i = argv.indexOf('--' + n); return i > -1 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);

const packs = arg('packs');
const pagePath = arg('page');
const fromPath = arg('from');
const dictPath = arg('dict');
const write = has('write');
if (!packs) { console.error('usage: en-pack.mjs --packs <dir> [--page <html>] [--write] [--json]'); process.exit(2); }

const SKIP = new Set(['index.json', 'provenance.json', 'en.json', 'en.js']);
const dirs = [packs];
const read = [];
for (const dir of dirs) {
  /* A locale file is named like a language: af, de, zh-CN, haw-US. A directory can also hold data files that
     are not packs at all (nur's census.json and chrome-keys.json sit beside its 93), and reading those would
     put their keys into the English reference as strings the product never renders. */
  const LOCALE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?\.(json|js)$/;
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => LOCALE.test(f) && !SKIP.has(f)); } catch (e) { names = []; }
  for (const f of names) {
    try { const one = readPack(path.join(dir, f)); read.push({ file: path.join(dir, f), data: one.table, global: one.global }); } catch (e) { /* counted below */ }
  }
}
const LOCALE_ALL = /^[a-z]{2,3}(-[A-Za-z]{2,4})?\.(json|js)$/;

/* A PACK IS NOT ALWAYS JSON. EON's packs are scripts that assign a table to a window global -
   window.EONTR["de"] = {"Language": "Sprache", ...} - and this tool read only *.json, so it reported "read 0 of
   0 pack(s)" for a directory holding 97 of them, which is how EON came to have no English pack and therefore no
   denominator for any count. The script is run against a window stub, the way the product runs it, rather than
   parsed with a regular expression that would have to guess where a string ends. */
function readPack(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.json')) return { table: JSON.parse(text), global: null };
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(text, ctx, { filename: file });
  for (const [name, v] of Object.entries(ctx.window || {})) {
    if (!v || typeof v !== 'object') continue;
    const inner = Object.values(v).find((x) => x && typeof x === 'object' && !Array.isArray(x));
    if (inner) return { table: inner, global: name };
  }
  throw new Error(`${file} assigns no translation table to a window global`);
}
const found = dirs.reduce((n, d) => { try { return n + fs.readdirSync(d).filter((f) => LOCALE_ALL.test(f) && !SKIP.has(f)).length; } catch { return n; } }, 0);
if (!read.length) {
  console.error(`en-pack: read 0 of ${found} pack(s) under ${packs} - a run that read nothing has not answered`);
  process.exit(3);
}

/* The key space is the union, and a key is a sentence unless it looks like a name. */
const keys = new Set();
/* A key beginning with "_" is metadata about the pack, not a string the product renders: ferry's packs carry
   _meta beside their strings, and a reference that listed _meta as an English string would be wrong twice -
   once as a key and once as a translation nobody can make. */
for (const p of read) for (const k of Object.keys(p.data)) if (typeof k === 'string' && k.length && !k.startsWith('_')) keys.add(k);

/* A key is the English unless it is a name a program builds. The test is deliberately narrow: an underscore
   outside a parenthesised part, or camelCase. A single lowercase word - "ok", "days", "empty" - is English and
   stays; refusing those would hold most of a shell's vocabulary. What it cannot see: a lowercase key whose
   rendered English is capitalised (a place name written "cairo" but shown "Cairo"), which is why the held list
   is printed and read, not just counted. */
const looksLikeSentence = (k) => {
  if (!/[A-Za-z]/.test(k)) return false;
  /* A PHRASE IS ENGLISH WHATEVER IT EMBEDS. EON carries "Only Ed25519 identities are supported for cross-server
     signing. Remote nodes must be allowlisted and their signed event must include a valid HTTPS node_origin."
     as a key - a sentence, with an identifier inside it - and the underscore rule held it as an identifier.
     Spaces are the test that survives an embedded name. */
  if (/\s/.test(k)) return true;
  const core = k.replace(/\([^)]*\)/g, ' ');
  return !core.includes('_') && !/^[a-z]+[A-Z]/.test(core);
};

let page = '';
if (pagePath) { try { page = fs.readFileSync(pagePath, 'utf8'); } catch (e) { console.error(`en-pack: cannot read the page ${pagePath}: ${e.message}`); process.exit(2); } }

/* A key the page renders is either written into markup beside its own name (data-pack-key="x">English<) or
   set from a literal. Only the markup form is read here: a literal is a guess about which string feeds which
   key, and this tool does not guess - an unresolved key is held and named. */
function fromPage(key) {
  if (!page) return null;
  const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`data-pack-key=["']${esc}["'][^>]*>([^<]{1,300})<`).exec(page);
  if (m) return m[1].trim();
  return null;
}

/* A pack whose keys are names (ferry: thisDevice, addrHint) carries no English at all; the English lives in
   the page's own dictionary, written there as `var EN = { thisDevice: 'This device', ... }`. That is the
   product's source string, so it is read from the source rather than reconstructed from a key name. */
function readDict(file) {
  if (!file) return null;
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { console.error(`en-pack: cannot read --dict ${file}: ${e.message}`); process.exit(2); }
  const m = /(?:var|const|let)\s+([A-Z][A-Z0-9_]*)\s*=\s*\{/.exec(text);
  if (!m) { console.error(`en-pack: --dict ${file} has no "var NAME = {" dictionary to read`); process.exit(2); }
  let i = text.indexOf('{', m.index), depth = 0, end = -1;
  for (let j = i; j < text.length; j++) { const c = text[j]; if (c === '{') depth++; else if (c === '}') { depth--; if (!depth) { end = j; break; } } }
  if (end < 0) { console.error(`en-pack: --dict ${file} opens "${m[1]}" and never closes it`); process.exit(2); }
  const block = text.slice(i, end + 1);
  const out = {};
  const re = /(?:^|[,{\s])([A-Za-z_$][\w$]*)\s*:\s*(['"])((?:[^'"\\]|\\.)*)\2/g;
  let mm;
  while ((mm = re.exec(block))) out[mm[1]] = mm[3].replace(/\\'/g, "'").replace(/\\"/g, '"');
  return { name: m[1], map: out };
}
const dict = readDict(dictPath);

/* A key the packs cannot explain is looked up in another English reference the tree already holds - the
   product's own en.json beside its web packs, for instance. Its value is copied, never re-typed. */
let reference = null;
if (fromPath) { try { reference = JSON.parse(fs.readFileSync(fromPath, 'utf8')); } catch (e) { console.error(`en-pack: cannot read --from ${fromPath}: ${e.message}`); process.exit(2); } }

const en = {};
const held = [];
let fromReference = 0, fromDict = 0;
let fromKey = 0, resolvedFromPage = 0;
for (const k of [...keys].sort()) {
  if (looksLikeSentence(k)) { en[k] = k; fromKey += 1; continue; }
  const t = fromPage(k);
  if (t) { en[k] = t; resolvedFromPage += 1; continue; }
  if (dict && typeof dict.map[k] === 'string' && dict.map[k]) { en[k] = dict.map[k]; fromDict += 1; continue; }
  if (reference && typeof reference[k] === 'string' && reference[k]) { en[k] = reference[k]; fromReference += 1; continue; }
  held.push(k);
}

/* THE ENGLISH PACK HAS THE SHAPE OF ITS NEIGHBOURS. A .js directory gets en.js, written the same way the
   product's own packs are, because a JSON file in that directory would be a pack nothing loads. */
const jsGlobal = (read.find((p) => p.global) || {}).global;
const outPath = path.join(packs, jsGlobal ? 'en.js' : 'en.json');
if (write && Object.keys(en).length) {
  if (jsGlobal) fs.writeFileSync(outPath, 'window.' + jsGlobal + '=window.' + jsGlobal + '||{};window.' + jsGlobal + '["en"]=' + JSON.stringify(en) + ';\n');
  else fs.writeFileSync(outPath, JSON.stringify(en, null, 1) + '\n');
}

if (has('json')) console.log(JSON.stringify({ packs_read: read.length, packs_found: found, keys: keys.size, from_key: fromKey, from_page: resolvedFromPage,
  from_reference: fromReference,
  from_dict: fromDict, held, written: write && !held.length ? outPath : null }, null, 1));
else {
  console.log(`en-pack: read ${read.length} of ${found} pack(s) under ${packs}, ${keys.size} key(s)`);
  console.log(`en-pack:   ${fromKey} key(s) are their own English, ${resolvedFromPage} resolved from ${pagePath || 'no page'}, ${fromDict} read from ${dict ? dict.name + ' in ' + dictPath : 'no dictionary'}, ${fromReference} copied from ${fromPath || 'no reference'}`);
  if (held.length) {
    console.log(`en-pack:   ${held.length} key(s) are identifiers, not sentences, and nothing in this tree says what English they render: ${held.slice(0, 12).join(', ')}${held.length > 12 ? ` (+${held.length - 12} more)` : ''}`);
    console.log(`en-pack:   they are held, not written - a key name in front of a reader is a wrong string. ${write ? `Wrote the ${Object.keys(en).length} resolved key(s); these ${held.length} are missing from the reference and named here.` : 'Nothing was written.'}`);
  } else if (write) console.log(`en-pack: wrote ${outPath} with ${Object.keys(en).length} key(s)`);
  else console.log(`en-pack: ${Object.keys(en).length} key(s) ready; pass --write to put them in ${outPath}`);
}
process.exit(held.length ? 1 : 0);
