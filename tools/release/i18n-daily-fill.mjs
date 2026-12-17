#!/usr/bin/env node
/* The daily fill: take the next slice of a product's backlog, translate it, prove it, refuse what cannot be proved,
 * and write only what survives. Built to run unattended at the 00:00 UTC reset, because a day that passes without a
 * run is a day of the account's 10,000 neurons spent on nothing.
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
import path from 'node:path';
import { verdictTwo } from './i18n_roundtrip_prover.mjs';
import { spend, tokensFromText } from './ai-spend.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const WRITE = argv.includes('--write');
const PRODUCT = opt('product', 'orion');
const LIMIT = Number(opt('limit', '40'));
/* The route is an argument, not a weld. datum-tr is the translator this fleet calls today and is the default;
   the lang-fill worker, when its credential exists, is a --url away. A fill may only spend a route built for
   fills: a product endpoint is somebody's chat allowance, and this lane already emptied LUCID's once. */
const BASE = (opt('url', process.env.TR_BASE || 'https://datum-tr.aethongroup.workers.dev')).replace(/\/+$/, '');
const PATHS = { m2m: opt('path', '/translate'), instruct: opt('instruct-path', '/translate-instruct') };
if (/\/api(\/|$)|\/chat|pages\.dev/i.test(BASE)) {
  console.error('REFUSING: ' + BASE + ' serves a user-facing product, so a fill must not spend it. Point --url at a translator.');
  process.exit(2);
}
for (const [k, v] of Object.entries(PATHS)) if (!v.startsWith('/')) { console.error('REFUSING: --' + k + ' path must start with /'); process.exit(2); }
const ROUTE_TAG = BASE.replace(/^https?:\/\//, '') + PATHS.m2m;
const ROOT = opt('root', '.');
const fail = (c, m) => { process.stderr.write('FAIL: ' + m + '\n'); process.exit(c); };

const CONFIG = {
  orion: {
    dir: '/tmp/orion-web/lang', shape: 'json', ext: '.json',
    provenance: '/tmp/orion-web/tools/provenance',
    debt: path.join(ROOT, 'tools/release/i18n-key-parity-orion.json'),
    baseline: '/tmp/orion-web/tools/lang-gaps-baseline.json',
    ceiling: '/tmp/orion-web/tools/lang-gaps-limit.json', refSize: '1068',
  },
  stash: {
    dir: path.join(ROOT, 'stash-android-src/app/assets/locales'), shape: 'properties', ext: '.properties',
    provenance: null,
    debt: path.join(ROOT, 'tools/release/i18n-key-parity-stash.json'),
    baseline: null, ceiling: null,
  },
};
const C = CONFIG[PRODUCT] || fail(2, 'unknown --product ' + PRODUCT);
if (process.env.TR_DIR) C.dir = process.env.TR_DIR;   /* the stub test points this at a throwaway copy */
if (!fs.existsSync(C.dir)) fail(3, 'pack directory missing: ' + C.dir);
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
const codes = fs.readdirSync(C.dir).filter((f) => f.endsWith(C.ext))
  .map((f) => f.slice(0, -C.ext.length))
  .filter((c) => c !== 'en' && c !== 'index' && !c.includes('.'));

/* ---- the slice: the cells that are actually short, counted from the packs ----
   It used to iterate the debt record and take the keys whose `packs` field was highest. That field counts
   how many packs CARRY the key, not how many lack it, so the sort put the keys present everywhere at the
   top, found nothing missing, and exited "nothing to do" while the same tree had 4,512 short cells across
   96 packs and 1,063 keys (measured 2026-12-17). The record also carries 5 keys that are not in English
   and omits 76 that are. The packs are the fact; the record is a cross-check that is now reported when it
   disagrees instead of deciding the slice. */
const debt = JSON.parse(fs.readFileSync(C.debt, 'utf8'));
const packs = new Map();
for (const code of codes) { try { packs.set(code, loadPack(code)); } catch (e) { /* unreadable pack: not counted */ } }
const shortByKey = new Map();
let shortCells = 0;
for (const key of Object.keys(en)) {
  let n = 0;
  for (const [code, pack] of packs) if (pack && pack[key] === undefined) n++;
  if (n > 0) { shortByKey.set(key, n); shortCells += n; }
}
const queue = [];
for (const [key, n] of [...shortByKey.entries()].sort((a, b) => b[1] - a[1])) {
  for (const [code, pack] of packs) {
    if (queue.length >= LIMIT) break;
    if (pack && pack[key] === undefined) queue.push({ code, key, shortIn: n });
  }
  if (queue.length >= LIMIT) break;
}
const recordSays = Object.keys(debt.entries || {}).length;
console.log('plan: ' + shortCells + ' short cell(s) across ' + shortByKey.size + ' key(s) and ' + packs.size +
            ' pack(s); the record names ' + recordSays + ' key(s) and this run would fill ' + queue.length + ' cell(s)');
if (recordSays !== shortByKey.size) {
  console.log('note: the record and the packs disagree on how many keys are short (' + recordSays + ' vs ' +
              shortByKey.size + '). The packs decide the slice; the record is the cross-check.');
}
if (!queue.length) { console.log('nothing to do: no key in the English reference is missing from any pack'); process.exit(3); }
console.log('slice: ' + queue.length + ' cell(s) from ' + C.debt + ' via ' + ROUTE_TAG);

/* ---- the route ---- */
const UA = { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://aethongroup.com)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let refusedAll = false;
async function post(route, body) {
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(BASE + PATHS[route], { method: 'POST', headers: UA, body: JSON.stringify(body) });
      if (!r.ok) { if (r.status === 429) { await sleep(1500 + a * 1500); continue; } return null; }
      const j = await r.json();
      const res = j.results || [];
      spend({ product: PRODUCT, route: 'daily-fill-' + route + ' via ' + BASE.replace(/^https?:\/\//, '') + PATHS[route], model: j.model || 'unknown',
        inTokens: tokensFromText((body.strings || []).join('\n')),
        outTokens: tokensFromText(res.map((x) => x.out || '').join('\n')),
        note: 'asked ' + (body.strings || []).length + ', got ' + res.filter((x) => x.out).length + ', route ' + BASE + PATHS[route], ms: 0 });
      if (res.length && res.every((x) => x.rejected === 'account_quota')) { refusedAll = true; await sleep(2000); continue; }
      return j;
    } catch (e) { await sleep(1000); }
  }
  return null;
}

const braces = (s) => (String(s).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
const written = [], held = [];
for (const { code, key } of queue) {
  if (refusedAll) { held.push({ code, key, why: 'route refused: allocation spent' }); continue; }
  const source = en[key];
  const j1 = await post('m2m', { source: 'en', target: code, strings: [source] });
  let out = ((j1 && j1.results) || [])[0];
  let value = out && out.out ? String(out.out).trim() : '';
  if (out && out.rejected === 'account_quota') {
    refusedAll = true;
    held.push({ code, key, why: 'route refused: account_quota (allocation spent)' });
    continue;
  }
  if (!value || value === source) {
    const j2 = await post('instruct', { source: 'en', target: code, strings: [source], model: 'llama', max_tokens: 512, repair: true });
    const r2 = ((j2 && j2.results) || [])[0];
    value = r2 && r2.out ? String(r2.out).trim() : '';
  }
  if (!value) {
    held.push({ code, key, why: refusedAll ? 'route refused: account_quota (allocation spent)' : 'no answer' });
    continue;
  }
  if (value === source) { held.push({ code, key, why: 'identical to English' }); continue; }
  if (braces(value) !== braces(source)) { held.push({ code, key, why: 'brace tokens differ: ' + braces(value) + ' vs ' + braces(source), value }); continue; }
  const b1 = await post('instruct', { source: code, target: 'en', strings: [value], model: 'llama', max_tokens: 512 });
  const b2 = await post('m2m', { source: code, target: 'en', strings: [value] });
  const ver = verdictTwo(source, code, { out: value }, { instruct: ((b1 && b1.results) || [])[0] || null, m2m: ((b2 && b2.results) || [])[0] || null });
  if (ver.state !== 'proven') { held.push({ code, key, value, why: ver.why || ver.state }); continue; }
  const pack = loadPack(code);
  pack[key] = value;
  if (WRITE) {
    savePack(code, pack);
    if (C.provenance) {
      const pp = path.join(C.provenance, code + '.provenance.json');
      let rec = { origin: {}, reviewed: [] };
      try { rec = JSON.parse(fs.readFileSync(pp, 'utf8')); } catch (e) {}
      rec.origin = rec.origin || {}; rec.reviewed = rec.reviewed || [];
      rec.origin[key] = 'machine';
      fs.writeFileSync(pp, JSON.stringify(rec, null, 0) + '\n');
      fs.appendFileSync(path.join(C.provenance, 'written.jsonl'), JSON.stringify({
        ts: new Date().toISOString(), product: PRODUCT, locale: code, key, mark: 'machine',
        route: ROUTE_TAG, route_base: BASE, model: 'm2m100/llama-3.3-70b', run: 'i18n-daily-fill.mjs',
      }) + '\n');
    }
  }
  written.push({ code, key, value });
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
const by = {};
for (const h of held) by[h.why] = (by[h.why] || 0) + 1;
console.log('written ' + written.length + ', held ' + held.length + (WRITE ? '' : ' (dry run, nothing saved)'));
console.log('held by reason: ' + JSON.stringify(by));
fs.writeFileSync('/tmp/daily-fill-' + PRODUCT + '.json', JSON.stringify({ product: PRODUCT, write: WRITE, written, held }, null, 1) + '\n');
process.exit(0);
