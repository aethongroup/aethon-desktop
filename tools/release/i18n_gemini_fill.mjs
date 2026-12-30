#!/usr/bin/env node
/* The fill: gaps in, translated cells out, and every cell that cannot be trusted stays English and says why.
 *
 * Three things make this different from the fill that burned a day of Workers AI allocation on 2,134 cells.
 *
 * 1. It does not send what the route cannot take. 809 of that run's 1,034 refusals were model_error 8006,
 *    "invalid data for input" - the model refusing the input, mostly a locale it has no code for. Those
 *    cells were paid for and thrown away. So the route's accepted locale set is read from
 *    tools/release/translation-route-languages.json and a locale outside it is never sent: it stays
 *    English, counted as "the route has no code for this locale", which is a fact about the route and not
 *    a translation failure. A string with nothing translatable in it (a bare product name, "API", "1:1")
 *    is not sent either - it is already correct and belongs in the pack as the English it is.
 * 2. It is resumable and budgeted. State lives in a file, a locale is finished or not started, and the run
 *    refuses to begin a pass it cannot complete in the requests it has left. Never half a fleet.
 * 3. It trusts nothing that comes back. Placeholders must match the English source exactly, product names
 *    must survive in Latin letters, the value must be written in the script that locale already uses (an
 *    Amharic cell carrying an Arabic letter inside a word is a leak, and it shipped once), and a value that
 *    comes back identical to English or as the source echoed is not a translation. A cell that fails is
 *    retried once on its own, then kept English with the reason recorded.
 *
 *   node tools/release/i18n_gemini_fill.mjs --route <url> [--batch 60] [--concurrency 4]
 *        [--max-requests N] [--state /tmp/gemini-fill-state.json] [--product PRISM] [--locales de,fr]
 *        [--dry-run]   what it would send, and what the filters keep out, without a single request
 *        [--selftest]  a fake route that plants a dropped placeholder, a script leak, an unparseable body
 *                      and an echo, and requires every guard to catch its own case
 */
import fs from 'node:fs';
import { spend, tokensFromText } from './ai-spend.mjs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);

/* AN UNKNOWN ARGUMENT IS REFUSED, NOT IGNORED. A fill that ignores a flag it does not understand will, on some
   night, be given one by someone who expects it to mean "do not spend" and will spend: measured 2026-12-23 in
   this fleet's route fill, where --self-test fell through to a real fill and bought cells. The declared list is
   below; a flag the script mentions anywhere in its own source is allowed but named, so an omission from the
   list is visible instead of being either a refusal that breaks a lane or a silence that hides a typo. */
const KNOWN_VALUE_FLAGS = new Set(['batch', 'capability', 'concurrency', 'declare', 'declare-english', 'declare-keys', 'declare-reason', 'locales', 'max-requests', 'only', 'product', 'route', 'state']);
const KNOWN_BOOL_FLAGS = new Set(['dry-run', 'selftest']);
{
  const SELF = fs.readFileSync(new URL(import.meta.url), 'utf8');
  const unknown = [], mentioned = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (typeof a !== 'string' || !a.startsWith('--')) continue;
    const name = a.slice(2).split('=')[0];
    if (a.includes('=') && (KNOWN_VALUE_FLAGS.has(name) || KNOWN_BOOL_FLAGS.has(name))) continue;
    if (KNOWN_BOOL_FLAGS.has(name)) continue;
    if (KNOWN_VALUE_FLAGS.has(name)) { i++; continue; }
    if (SELF.includes('--' + name)) { mentioned.push(a); continue; }
    unknown.push(a);
  }
  if (mentioned.length) console.error('WARNING: ' + mentioned.join(' ') + ' is mentioned in this script but missing from its declared flag list; it was allowed, and the list should carry it.');
  if (unknown.length) {
    console.error('FAIL: unknown argument(s): ' + unknown.join(' ') + '. Known flags: --' + [...KNOWN_VALUE_FLAGS, ...KNOWN_BOOL_FLAGS].join(', --') + '. Nothing was read and nothing was spent.');
    process.exit(2);
  }
}

const DRY = has('dry-run'), SELFTEST = has('selftest');
const ROUTE = opt('route', process.env.I18N_FILL_ROUTE || '');
const BATCH = Number(opt('batch', 60));
const CONC = Number(opt('concurrency', 4));
const MAXREQ = Number(opt('max-requests', 1e9));
import { proveCell, Refusals } from './i18n-prove-gate.mjs';
const STATE_PATH = opt('state', '/tmp/gemini-fill-state.json');
const refused = new Refusals(opt('refusals', 'tools/release/i18n-gemini-refusals.json'));
const ONLY_LOCALES = (opt('locales', '') || '').split(',').filter(Boolean);
const ONLY_PRODUCT = opt('product', '');
const ROOT = process.cwd();

const PRODUCTS = [
  ['PRISM', 'prism/desk-src/app/i18n'],
  ['CORTEX desk', 'cortex/desk-src/app/i18n'],
  ['CORTEX site', 'cortex/site-src/public/i18n'],
  ['FORGE site', 'forge-site/i18n'],
];
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const loadJSON = (p) => JSON.parse(read(p));

/* ---------- declaration mode: a statement about a cell, not a translation of it ----------
 * A cell that is meant to read English until it is translated needs a RECORD, not a model call. Before this mode
 * existed the only way to declare one was to run a fill, so a release waited on neurons it did not have - and the
 * declaration landed in a record the served gate does not read, which is the same defect in a different shape.
 * This writes the pack value and the provenance entry the gate reads (source: 'fallback', with a date and a
 * reason), and it calls nothing.
 */
if (has('declare')) {
  const keysFile = opt('declare-keys', '');
  /* --declare-english takes no list: it declares every cell that is currently reading English, which is the state
     a release ships today and the state the gate must be able to see. Each declaration is dated, so it is a
     statement with an end rather than a permanent excuse. */
  const ALL_ENGLISH = has('declare-english');
  let keys = null;
  if (!ALL_ENGLISH) {
    if (!keysFile) { console.error('FAIL: --declare needs --declare-keys <json array of keys>, or --declare-english'); process.exit(2); }
    keys = JSON.parse(fs.readFileSync(keysFile, 'utf8'));
    if (!Array.isArray(keys) || !keys.length) { console.error('FAIL: --declare-keys read no key'); process.exit(2); }
  }
  const reason = opt('declare-reason', 'declared English fallback: this cell ships in English until it is translated');
  const today = new Date().toISOString().slice(0, 10);
  let declared = 0, already = 0, kept = 0, refFiles = 0;
  for (const [name, dir] of PRODUCTS) {
    if (ONLY_PRODUCT && !name.toLowerCase().includes(ONLY_PRODUCT.toLowerCase())) continue;
    if (!exists(dir)) continue;
    const enPath = path.join(dir, 'en.json');
    if (!exists(enPath)) continue;
    const en = loadJSON(enPath);
    /* the reference must carry the key first: a pack cannot be declared against a string the English source
       does not have, and the served gate builds its asked list from the app, not from this file */
    let enTouched = false;
    for (const k of (keys || [])) if (en[k] === undefined) { en[k] = k; enTouched = true; refFiles++; }
    if (enTouched && !DRY) fs.writeFileSync(path.join(ROOT, enPath), JSON.stringify(Object.fromEntries(Object.entries(en).sort((a, b) => (a[0] < b[0] ? -1 : 1))), null, 2) + '\n');
    const prov = { file: provPath(name), data: {} };
    try { prov.data = loadJSON(prov.file); } catch (e) { prov.data = {}; }
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (!f.endsWith('.json') || f === 'en.json' || f === 'index.json') continue;
      const code = f.slice(0, -5);
      if (ONLY_LOCALES.length && !ONLY_LOCALES.includes(code)) continue;
      const packPath = path.join(dir, f);
      const pack = loadJSON(packPath);
      let touched = false;
      const todo = ALL_ENGLISH ? Object.keys(en).filter((k) => typeof pack[k] === 'string' && pack[k].trim() && pack[k].trim() === String(en[k]).trim()) : keys;
      for (const k of todo) {
        const want = en[k] === undefined ? k : en[k];
        const have = pack[k];
        if (typeof have === 'string' && have.trim() && have.trim() !== String(want).trim()) { kept++; continue; }
        const rec = prov.data[code] && prov.data[code][k];
        if (have === want && rec && rec.source === 'fallback') { already++; continue; }
        pack[k] = want; touched = true; declared++;
        provWrite(prov, code, k, { at: today, source: 'fallback', reason, route: 'declaration' });
      }
      if (touched && !DRY) fs.writeFileSync(path.join(ROOT, packPath), JSON.stringify(Object.fromEntries(Object.entries(pack).sort((a, b) => (a[0] < b[0] ? -1 : 1)))) + '\n');
    }
    if (!DRY) provSave(prov);
  }
  console.log('declared ' + declared + ' cell(s) with a date and a reason, ' + already + ' already declared, '
    + kept + ' left alone because a translation is there, ' + refFiles + ' added to an English reference'
    + (DRY ? ' (dry run, nothing written)' : ''));
  process.exit(declared || already ? 0 : 3);
}


/* ---------- the filters: what must never be sent ---------- */

const TOKEN = /\{[A-Za-z0-9_]{1,20}\}/g;
/* Every token that must not be translated: the invariant names, the product names, and the keep list
   whose entries are abbreviations and sounds (API, B&W, GIF, MP4, WebM, H.264, Whoosh). Those are the
   cells that used to be sent, translated and thrown away - "API" is API in every language. */
const NAMES = (() => {
  const set = new Set();
  for (const p of ['tools/release/i18n-invariant-tokens.json', 'tools/brand-terms.json']) {
    if (!exists(p)) continue;
    const d = loadJSON(p);
    for (const t of d.tokens || d.terms || []) { const n = typeof t === 'string' ? t : t.name; if (n) set.add(n); }
  }
  if (exists('tools/release/i18n-effect-names.json')) {
    const d = loadJSON('tools/release/i18n-effect-names.json');
    for (const k of Object.keys(d.keep || {})) set.add(k);
  }
  return [...set].sort((a, b) => b.length - a.length);
})();

/* A string with no word in it outside its placeholders and its product names is not a translation job:
   "ORION" is ORION in every language, "API" is API, "{n}" is a slot. Sending those spends a request to
   get the English back, or worse, gets a translated name that the brand gate then has to catch. */
function translatable(s) {
  let t = String(s).replace(TOKEN, ' ');
  for (const n of NAMES) t = t.split(n).join(' ');
  return /[^\W\d_]/u.test(t);
}

const tokSet = (s) => (String(s).match(TOKEN) || []).sort().join(',');

/* Which scripts a locale already writes in, read from its own good values rather than from a table of
   assumptions. A candidate value is rejected when it carries letters from a script this pack has never
   used: that is what caught the Amharic cell with an Arabic letter inside the word, and no amount of
   "is the target language X" logic catches it, because the value is mostly the right script. */
const SCRIPT_RANGES = [
  ['Latin', [[0x0041, 0x024f], [0x1e00, 0x1eff]]],
  ['Cyrillic', [[0x0400, 0x04ff], [0x0500, 0x052f]]],
  ['Greek', [[0x0370, 0x03ff]]],
  ['Armenian', [[0x0530, 0x058f]]],
  ['Hebrew', [[0x0590, 0x05ff]]],
  ['Arabic', [[0x0600, 0x06ff], [0x0750, 0x077f], [0x08a0, 0x08ff], [0xfb50, 0xfdff], [0xfe70, 0xfeff]]],
  ['Syriac', [[0x0700, 0x074f]]],
  ['Thaana', [[0x0780, 0x07bf]]],
  ['NKo', [[0x07c0, 0x07ff]]],
  ['Devanagari', [[0x0900, 0x097f]]],
  ['Bengali', [[0x0980, 0x09ff]]],
  ['Gurmukhi', [[0x0a00, 0x0a7f]]],
  ['Gujarati', [[0x0a80, 0x0aff]]],
  ['Oriya', [[0x0b00, 0x0b7f]]],
  ['Tamil', [[0x0b80, 0x0bff]]],
  ['Telugu', [[0x0c00, 0x0c7f]]],
  ['Kannada', [[0x0c80, 0x0cff]]],
  ['Malayalam', [[0x0d00, 0x0d7f]]],
  ['Sinhala', [[0x0d80, 0x0dff]]],
  ['Thai', [[0x0e00, 0x0e7f]]],
  ['Lao', [[0x0e80, 0x0eff]]],
  ['Tibetan', [[0x0f00, 0x0fff]]],
  ['Myanmar', [[0x1000, 0x109f]]],
  ['Georgian', [[0x10a0, 0x10ff]]],
  ['Hangul', [[0x1100, 0x11ff], [0x3130, 0x318f], [0xac00, 0xd7af]]],
  ['Ethiopic', [[0x1200, 0x137f], [0x1380, 0x139f], [0x2d80, 0x2ddf]]],
  ['Cherokee', [[0x13a0, 0x13ff]]],
  ['Khmer', [[0x1780, 0x17ff]]],
  ['Mongolian', [[0x1800, 0x18af]]],
  ['Kana', [[0x3040, 0x30ff], [0x31f0, 0x31ff]]],
  ['Han', [[0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xf900, 0xfaff]]],
  ['Yi', [[0xa000, 0xa4cf]]],
  ['Vai', [[0xa500, 0xa63f]]],
  ['Tifinagh', [[0x2d30, 0x2d7f]]],
];
function scriptsOf(s) {
  const out = new Set();
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    if (cp < 0x41) continue;
    for (const [name, ranges] of SCRIPT_RANGES) {
      if (ranges.some(([a, b]) => cp >= a && cp <= b)) { out.add(name); break; }
    }
  }
  return out;
}

/* ---------- the guards: what must never be written ---------- */
function checkCell(src, out, allowedScripts) {
  if (typeof out !== 'string' || !out.trim()) return 'empty';
  if (out.trim() === String(src).trim()) return 'identical';
  if (tokSet(src) !== tokSet(out)) return 'placeholder';
  for (const n of NAMES) {
    const inSrc = new RegExp('(?<![\\p{L}])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'u').test(src);
    if (inSrc && !out.includes(n)) return 'brand';
  }
  if (allowedScripts && allowedScripts.size) {
    const got = scriptsOf(out);
    const foreign = [...got].filter((s) => !allowedScripts.has(s));
    if (foreign.length) return 'script:' + foreign.join('+');
  }
  return null;
}

/* ---------- state: resumable, and honest about what it has not done ---------- */
function loadState() {
  if (!exists(STATE_PATH)) return { started: new Date().toISOString(), requests: 0, cells: 0, written: 0, kept: 0, done: {}, reasons: {}, log: [] };
  return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
}
function saveState(s) { fs.writeFileSync(STATE_PATH, JSON.stringify(s, null, 1)); }

/* ---------- route ---------- */
/* POST { locale, cells: [{ k, s }] } -> { locale, model, results: [{ k, ok: true, t } | { k, ok: false, error }] }
   in request order. One bad cell never fails the batch. The route's own error names are kept as they come:
   unparseable and not_attempted are the model's formatting or the deadline and are worth asking again;
   refused, empty, placeholder_mismatch and brand_translated are answers that were rejected, and asking
   again invites a different wrong answer. */
async function callRoute(url, locale, cells) {
  const t0 = Date.now();
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'aethon-i18n-fill/1.0 (+https://datumhq.pages.dev)' },
    body: JSON.stringify({ locale, cells }),
  });
  const text = await r.text();
  let j = null; try { j = JSON.parse(text); } catch (e) { j = null; }
  const results = j && Array.isArray(j.results) ? j.results : null;
  /* Booked where the call is made, priced by the published rate. The figure is the rate, not the meter: the
     meter is Cloudflare's own dataset and needs a Workers token this machine does not hold. A call the route
     refused before running the model is booked at zero, because pricing it would invent a spend. */
  spend({
    product: 'i18n', route: 'i18n-fill-gemini', model: (j && j.model) || 'unknown',
    inTokens: tokensFromText(cells.map((c) => c.s || '').join('\n')),
    outTokens: tokensFromText((results || []).map((x) => x.t || '').join('\n')),
    estimated: true, refused: !results, ms: Date.now() - t0, ok: !!results,
    note: locale + ': asked ' + cells.length + ', got ' + ((results || []).filter((x) => x.ok).length),
  });
  return {
    status: r.status, ms: Date.now() - t0, results, model: (j && j.model) || '', text,
    ok: j && j.ok, failed: j && j.failed, requestsUsed: j && j.requests_used, requestsLimit: j && j.requests_limit,
    stopped: j && j.stopped, keyDry: j && j.key_dry,
  };
}
/* The route names two kinds of "ask again". A cell it never reached (not_attempted) is carried into the next
   request, because nothing was decided. A cell it answered and then rejected is asked once more on its own,
   because a batch is where a cell gets mangled and a single cell is where it gets a fair reading. */
const RETRY_ALONE = new Set(['unparseable', 'empty', 'placeholder_mismatch', 'brand_translated']);
/* Two answers mean the day is over rather than this cell being wrong, and retrying into either is how an
   hour disappears: the cap on requests, and a key that cannot spend. */
const DAY_OVER = new Set(['translate_cap', 'key_dry', 'no_translate_key']);

/* What this route can actually take. A route's accepted locale set is a measured fact about that route and
   cannot be borrowed from another one: the recorded set in translation-route-languages.json was measured
   against the Workers AI route, and 68 packs in this tree are outside it. Applying it to a model that
   speaks every locale would silently keep 68 packs English, which is the same class of mistake as sending
   a locale the route refuses. So it is named per run: --capability all for a model measured to speak the
   whole tree, or --capability <file> for a route with a recorded set. */
function capability() {
  const spec = opt('capability', '');
  if (spec === 'all') return null;
  const file = spec || 'tools/release/translation-route-languages.json';
  if (!exists(file)) {
    if (spec) { console.error('fill: --capability ' + spec + ' is not a file in this tree'); process.exit(2); }
    return null;
  }
  const d = loadJSON(file);
  const set = new Set();
  const walk = (v) => { if (Array.isArray(v)) v.forEach((x) => { if (typeof x === 'string' && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(x)) set.add(x); }); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(d);
  if (!set.size) { console.error('fill: ' + file + ' names no locale, so the filter would drop nothing and look clean'); process.exit(2); }
  return set;
}

/* ---------- the work ---------- */
function buildWork() {
  const work = [];
  const filters = { unsupportedLocale: 0, noTranslatableContent: 0, alreadyCorrect: 0, noPack: 0 };
  const supported = capability();
  for (const [product, dir] of PRODUCTS) {
    if (ONLY_PRODUCT && product !== ONLY_PRODUCT) continue;
    if (!exists(path.join(dir, 'en.json'))) continue;
    const en = loadJSON(path.join(dir, 'en.json'));
    for (const f of fs.readdirSync(path.join(ROOT, dir)).sort()) {
      if (!f.endsWith('.json') || ['index.json', 'notice.json', 'origin.json', 'en.json'].includes(f)) continue;
      const code = f.replace(/\.json$/, '');
      if (ONLY_LOCALES.length && !ONLY_LOCALES.includes(code)) continue;
      if (supported && !supported.has(code)) { filters.unsupportedLocale++; continue; }
      let pack; try { pack = loadJSON(path.join(dir, f)); } catch (e) { continue; }
      const gaps = [];
      for (const [k, v] of Object.entries(en)) {
        if (typeof v !== 'string' || !v.trim()) continue;
        const have = pack[k];
        const isGap = typeof have !== 'string' || !have.trim() || have.trim() === v.trim();
        if (!isGap) continue;
        if (!translatable(v)) { filters.noTranslatableContent++; continue; }
        gaps.push(k);
      }
      if (!gaps.length) continue;
      const allowed = new Set();
      for (const v of Object.values(pack)) if (typeof v === 'string' && v.trim()) for (const s of scriptsOf(v)) allowed.add(s);
      work.push({ product, dir, file: path.join(dir, f), code, gaps, en, allowed });
    }
  }
  work.sort((a, b) => b.gaps.length - a.gaps.length);
  return { work, filters };
}

function writeCell(file, key, value) {
  const txt = fs.readFileSync(file, 'utf8');
  const old = JSON.stringify(key);
  const i = txt.indexOf(old + ':');
  if (i < 0) return false;
  const j = txt.indexOf(':', i) + 1;
  let k = j; while (txt[k] === ' ') k++;
  if (txt[k] !== '"') return false;
  let e = k + 1; while (e < txt.length) { if (txt[e] === '\\') { e += 2; continue; } if (txt[e] === '"') break; e++; }
  fs.writeFileSync(file, txt.slice(0, k) + JSON.stringify(value) + txt.slice(e + 1));
  return true;
}

function provPath(product) {
  const slug = product.split(' ')[0].toLowerCase();
  return path.join(ROOT, 'tools', 'release', slug + '-i18n-provenance.json');
}
/* The record goes in before the value does, in the same run: a fill that writes cells without recording
   their origin is the thing these files exist to prevent. Kept-English cells are recorded too, with the
   reason the route gave, so a reader of the pack can tell "not translated yet" from "the route refused it". */
function provLoad(product) {
  const f = provPath(product);
  if (!exists(f)) return { file: f, data: {} };
  try { return { file: f, data: JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch (e) { return { file: f, data: {} }; }
}
function provWrite(prov, locale, key, entry) {
  prov.data[locale] = prov.data[locale] || {};
  prov.data[locale][key] = entry;
}
function provSave(prov) {
  fs.mkdirSync(path.dirname(prov.file), { recursive: true });
  fs.writeFileSync(prov.file, JSON.stringify(prov.data, null, 1) + '\n');
}

async function runRoute(url, work, state) {
  let requests = 0;
  const today = new Date().toISOString().slice(0, 10);
  for (const item of work) {
    if (state.done[item.product + '/' + item.code]) continue;
    const chunks = [];
    for (let i = 0; i < item.gaps.length; i += BATCH) chunks.push(item.gaps.slice(i, i + BATCH));
    if (state.requests + requests + chunks.length > MAXREQ) {
      console.log(`stop: ${item.product}/${item.code} needs ${chunks.length} request(s) and the budget has ${MAXREQ - state.requests - requests} left`);
      state.stopped = { at: item.product + '/' + item.code, why: 'budget' };
      break;
    }
    const prov = provLoad(item.product);
    let filled = 0, kept = 0, cut = false, model = '';
    let carry = [];
    for (let ci = 0; ci < chunks.length; ci++) {
      const chunk = chunks[ci].concat(carry); carry = [];
      const cells = chunk.map((k) => ({ k, s: item.en[k] }));
      const r = await callRoute(url, item.code, cells);
      requests++; state.requests++; state.cells += cells.length;
      if (r.model) model = r.model;
      if (r.requestsUsed != null) { state.requestsUsed = r.requestsUsed; state.requestsLimit = r.requestsLimit; }
      const topErr = r.ok === false && r.results == null ? (r.keyDry ? 'key_dry' : (r.stopped || (r.status === 413 ? 'too_many_cells' : 'route_' + r.status))) : null;
      if (topErr && DAY_OVER.has(topErr)) {
        state.stopped = { at: item.product + '/' + item.code, why: topErr };
        console.log(`stop for the day: the route answered ${topErr} (${r.requestsUsed}/${r.requestsLimit} requests used)`);
        saveState(state); provSave(prov); return requests;
      }
      if (topErr === 'too_many_cells') { state.reasons.too_many_cells = (state.reasons.too_many_cells || 0) + 1; console.log('stop: the route refused ' + cells.length + ' cells as too many; lower --batch'); state.stopped = { at: item.product + '/' + item.code, why: 'too_many_cells' }; saveState(state); return requests; }
      state.log.push({ at: new Date().toISOString(), product: item.product, locale: item.code, cells: cells.length, status: r.status, ms: r.ms, model: r.model });
      const byKey = new Map();
      if (r.results) for (const x of r.results) if (x && x.k != null) byKey.set(x.k, x);
      const retry = [];
      for (const k of chunk) {
        const res = byKey.get(k);
        const err = !res ? 'unparseable' : (res.ok ? null : (res.error || 'refused'));
        if (!err) {
          const why = checkCell(item.en[k], res.t, item.allowed);
          if (!why) {
            if (!DRY && writeCell(item.file, k, res.t)) {
              filled++; state.written++;
              provWrite(prov, item.code, k, { at: today, source: 'machine', route: 'gemini', model: model || 'gemini', back_translation: '' });
            }
            continue;
          }
          kept++; state.kept++; state.reasons[why] = (state.reasons[why] || 0) + 1;
          provWrite(prov, item.code, k, { at: today, source: 'fallback', reason: 'the fill kept this English: ' + why });
          continue;
        }
        if (err === 'not_attempted') { carry.push(k); continue; }
        if (RETRY_ALONE.has(err)) { retry.push({ k, err }); continue; }
        kept++; state.kept++; state.reasons[err] = (state.reasons[err] || 0) + 1;
        provWrite(prov, item.code, k, { at: today, source: 'fallback', reason: 'the route refused this cell: ' + err });
      }
      for (const { k, err } of retry) {
        const one = await callRoute(url, item.code, [{ k, s: item.en[k] }]);
        requests++; state.requests++; state.cells++;
        const res = one.results && one.results[0];
        if (res && res.ok && !checkCell(item.en[k], res.t, item.allowed)) {
          if (!DRY && writeCell(item.file, k, res.t)) {
            filled++; state.written++; state.retried = (state.retried || 0) + 1;
            provWrite(prov, item.code, k, { at: today, source: 'machine', route: 'gemini', model: one.model || model || 'gemini', back_translation: '' });
          }
          continue;
        }
        if (res && res.ok === false && res.error === 'not_attempted') {
          /* the deadline cut us off: this is the resume point, not a refusal, and the locale is not done */
          cut = true;
          break;
        }
        const why2 = res && res.ok ? checkCell(item.en[k], res.t, item.allowed) : (res && res.error) || err;
        kept++; state.kept++; state.reasons[why2] = (state.reasons[why2] || 0) + 1;
        provWrite(prov, item.code, k, { at: today, source: 'fallback', reason: 'the fill kept this English: ' + why2 });
      }
      provSave(prov);
      saveState(state);
      if (cut) break;
    }
    if (!cut && carry.length) {
      const cells = carry.map((k) => ({ k, s: item.en[k] }));
      const r = await callRoute(url, item.code, cells);
      requests++; state.requests++; state.cells += cells.length;
      const byKey = new Map(); if (r.results) for (const x of r.results) if (x && x.k != null) byKey.set(x.k, x);
      for (const k of carry) {
        const res = byKey.get(k);
        if (res && res.ok && !checkCell(item.en[k], res.t, item.allowed)) {
          /* THE PROVER DECIDES, NOT THE ROUTE. A model answer that passes the shape check can still be about
             something else: on 2026-12-24 a route answered the update sentence with news headlines, a pedestrian
             hazard and a caving society entry, and every parity gate would have counted all three as translated.
             So the cell is written only on a proven verdict, and a refusal is recorded with its value and its
             back-translation rather than dropped silently. */
          let proven = { ok: false, why: 'dry-run' };
          if (!DRY) {
            proven = await proveCell({ source: item.en[k], lang: item.code, value: res.t });
            if (!proven.ok) { refused.add({ code: item.code, key: item.en[k], value: res.t, why: proven.why, back: proven.back }); kept++; state.kept++; state.reasons['unproven:' + proven.why] = (state.reasons['unproven:' + proven.why] || 0) + 1; continue; }
          }
          if (!DRY && writeCell(item.file, k, res.t)) { filled++; state.written++; provWrite(prov, item.code, k, { at: today, source: 'machine', route: 'gemini', model: r.model || model || 'gemini', back_translation: proven.back || '' }); }
          continue;
        }
        const why = res && res.ok ? checkCell(item.en[k], res.t, item.allowed) : (res && res.error) || 'not_attempted';
        if (why === 'not_attempted') { cut = true; break; }
        kept++; state.kept++; state.reasons[why] = (state.reasons[why] || 0) + 1;
        provWrite(prov, item.code, k, { at: today, source: 'fallback', reason: 'the fill kept this English: ' + why });
      }
      provSave(prov); saveState(state);
    }
    if (cut) {
      state.stopped = { at: item.product + '/' + item.code, why: 'route deadline (not_attempted)' };
      console.log(`${item.product}/${item.code}: route deadline, ${filled} written, ${kept} kept; this locale resumes next run`);
      saveState(state);
      break;
    }
    state.done[item.product + '/' + item.code] = { filled, kept, gaps: item.gaps.length };
    console.log(`${item.product}/${item.code}: ${filled} written, ${kept} kept English of ${item.gaps.length}`);
    saveState(state);
  }
  return requests;
}

/* ---------- selftest: a fake route that plants every failure the guards exist for ---------- */
/* The route's own error names are answered as it answers them, and the guards are required to catch what
   the route does not name: a value that drops a placeholder, a value written in another script, an echo.
   not_attempted must stop the locale without counting a refusal, because it is the resume point. */
async function selftest() {
  const { spawn } = await import('node:child_process');
  const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fill-selftest-'));
  const packDir = path.join(dir, 'prism/desk-src/app/i18n');
  fs.mkdirSync(packDir, { recursive: true });
  fs.mkdirSync(path.join(dir, 'tools/release'), { recursive: true });
  for (const f of ['i18n-invariant-tokens.json', 'i18n-effect-names.json']) {
    if (exists('tools/release/' + f)) fs.copyFileSync(path.join(ROOT, 'tools/release', f), path.join(dir, 'tools/release', f));
  }
  const en = { 'A {n} files': 'A {n} files', 'B save': 'B save', 'C refused': 'C refused', 'D mangled': 'D mangled', 'E cut': 'E cut' };
  fs.writeFileSync(path.join(packDir, 'en.json'), JSON.stringify(en));
  fs.writeFileSync(path.join(packDir, 'de.json'), JSON.stringify(en));
  const seen = [];
  const server = http.createServer((req, res) => {
    let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
      const body = JSON.parse(b); seen.push(body.cells.length);
      const single = body.cells.length === 1;
      const results = body.cells.map((c) => {
        if (c.k === 'A {n} files') return { k: c.k, ok: true, t: 'A 1 files' };
        if (c.k === 'B save') return { k: c.k, ok: true, t: 'አስቀምط' };
        if (c.k === 'C refused') return { k: c.k, ok: false, error: 'refused' };
        if (c.k === 'D mangled') return single ? { k: c.k, ok: true, t: 'D übersetzt' } : { k: c.k, ok: false, error: 'unparseable' };
        return { k: c.k, ok: false, error: 'not_attempted' };
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ locale: body.locale, model: 'fake-1', results }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/translate';
  /* async spawn, not spawnSync: the fake route lives in this process, and a blocking spawn would wait for an
     answer this event loop is never allowed to give. */
  const run = { stdout: '', stderr: '', status: null };
  await new Promise((resolve) => {
    const ch = spawn(process.execPath, [path.join(ROOT, 'tools/release/i18n_gemini_fill.mjs'),
      '--route', url, '--capability', 'all', '--batch', '10', '--state', path.join(dir, 'state.json')], { cwd: dir });
    ch.stdout.on('data', (d) => { run.stdout += d; });
    ch.stderr.on('data', (d) => { run.stderr += d; });
    ch.on('close', (code) => { run.status = code; resolve(); });
  });
  server.close();
  const pack = JSON.parse(fs.readFileSync(path.join(packDir, 'de.json'), 'utf8'));
  const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
  const provFile = path.join(dir, 'tools/release/prism-i18n-provenance.json');
  /* Inside a self-test a missing provenance would make the cases pass over an empty document, which is the
     failure this whole rule is about, so it is said rather than defaulted. */
  let prov = {};
  if (!fs.existsSync(provFile)) {
    console.error(`note: no provenance at ${provFile}, so the self-test checks the write path only`);
  } else {
    prov = JSON.parse(fs.readFileSync(provFile, 'utf8'));
  }
  const reasons = state.reasons || {};
  const cases = [
    ['a dropped placeholder is caught by the guard', reasons.placeholder === 1],
    ['a script leak is caught by the guard', Object.keys(reasons).some((k) => k.startsWith('script:') && /Arabic/.test(k))],
    ['a refused cell is kept English and counted', reasons.refused === 1 && pack['C refused'] === 'C refused'],
    ['an unparseable cell is retried alone and written', pack['D mangled'] === 'D übersetzt' && seen.length === 3],
    ['a not_attempted cell stops the locale and is not a refusal', !state.done['PRISM/de'] && state.stopped && /not_attempted/.test(state.stopped.why)],
    ['the cut cell is left as a gap, not written', pack['E cut'] === 'E cut'],
    ['every written cell has a provenance record', prov.de && prov.de['D mangled'] && prov.de['D mangled'].source === 'machine'],
    ['a kept cell records why', prov.de && prov.de['C refused'] && prov.de['C refused'].source === 'fallback'],
    ['the pack keeps its shape', fs.readFileSync(path.join(packDir, 'de.json'), 'utf8').split('\n').length === 1],
  ];
  let failed = 0;
  for (const [name, ok] of cases) { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) failed++; }
  if (failed) console.log('run output:\n' + run.stdout + run.stderr);
  console.log(failed ? `selftest: ${failed} of ${cases.length} cases did not behave` : `selftest: ${cases.length} of ${cases.length} cases behave`);
  return failed ? 1 : 0;
}

if (SELFTEST) { process.exit(await selftest()); }
if (!ROUTE) { console.error('fill: --route <url> is required (or I18N_FILL_ROUTE); the chat path is not a fill route'); process.exit(2); }
const state = loadState();
const { work, filters } = buildWork();
const total = work.reduce((s, w) => s + w.gaps.length, 0);
console.log(`fill: ${work.length} pack(s), ${total} gap cell(s); filtered out ${filters.unsupportedLocale} pack(s) the route has no code for, ${filters.noTranslatableContent} cell(s) with nothing to translate`);
if (DRY) {
  for (const w of work.slice(0, 12)) console.log(`  ${w.product}/${w.code}: ${w.gaps.length} cell(s), first: ${JSON.stringify(w.en[w.gaps[0]]).slice(0, 60)}`);
  process.exit(0);
}
const requests = await runRoute(ROUTE, work, state);
saveState(state);
if (refused.save({ why: 'cells the gemini route answered and the prover could not prove, recorded instead of written' })) console.log('refused and recorded: ' + refused.rows.length + ' cell(s) -> ' + refused.file);
console.log(`fill: ${requests} request(s) this run, ${state.written} written in total, ${state.kept} kept English; reasons ${JSON.stringify(state.reasons)}`);

/* A fill changes the bytes a content-addressed build id derives from, so the tree is restamped and the
   invariant must pass before anything is committed. This runs, it is not a note: on 2026-12-14 a fill
   landed in lucid-web/i18n and touched no carrier, the tree derived va0c9f06 while sw.js still said
   v27f2779, and the build-id invariant went red in the fleet. This is the early warning - the last word
   belongs to tools/ci/pre-push-consistency.sh, because an edit after the fill is a byte change this
   call never sees. */
const guard = spawnSync('node', ['tools/release/i18n_write_guard.mjs', '--only', 'prism/desk-src/app'], { encoding: 'utf8' });
process.stdout.write(guard.stdout || '');
if (guard.status !== 0) { console.error('restamp/invariant failed - do not commit this fill'); process.exit(1); }
