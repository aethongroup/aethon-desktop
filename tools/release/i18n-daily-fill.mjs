#!/usr/bin/env node
/* The daily fill: take the next slice of a product's backlog, translate it, prove it, refuse what cannot be proved,
 * and write only what survives. Built to run unattended at the 00:00 UTC reset, because a day that passes without a
 * run is a day of the account's allocation spent on nothing. The allocation is not 10,000 neurons a day: this
 * account has spent 76,392 in a day (2026-12-10) and was refused with Cloudflare's 4006 on 2026-12-21 at 5,691,
 * and nobody knows which of those numbers is the limit. So the fill does not assume one. It asks the ration owner
 * (tools/release/ration.mjs) before it spends, and it records a refusal there so the next fill - of any product -
 * knows the day is closed.
 *
 * Four rules, each of them a defect that already happened once in this fleet:
 *
 *  1. Brace tokens. A value must carry exactly the placeholder multiset its English source carries. FERRY's 222
 *     translated placeholders - "{when}" answered as "{متى}" - are what a lenient check produces: the page prints a
 *     stray token to the reader.
 *  2. The prover. A value is written only when the round-trip reads back to the English it came from. The prover
 *     cannot judge sense and cannot prove a one-word label; those cells are held, not written.
 *  3. Spend. Every call books into the ledger through ai-spend.mjs at the call site, because a ledger that only some
 *     lanes write understates the day by whatever the others spent - measured 3,253 of 15,118 on 2026-12-16.
 *  4. Provenance. A value without an origin is a product that cannot ship; ORION's site refused 88 strings and could
 *     not deploy until the entries were written.
 *
 *   node tools/release/i18n-daily-fill.mjs --product orion --limit 40
 *   node tools/release/i18n-daily-fill.mjs --product stash --limit 20 --write
 *   TR_BASE=http://127.0.0.1:8899 node tools/release/i18n-daily-fill.mjs --product orion --limit 2 --write   (stub route)
 *
 * Exit 0 wrote or held what it could; 2 called wrongly; 3 nothing to do (no backlog in the slice, or the route is
 * refusing); 1 failed.
 */
import fs from 'node:fs';
import { execSync, execFileSync } from 'node:child_process';
import path from 'node:path';
import { verdictTwo, senseWords } from './i18n_roundtrip_prover.mjs';
import { spend, tokensFromText } from './ai-spend.mjs';
import { refusalSentence, classifyRefusal } from './door-refusal.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

/* AN UNKNOWN ARGUMENT IS REFUSED, NOT IGNORED. A fill that ignores a flag it does not understand will, on some
   night, be given one by someone who expects it to mean "do not spend" and will spend: measured 2026-12-23 in
   this fleet's route fill, where --self-test fell through to a real fill and bought cells. The declared list is
   below; a flag the script mentions anywhere in its own source is allowed but named, so an omission from the
   list is visible instead of being either a refusal that breaks a lane or a silence that hides a typo. */
const KNOWN_VALUE_FLAGS = new Set(['allowance', 'cells', 'day-log', 'dir', 'empty-stop', 'floor', 'instruct-path', 'limit', 'path', 'product', 'rate-limited-gap', 'refused', 'root', 'route', 'url']);
const KNOWN_BOOL_FLAGS = new Set(['english-is-missing', 'no-labels', 'no-preflight', 'plan', 'write']);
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

const WRITE = argv.includes('--write');
const ROOT = opt('root', '.');
const PRODUCT = opt('product', 'orion');
const LIMIT = Number(opt('limit', '40'));
/* The route is an argument, not a weld, and datum-tr is the one this fleet calls: m2m100 for bulk, the
   instruct route where a glossary earns its price. THE LANG-FILL WORKER IS NOT A ROUTE ANY MORE - it never
   answered (a 404 error 1042, a placeholder KV id, no secret) and no fill ever ran through it, so its door was
   removed from orion-web on 2026-12-28 and the driver there defaults to datum-tr. A fill may only spend a route
   built for fills: a product endpoint is somebody's chat allowance, and this lane already emptied LUCID's once. */
/* The host comes from tools/release/product-hosts.json through that file's only reader, never from a literal
   here: a default that resolves to a live host is what the defaulted-inputs check refuses, and a fill that
   spends the wrong route is a shape this lane has already paid for once. The reader exits 3 naming the key. */
function readHost(key) {
  try {
    return execSync('bash ' + JSON.stringify(path.join(ROOT, 'tools/release/host-from-config.sh')) + ' ' + JSON.stringify(key),
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    process.stderr.write('COULD-NOT-RUN: ' + key + ' is not in tools/release/product-hosts.json, so this fill has no route and will not invent one\n');
    process.exit(3);
  }
}
/* An explicit --url must win without reading the config, or a lane with its own route still needs the file. */
const RAW_BASE = opt('url', process.env.TR_BASE || '');
const BASE = (RAW_BASE || readHost('translate-worker')).replace(/\/+$/, '');
const PATHS = { m2m: opt('path', '/translate'), instruct: opt('instruct-path', '/translate-instruct') };
if (/\/api(\/|$)|\/chat|pages\.dev/i.test(BASE)) {
  console.error('REFUSING: ' + BASE + ' serves a user-facing product, so a fill must not spend it. Point --url at a translator.');
  process.exit(2);
}
for (const [k, v] of Object.entries(PATHS)) if (!v.startsWith('/')) { console.error('REFUSING: --' + k + ' path must start with /'); process.exit(2); }
const ROUTE_TAG = BASE.replace(/^https?:\/\//, '') + PATHS.m2m;
const fail = (c, m) => { process.stderr.write('FAIL: ' + m + '\n'); process.exit(c); };

const CONFIG = {
  orion: {
    dir: '/tmp/orion-web/lang', repo: 'https://github.com/aethongroup/orion-web.git', shape: 'json', ext: '.json',
    provenance: '/tmp/orion-web/tools/provenance',
    debt: path.join(ROOT, 'tools/release/i18n-key-parity-orion.json'),
    baseline: '/tmp/orion-web/tools/lang-gaps-baseline.json',
    ceiling: '/tmp/orion-web/tools/lang-gaps-limit.json', refSize: '1068',
  },
  prism: {
    dir: path.join(ROOT, 'prism/desk-src/app/i18n'), repo: null, shape: 'json', ext: '.json',
    provenance: null,   /* PRISM keeps one sidecar, not per-locale files */
    provenanceSidecar: 'tools/release/prism-i18n-provenance.json',
    debt: path.join(ROOT, 'tools/release/i18n-key-parity-prism.json'),
    baseline: null, ceiling: null,
  },
  /* CORTEX and IDENT are the two products whose packs this driver could not reach, so their gaps were filled by
     ad-hoc calls with no prover and no spend ledger. They answer in the same JSON shape as PRISM and each keeps a
     per-locale provenance directory of its own, so the driver records an origin for every cell it writes. */
  cortex: {
    dir: path.join(ROOT, 'cortex/desk-src/app/i18n'), repo: null, shape: 'json', ext: '.json',
    provenance: path.join(ROOT, 'cortex/desk-src/app/i18n/provenance'),
    debt: path.join(ROOT, 'tools/release/i18n-key-parity-cortex.json'),
    baseline: null, ceiling: null,
  },
  ident: {
    dir: path.join(ROOT, 'ident-web/i18n'), repo: null, shape: 'json', ext: '.json',
    provenance: path.join(ROOT, 'ident-web/i18n/provenance'),
    debt: path.join(ROOT, 'tools/release/i18n-key-parity-ident.json'),
    baseline: null, ceiling: null,
  },
  stash: {
    dir: path.join(ROOT, 'stash-android-src/app/assets/locales'), repo: null, shape: 'properties', ext: '.properties',
    /* STASH carried no record of where its strings came from, so 2,632 of its 12,416 cells were English echoes with
       nothing to audit. The per-locale records beside the packs now state what is measurable - how many cells are
       echoes, how many are translated, that no origin is known for any of them - and every cell this driver writes
       from here appends its own origin. */
    provenance: path.join(ROOT, 'stash-android-src/app/assets/locales/provenance'),
    debt: path.join(ROOT, 'tools/release/i18n-key-parity-stash.json'),
    baseline: null, ceiling: null,
  },
};
const C = CONFIG[PRODUCT] || fail(2, 'unknown --product ' + PRODUCT);
if (process.env.TR_DIR) C.dir = process.env.TR_DIR;   /* the stub test points this at a throwaway copy */
if (opt('dir')) C.dir = opt('dir');
/* An unattended run cannot depend on a path that "happens to exist". The tree is an argument, and when it is
   absent it is cloned, and either way the run says which tree it read and at which commit: a fill attributed to
   the wrong tree is worse than a fill that did not happen. */
if (!fs.existsSync(C.dir)) {
  if (!C.repo) fail(3, 'pack directory missing and no repository configured to clone: ' + C.dir);
  const into = path.dirname(C.dir);
  try { execSync('git clone --depth 1 ' + JSON.stringify(C.repo) + ' ' + JSON.stringify(into), { stdio: 'pipe' }); }
  catch (e) { fail(3, 'clone of ' + C.repo + ' into ' + into + ' failed: ' + String(e.stderr || e.message).split('\n')[0]); }
  if (!fs.existsSync(C.dir)) fail(3, 'clone of ' + C.repo + ' left no pack directory at ' + C.dir);
}
/* Everything the run writes goes into the tree it read, not into a path that was true on another machine:
   provenance and the gap records are derived from the pack directory's repository root. */
{
  const repoRoot = path.dirname(C.dir);
  if (C.provenance) C.provenance = path.join(repoRoot, 'tools/provenance');
  if (C.baseline) C.baseline = path.join(repoRoot, 'tools/lang-gaps-baseline.json');
  if (C.ceiling) C.ceiling = path.join(repoRoot, 'tools/lang-gaps-limit.json');
}
const COMMIT = (() => {
  for (const root of [path.dirname(C.dir), C.dir]) {
    try { return execSync('git -C ' + JSON.stringify(root) + ' rev-parse --short HEAD', { stdio: 'pipe' }).toString().trim(); } catch (e) {}
  }
  return 'no-commit';
})();
if (!fs.existsSync(C.debt)) fail(3, 'debt record missing: ' + C.debt);

/* ---- packs ---- */
function loadProperties(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const s = line.trimEnd();
    if (!s.trim() || s.trimStart()[0] === '#' || s.trimStart()[0] === '!') continue;
    const i = s.indexOf('=');
    if (i < 0) continue;
    out[s.slice(0, i).trim()] = s.slice(i + 1).trim();
  }
  return out;
}
function saveProperties(p, obj) {
  const order = fs.readFileSync(p, 'utf8').split('\n').map((l) => l.split('=')[0].trim());
  const lines = fs.readFileSync(p, 'utf8').split('\n').map((l) => {
    const k = l.split('=')[0].trim();
    return k && obj[k] !== undefined ? k + '=' + obj[k] : l;
  });
  fs.writeFileSync(p, lines.join('\n'));
}
const loadPack = (code) => (C.shape === 'properties'
  ? loadProperties(path.join(C.dir, code + C.ext))
  : JSON.parse(fs.readFileSync(path.join(C.dir, code + C.ext), 'utf8')));
const savePack = (code, obj) => {
  const p = path.join(C.dir, code + C.ext);
  if (C.shape === 'properties') return saveProperties(p, obj);
  const sorted = Object.fromEntries(Object.entries(obj).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  fs.writeFileSync(p, JSON.stringify(sorted).replace(/,(?=")/g, ', ').replace(/:"/g, ': "'));
};
const refPath = C.shape === 'properties' ? path.join(C.dir, 'en.properties') : path.join(C.dir, 'en.json');
const en = fs.existsSync(refPath) ? loadPack('en') : fail(3, 'no English reference at ' + refPath);
/* A locale code, not any file that parses: PRISM's directory also holds terms.json, a glossary that is not a
   pack, and counting it as one put 637 phantom cells in the shortfall the first time this ran there. */
const LOCALE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const NOT_A_PACK = new Set(['en', 'index', 'terms', 'keys', 'glossary', 'meta']);
const codes = fs.readdirSync(C.dir).filter((f) => f.endsWith(C.ext))
  .map((f) => f.slice(0, -C.ext.length))
  .filter((c) => !NOT_A_PACK.has(c) && LOCALE.test(c));

/* ---- the pre-flight: what the account itself says about today, before a cell is spent ----
   Two background jobs on one allocation cannot be sequenced by hoping, and the clock is not evidence: on
   2026-12-18 the run fired at 00:10Z into a day whose every recorded call was refused. So the run reads the
   account's own day from tools/ci/ai-day-total.jsonl before it spends, and refuses on either of two facts:
   a day with calls and no neurons (everything refused), or headroom under the floor. A day with no reading is
   refused too: unknown headroom is not ample headroom. */
const ALLOWANCE = Number(opt('allowance', '10000'));
const FLOOR = Number(opt('floor', '500'));
const DAY_LOG = opt('day-log', path.join(ROOT, 'tools/ci/ai-day-total.jsonl'));
const NO_PREFLIGHT = argv.includes('--no-preflight');
const TODAY_UTC = new Date().toISOString().slice(0, 10);
let dayReading = null;
if (!NO_PREFLIGHT) {
  let lines = [];
  try { lines = fs.readFileSync(DAY_LOG, 'utf8').split('\n').filter(Boolean); } catch (e) {
    fail(3, 'the account\'s day total cannot be read (' + DAY_LOG + '), so headroom is unknown and this run will not spend');
  }
  for (const line of lines) {
    let r; try { r = JSON.parse(line); } catch (e) { continue; }
    if (r.day === TODAY_UTC) dayReading = r;
  }
  if (!dayReading) {
    fail(3, 'no account reading for ' + TODAY_UTC + ' in ' + DAY_LOG + ': headroom is unknown, and unknown is not ample. Run ai-day-total.mjs first, or pass --no-preflight to spend without it');
  }
  const spent = Number(dayReading.totalNeurons) || 0;
  const calls = Number(dayReading.calls) || 0;
  const headroom = ALLOWANCE - spent;
  console.log('pre-flight: the account recorded ' + spent + ' neuron(s) over ' + calls + ' call(s) on ' + TODAY_UTC
    + ' (read ' + String(dayReading.at || '?') + '); headroom ' + headroom + ' of ' + ALLOWANCE + ', floor ' + FLOOR);
  if (calls > 0 && spent === 0) {
    /* Calls with no neurons means every call was refused - it does not say why. On 2026-12-23 this line said "the
       allocation is spent" while the door was answering rate_limited with a probe reading ok, so the sentence
       named one of four causes and the lane would have waited for the wrong thing. The refusal codes in the run's
       own log say which; this line says only what the account recorded. */
    fail(3, 'the account refused every call it recorded today (' + calls + ' call(s), 0 neuron(s)): something refused them, and this reading does not say which of the four causes it was - read the refusal codes in the fill log (door-refusal.mjs names them and what clears each) before dispatching again');
  }
  if (headroom < FLOOR) {
    fail(3, 'headroom ' + headroom + ' is under the floor ' + FLOOR + ': this run will not spend the tail of the day');
  }
}

/* ---- the packs, read once: the slice is measured from them, not from a record ----
   The parity record's `packs` field counts how many packs CARRY a key, not how many lack it, so ordering by it
   puts the keys every pack already has at the top and offers nothing to fill. Measured here instead: every pack
   is read, every key is looked for, and the record is a cross-check printed beside the measurement. */
const packs = new Map();
const unreadable = [];
for (const code of codes) {
  try { packs.set(code, loadPack(code)); } catch (e) { unreadable.push(code); }
}
const enKeys = Object.keys(en);
if (!packs.size) fail(3, 'read no pack in ' + C.dir + ' beside ' + refPath + ': nothing to measure');
/* A cell identical to its English source is not a translated cell: it is English wearing a locale name, and
   nothing flags it, which is worse than an absent key. --english-is-missing counts those as short, with two
   exceptions that are not untranslated work: a value with no letters in it ("{n} ms", "1.0.3") and a value that
   is the product's own name. */
/* The prover's own gate, read from the prover: a source of two sense words or fewer is a label to it, and a
   label's round trip lands on a synonym as often as the word, so it is skipped rather than proven. Asking before
   the call is the difference between a run that fills cells and a run that spends its slice on holds. */
const isLabel = (v) => senseWords(v).length <= 2;
const ENGLISH_IS_MISSING = argv.includes('--english-is-missing');
const BRANDS = new Set(['cortex', 'lucid', 'prism', 'orion', 'eon', 'sentrix', 'ident', 'stash', 'datum', 'aethon', 'ferry', 'forge', 'almahdy']);
const isUntranslated = (k, v) => {
  if (v === undefined) return true;
  if (!ENGLISH_IS_MISSING) return false;
  const src = en[k];
  if (String(v) !== String(src)) return false;
  if (!/[\p{L}]/u.test(String(v))) return false;
  if (BRANDS.has(String(v).trim().toLowerCase())) return false;
  return senseWords(v).length > 0;
};
const missing = new Map(enKeys.map((k) => [k, []]));
for (const [code, pack] of packs) for (const k of enKeys) if (isUntranslated(k, pack[k])) missing.set(k, missing.get(k).concat(code));
/* Labels first: a label sits on a button and a wrong one is broken, where a bad sentence is embarrassing.
   Inside each group the keys short in the most packs come first. */
const shortKeys = [...missing.entries()].filter(([, v]) => v.length).sort((a, b) => {
  const la = isLabel(en[a[0]]) ? 0 : 1, lb = isLabel(en[b[0]]) ? 0 : 1;
  return la - lb || b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1);
});
const cellsShort = shortKeys.reduce((n, [, v]) => n + v.length, 0);
const packsShort = new Set(shortKeys.flatMap(([, v]) => v)).size;
console.log('tree: ' + C.dir + ' @ ' + COMMIT + '; read ' + packs.size + ' of ' + codes.length + ' pack(s) beside '
  + refPath + ' (' + enKeys.length + ' English key(s))' + (unreadable.length ? '; unreadable: ' + unreadable.join(',') : ''));
console.log('short: ' + cellsShort + ' cell(s) across ' + shortKeys.length + ' key(s) and ' + packsShort + ' pack(s)');

/* The record as a cross-check, printed whether or not it agrees. A disagreement that is printed is a
   disagreement somebody sees; a record quietly trusted is how 4,512 empty cells read as "nothing to do". */
const debt = JSON.parse(fs.readFileSync(C.debt, 'utf8'));
const recEntries = Object.entries(debt.entries || {});
if (recEntries.length) {
  let disagree = 0; let example = null;
  for (const [key, meta] of recEntries) {
    const measured = (missing.get(key) || []).length;
    /* The debt record counts packs that do NOT carry the key - that is what i18n-key-parity.mjs writes, and what
       the record's own "why" says. This cross-check read it as the opposite and printed a disagreement for every
       entry: on IDENT, 43 keys, 43 "disagreements", every one of them the record being right. A cross-check that
       cries wolf on a correct record is worse than no cross-check, because the next reader learns to skip the line. */
    const implied = Number(meta.packs);
    if (implied !== measured) { disagree++; if (!example) example = key + ': record implies ' + implied + ' pack(s) short, measured ' + measured; }
  }
  console.log('record: ' + recEntries.length + ' key(s), ' + disagree + ' disagree with the packs'
    + (example ? ' (' + example + ')' : '') + '; ' + (debt.measured || 'no measurement note'));
} else {
  console.log('record: no entries in ' + C.debt + '; the slice is the measurement above');
}

/* The prover cannot prove a one-word label: a round trip through another language and back lands on a synonym
   as often as the word itself, so `skipped/short-label` is the verdict and a fill that counted those as filled
   would be claiming proof it does not have. They are counted here and not filled. */
const labelKeys = shortKeys.filter(([k]) => isLabel(en[k]));
const provableKeys = shortKeys.filter(([k]) => !isLabel(en[k]));
const labelCells = labelKeys.reduce((n, [, v]) => n + v.length, 0);
if (labelCells) console.log('labels: ' + labelCells + ' cell(s) in ' + labelKeys.length + ' key(s); each is asked twice through two routes and written only when both answers agree exactly, and a disagreement goes to a reader');

/* A refusal is a fact about a cell, and a daily run that meets the same refused cell every morning spends the
   day on it. Refusals are remembered in the tree, keyed product|locale|key, and a cell refused twice is not
   asked again until a person clears it. */
const REFUSALS = path.join(ROOT, 'tools/release/i18n-daily-fill-refusals.json');
let refusals = {};
try { refusals = JSON.parse(fs.readFileSync(REFUSALS, 'utf8')); } catch (e) {}
refusals[PRODUCT] = refusals[PRODUCT] || {};
const refusalFor = (code, key) => refusals[PRODUCT][code + '|' + key];
/* A product's vocabulary lives with its copy, not in the translator: terms.json beside the packs maps an English
   term to its rendering per locale. A locale with no rendering gets no term list at all - an empty string would
   read as "this language borrows the word", which is a decision somebody has to make on purpose. */
let TERMS = {};
try { TERMS = (JSON.parse(fs.readFileSync(path.join(C.dir, 'terms.json'), 'utf8')) || {}).terms || {}; } catch (e) { TERMS = {}; }
const termsFor = (code) => {
  const out = {};
  for (const [en, per] of Object.entries(TERMS)) {
    const want = per && per[code];
    if (want && String(want).trim()) out[en] = String(want).trim();
  }
  return Object.keys(out).length ? out : null;
};
const perKeyRefused = new Map();

/* Round-robin across keys: one bad key must not eat the whole slice. The first version took every cell of the
   top key in turn, and a single key the route cannot handle spent the day on three refusals and two skips. */
const queue = [];
const lists = shortKeys.filter(([k]) => !(argv.includes('--no-labels') && isLabel(en[k]))).map(([key, codesMissing]) => ({ key, cells: codesMissing.slice() }));
let took = true;
while (queue.length < LIMIT && took) {
  took = false;
  for (const { key, cells } of lists) {
    if (queue.length >= LIMIT) break;
    const code = cells.shift();
    if (!code) continue;
    queue.push({ code, key });
    took = true;
  }
}
if (argv.includes('--plan')) {
  console.log('plan: would fill ' + queue.length + ' cell(s) from ' + cellsShort + ' short (' + (cellsShort - labelCells) + ' proved by round trip, ' + labelCells + ' by two agreeing votes), ' + shortKeys.length + ' key(s) short');
  process.exit(0);
}
/* An empty queue has two causes and they are different facts: the run was told to do nothing, or there was
   nothing to do. Printing the second when the first is true is a sentence that is true only sometimes, printed
   as if always - the same shape as a record that describes a tree from another day. Measured 2026-12-23: with
   --limit 0 this line said every key was in all 96 packs while the line above it said 4,104 cells were short. */
if (!queue.length) {
  if (LIMIT === 0) {
    console.log('told to do nothing: --limit 0, so no cell was queued and none was written. The shortfall printed above is unchanged: '
      + cellsShort + ' cell(s) across ' + shortKeys.length + ' key(s) in ' + packsShort + ' pack(s).');
  } else if (!cellsShort) {
    console.log('nothing to do: every key of ' + refPath + ' is in all ' + packs.size + ' pack(s)');
  } else {
    console.log('nothing queued although ' + cellsShort + ' cell(s) are short: the queue came back empty for a reason this line cannot see - '
      + 'run with --plan to see what it would fill, and treat this as a defect in the queue, not as a complete product');
  }
  process.exit(3);
}
/* The slice is cut to what the ration owner grants. Asking for the whole queue and spending it was the old
 * behaviour, and it is what made one fill invisible to another. */
const rationRoute = ROUTE_TAG === 'instruct' ? 'instruct' : 'translate';
const ration = askRation(queue.length, rationRoute);
console.log('ration: ' + JSON.stringify({ verdict: ration.verdict, grant_cells: ration.grant_cells, account_day_neurons: ration.account_day_neurons, why: ration.why }));
if (ration.verdict !== 'grant') {
  console.error('STOPPED: the ration owner granted nothing - ' + ration.why);
  process.exit(3);
}
if (ration.grant_cells < queue.length) {
  console.log('slice cut to the ration: ' + queue.length + ' -> ' + ration.grant_cells + ' cell(s)');
  queue.length = ration.grant_cells;
}
console.log('slice: ' + queue.length + ' cell(s), ' + shortKeys.length + ' key(s) short in total, via ' + ROUTE_TAG);

/* ---- the ration ---- */
/* One owner for the account's day: tools/release/ration.mjs reads the account's own record, holds each product's
 * portion, and remembers a refusal. A fill that spends without asking it is how two fills discovered each other
 * through a 4006 at four in the morning. */
function askRation(cells, route) {
  const args = [path.join(ROOT, 'tools/release/ration.mjs'), '--product', 'aethon-desktop/' + PRODUCT, '--cells', String(cells), '--route', route];
  try {
    return JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8' }));
  } catch (e) {
    const body = String(e.stdout || '');
    try { return JSON.parse(body); } catch (err) {
      return { verdict: 'refuse', grant_cells: 0, why: 'the ration owner could not be read, and an unread day is not a grant: ' + String(e.stderr || e.message).slice(0, 200) };
    }
  }
}
function recordRefusal(why) {
  try { execFileSync(process.execPath, [path.join(ROOT, 'tools/release/ration.mjs'), '--product', 'aethon-desktop/' + PRODUCT, '--refused', String(why).slice(0, 300)], { encoding: 'utf8' }); } catch (e) {}
}

/* ---- the route ---- */
/* Every call names the product it is filling for. Until it did, the whole fleet's fills arrived at the door as
 * one anonymous client shape, so nobody could see that it was the fill scripts spending the account's pool. */
const UA = { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop/' + PRODUCT };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let refusedAll = false;
let emptyStreak = 0;
/* The route's own refusal, kept verbatim: a day that produced nothing must say whether it was refused or silent,
   because a silent zero and a spent allocation look identical in a log. */
let refusal = null;
const EMPTY_STREAK_STOP = Number(opt('empty-stop', '5'));
async function post(route, body) {
  /* Once the door has refused on the pool, nothing else is asked - not this route again, not the other one.
   * A second route is still a spend attempt, and a refusal is not a verdict on a string that another route
   * could overturn. */
  if (refusedAll) return null;
  /* ONE EXPLICIT SECOND ATTEMPT, AND ONLY FOR rate_limited. A refused call is not a spent cell, so the cost of
     asking again after a longer gap is one call and a wait; the cost of not asking is a queue that sits
     untouched on a limiter that clears on its own schedule. It is keyed to that one code because for
     pool_cooling and account_quota a retry is pointless and only extends the breaker. It is logged so a reader
     can see two attempts and why there were two - never a silent retry. */
  let rateRetryUsed = false;
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(BASE + PATHS[route], { method: 'POST', headers: UA, body: JSON.stringify(body) });
      if (!r.ok) {
        /* A pool refusal is not a retryable error. pool_cooling and the 4006 code mean the account's ration is
         * gone: every retry is charged and none of them can succeed. Measured 2026-12-18: 305 instruct requests
         * answered 429 were retried three times each, which cost about 9,800 neurons and spent half the day's
         * allowance in half an hour. So this stops the run and reports, and it asks nothing further. */
        if (r.status === 429) {
          /* THE BODY IS KEPT, NOT SUMMARISED. Until 2026-12-31 this read two fields out of a parsed body and
             threw the rest away, so a refusal that named a period, a reset or a counter we had never seen lost
             it at the door - and the run's log held a code with nothing behind it, which then had to be
             researched instead of read. The raw text is kept whole, and the whole of it is what the classifier
             sees, so resetFrom can find a field this file does not know the name of yet. */
          let raw = '';
          try { raw = await r.text(); } catch (e) { raw = ''; }
          let why = 'http 429 with no body';
          if (raw.trim()) why = 'http 429 ' + raw.trim();
          const hdrs = {};
          for (const h of ['retry-after', 'ratelimit-reset', 'x-ratelimit-reset', 'x-ratelimit-remaining', 'cf-ray']) {
            const v = r.headers.get(h); if (v) hdrs[h] = v;
          }
          if (Object.keys(hdrs).length) why += ' headers ' + JSON.stringify(hdrs);
          const cause = classifyRefusal(why);
          if (cause.code === 'rate_limited' && !rateRetryUsed) {
            rateRetryUsed = true;
            const wait = Number(opt('rate-limited-gap', '90'));
            console.error('second attempt: the first refusal was rate_limited (' + why + '); waiting ' + wait + 's before asking once more, because a refused call is not a spent cell and this limiter clears on its own schedule');
            await sleep(wait * 1000);
            console.error('second attempt: asking ' + PATHS[route] + ' again after ' + wait + 's');
            continue;
          }
          refusal = 'pool refused: ' + why;
          refusedAll = true;
          recordRefusal('door refused: ' + why);
          /* Not every 429 is the pool: the body names the cause and the causes clear differently (see
             door-refusal.mjs). A driver that says "the account pool" for a rate limiter teaches the lane to wait
             for a window that is not the one it is in. */
          console.error('\nSTOPPED: ' + refusalSentence(why) + ' - not a verdict on a string.');
          console.error("The door's own words, verbatim, beside the sentence above: " + (raw.trim() || '(the body was empty)'));
          if (Object.keys(hdrs).length) console.error('The door\'s headers that could carry a window: ' + JSON.stringify(hdrs));
          console.error('Nothing further is asked in this run: a retry through a refusal is charged and cannot succeed.');
          return null;
        }
        return null;
      }
      const j = await r.json();
      const res = j.results || [];
      spend({ product: PRODUCT, route: 'daily-fill-' + route + ' via ' + BASE.replace(/^https?:\/\//, '') + PATHS[route], model: j.model || 'unknown',
        inTokens: tokensFromText((body.strings || []).join('\n')),
        outTokens: tokensFromText(res.map((x) => x.out || '').join('\n')),
        note: 'asked ' + (body.strings || []).length + ', got ' + res.filter((x) => x.out).length + ', route ' + BASE + PATHS[route], ms: 0 });
      /* The same refusal can arrive as a 200 whose every result says account_quota, and this branch used to sleep
       * two seconds and take the next of the three attempts - three refused calls per batch, and a refused call is
       * not free at the door. Measured by another lane on 2026-12-21: three probes at 12:23Z, 12:50Z and 13:16Z
       * each came back with an until time exactly fifteen minutes after the probe (12:38, 13:05, 13:31), so the
       * door's window runs from the last attempt, not from the last real spend. A retry does not wait out the
       * cooldown, it restarts it, and it restarts it for every other lane too.
       *
       * So this returns where it used to continue, and says the same thing the 429 path says. */
      if (res.length && res.every((x) => x.rejected === 'account_quota')) {
        refusedAll = true;
        const why = String((res[0] && res[0].message) || 'account_quota');
        recordRefusal('cloudflare 4006: ' + why.slice(0, 200));
        console.error('\nSTOPPED: ' + refusalSentence('account_quota - ' + why.slice(0, 200)) + ' - not a verdict on a string.');
        console.error('Nothing further is asked in this run: a retry through a refusal is charged and restarts the door cooldown.');
        return null;
      }
      return j;
    } catch (e) { await sleep(1000); }
  }
  return null;
}

/* A capital is a convention, not a translation choice: two routes answering "terug" and "Terug" chose the same
   word. The value takes the capital the pack's own rule gives it - the source's first letter decides - so a
   label is not held for a letter. */
const firstLetterUpper = (v) => { const m = String(v).match(/\p{L}/u); return !!m && m[0] !== m[0].toLowerCase(); };
const capitalByRule = (ans, source) => {
  const i = String(ans).search(/\p{L}/u);
  if (i < 0) return ans;
  const ch = ans[i];
  const want = firstLetterUpper(source) ? ch.toUpperCase() : ch.toLowerCase();
  return ans.slice(0, i) + want + ans.slice(i + 1);
};
const braces = (s) => (String(s).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
const written = [], held = [], readerQueue = [];
const TODAY = new Date().toISOString().slice(0, 10);
for (const { code, key } of queue) {
  if (refusedAll) { held.push({ code, key, why: 'route refused: allocation spent' }); continue; }
  const source = en[key];
  const label = isLabel(source);
  const remembered = refusalFor(code, key);
  /* A refusal is a fact about a cell on a day, not forever: a cell refused twice today is skipped for the rest of
     today and retried from scratch tomorrow, because a route that was silent at 15:00 is not evidence about
     00:00, and carrying one day's skip into the next prints one day's record as another day's finding. */
  if (remembered && remembered.n >= 2 && remembered.at === TODAY) { held.push({ code, key, why: 'refused earlier today (' + remembered.n + 'x): ' + remembered.why }); continue; }
  if ((perKeyRefused.get(key) || 0) >= 3) { held.push({ code, key, why: 'key refused three times this run; moving on' }); continue; }
  /* Two paths, two gates.

     A sentence is proved: m2m first, and when its answer drops a placeholder the same cell goes to the instruct
     route, which holds a token in a short string better than m2m does. The token is never written back by rule:
     a token the rule places in the wrong position is the 222-stray-placeholder defect arriving from the other
     side. Then the prover reads the answer back through both routes.

     A label - one or two sense words - cannot be proved by round trip: the prover skips it, and a reader for
     3,072 of them is not a plan. It gets the witness standard instead: the same cell asked twice, through two
     different routes, and written only when the two answers agree exactly. A label far longer than its source
     is not a label, and the brace rule applies to both paths. Disagreement goes to a reader, and the queue is
     small because the gate is cheap. */
  let value = ''; let via = 'm2m';
  if (label) {
    const j1 = await post('m2m', { strings: [source], source: 'en', target: code });
    const j2 = await post('instruct', { strings: [source], source: 'en', target: code, ...(termsFor(code) ? { terms: termsFor(code) } : {}) });
    const a = (((j1 && j1.results) || [])[0] || {});
    const b = (((j2 && j2.results) || [])[0] || {});
    if (a.rejected === 'account_quota' || b.rejected === 'account_quota') {
      refusedAll = true; held.push({ code, key, why: 'route refused: account_quota (allocation spent)' }); continue;
    }
    const v1 = a.out ? String(a.out).trim() : '';
    const v2 = b.out ? String(b.out).trim() : '';
    if (!v1 || !v2) {
      const rej = [a.rejected, b.rejected].filter(Boolean).join('/');
      held.push({ code, key, why: 'label: one vote missing' + (rej ? ' (' + rej + ')' : ''), value: v1 || v2 });
      if (++emptyStreak >= EMPTY_STREAK_STOP) { refusedAll = true; console.log('stopping: ' + emptyStreak + ' cells in a row came back with no value; that is the pool, not the slice'); }
      continue;
    }
    emptyStreak = 0;
    if (v1 !== v2 && v1.toLowerCase() !== v2.toLowerCase()) {
      perKeyRefused.set(key, (perKeyRefused.get(key) || 0) + 1);
      held.push({ code, key, why: 'label: votes disagree', value: v1 + ' | ' + v2 });
      readerQueue.push({ code, key, source, votes: [v1, v2], why: 'word' });
      continue;
    }
    if (senseWords(v1).length > senseWords(source).length + 1) {
      perKeyRefused.set(key, (perKeyRefused.get(key) || 0) + 1);
      held.push({ code, key, why: 'label: answer is longer than its source', value: v1 }); continue;
    }
    if (braces(v1) !== braces(source)) {
      perKeyRefused.set(key, (perKeyRefused.get(key) || 0) + 1);
      held.push({ code, key, why: 'label: brace tokens differ: ' + braces(v1) + ' vs ' + braces(source), value: v1 }); continue;
    }
    if (v1 === source) { held.push({ code, key, why: 'identical to English' }); continue; }
    value = v1 === v2 ? v1 : capitalByRule(v1, source);
    via = v1 === v2 ? 'two-vote' : 'two-vote-capital';
  } else {
    const j1 = await post('m2m', { strings: [source], source: 'en', target: code });
    const out = ((j1 && j1.results) || [])[0] || {};
    if (out.rejected === 'account_quota') {
      refusedAll = true; held.push({ code, key, why: 'route refused: account_quota (allocation spent)' }); continue;
    }
    value = out.out ? String(out.out).trim() : '';
    if (!value || value === source || braces(value) !== braces(source)) {
      const j2 = await post('instruct', { strings: [source], source: 'en', target: code, ...(termsFor(code) ? { terms: termsFor(code) } : {}) });
      const r2 = ((j2 && j2.results) || [])[0] || {};
    var r2rejected = r2.rejected || null;
      if (r2.rejected === 'account_quota') {
        refusedAll = true; held.push({ code, key, why: 'route refused: account_quota (allocation spent)' }); continue;
      }
      const alt = r2.out ? String(r2.out).trim() : '';
      if (alt && alt !== source && braces(alt) === braces(source)) { value = alt; via = 'instruct'; }
    }
    if (!value) {
      held.push({ code, key, why: refusedAll ? 'route refused: account_quota (allocation spent)'
        : (r2rejected ? 'route rejected: ' + String(r2rejected) : 'no answer') });
      if (++emptyStreak >= EMPTY_STREAK_STOP) { refusedAll = true; console.log('stopping: ' + emptyStreak + ' cells in a row came back with no value; that is the pool, not the slice'); }
      continue;
    }
    emptyStreak = 0;
    if (value === source) { held.push({ code, key, why: 'identical to English' }); continue; }
    if (braces(value) !== braces(source)) {
      perKeyRefused.set(key, (perKeyRefused.get(key) || 0) + 1);
      held.push({ code, key, why: 'brace tokens differ on both routes: ' + braces(value) + ' vs ' + braces(source), value }); continue;
    }
    const b1 = await post('instruct', { strings: [value], source: code, target: 'en' });
    const b2 = await post('m2m', { strings: [value], source: code, target: 'en' });
    const ver = verdictTwo(source, code, { out: value }, { instruct: ((b1 && b1.results) || [])[0] || null, m2m: ((b2 && b2.results) || [])[0] || null });
    if (ver.state !== 'proven') {
      perKeyRefused.set(key, (perKeyRefused.get(key) || 0) + 1);
      held.push({ code, key, value, why: ver.why || ver.state }); continue;
    }
  }
  const pack = loadPack(code);
  pack[key] = value;
  if (WRITE) {
    savePack(code, pack);
    if (C.provenanceSidecar) {
      /* PRISM's shape, read off its own file: {locale: {key: {source, route, model, at, back_translation}}}. A
         value written here is stamped 'machine' with the route and the gate, because a value with no origin is
         what blocked ORION's deploy for 88 strings. */
      const sp = path.join(ROOT, C.provenanceSidecar);
      let side = {};
      try { side = JSON.parse(fs.readFileSync(sp, 'utf8')); } catch (e) {}
      side[code] = side[code] || {};
      side[code][key] = { source: 'machine', route: via, model: via === 'instruct' ? 'llama-3.3-70b-instruct' : '@cf/meta/m2m100-1.2b',
        gate: via === 'two-vote' || via === 'two-vote-capital' ? 'two votes agree' : 'prover',
        at: new Date().toISOString().slice(0, 10) };
      fs.writeFileSync(sp, JSON.stringify(side, null, 0) + '\n');
    }
    if (C.provenance) {
      const pp = path.join(C.provenance, code + '.provenance.json');
      let rec = { origin: {}, reviewed: [] };
      try { rec = JSON.parse(fs.readFileSync(pp, 'utf8')); } catch (e) {}
      rec.origin = rec.origin || {}; rec.reviewed = rec.reviewed || [];
      rec.origin[key] = 'machine';
      fs.writeFileSync(pp, JSON.stringify(rec, null, 0) + '\n');
      fs.appendFileSync(path.join(C.provenance, 'written.jsonl'), JSON.stringify({
        ts: new Date().toISOString(), product: PRODUCT, locale: code, key, mark: 'machine',
        route: ROUTE_TAG, route_base: BASE, route_path: via === 'instruct' ? PATHS.instruct : (via === 'two-vote' ? PATHS.m2m + ' + ' + PATHS.instruct : PATHS.m2m),
        gate: via === 'two-vote' ? 'two votes agree exactly' : (via === 'two-vote-capital' ? 'two votes agree; capital by the source rule' : 'prover'),
        model: 'm2m100/llama-3.3-70b', run: 'i18n-daily-fill.mjs',
        tree: C.dir, tree_commit: COMMIT,
      }) + '\n');
    }
  }
  written.push({ code, key, value, via });
  console.log('ok   ' + code + ' ' + key.slice(0, 40));
}

/* ---- the record moves with the cells ---- */
if (WRITE && written.length) {
  for (const w of written) {
    const e = debt.entries[w.key];
    if (e) e.packs = Math.max(0, e.packs - 1);
  }
  fs.writeFileSync(C.debt, JSON.stringify(debt, null, 1) + '\n');
  if (C.baseline && fs.existsSync(C.baseline)) {
    const lines = fs.readFileSync(C.baseline, 'utf8').split('\n');
    const drop = new Set(written.map((w) => w.code + '\u0000' + w.key));
    const out = []; let cur = null; let removed = 0;
    for (const ln of lines) {
      const m = ln.match(/^"([^"]+)": \[$/);
      if (m) { cur = m[1]; out.push(ln); continue; }
      const k = ln.match(/^"([^"]+)",$/);
      if (k && cur && drop.has(cur + '\u0000' + k[1])) { removed++; continue; }
      out.push(ln);
    }
    fs.writeFileSync(C.baseline, out.join('\n'));
    if (C.ceiling && fs.existsSync(C.ceiling)) {
      const lim = JSON.parse(fs.readFileSync(C.ceiling, 'utf8'));
      const total = out.filter((l) => /^"[^"]+",$/.test(l)).length;
      lim.ceiling_by_ref = lim.ceiling_by_ref || {};
      if (lim.ceiling_by_ref[C.refSize] !== undefined) lim.ceiling_by_ref[C.refSize] = total;
      fs.writeFileSync(C.ceiling, JSON.stringify(lim, null, 1) + '\n');
    }
    console.log('baseline: ' + removed + ' entr(ies) removed');
  }
}
/* A disagreement is where a person's attention is worth spending, so it leaves the run as a queue rather than a
   line in a log that a later sandbox forgets. Case-only disagreements are marked apart: "terug" against
   "Terug" is the same word twice, and whether that counts as agreement is a decision, not a coin. */
if (WRITE && readerQueue.length) {
  const QP = path.join(ROOT, 'tools/release/i18n-label-reader-queue.json');
  let q = {};
  try { q = JSON.parse(fs.readFileSync(QP, 'utf8')); } catch (e) {}
  q[PRODUCT] = q[PRODUCT] || {};
  for (const r of readerQueue) {
    const id = r.code + '|' + r.key;
    const prev = q[PRODUCT][id];
    q[PRODUCT][id] = { locale: r.code, key: r.key, source: r.source, votes: r.votes, kind: r.why,
      seen: (prev ? prev.seen : 0) + 1, at: new Date().toISOString().slice(0, 10) };
  }
  for (const w of written) delete q[PRODUCT][w.code + '|' + w.key];
  fs.writeFileSync(QP, JSON.stringify(q, null, 1) + '\n');
  console.log('reader queue: ' + readerQueue.length + ' disagreement(s) written to ' + QP);
}
if (WRITE) {
  for (const h of held) {
    if (!/brace tokens differ|drift|no answer/.test(String(h.why))) continue;   /* not a skip, a refusal */
    const id = h.code + '|' + h.key;
    const prev = refusals[PRODUCT][id] || { n: 0 };
    refusals[PRODUCT][id] = { n: prev.n + 1, why: String(h.why).slice(0, 160), at: new Date().toISOString().slice(0, 10) };
  }
  for (const w of written) delete refusals[PRODUCT][w.code + '|' + w.key];
  fs.writeFileSync(REFUSALS, JSON.stringify(refusals, null, 1) + '\n');
}
if (refusal) {
  console.log('REFUSED: the route answered ' + refusal.code + ' (' + refusal.reason + ') at ' + refusal.at
    + ': this run spent nothing and filled nothing. Cloudflare does not tell the worker when the allocation'
    + ' resets, so the first call that succeeds is the reset signal.');
}
const by = {};
for (const h of held) by[h.why] = (by[h.why] || 0) + 1;
console.log('written ' + written.length + ', held ' + held.length + (WRITE ? '' : ' (dry run, nothing saved)'));
console.log('held by reason: ' + JSON.stringify(by));
/* Where the day's neurons went, as far as the ledger knows. A run that cannot say this leaves the next person
   guessing which lane spent the pool; the 16 Dec ledger understated the account by 4.6x precisely because
   callers did not book, so this prints what IS booked and says that is what it is. */
try {
  const day = new Date().toISOString().slice(0, 10);
  const by = new Map();
  for (const line of fs.readFileSync(path.join(process.env.HOME || '', '.aethon/ai-spend.jsonl'), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let r; try { r = JSON.parse(line); } catch (e) { continue; }
    if (!String(r.ts || '').startsWith(day)) continue;
    const k = r.product + ' / ' + r.route;
    by.set(k, (by.get(k) || 0) + (Number(r.neurons) || 0));
  }
  const total = [...by.values()].reduce((a, b) => a + b, 0);
  /* A number that can only understate prints as a floor. "60.8 booked" reads like the day's spend; it is the
     day's known spend, and reading a floor as a total is how a ledger understated a day by 4.6x. */
  console.log('today (' + day + '): at least ' + total.toFixed(1) + ' neurons booked of 10000, unbooked callers not counted');
  for (const [k, v] of [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log('  ' + v.toFixed(1) + '  ' + k);
  console.log('  (a floor, not the account total: a caller that does not book is invisible here)');
} catch (e) {}

fs.writeFileSync('/tmp/daily-fill-' + PRODUCT + '.json', JSON.stringify({ product: PRODUCT, write: WRITE, tree: C.dir, tree_commit: COMMIT, refusal, written, held }, null, 1) + '\n');
process.exit(0);
