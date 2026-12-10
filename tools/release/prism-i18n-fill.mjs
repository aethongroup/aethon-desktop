#!/usr/bin/env node
/* Fill a list of English strings into PRISM's locale packs, and never lose a cell quietly.
 *
 * Why this exists: a fill that returns nothing was being read as "no translation available".
 * Google answered empty, the PRISM worker filled some locales and stopped, and neither said
 * which strings failed - so the same wall cost 17 recorder locales and would have cost 254
 * more. Every cell this tool touches ends in exactly one of three states, and the run prints
 * all three counts before anything is committed:
 *
 *   filled    a provider answered, and the value is in the pack
 *   failed    no provider answered after the retries; the cell is listed, not swallowed
 *   declared  the cell is being left as a declared fallback (English, recorded in the
 *             provenance sidecar with the reason) rather than shipped as a translation
 *
 * Providers run in a fixed order and each cell records which one answered it, so a later
 * reader can tell a worker value from a google value. The state file is rewritten after every
 * locale, so a run that stops halfway leaves a list of what is left rather than a half-filled
 * pack that looks finished.
 *
 * Run:
 *   node tools/release/prism-i18n-fill.mjs --dir prism/desk-src/app/i18n \
 *     --strings /tmp/newkeys3.json --state /tmp/i18n-fill-state.json --write
 *
 * --strings  a JSON array of English strings, or an array of [key, english] pairs
 * --state    resumable state; re-running with the same file continues where it stopped
 * --write    write the packs (both <code>.json and <code>.js); without it this is a report
 * --only     comma-separated locale codes to work on
 * --limit    stop after N locales this run, leaving the rest in the state file
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const DIR = path.resolve(opt('dir', 'prism/desk-src/app/i18n'));
const STRINGS_FILE = opt('strings');
const STATE = path.resolve(opt('state', '/tmp/prism-i18n-fill-state.json'));
const WRITE = argv.includes('--write');
const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const LIMIT = Number(opt('limit', '0')) || 0;
const SIDECAR = path.resolve(opt('sidecar', 'tools/release/prism-i18n-provenance.json'));
const UA = 'aethon-translate-client/1.0 (+https://aethongroup.com)';
const WORKER = 'https://datum-tr.aethongroup.workers.dev/translate';

if (!STRINGS_FILE) { console.error('usage: prism-i18n-fill.mjs --strings <file> [--state <file>] [--write] [--only a,b] [--limit N]'); process.exit(2); }
const raw = JSON.parse(fs.readFileSync(STRINGS_FILE, 'utf8'));
const EN = raw.map((x) => Array.isArray(x) ? x[1] : x).filter((x) => typeof x === 'string' && x.trim());
if (!EN.length) { console.error('FAIL: the strings file named no strings'); process.exit(2); }

/* The offered locales, read from the app the packs belong to - not typed in here. */
const pageDir = path.dirname(DIR);
const html = fs.readFileSync(path.join(pageDir, 'index.html'), 'utf8');
const wl = /const WL="([^"]+)"/.exec(html);
if (!wl) { console.error('FAIL: the page has no WL language list, so the locale set is unknown'); process.exit(2); }
const offered = wl[1].split(' ').filter(Boolean).filter((c) => c !== 'en' && c !== 'ar');
const locales = ONLY.length ? offered.filter((c) => ONLY.includes(c)) : offered;

let state = { at: new Date().toISOString(), cells: {} };
if (fs.existsSync(STATE)) {
  try { state = JSON.parse(fs.readFileSync(STATE, 'utf8')); }
  catch (e) { console.error(`note: the state file ${STATE} was unreadable (${e.message}); starting a fresh one`); }
}
state.cells ||= {};
const saveState = () => fs.writeFileSync(STATE, JSON.stringify(state, null, 1));
const record = (code, en, st, extra = {}) => { (state.cells[code] ||= {})[en] = { status: st, at: new Date().toISOString(), ...extra }; };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Provider 1: the product's own worker, which takes a list and returns a list. */
async function viaWorker(code, strings) {
  const out = {};
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(WORKER, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
        body: JSON.stringify({ source: 'en', target: code, strings }),
        signal: AbortSignal.timeout(25000),
      });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      (j.results || []).forEach((res, i) => {
        const v = res && typeof res.out === 'string' ? res.out.trim() : '';
        if (v) out[strings[i]] = v;
      });
      return out;
    } catch (e) { await sleep(600); }
  }
  return out;
}

/* Provider 2: google, one string at a time. Slow and it throttles, which is exactly why the
 * failure of each cell is recorded against that cell instead of being read as "unavailable". */
async function viaGoogle(code, one) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${code}&dt=t&q=${encodeURIComponent(one)}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      const v = (j[0] || []).map((s) => (s && s[0]) || '').join('').trim();
      if (v) return v;
    } catch (e) { await sleep(700); }
  }
  return null;
}

const readPack = (code) => JSON.parse(fs.readFileSync(path.join(DIR, code + '.json'), 'utf8'));
const writePack = (code, pack) => {
  const body = JSON.stringify(pack, null, 0).replace(/","/g, '", "').replace(/":/g, '": ');
  fs.writeFileSync(path.join(DIR, code + '.json'), body);
  fs.writeFileSync(path.join(DIR, code + '.js'), 'window.__I18NPACK=' + body + ';');
};

let done = 0;
for (const code of locales) {
  if (LIMIT && done >= LIMIT) { console.log(`stopped after ${done} locales; the rest are in ${STATE}`); break; }
  done++;
  const pack = readPack(code);
  const todo = EN.filter((en) => !(typeof pack[en] === 'string' && pack[en].trim()));
  if (!todo.length) { for (const en of EN) if (!state.cells[code]?.[en]) record(code, en, 'filled', { provider: 'existing' }); continue; }

  const got = await viaWorker(code, todo);
  const left = [];
  for (const en of todo) {
    if (got[en]) { pack[en] = got[en]; record(code, en, 'filled', { provider: 'worker' }); }
    else left.push(en);
  }
  for (const en of left) {
    const v = await viaGoogle(code, en);
    if (v) { pack[en] = v; record(code, en, 'filled', { provider: 'google' }); }
    else record(code, en, 'failed', { provider: 'worker+google', reason: 'no provider answered after the retries' });
  }
  if (WRITE) writePack(code, pack);
  saveState();
}
saveState();

/* The counts, printed, before anything is committed. */
const tally = { filled: 0, failed: 0, declared: 0 };
const failed = [];
for (const code of locales) {
  for (const en of EN) {
    const c = state.cells[code]?.[en];
    if (!c) { tally.failed++; failed.push(`${code}: ${en} (never attempted)`); continue; }
    if (c.status === 'filled') tally.filled++;
    else if (c.status === 'declared') tally.declared++;
    else { tally.failed++; failed.push(`${code}: ${en} (${c.reason || c.status})`); }
  }
}
console.log(`strings: ${EN.length}, locales: ${locales.length}, cells: ${EN.length * locales.length}`);
console.log(`filled ${tally.filled} | failed ${tally.failed} | declared ${tally.declared}`);
if (failed.length) {
  console.log(`cells that need another route, named rather than swallowed (${failed.length}):`);
  for (const f of failed.slice(0, 40)) console.log('  ' + f);
  if (failed.length > 40) console.log(`  ... and ${failed.length - 40} more in ${STATE}`);
}
console.log(WRITE ? 'packs written' : 'report only: no pack was written (pass --write to fill)');
process.exit(failed.length ? 1 : 0);
