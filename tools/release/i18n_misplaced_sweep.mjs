#!/usr/bin/env node
/* Where a translated value exists in a pack file and the app can never read it.
 *
 * The EON defect on 2026-12-10: the Arabic for "No iOS build yet - see all platforms" was in the pack file
 * and the app showed English, because the value sat somewhere the reader never walks. Every check that
 * counts keys called that pack finished. So the count that matters here is not "how many strings are
 * missing" but "how many translated values are in the wrong place", and nobody has measured it.
 *
 * Four shapes make a value unreachable, and this measures all four on the file as the app reads it:
 *   shadowed    a duplicate key: JSON.parse and a JS object literal both keep the last one, so an earlier
 *               translated value is in the file and gone
 *   non-string  a nested object or array where the reader expects a string: t(key) returns an object, the
 *               shell renders nothing or "[object Object]"
 *   orphan      a key the English reference does not carry, so no code path ever asks for it
 *   stray       a non-English string literal outside the dictionary object: an initializer, a second
 *               object, a leftover block, or a comment
 *
 *   node tools/release/i18n_misplaced_sweep.mjs [--product FORGE] [--json out.json] [--examples 3]
 *
 * Reads only. Nothing here writes a pack: a value in the wrong place has to be moved by a person who can
 * read the language, and the report is the work list.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const ONLY = opt('product', '');
const EXAMPLES = Number(opt('examples', '3'));
const JSON_OUT = opt('json', '');

const PRODUCTS = [
  { name: 'FORGE site', dir: 'forge-site/i18n', kind: 'json', ref: 'en.json' },
  { name: 'CORTEX desk', dir: 'cortex/desk-src/app/i18n', kind: 'json', ref: 'en.json' },
  { name: 'CORTEX site', dir: 'cortex/site-src/public/i18n', kind: 'json', ref: 'en.json' },
  { name: 'PRISM', dir: 'prism/desk-src/app/i18n', kind: 'json', ref: 'en.json' },
  { name: 'EON', dir: 'eon-web/i18n', kind: 'js', global: 'EONTR' },
  { name: 'LUCID', dir: 'lucid-web/i18n', kind: 'js', global: 'LUCIDTR' },
];

/* A translated value is one that carries a letter outside ASCII. Testing for "any non-ASCII character" counts
   an English key with an arrow in it ("Squads ->") as a translation, which is how the first run of this tool
   reported 993 misplaced values in EON that were all English. Strip ASCII first, then ask for a letter. */
const NOT_A_PACK = new Set(['index', 'provenance', 'folder-seeds', 'complete', 'origin', 'brand-debt', 'unreferenced']);
const isPack = (f) => { const b = f.replace(/\.(json|js)$/, ''); return !NOT_A_PACK.has(b) && !/^_/.test(b); };
const hasNonAsciiLetters = (s) => /\p{L}/u.test(String(s).replace(/[\x00-\x7F]/g, ''));
const STR = /"(?:[^"\\]|\\.)*"/g;
const unq = (q) => { try { return JSON.parse(q); } catch (e) { return q.slice(1, -1); } };

/* Keys of a JSON object as written, in order, with duplicates kept. JSON.parse cannot see a duplicate, which
   is the whole point: the shadowed value is exactly the one it drops. */
function writtenKeys(text) {
  const out = [];
  let depth = 0, inStr = false, esc = false, buf = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === '"') {
        inStr = false;
        let j = i + 1;
        while (j < text.length && /\s/.test(text[j])) j++;
        if (depth === 1 && text[j] === ':') out.push(buf);
        continue;
      }
      buf += c;
      continue;
    }
    if (c === '"') { inStr = true; buf = ''; continue; }
    if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') depth--;
  }
  return out;
}

function sweepJson(dir, refName) {
  const refPath = path.join(ROOT, dir, refName);
  /* The reference pack is the thing every other pack is compared against. Read it, or stop: defaulting it to an
     empty object turns "I could not read the reference" into a clean-looking sweep with no reference at all. */
  if (!fs.existsSync(refPath)) {
    throw new Error(`reference pack ${path.relative(ROOT, refPath)} could not be read, so there is nothing to compare against`);
  }
  const ref = JSON.parse(fs.readFileSync(refPath, 'utf8'));
  const refKeys = new Set(Object.keys(ref));
  const files = fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.json') && f !== refName && isPack(f));
  const found = { shadowed: [], 'non-string': [], orphan: [], stray: [] };
  for (const f of files) {
    const locale = f.replace(/\.json$/, '');
    const text = fs.readFileSync(path.join(ROOT, dir, f), 'utf8');
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) { found['non-string'].push({ locale, key: '<file does not parse>', detail: String(e.message).slice(0, 80) }); continue; }
    const written = writtenKeys(text);
    const seen = new Map();
    for (const k of written) seen.set(k, (seen.get(k) || 0) + 1);
    for (const [k, n] of seen) if (n > 1) found.shadowed.push({ locale, key: k, detail: `${n} times, the last one wins` });
    for (const [k, v] of Object.entries(parsed)) {
      if (k === '_meta') continue;
      /* Only a type that disagrees with the reference is a defect: if en.json carries an array for the key, an
         array is what the reader expects and the pack is right to have one. */
      const refV = refKeys ? ref[ k ] : undefined;
      if (refKeys && refV !== undefined && typeof v !== typeof refV) found['non-string'].push({ locale, key: k, detail: (Array.isArray(v) ? 'array' : typeof v) + ' where the reference has ' + (Array.isArray(refV) ? 'an array' : typeof refV) });
      else if (refKeys && !refKeys.has(k) && hasNonAsciiLetters(v)) found.orphan.push({ locale, key: k, detail: v.slice(0, 40) });
    }
  }
  /* The reference is the denominator every "still in English" figure is divided by, and in PRISM it is 104 keys
     short of what the packs already carry. A count against a short denominator reads lower than the truth, so the
     shortfall prints as its own number beside the counts and nobody can read one without the other. */
  let extra = 0, refKeyCount = 0;
  if (refKeysSet) {
    refKeyCount = refKeysSet.size;
    const union = new Set();
    for (const f of files) { try { for (const k of Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, dir, f), 'utf8')))) union.add(k); } catch (e) {} }
    extra = [...union].filter((k) => k !== '_meta' && !refKeysSet.has(k)).length;
  }
  return { packs: files.length, found, reference: { keys: refKeyCount, keys_in_packs_not_in_reference: extra } };
}

function sweepJs(dir, globalName) {
  const files = fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.js') && isPack(f));
  const found = { shadowed: [], 'non-string': [], orphan: [], stray: [] };
  for (const f of files) {
    const locale = f.replace(/\.js$/, '');
    const text = fs.readFileSync(path.join(ROOT, dir, f), 'utf8');
    const sandbox = { window: {} };
    try { vm.createContext(sandbox); vm.runInContext(text, sandbox, { timeout: 2000 }); } catch (e) {
      found['non-string'].push({ locale, key: '<file does not run>', detail: String(e.message).slice(0, 80) });
      continue;
    }
    const table = sandbox.window[globalName] || {};
    const code = Object.keys(table).find((k) => String(k).toLowerCase() === locale.toLowerCase()) || locale;
    const dict = table[code] || {};
    const values = new Set(Object.values(dict).filter((v) => typeof v === 'string'));
    for (const [k, v] of Object.entries(dict)) if (typeof v !== 'string') found['non-string'].push({ locale, key: k, detail: typeof v });
    /* Every quoted literal in the file that is not a value the reader can return. A key is English, so a
       non-English literal outside the dictionary is a translated value in the wrong place, whether it sits in
       an initializer, a second object or a comment. */
    const seen = new Set();
    for (const m of text.match(STR) || []) {
      const s = unq(m);
      if (!hasNonAsciiLetters(s) || values.has(s) || seen.has(s)) continue;
      seen.add(s);
      const where = text.slice(0, text.indexOf(m)).split('\n');
      const lineText = text.split('\n')[where.length - 1] || '';
      const kind = /^\s*(\/\/|\/\*|\*)/.test(lineText) ? 'comment' : (/^\s*"/.test(lineText) && /:\s*$/.test(lineText) ? 'key?' : 'literal');
      found.stray.push({ locale, key: s.slice(0, 60), detail: `line ${where.length} (${kind})` });
    }
  }
  return { packs: files.length, found, reference: null };
  /* The reference is the denominator every "still in English" figure is divided by, and in PRISM it is 104 keys
     short of what the packs already carry. A count against a short denominator reads lower than the truth, so the
     shortfall is printed first, as its own number, and nobody can read the counts without it. */
  let extra = 0, refKeyCount = 0;
  if (refKeysSet) {
    refKeyCount = refKeysSet.size;
    const union = new Set();
    for (const f of files) { try { for (const k of Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, dir, f), 'utf8')))) union.add(k); } catch (e) {} }
    extra = [...union].filter((k) => k !== '_meta' && !refKeysSet.has(k)).length;
  }
  return { packs: files.length, found, reference: { keys: refKeyCount, keys_in_packs_not_in_reference: extra } };
}

const report = [];
for (const p of PRODUCTS) {
  if (ONLY && !p.name.toLowerCase().includes(ONLY.toLowerCase())) continue;
  const dir = path.join(ROOT, p.dir);
  if (!fs.existsSync(dir)) { report.push({ product: p.name, missing: p.dir }); continue; }
  const r = p.kind === 'json' ? sweepJson(p.dir, p.ref) : sweepJs(p.dir, p.global);
  const counts = Object.fromEntries(Object.entries(r.found).map(([k, v]) => [k, v.length]));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  report.push({ product: p.name, packs: r.packs, reference: r.reference, counts, total, examples: r.found });
  const ref = r.reference && r.reference.keys ? `  [reference ${r.reference.keys} keys, ${r.reference.keys_in_packs_not_in_reference} key(s) in packs the reference does not carry]` : '';
  console.log(`${p.name.padEnd(12)} ${String(r.packs).padStart(3)} pack(s)  misplaced ${String(total).padStart(5)}  ` +
    Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ') + ref);
  for (const [kind, rows] of Object.entries(r.found)) {
    for (const row of rows.slice(0, EXAMPLES)) console.log(`    ${kind.padEnd(11)} ${row.locale.padEnd(7)} ${String(row.key).slice(0, 46)} | ${row.detail}`);
  }
}
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(report, null, 1));
for (const r of report) {
  if (!r.examples) continue;
  const keys = [...new Set((r.examples.orphan || []).map((x) => x.key))];
  if (keys.length) fs.writeFileSync('/tmp/orph-' + r.product.replace(/\W+/g, '-') + '.txt', keys.join('\n') + '\n');
}
