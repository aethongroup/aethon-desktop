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
import path from 'node:path';
import http from 'node:http';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);
const DRY = has('dry-run'), SELFTEST = has('selftest');
const ROUTE = opt('route', process.env.I18N_FILL_ROUTE || '');
const BATCH = Number(opt('batch', 60));
const CONC = Number(opt('concurrency', 4));
const MAXREQ = Number(opt('max-requests', 1e9));
const STATE_PATH = opt('state', '/tmp/gemini-fill-state.json');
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
async function callRoute(url, code, strings) {
  const t0 = Date.now();
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'aethon-i18n-fill/1.0 (+https://aethongroup.com)' },
    body: JSON.stringify({ strings, source: 'en', target: code }),
  });
  const text = await r.text();
  let j = null; try { j = JSON.parse(text); } catch (e) { j = null; }
  const arr = Array.isArray(j) ? j : (j && (j.results || j.translations)) || null;
  return { status: r.status, ms: Date.now() - t0, arr, text };
}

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

async function runRoute(url, work, state) {
  let requests = 0;
  for (const item of work) {
    if (state.done[item.product + '/' + item.code]) continue;
    const batches = [];
    let cur = [];
    for (const k of item.gaps) {
      cur.push(k);
      if (cur.length >= BATCH) { batches.push(cur); cur = []; }
    }
    if (cur.length) batches.push(cur);
    /* never begin what the budget cannot finish */
    if (state.requests + requests + batches.length > MAXREQ) {
      console.log(`stop: ${item.product}/${item.code} needs ${batches.length} request(s) and the budget has ${MAXREQ - state.requests - requests} left`);
      state.stopped = { at: item.product + '/' + item.code, why: 'budget' };
      break;
    }
    let filled = 0, kept = 0;
    for (const batch of batches) {
      const strings = batch.map((k) => item.en[k]);
      const r = await callRoute(url, item.code, strings);
      requests++; state.requests++; state.cells += strings.length;
      state.log.push({ at: new Date().toISOString(), product: item.product, locale: item.code, cells: strings.length, status: r.status, ms: r.ms });
      const out = r.arr && r.arr.length === strings.length ? r.arr : null;
      const retry = [];
      for (let i = 0; i < batch.length; i++) {
        const k = batch[i];
        const got = out ? out[i] : null;
        const why = got == null ? 'unparseable' : checkCell(strings[i], typeof got === 'string' ? got : (got && got.out), item.allowed);
        if (!why) { if (!DRY && writeCell(item.file, k, got)) { filled++; state.written++; } continue; }
        /* A batch that came back unparseable or short is the model's formatting, not its verdict on the
           cell: retry that cell on its own once before believing it. A cell the guards rejected on its
           own merits (a dropped placeholder, a script leak, an echo) is not retried - the route already
           answered it, and asking again invites a different wrong answer. */
        if (why === 'unparseable' || why === 'empty') { retry.push({ k, src: strings[i], why }); continue; }
        kept++; state.kept++; state.reasons[why] = (state.reasons[why] || 0) + 1;
      }
      for (const r of retry) {
        const one = await callRoute(url, item.code, [r.src]);
        requests++; state.requests++; state.cells++;
        const got = one.arr && one.arr.length === 1 ? one.arr[0] : null;
        const val = typeof got === 'string' ? got : (got && got.out);
        const why2 = val == null ? r.why : checkCell(r.src, val, item.allowed);
        if (!why2) { if (!DRY && writeCell(item.file, r.k, val)) { filled++; state.written++; state.retried = (state.retried || 0) + 1; } continue; }
        kept++; state.kept++; state.reasons[why2] = (state.reasons[why2] || 0) + 1;
      }
      saveState(state);
    }
    state.done[item.product + '/' + item.code] = { filled, kept, gaps: item.gaps.length };
    console.log(`${item.product}/${item.code}: ${filled} written, ${kept} kept English of ${item.gaps.length}`);
    saveState(state);
  }
  return requests;
}

/* ---------- selftest: a fake route that plants every failure the guards exist for ---------- */
async function selftest() {
  const cases = [];
  const server = http.createServer((req, res) => {
    let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
      const { strings } = JSON.parse(b);
      const out = strings.map((s, i) => {
        if (i === 0) return String(s).replace(/\{[A-Za-z0-9_]+\}/, '1');          // dropped placeholder
        if (i === 1) return 'አስቀምط';                                               // script leak
        if (i === 2) return String(s);                                            // echo / identical
        if (i === 3) return 'Gespeichert {p}';                                    // clean: same token, right script
        return 'ok';
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ results: out }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/translate';
  const en = { a: 'Deleted {n} files', b: 'Save', c: 'Cancel', d: 'Saved {p}' };
  const allowed = new Set(['Latin', 'Ethiopic']);
  const got = [];
  const r = await callRoute(url, 'am', ['Deleted {n} files', 'Save', 'Cancel', 'Saved {p}']);
  for (let i = 0; i < 4; i++) got.push(checkCell(['Deleted {n} files', 'Save', 'Cancel', 'Saved {p}'][i], r.arr[i], allowed));
  cases.push(['dropped placeholder', got[0] === 'placeholder']);
  cases.push(['script leak', String(got[1]).startsWith('script')]);
  cases.push(['echo', got[2] === 'identical']);
  cases.push(['clean cell passes', got[3] === null]);
  /* an unparseable body is a null array, which must be a refusal and not an empty success */
  const bad = http.createServer((req, res) => { res.writeHead(200); res.end('not json at all'); });
  await new Promise((r2) => bad.listen(0, '127.0.0.1', r2));
  const r2 = await callRoute('http://127.0.0.1:' + bad.address().port + '/t', 'de', ['Save']);
  cases.push(['unparseable is not a clean run', r2.arr === null]);
  /* the filter: a bare name and a symbol string are never sent */
  cases.push(['name is not a translation job', !translatable('ORION') && !translatable('{n}') && !translatable('API') && !translatable('H.264')]);
  cases.push(['a sentence is', translatable('Welcome to ORION')]);
  server.close(); bad.close();
  let failed = 0;
  for (const [name, ok] of cases) { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) failed++; }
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
console.log(`fill: ${requests} request(s) this run, ${state.written} written in total, ${state.kept} kept English; reasons ${JSON.stringify(state.reasons)}`);
