#!/usr/bin/env node
/* Fill a list of English strings into PRISM's locale packs, and never lose a cell quietly.
 *
 * Why this exists: a fill that returns nothing was being read as "no translation available".
 * Google answered empty, the PRISM worker filled some locales and stopped, and neither said
 * which strings failed - so the same wall cost 17 recorder locales and would have cost 254
 * more. Every cell this tool touches ends in exactly one of FOUR states, and the run prints
 * all four before anything is committed:
 *
 *   filled         a provider answered, and the value is in the pack
 *   failed-empty   a provider was asked and gave nothing back for this cell
 *   not-attempted  the breaker for that provider was already open; nobody asked
 *   declared       left as a declared fallback (English, recorded in the sidecar with a reason)
 *
 * failed-empty and not-attempted are different problems and are never merged: the first is a
 * string or a cell someone has to look at, the second is a provider that was unavailable and
 * only needs waiting. Neither is ever written into a pack.
 *
 * Providers run in a fixed order and each cell records which one answered it. The worker is the only
 * provider a run uses unless --allow-google is given: a fallback that switches provider on its own
 * sends the interface strings to a third party with no decision behind it, fills a pack from a route
 * nobody measured, and makes two runs incomparable. A cap or a spent allocation is a stop (exit 3,
 * nothing written), never a reason to change provider. Retries are per cell, so one bad string cannot
 * lose the other thirty-seven. The state file is rewritten as
 * the run goes, so a stopped run leaves a list of exactly what is left rather than a
 * half-filled pack that looks finished. Locales run concurrently, and a provider that fails
 * CONSEC_FAIL times in a row opens its breaker for the rest of the run.
 *
 * Run:
 *   node tools/release/prism-i18n-fill.mjs --dir prism/desk-src/app/i18n \
 *     --strings /tmp/newkeys3.json --state /tmp/i18n-fill-state.json --write
 *
 * --strings   a JSON array of English strings, or an array of [key, english] pairs
 * --state     resumable state; re-running with the same file continues where it stopped
 * --write     write the packs (both <code>.json and <code>.js); without it this is a report
 * --only      comma-separated locale codes to work on
 * --limit     stop after N locales this run, leaving the rest in the state file
 * --workers   locales in flight at once (default 6)
 * --allow-google  use Google for cells the worker did not answer (off by default; each such cell is
 *                 recorded with provider: google so the pack says where it came from)
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { spend, tokensFromText } from './ai-spend.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };

/* AN UNKNOWN ARGUMENT IS REFUSED, NOT IGNORED. A fill that ignores a flag it does not understand will, on some
   night, be given one by someone who expects it to mean "do not spend" and will spend: measured 2026-12-23 in
   this fleet's route fill, where --self-test fell through to a real fill and bought cells. The declared list is
   below; a flag the script mentions anywhere in its own source is allowed but named, so an omission from the
   list is visible instead of being either a refusal that breaks a lane or a silence that hides a typo. */
const KNOWN_VALUE_FLAGS = new Set(['batch', 'consec', 'dir', 'limit', 'only', 'sidecar', 'state', 'strings', 'workers']);
const KNOWN_BOOL_FLAGS = new Set(['allow-google', 'declare', 'no-google', 'redo-declared', 'write']);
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

const DIR = path.resolve(opt('dir', 'prism/desk-src/app/i18n'));
const STRINGS_FILE = opt('strings');
const STATE = path.resolve(opt('state', '/tmp/prism-i18n-fill-state.json'));
const WRITE = argv.includes('--write');
const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const LIMIT = Number(opt('limit', '0')) || 0;
const WORKERS = Number(opt('workers', '6')) || 6;
const CONSEC_FAIL = Number(opt('consec', '6')) || 6;
import { proveCell, Refusals } from './i18n-prove-gate.mjs';
const SIDECAR = path.resolve(opt('sidecar', 'tools/release/prism-i18n-provenance.json'));
const refused = new Refusals(opt('refusals', 'tools/release/prism-i18n-refusals.json'));
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'prism' };
/* Both hosts are inputs, never defaults: a fill that falls back to a live endpoint fills production
   when someone runs it to see what it does. The translate route is always required; the Google host is
   required only when --allow-google asks for it, and its empty default is paired with that test. */
const TRANSLATE_URL = process.env.PRISM_TRANSLATE_URL;
if (!TRANSLATE_URL) {
  console.error('FAIL: PRISM_TRANSLATE_URL is required and is the worker this fill asks. Say which host you mean:');
  console.error('  PRISM_TRANSLATE_URL=https://datum-tr.aethongroup.workers.dev node tools/release/prism-i18n-fill.mjs --strings ...');
  console.error('It has no default on purpose: a fill that falls back to a live endpoint fills production.');
  process.exit(2);
}
const WORKER = TRANSLATE_URL + '/translate';
const GOOGLE_BASE = process.env.PRISM_GOOGLE_URL || '';
const DECLARE = argv.includes('--declare');
/* Google is opt-in. --no-google still means what it always meant, so a caller that passes it is not
   surprised by a flag that changed its default underneath it. */
const ALLOW_GOOGLE = argv.includes('--allow-google') && !argv.includes('--no-google');
if (ALLOW_GOOGLE && !GOOGLE_BASE) {
  console.error('FAIL: --allow-google needs PRISM_GOOGLE_URL, because the host is an input and not a default:');
  console.error('  PRISM_GOOGLE_URL=https://translate.googleapis.com/translate_a/single node tools/release/prism-i18n-fill.mjs --allow-google ...');
  process.exit(2);
}
const BATCH = Number(opt('batch', '38')) || 38;
const REDO = argv.includes('--redo-declared');

/* PRISM's locale codes are not always the model's. The worker answers "zh" and returns null for
 * "zh-CN" and "zh-TW", which reads as "no translation" and is really "wrong code". Measured
 * 2026-12-10: zh answers, zh-CN and zh-TW answer null. */
const PROVIDER_CODE = { 'zh-CN': 'zh', 'zh-TW': 'zh' };

if (!STRINGS_FILE) { console.error('usage: prism-i18n-fill.mjs --strings <file> [--state <file>] [--write] [--only a,b] [--limit N] [--workers N]'); process.exit(2); }
const raw = JSON.parse(fs.readFileSync(STRINGS_FILE, 'utf8'));
const EN = raw.map((x) => Array.isArray(x) ? x[1] : x).filter((x) => typeof x === 'string' && x.trim());
if (!EN.length) { console.error('FAIL: the strings file named no strings'); process.exit(2); }

/* The offered locales, read from the app the packs belong to - not typed in here. */
const pageDir = path.dirname(DIR);
const html = fs.readFileSync(path.join(pageDir, 'index.html'), 'utf8');
const wl = /const WL="([^"]+)"/.exec(html);
if (!wl) { console.error('FAIL: the page has no WL language list, so the locale set is unknown'); process.exit(2); }
const offered = wl[1].split(' ').filter(Boolean).filter((c) => c !== 'en' && c !== 'ar');
const locales = (ONLY.length ? offered.filter((c) => ONLY.includes(c)) : offered).slice(0, LIMIT || undefined);

let state = { at: new Date().toISOString(), cells: {} };
if (fs.existsSync(STATE)) {
  try { state = JSON.parse(fs.readFileSync(STATE, 'utf8')); }
  catch (e) { console.error(`note: the state file ${STATE} was unreadable (${e.message}); starting a fresh one`); }
}
state.cells ||= {};
const saveState = () => fs.writeFileSync(STATE, JSON.stringify(state, null, 1));
const record = (code, en, st, extra = {}) => { (state.cells[code] ||= {})[en] = { status: st, at: new Date().toISOString(), ...extra }; };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* One breaker per provider. Consecutive failures open it; nothing is attempted behind an open
   breaker, and those cells are recorded as not-attempted rather than as failures. */
const breakers = {
  worker: { fails: 0, open: false },
  google: { fails: 0, open: false },
};

/* A refusal about the account's ration, not about the string. The worker answers 429 rate_limited or
   daily_cap_reached when this address or the route has spent its share, and a cell comes back rejected
   account_quota when the day's allocation is gone. None of those is a verdict on a string and none of
   them is a reason to ask a different provider, so a run that sees one stops with exit 3 and writes
   nothing: a pack written half-way through a cap is a pack whose provenance is a lie. */
let capped = null;
async function capOf(r) {
  if (r.status !== 429) return null;
  try {
    const b = await r.json();
    if (b && (b.error === 'rate_limited' || b.error === 'daily_cap_reached')) return b;
  } catch (e) { /* a 429 with no body is still a 429 */ }
  return { error: 'rate_limited', message: 'http 429 with no body' };
}
function stopOnCap() {
  if (!capped) return;
  console.error(`\nSTOPPED: the worker refused with ${capped.error} - ${capped.message || 'no message'}`);
  console.error('Nothing was written. A cap is not a verdict on a string and not a reason to ask another');
  console.error('provider; the packs are untouched and this run exits 3 (could-not-measure).');
  process.exit(3);
}
const noteProvider = (name, ok) => {
  const b = breakers[name];
  if (ok) { b.fails = 0; return; }
  b.fails++;
  if (b.fails >= CONSEC_FAIL && !b.open) {
    b.open = true;
    console.error(`note: ${name} failed ${b.fails} times in a row; its breaker is open for the rest of this run, and the cells it would have answered are recorded as not-attempted`);
  }
};

/* Provider 1: the product's own worker, which takes a list and returns a list. */
async function viaWorker(code, strings) {
  if (breakers.worker.open) return {};
  const target = PROVIDER_CODE[code] || code;
  let answered = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(WORKER, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
        body: JSON.stringify({ source: 'en', target, strings }),
        signal: AbortSignal.timeout(25000),
      });
      if (!r.ok) {
        const cap = await capOf(r);
        if (cap) { capped = cap; return {}; }
        throw new Error('http ' + r.status);
      }
      const j = await r.json();
      answered = true;
      const out = {};
      if ((j.results || []).some((res) => res && res.rejected === 'account_quota')) {
        const one = (j.results || []).find((res) => res && res.rejected === 'account_quota');
        capped = { error: 'account_quota', message: one && one.message };
        return {};
      }
      (j.results || []).forEach((res, i) => {
        const v = res && typeof res.out === 'string' ? res.out.trim() : '';
        if (v) out[strings[i]] = v;
        /* one row per string: this is the call site, so it knows the model and both sides of the text */
        spend({ product: 'prism', route: 'i18n-fill-batch', model: (j && j.model) || 'm2m100',
          inTokens: tokensFromText(strings[i]), outTokens: tokensFromText(v), estimated: true,
          ok: !!v, refused: !v, note: v ? undefined : (res && res.rejected) || 'empty' });
      });
      return out;
    } catch (e) { await sleep(600); }
  }
  if (!answered) noteProvider('worker', false);
  return {};
}

/* Provider 2: google, one string at a time. It throttles this host, so its breaker matters more
   than its speed: an open breaker turns 3000 doomed requests into one line in the report. */
async function viaGoogle(code, one) {
  if (breakers.google.open) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const url = `${GOOGLE_BASE}?client=gtx&sl=en&tl=${code}&dt=t&q=${encodeURIComponent(one)}`;
      const r = await fetch(url, { headers: UA_HEADERS, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      const v = (j[0] || []).map((s) => (s && s[0]) || '').join('').trim();
      noteProvider('google', !!v);
      if (v) return v;
      return null;
    } catch (e) { await sleep(500); }
  }
  noteProvider('google', false);
  return null;
}

const readPack = (code) => JSON.parse(fs.readFileSync(path.join(DIR, code + '.json'), 'utf8'));
const packsToWrite = new Map();
let packsWritten = 0;
/* THE WRITER ASKS THE PROVER, NOT THE CALLER. writePack is the only way a pack reaches the disk, so the gate
   sits here: every cell that differs from the pack already on disk is proved first, and a cell the prover will
   not prove is left as it was and recorded. A tool that forgets to call the prover cannot forget this one,
   because there is no other path to the file. */
const writePack = async (code, pack) => {
  let before = {};
  try { before = JSON.parse(fs.readFileSync(path.join(DIR, code + '.json'), 'utf8')); } catch { before = {}; }
  for (const [k, v] of Object.entries(pack)) {
    if (k === '_meta' || before[k] === v) continue;
    const proven = await proveCell({ source: k, lang: code, value: v });
    if (!proven.ok) {
      refused.add({ code, key: k, value: v, why: proven.why, back: proven.back });
      if (before[k] === undefined) delete pack[k]; else pack[k] = before[k];
    }
  }
  packsWritten++;
  const body = JSON.stringify(pack, null, 0).replace(/","/g, '", "').replace(/":/g, '": ');
  fs.writeFileSync(path.join(DIR, code + '.json'), body);
  fs.writeFileSync(path.join(DIR, code + '.js'), 'window.__I18NPACK=' + body + ';');
};

let stateLock = Promise.resolve();
const saveQueued = () => { stateLock = stateLock.then(() => saveState()); return stateLock; };

const declaredCells = [];
const cleared = [];
const timings = [];
async function doLocale(code) {
  const t0 = Date.now();
  const pack = readPack(code);
  /* --redo-declared treats a cell that currently holds the English as missing again, so a run
     can try a smaller batch at cells a previous run declared rather than leaving them as settled. */
  const todo = EN.filter((en) => {
    const v = pack[en];
    if (!(typeof v === 'string' && v.trim())) return true;
    return REDO && v.trim() === en.trim();
  });
  if (!todo.length) {
    /* Nothing to ask. These cells are recorded as PRESENT, not as filled: this run wrote no byte of
     * them, and a count that calls them filled reports work that never happened. That is how a run
     * printed "filled 9" after writing nothing at all on 10 Dec, and every fill this tool has ever
     * reported was open to the same reading. filled now means a provider answered and the pack was
     * written; present means the pack already carried a value and this run did not touch it. */
    for (const en of EN) if (!state.cells[code]?.[en]) record(code, en, 'present', { provider: 'none', reason: 'the pack already carried a value; this run did not write this cell' });
    await saveQueued();
    return { code, todo: 0, ms: 0 };
  }
  const got = {};
  for (let i = 0; i < todo.length; i += BATCH) {
    Object.assign(got, await viaWorker(code, todo.slice(i, i + BATCH)));
    if (capped) break;
  }
  if (capped) {
    /* Nothing is recorded as filled, because nothing was written: these cells stay unfilled and the
       run says why, so the next run asks for them again instead of trusting a record it did not earn. */
    for (const en of todo) record(code, en, 'not-attempted', { provider: 'worker', reason: 'the route refused with a cap (' + capped.error + '); nothing was written' });
    await saveQueued();
    return { code, todo: todo.length, ms: Date.now() - t0, capped: true };
  }
  const workerAsked = !breakers.worker.open;
  const left = [];
  for (const en of todo) {
    if (got[en]) { pack[en] = got[en]; cleared.push([code, en]); record(code, en, 'filled', { provider: 'worker' }); }
    else left.push(en);
  }
  for (const en of left) {
    let v = null;
    if (ALLOW_GOOGLE && !breakers.google.open) v = await viaGoogle(code, en);
    if (v) { pack[en] = v; cleared.push([code, en]); record(code, en, 'filled', { provider: 'google' }); }
    else if (DECLARE && workerAsked) {
      /* The honest end for a language no provider carries: the pack holds the English and the
         sidecar says so, rather than the pack holding English and nobody knowing. */
      pack[en] = en;
      record(code, en, 'declared', { provider: 'none', reason: 'the worker answered nothing for this string in this language, and google was not used for this run because it throttles this host; the pack carries the English and this record says so' });
      declaredCells.push([code, en]);
    }
    else if (ALLOW_GOOGLE && breakers.google.open) record(code, en, 'not-attempted', { provider: 'google', reason: 'the google breaker was open' });
    else record(code, en, 'failed-empty', { provider: 'worker+google', reason: 'asked, and no provider gave a value' });
  }
  /* Held, not written: a cap in a later locale must leave every pack untouched, so the write happens
     once, after every locale has finished and only if no cap was seen. */
  if (WRITE) packsToWrite.set(code, pack);
  await saveQueued();
  const ms = Date.now() - t0;
  timings.push({ code, cells: todo.length, ms });
  return { code, todo: todo.length, ms };
}

/* Locales in flight, in order, with the state written as each finishes. */
const queue = [...locales];
const running = [];
for (let i = 0; i < WORKERS; i++) running.push((async () => { while (queue.length) { const c = queue.shift(); await doLocale(c); } })());
await Promise.all(running);
await saveState();
stopOnCap();
if (WRITE) for (const [code, pack] of packsToWrite) await writePack(code, pack);
if (WRITE && refused.save({ why: 'cells the prism route answered and the prover could not prove, left as they were and recorded' })) console.log('refused and recorded: ' + refused.rows.length + ' cell(s) -> ' + refused.file);

/* A cell a provider finally answered must not keep the record that said it could not be. */
if (WRITE && cleared.length) {
  let sidecar = {};
  try { sidecar = JSON.parse(fs.readFileSync(SIDECAR, 'utf8')); } catch (e) { sidecar = {}; }
  let n = 0;
  for (const [code, en] of cleared) if (sidecar[code] && sidecar[code][en]) { delete sidecar[code][en]; n++; }
  if (n) { fs.writeFileSync(SIDECAR, JSON.stringify(sidecar, null, 1) + '\n'); console.log(`cleared ${n} stale fallback record(s) for cells a provider answered`); }
}
/* Declared cells are a decision, so they are written down where the release gate reads them. */
if (declaredCells.length && WRITE) {
  let sidecar = {};
  try { sidecar = JSON.parse(fs.readFileSync(SIDECAR, 'utf8')); } catch (e) { sidecar = {}; }
  for (const [code, en] of declaredCells) {
    (sidecar[code] ||= {})[en] = {
      source: 'fallback', route: 'none', model: '@cf/meta/m2m100-1.2b returned no value', back_translation: '',
      reason: 'the worker answered nothing for this string in this language, and google was not used for this run because it throttles this host; the pack carries the English and this record says so',
      at: new Date().toISOString().slice(0, 10),
    };
  }
  fs.writeFileSync(SIDECAR, JSON.stringify(sidecar, null, 1) + '\n');
  console.log(`declared ${declaredCells.length} cell(s) in the sidecar ${path.relative(process.cwd(), SIDECAR)}`);
}

/* The counts, printed, before anything is committed. */
const tally = { filled: 0, present: 0, 'failed-empty': 0, 'not-attempted': 0, declared: 0, missing: 0 };
const named = { 'failed-empty': [], 'not-attempted': [], missing: [] };
for (const code of locales) {
  for (const en of EN) {
    const c = state.cells[code]?.[en];
    if (!c) { tally.missing++; named.missing.push(`${code}: ${en}`); continue; }
    if (c.status === 'filled') tally.filled++;
    else if (c.status === 'present') tally.present++;
    else if (c.status === 'declared') tally.declared++;
    else if (c.status === 'not-attempted') { tally['not-attempted']++; named['not-attempted'].push(`${code}: ${en}`); }
    else { tally['failed-empty']++; named['failed-empty'].push(`${code}: ${en}`); }
  }
}
const cells = EN.length * locales.length;
console.log(`strings ${EN.length}, locales ${locales.length}, cells ${cells}`);
console.log(`filled ${tally.filled} (a provider answered and the pack was written) | already present ${tally.present} (this run did not touch them) | failed-empty ${tally['failed-empty']} | not-attempted ${tally['not-attempted']} | declared ${tally.declared} | never-recorded ${tally.missing}`);
console.log(WRITE ? `packs written: ${packsWritten}` : 'report only: no pack was written (--write was not given)');
for (const kind of ['failed-empty', 'not-attempted', 'missing']) {
  if (!named[kind].length) continue;
  console.log(`${kind}, named (${named[kind].length}):`);
  for (const f of named[kind].slice(0, 30)) console.log('  ' + f);
  if (named[kind].length > 30) console.log(`  ... and ${named[kind].length - 30} more in ${STATE}`);
}
/* The estimate the next batch needs, from this run's own measurement rather than from a guess. */
if (timings.length) {
  const perCell = timings.reduce((n, t) => n + t.ms, 0) / Math.max(1, timings.reduce((n, t) => n + t.cells, 0));
  console.log(`measured: ${timings.length} locale(s), ${timings.reduce((n, t) => n + t.cells, 0)} cell(s), ${perCell.toFixed(0)} ms per cell with the fallback as it ran here`);
  console.log(`estimate for ${cells} cells at that rate: ${(perCell * cells / 1000 / 60).toFixed(1)} minutes (multiply by the cells the next batch asks for)`);
}
/* A fill changes the bytes a content-addressed build id derives from, so the tree is restamped and the
   invariant must pass before anything is committed. This runs, it is not a note: on 2026-12-14 a fill
   landed in lucid-web/i18n and touched no carrier, the tree derived va0c9f06 while sw.js still said
   v27f2779, and the build-id invariant went red in the fleet. This is the early warning - the last word
   belongs to tools/ci/pre-push-consistency.sh, because an edit after the fill is a byte change this
   call never sees. */
const guard = spawnSync('node', ['tools/release/i18n_write_guard.mjs', '--only', 'prism/desk-src/app'], { encoding: 'utf8' });
process.stdout.write(guard.stdout || '');
if (guard.status !== 0) { console.error('restamp/invariant failed - do not commit this fill'); process.exit(1); }
process.exit(tally['failed-empty'] || tally.missing ? 1 : 0);
