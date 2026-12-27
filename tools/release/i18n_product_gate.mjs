/* Per-product i18n served gate.
 *
 * One row per product, and each row is product-local: the languages a product offers in its picker must be
 * the languages it ships a pack for, and no offered language may show non-brand English. It deliberately
 * does not compare products to each other - their lists differ today and will converge later - so a
 * divergence between two products is printed as information, never as a failure.
 *
 * What fails a row:
 *   - a language in the picker with no pack behind it (a reader who picks it sees English)
 *   - a language whose pack leaves English in a slot where English is not a brand or a technical token,
 *     counting a slot the pack does not carry at all, since that falls back to English at runtime
 *
 * What does not fail a row: a pack with no picker entry, and two products offering different sets.
 *
 *   node tools/release/i18n_product_gate.mjs
 */

import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { keptSourceWords } from './prism-i18n-value-rules.mjs';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

/* First balanced [...] after an anchor, so a picker array can be read without evaluating the page. */
function arrayAfter(text, anchor) {
  const at = text.indexOf(anchor);
  if (at < 0) return null;
  const start = text.indexOf('[', at);
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '[') depth++;
    else if (text[i] === ']') { depth--; if (!depth) return text.slice(start, i + 1); }
  }
  return null;
}

const pairsFrom = (raw) => {
  if (!raw) return [];
  const out = [];
  for (const m of raw.matchAll(/\[\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]*)['"]/g)) out.push({ code: m[1], name: m[2] });
  return out;
};

/* Every offered locale that has no pack, and every pack slot that shows English beyond brand names. */
function judge(product) {
  const problems = [];
  const info = [];
  /* English is the source language: it needs no pack. */
  const missing = product.offered.filter((o) => !product.packs.has(o.code) && !/^en(-|$)/.test(o.code));
  if (missing.length) problems.push(`${missing.length} of ${product.offered.length} offered locales have no pack (${missing.slice(0, 6).map((m) => m.code).join(' ')}${missing.length > 6 ? ' ...' : ''})`);
  let english = 0;
  const slots = {};
  const declaredCodes = new Set((product.declared || []).map((d) => d.code));
  const tokens = new Set();
  const perLocale = [];
  for (const o of product.offered) {
    const pack = product.packs.get(o.code);
    if (!pack) continue;
    const base = o.code.split('-')[0];
    /* A locale is judged against the key space its own mechanism uses: PRISM's page dictionaries are keyed
       by identifier, its file packs by the English string, and mixing the two would report a whole locale
       as missing. */
    const sources = product.sourcesFor ? product.sourcesFor(o.code) : product.sources;
    let kept = 0;
    for (const src of sources) {
      /* A slot the pack does not carry falls back to English at runtime, so it is an English slot too. */
      const v = pack[src];
      const showsEnglish = (typeof v !== 'string' || !v.trim()) || v.trim() === src.trim();
      if (!showsEnglish || !keptSourceWords(base, src).length) continue;
      /* An exact source on the checked-in token list stays English on purpose: not a defect, not a backlog item. */
      if (TOKEN_SOURCES.has(src.trim())) { tokens.add(src.trim()); continue; }
      /* A source that carries a product name is judged by i18n_invariant_guard.mjs, which asks the only question
         that matters for it: is the name still the name. Counting it here as an English slot would call a good
         translation a gap the moment the rest of the phrase is translated, which is exactly what happened when
         the two phrase entries came off the token list: CORTEX 182 -> 204 with nothing in the packs changed. */
      /* Only a TRANSLATED name-bearing cell is the guard's business. A name-bearing cell that is still English
         is an untranslated slot like any other, and skipping it here would make it invisible to both tools. */
      if (typeof v === 'string' && v.trim() !== src.trim() && PRODUCT_NAMES.some((n) => new RegExp('(^|[^A-Za-z])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z]|$)').test(src))) continue;
      /* a declared English fallback is a decision, not a backlog item: it is named in a note, never counted here */
      if (declaredCodes.has(o.code)) continue;
      kept++;
      (slots[o.code] = slots[o.code] || []).push(src);
    }
    english += kept;
    if (kept) perLocale.push(`${o.code} ${kept}`);
  }
  if (product.unverifiedSource) {
    problems.push(`UNKNOWN slot count - ${product.unverifiedSource}`);
    info.push(`${english} slot(s) would be counted on the identifier keys today (${perLocale.length} locale(s)); the figure is printed as UNKNOWN rather than as work until the source list exists`);
  } else if (english) problems.push(`${english} slot(s) across ${perLocale.length} locale(s) show English that is not a brand (worst: ${perLocale.sort((a, b) => parseInt(b.split(' ')[1]) - parseInt(a.split(' ')[1])).slice(0, 6).join(', ')})`);
  /* Two kinds of English, and they mean different things: a locale declared English for a structural reason
     (no route exists) is finished as far as it can go, while English slots elsewhere are unfinished work.
     One note for both would blur a decision into a backlog. */
  if (tokens.size) {
    info.push(`${tokens.size} invariant source string(s) stay English on purpose, on the checked-in allowlist tools/release/i18n-token-sources.json (${[...tokens].slice(0, 6).join(', ')}${tokens.size > 6 ? ' ...' : ''}) - not defects, and excluded from the count above`);
  }
  if (product.declared && product.declared.length) {
    const declaredCodes = new Set(product.declared.map((d) => d.code));
    const offeredDeclared = product.declared.filter((d) => product.offered.some((o) => o.code === d.code));
    const backlog = perLocale.filter((x) => !declaredCodes.has(x.split(' ')[0]));
    const backlogSlots = backlog.reduce((a, x) => a + parseInt(x.split(' ')[1]), 0);
    info.push(`declared English fallback, structural, no route exists (finished as far as it can go): ${offeredDeclared.map((d) => d.code).join(' ')} - ${offeredDeclared.map((d) => d.language + ': ' + d.reason).join('; ')}`);
    info.push(`${backlogSlots} English slot(s) in ${backlog.length} locale(s) are unfinished work, not declarations (worst: ${backlog.slice(0, 4).join(', ') || 'none'})`);
  }
  const unoffered = [...product.packs.keys()].filter((c) => !product.offered.some((o) => o.code === c));
  if (unoffered.length) info.push(`${unoffered.length} pack(s) not in the picker (${unoffered.slice(0, 8).join(' ')})`);
  return { problems, info, slots };
}

/* ---- adapters: one per product, each returns { offered, packs, sources } ---- */

function prism() {
  const dir = 'prism/desk-src/app/i18n';
  const manifest = JSON.parse(read(path.join(dir, 'index.json')));
  const offered = (manifest.languages || []).map((code) => ({ code, name: code }));
  const packs = new Map();
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    packs.set(f.replace('.json', ''), JSON.parse(fs.readFileSync(path.join(ROOT, dir, f), 'utf8')));
  }
  /* The two inline dictionaries live in the page itself, not on disk, so they are packs too. */
  const html = read('prism/desk-src/app/index.html');
  const at = html.indexOf('const I18N=');
  let inlineEn = null;
  if (at >= 0) {
    const start = html.indexOf('{', at);
    let depth = 0;
    for (let i = start; i < html.length; i++) {
      if (html[i] === '{') depth++;
      else if (html[i] === '}') { depth--; if (!depth) { const obj = new Function('return ' + html.slice(start, i + 1))(); inlineEn = obj.en || null; for (const code of Object.keys(obj)) if (!packs.has(code)) packs.set(code, obj[code]); break; } }
    }
  }
  const sources = Object.keys(packs.get('en') || {});
  const inlineCodes = new Set(['ar', 'en', 'fx', 'kf'].filter((c) => packs.has(c)));
  const sourcesFor = (code) => (inlineCodes.has(code) && inlineEn ? Object.keys(inlineEn) : sources);
  return { offered, packs, sources, sourcesFor, dir, pickerNote: 'picker comes from i18n/index.json, generated from the packs on disk and the page dictionaries' };
}

function lucid() {
  const src = read('lucid-web/i18n.js');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const offered = (ctx.window.LUCID_LANGS || []).map(([code, name]) => ({ code, name }));
  const sources = ctx.window.LUCID_SRC || [];
  const packs = new Map();
  const dir = 'lucid-web/i18n';
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!f.endsWith('.js') || ['folder-seeds.js', 'en.js'].includes(f)) continue;
    const c = { window: {} };
    vm.createContext(c);
    try { vm.runInContext(fs.readFileSync(path.join(ROOT, dir, f), 'utf8'), c); } catch (e) { continue; }
    const T = c.window.LUCIDTR || {};
    const code = Object.keys(T)[0];
    if (code) packs.set(code, T[code]);
  }
  return { offered, packs, sources, dir };
}

function eon() {
  const src = read('eon-web/i18n/index.js');
  const offered = pairsFrom(arrayAfter(src, 'EONLANGS=')).filter((o) => o.code !== 'en');
  const packs = new Map();
  const dir = 'eon-web/i18n';
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!f.endsWith('.js') || ['index.js', 'provenance.js'].includes(f)) continue;
    const c = { window: {} };
    vm.createContext(c);
    try { vm.runInContext(fs.readFileSync(path.join(ROOT, dir, f), 'utf8'), c); } catch (e) { continue; }
    const T = c.window.EONTR || {};
    const code = Object.keys(T)[0] || f.replace('.js', '');
    packs.set(code, T[code] || T);
  }
  const any = [...packs.values()][0] || {};
  return { offered, packs, sources: Object.keys(any), dir };
}

function forgeSite() {
  const dir = 'forge-site/i18n';
  const packs = new Map();
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!f.endsWith('.json')) continue;
    packs.set(f.replace('.json', ''), JSON.parse(fs.readFileSync(path.join(ROOT, dir, f), 'utf8')));
  }
  /* The source list was UNKNOWN because these packs were said to be keyed by section identifiers as well
     as by English source strings, so a count would have measured identifiers it cannot translate. That is
     not what the packs hold: of the 107 keys with no space in them, 106 appear verbatim in the page
     templates, and the one that does not is `_meta`, which is bookkeeping rather than a string on screen.
     The remaining keys are sentences the page carries as text, plus eleven that the page's own script
     composes at runtime ("Added an empty page \"", "Site name is now \"") or writes with escaped
     newlines. Every key in the pack is a string a person can see, so every key but `_meta` is a slot. */
  const pages = ['index.html', '404.html', 'forge-open.js']
    .map((f) => { try { return fs.readFileSync(path.join(ROOT, dir, '..', f), 'utf8'); } catch { return ''; } }).join('');
  const sources = Object.keys(packs.get('ar') || packs.get('en') || {}).filter((k) => k !== '_meta');
  const verbatim = sources.filter((k) => pages.includes(k)).length;
  if (!verbatim) throw new Error('FORGE source list: none of the ' + sources.length + ' keys appear in the page templates, so this list is not the page');
  return { offered: [...packs.keys()].map((code) => ({ code, name: code })), packs, sources, dir, pickerNote: 'the picker is built from the pack directory' };
}

function cortexDesk() {
  const dir = 'cortex/desk-src/app/i18n';
  const packs = new Map();
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!f.endsWith('.json') || ['index.json', 'notice.json'].includes(f)) continue;
    packs.set(f.replace('.json', ''), JSON.parse(fs.readFileSync(path.join(ROOT, dir, f), 'utf8')));
  }
  const sources = Object.keys(packs.get('en') || {});
  return { offered: [...packs.keys()].map((code) => ({ code, name: code })), packs, sources, dir, pickerNote: 'no picker list found in the desk page, so the pack directory is the offer' };
}

/* The website tree. It ships beside the desktop launcher and carries its own copy of the packs, so it gets
   its own row: counted by the same rules as every other row, not by a different tool's rule, so the two
   CORTEX numbers can be compared. */
function cortexSite() {
  const dir = 'cortex/site-src/public/i18n';
  const packs = new Map();
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (!f.endsWith('.json') || ['index.json', 'notice.json'].includes(f)) continue;
    packs.set(f.replace('.json', ''), JSON.parse(fs.readFileSync(path.join(ROOT, dir, f), 'utf8')));
  }
  const sources = Object.keys(packs.get('en') || {});
  return { offered: [...packs.keys()].map((code) => ({ code, name: code })), packs, sources, dir, pickerNote: 'the picker is generated from the packs on disk, so the pack directory is the offer' };
}

/* Where each product declares locales it ships in English on purpose. */
const DECLARED_FILES = {
  PRISM: 'tools/release/prism-i18n-origin.json',
  LUCID: 'tools/release/lucid-web-i18n-origin.json',
  /* One declaration for both CORTEX trees: the locales it names are unfillable because the route has no
     code for them, which is a property of the language, not of the tree the packs sit in. */
  'CORTEX desk': 'cortex/desk-src/app/i18n-origin.json',
  'CORTEX site': 'cortex/desk-src/app/i18n-origin.json',
};

/* Exact source strings that are invariant across languages. A list, not a pattern: see the file's own note. */
const TOKEN_SOURCES = new Set(
  (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/release/i18n-token-sources.json'), 'utf8')).strings || []; } catch (e) { return []; } })(),
);

const PRODUCTS = [
  ['PRISM', prism],
  ['LUCID', lucid],
  ['EON', eon],
  ['FORGE site', forgeSite],
  ['CORTEX desk', cortexDesk],
  ['CORTEX site', cortexSite],
];

const PRODUCT_NAMES = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/release/i18n-product-names.json'), 'utf8')).products || []; } catch (e) { return []; } })();

let failed = 0;
const dump = {};
const offeredSets = [];
for (const [name, build] of PRODUCTS) {
  let p;
  try { p = build(); } catch (e) { console.log(`${name.padEnd(12)} RED    could not be read: ${String(e.message).slice(0, 80)}`); failed++; continue; }
  const dpath = DECLARED_FILES[name];
  if (dpath && fs.existsSync(path.join(ROOT, dpath))) {
    try {
      const r = JSON.parse(fs.readFileSync(path.join(ROOT, dpath), 'utf8'));
      if (r.declared_english_fallback && Array.isArray(r.declared_english_fallback.locales)) p.declared = r.declared_english_fallback.locales;
    } catch (e) { /* a broken origin record must not break the gate */ }
  }
  const { problems, info, slots } = judge(p);
  /* The headline and the dump are two views of one loop, and they have disagreed before: the dump listed 204
     cells for CORTEX while the headline said 182, and nobody noticed for weeks. Agreement is the assertion. */
  {
    const head = problems.find((x) => /slot\(s\) across/.test(x));
    const counted = head ? Number(head.match(/^(\d+)/)[1]) : 0;
    const dumped = Object.values(slots || {}).reduce((n, a) => n + a.length, 0);
    if (counted !== dumped) { console.log(`${name.padEnd(12)} RED    headline says ${counted} slot(s) and its own dump says ${dumped} - the two views disagree, so neither can be quoted`); failed++; }
  }
  dump[name] = slots;
  const verdict = problems.length ? 'RED' : 'PASS';
  if (problems.length) failed++;
  console.log(`${name.padEnd(12)} ${verdict.padEnd(6)} ${p.offered.length} offered, ${p.packs.size} pack(s), ${p.sources.length} source string(s)${p.pickerNote ? ' - ' + p.pickerNote : ''}`);
  for (const x of problems) console.log(`${''.padEnd(19)} FAIL  ${x}`);
  for (const x of info) console.log(`${''.padEnd(19)} note  ${x}`);
  offeredSets.push([name, new Set(p.offered.map((o) => o.code.split('-')[0]))]);
}

/* Divergences between products are information, never a failure: their lists differ today and converge later. */
console.log('\nDivergences (information, not failures):');
for (let i = 0; i < offeredSets.length; i++) {
  for (let j = i + 1; j < offeredSets.length; j++) {
    const [a, A] = offeredSets[i];
    const [b, B] = offeredSets[j];
    const onlyA = [...A].filter((c) => !B.has(c)).sort();
    const onlyB = [...B].filter((c) => !A.has(c)).sort();
    if (onlyA.length || onlyB.length) console.log(`  ${a} vs ${b}: ${a} has ${onlyA.length} not in ${b} (${onlyA.slice(0, 8).join(' ')}${onlyA.length > 8 ? ' ...' : ''}), ${b} has ${onlyB.length} not in ${a} (${onlyB.slice(0, 8).join(' ')}${onlyB.length > 8 ? ' ...' : ''})`);
  }
}
/* The Arabic tracking guard. A letter-spacing applied inside an RTL document pulls the cursive joins apart,
   so every stylesheet that sets tracking must neutralise it there. The check runs the rendered fixture rather
   than grepping for the rule, because a static read cannot see an inline declaration or an inherited one, and
   because a fixture that has never been seen failing proves nothing. It is a row in this gate so a future
   stylesheet cannot reintroduce the defect quietly. */
{
  const r = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'i18n_arabic_tracking.mjs')], { encoding: 'utf8' });
  const tail = String(r.stdout || '').trim().split('\n').filter(Boolean).slice(-1)[0] || String(r.stderr || '').trim().slice(0, 200);
  if (r.status !== 0) { failed++; console.log(`  FAIL  arabic tracking guard: ${tail}`); }
  else console.log(`  ok    arabic tracking guard: ${tail}`);
}
/* Arabic shaping. A monospace face gives every glyph its own cell, so an Arabic word rendered through one comes
   out as its isolated letters and cannot be read. That is the defect the tracking guard cannot reach, and it is
   measured rather than described: a shaped word is about 0.7 of the sum of its letters, monospace is 1.000. Every
   monospace surface in a product has to be classified as text (must shape, must carry an Arabic override) or as
   machine data (monospace is correct), so a new surface cannot arrive unclassified. */
{
  const r = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'i18n_arabic_shaping.mjs')], { encoding: 'utf8' });
  const lines = String(r.stdout || '').trim().split('\n').filter(Boolean);
  const bad = lines.filter((l) => /FAIL|UNCLASSIFIED|UNMEASURED|not measured|TEXT SURFACE with no Arabic override/.test(l));
  if (r.status !== 0) { failed++; console.log('  FAIL  arabic shaping: ' + (bad[0] || 'the shaping check failed').trim()); for (const l of bad.slice(1, 6)) console.log('        ' + l.trim()); }
  else console.log('  ok    arabic shaping: ' + lines[lines.length - 1].replace(/^ok: /, ''));
}
/* The Arabic face. Two things here are provable and one is not, and the row is wired on the two. It proves that
   the family the product names first is a face the product ships, actually loaded in a browser, and that it is
   not the generic fallback wearing the family's name. What it cannot prove is why the stack measures a little
   wider than the face alone: the shapes were compared pixel by pixel and they are the same face, so the ratio
   is printed as a warning and never fails the gate. A ratio that will not explain itself is a curiosity; a gate
   that waits for one teaches people to ignore the gate, which is the same failure as a red row nobody works on.
   A product with no measurable stack at all is a fail: nothing was proved, and that is the shape of a false green. */
{
  const r = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'i18n_arabic_faces.mjs'), '--json'], { encoding: 'utf8' });
  let rows = null;
  /* The instrument prints its rows as one JSON array and then a one-line summary; take the array, and if there
     is no array the row is a fail rather than an empty list that reads like a clean result. */
  const raw = String(r.stdout || '');
  const lo = raw.indexOf('['), hi = raw.lastIndexOf(']');
  try { rows = lo >= 0 && hi > lo ? JSON.parse(raw.slice(lo, hi + 1)) : null; } catch (e) { rows = null; }
  if (!Array.isArray(rows) || !rows.length) {
    failed++;
    console.log('  FAIL  arabic face: the face check produced no rows - ' + (String(r.stderr || '').trim().slice(0, 160) || 'no output'));
  } else {
    const byProduct = new Map();
    for (const row of rows) {
      if (!byProduct.has(row.product)) byProduct.set(row.product, []);
      byProduct.get(row.product).push(row);
    }
    const bad = [];
    const warn = [];
    for (const [product, list] of byProduct) {
      const good = list.filter((x) => x.ok && !x.unmeasured);
      if (!good.length) { bad.push(`${product}: no stack could be measured, so nothing about its Arabic face is proved`); continue; }
      for (const x of list) {
        if (x.ok && !x.unmeasured) {
          const ratio = x.widths && x.widths[1] ? x.widths[0] / x.widths[1] : null;
          if (ratio) warn.push(`${product} ${x.stack}: stack/face ${ratio.toFixed(3)} (not a criterion)`);
        } else if (x.unmeasured) warn.push(`${product} ${x.stack}: could not be measured - ${String(x.verdict || '').replace(/^COULD-NOT-MEASURE:?\s*/, '').slice(0, 90)}`);
        else bad.push(`${product} ${x.stack}: ${String(x.verdict || 'no shipped Arabic face proved').slice(0, 110)}`);
      }
    }
    if (bad.length) { failed++; console.log('  FAIL  arabic face: ' + bad[0]); for (const l of bad.slice(1, 6)) console.log('        ' + l); }
    else console.log(`  ok    arabic face: ${rows.length} stack(s) across ${byProduct.size} product(s) draw Arabic with a shipped face that is loaded and is not the generic fallback`);
    for (const w of warn.slice(0, 4)) console.log('        warn  ' + w);
    if (warn.length > 4) console.log(`        warn  ... ${warn.length - 4} more, see node tools/release/i18n_arabic_faces.mjs`);
  }
}
/* The slots this run counted, per product and locale, so a fill can be driven by the same list the gate
   measures. A fill that targets "everything equal to its key" and a gate that counts a narrower set will
   disagree, and the count then does not move however many cells are written. */
const dumpIdx = process.argv.indexOf('--dump-slots');
if (dumpIdx >= 0) {
  const out = process.argv[dumpIdx + 1];
  if (!out) { console.error('--dump-slots needs a path'); process.exit(2); }
  fs.writeFileSync(out, JSON.stringify(dump, null, 1));
  console.log('slots written: ' + out);
}
console.log(failed ? `\nVERDICT FAIL [i18n per product]: ${failed} product row(s) red` : '\nVERDICT PASS [i18n per product]');
process.exit(failed ? 1 : 0);
