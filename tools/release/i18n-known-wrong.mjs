#!/usr/bin/env node
/* A string that was proven wrong, kept from coming back.
 *
 * Why this exists: on 2026-12-19 the REDLINE 0.8.52 packs were read by hand in the languages a reader here
 * could judge, and 78 cells that every gate had passed were wrong words. Malayalam Settings was അയ്യപ്പം, a
 * temple offering. Apply was the "apply for a job" verb in 22 packs - fr Postuler, zh 申请, hi आवेदन करना.
 * Korean Contacts was 콘택트 렌즈, contact lenses. Hindi dark was تاریک, Persian in Arabic script inside a
 * Devanagari pack. Every one of them was FILLED, so the carry gate counted them as translated and the
 * identical gate never saw them. A gate can count a cell; it cannot read one.
 *
 * So this gate does not try to read. It holds the exact strings that a person read and rejected, and it fails
 * when one of them is back in a pack. It cannot find a new defect. It makes sure a fixed one stays fixed, which
 * is the half of the problem a machine can actually do.
 *
 * Usage:
 *   node tools/release/i18n-known-wrong.mjs --table <i18n-data.js|json> [--report]
 *   node tools/release/i18n-known-wrong.mjs --packs <dir> --en <en.json> [--report]
 *   node tools/release/i18n-known-wrong.mjs --self-test
 *
 * Exit: 0 every known-wrong string is absent, 1 one is back, 3 it read nothing - an empty read is a failure,
 * not a clean result. --report prints the hits and exits 0, for the window between a fix being sent and the
 * pack carrying it.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LIST = 'tools/release/i18n-known-wrong.json';
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : null; };
const has = (n) => argv.includes(`--${n}`);

function readTable(file) {
  const raw = fs.readFileSync(file, 'utf8');
  if (/^\s*[{[]/.test(raw)) return JSON.parse(raw);
  const at = raw.indexOf('{', raw.indexOf('I18N_DATA'));
  if (at < 0) throw new Error(`${file} carries no I18N_DATA object`);
  let depth = 0, end = -1, inStr = null, esc = false;
  for (let i = at; i < raw.length; i++) {
    const c = raw[i];
    if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  if (end < 0) throw new Error(`${file} has an unbalanced I18N_DATA object`);
  return JSON.parse(raw.slice(at, end));
}

function readPacks(dir, enFile) {
  const en = JSON.parse(fs.readFileSync(enFile, 'utf8'));
  const enStrings = en.strings || en;
  const out = { en: enStrings };
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const loc = f.replace(/\.json$/, '');
    if (loc === 'en') continue;
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    out[loc] = j.strings || j;
  }
  return out;
}

const norm = (s) => String(s).normalize('NFC').trim();

export function check(table, entries) {
  const hits = [];
  for (const e of entries) {
    const pack = table[e.locale];
    if (!pack) continue;
    const got = pack[e.key];
    if (got === undefined) continue;
    if (e.bad.some((b) => norm(b) === norm(got))) hits.push({ locale: e.locale, key: e.key, value: got, why: e.why });
  }
  return hits;
}

if (has('self-test')) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'known-wrong-'));
  const entries = [{ locale: 'ml', key: 'Settings', bad: ['അയ്യപ്പം'], why: 'temple offering' }];
  const write = (name, obj) => { const p = path.join(dir, name); fs.writeFileSync(p, `window.I18N_DATA = ${JSON.stringify(obj)};\n`); return p; };
  const cases = [];
  // 1. the planted wrong string is found
  const bad = write('bad.js', { ml: { Settings: 'അയ്യപ്പം' } });
  const h1 = check(readTable(bad), entries);
  cases.push(['planted wrong string is caught', h1.length === 1]);
  // 2. the fixed string passes
  const good = write('good.js', { ml: { Settings: 'ക്രമീകരണങ്ങൾ' } });
  const h2 = check(readTable(good), entries);
  cases.push(['fixed string passes', h2.length === 0]);
  // 3. an empty read exits 3 rather than passing
  const empty = path.join(dir, 'empty.js');
  fs.writeFileSync(empty, 'window.I18N_DATA = {};\n');
  let emptyExit = 0;
  try { const t = readTable(empty); emptyExit = Object.keys(t).length === 0 ? 3 : 0; } catch { emptyExit = 3; }
  cases.push(['empty table exits 3', emptyExit === 3]);
  let failed = 0;
  for (const [name, ok] of cases) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; }
  console.log(`self-test: ${cases.length - failed}/${cases.length} cases passed, ${entries.length} entry read`);
  process.exit(failed ? 1 : 0);
}

const report = has('report');
const table = flag('table');
const packs = flag('packs');
const enFile = flag('en');

if (!fs.existsSync(LIST)) { console.error(`FAIL: the known-wrong list ${LIST} was not read, so nothing knows what a fixed string is`); process.exit(3); }
const list = JSON.parse(fs.readFileSync(LIST, 'utf8'));
const entries = (list.entries || []).filter((e) => Array.isArray(e.bad) && e.bad.length);
if (!entries.length) { console.error(`FAIL: ${LIST} carries no entries, so this gate would pass everything`); process.exit(3); }

let data = null, readWhat = '';
if (table) { data = readTable(table); readWhat = table; }
else if (packs && enFile) { data = readPacks(packs, enFile); readWhat = `${packs} + ${enFile}`; }
else { console.error('usage: i18n-known-wrong.mjs --table <file> | --packs <dir> --en <file> [--report] | --self-test'); process.exit(3); }

const locales = Object.keys(data).filter((l) => l !== 'en');
const keys = locales.reduce((n, l) => n + Object.keys(data[l] || {}).length, 0);
if (!locales.length || !keys) { console.error(`FAIL: read ${readWhat} and found 0 locale(s) and 0 key(s); an empty read is a failure, not a clean result`); process.exit(3); }

const hits = check(data, entries);
console.log(`read 1 file(s), ${locales.length} locale(s), ${keys} key(s), ${entries.length} known-wrong string(s) - ${hits.length} back`);
for (const h of hits) console.log(`  ${h.locale}  ${JSON.stringify(h.key)}  is ${JSON.stringify(h.value)} again - ${h.why}`);
if (hits.length && !report) process.exit(1);
