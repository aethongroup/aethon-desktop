#!/usr/bin/env node
/* One word doing two different jobs on the same screen.
 *
 * Why this exists: on 2026-12-19 a hand read of the REDLINE 0.8.52 packs found Spanish using "aplicar" for
 * both Apply and Set, Chinese using 设置 for both Settings and Set, and one word for both Close and Turn off in
 * tr, hi, bn, pa, gu and mr. None of those is a mistranslation a reader would catch as nonsense; each is a
 * button that does not say what it does, and every gate we have passed them because both cells were filled.
 *
 * The rule is narrow on purpose: a short label in a pack may not carry the same value as a different short
 * label in the same pack. It is not a translation check. It finds a collision, and a collision is a question
 * for a reader, not a verdict.
 *
 * What it deliberately does not flag:
 *   - keys that differ only by case or a trailing space (Overlay/overlay, Testing /Testing): the pack is right
 *   - pairs a person has allowed, in tools/release/i18n-two-jobs-allow.json, each with its reason
 *     (thread/threads, n/a/none, position/location - one word is correct for both)
 *
 * Report-only until the packs it flags have been read: a gate that fires 58 times on its first run and blocks
 * the build is a gate a lane turns off, and then nobody is reading it at all. The flip to blocking is one
 * argument, and the day it flips the allowlist is the record of what a person already decided.
 *
 * Usage:
 *   node tools/release/i18n-two-jobs.mjs --table <i18n-data.js|json> [--json out.json]
 *   node tools/release/i18n-two-jobs.mjs --packs <dir> --en <en.json>
 *   node tools/release/i18n-two-jobs.mjs --self-test
 *
 * Exit: 0 always when it read something (report-only), 3 when it read nothing - an empty read is a failure,
 * not a clean result.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ALLOW = 'tools/release/i18n-two-jobs-allow.json';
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
  const out = { en: en.strings || en };
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const loc = f.replace(/\.json$/, '');
    if (loc === 'en') continue;
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    out[loc] = j.strings || j;
  }
  return out;
}

const keyNorm = (k) => String(k).replace(/<[^>]+>/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
/* A label: short, no sentence punctuation, at most three words. A sentence that happens to repeat a word is
 * not a collision, and neither is a placeholder. */
const isLabel = (k) => {
  const t = String(k).replace(/<[^>]+>/g, '').trim();
  return t.length > 0 && t.length <= 18 && !/[.!?:]\s/.test(t) && t.split(/\s+/).length <= 3 && !/%s/.test(t);
};

export function findTwoJobs(table, allow) {
  /* An allowance is either a bare pair (every locale) or {keys, why, locales} when one pack decided it. */
  const allowed = (allow.pairs || []).map((p) => (Array.isArray(p) ? { keys: p, locales: null } : p));
  const pairKey = (keys) => keys.slice().sort().join('||');
  const isAllowed = (loc, keys) => allowed.some((a) => (!a.locales || a.locales.includes(loc)) && pairKey(a.keys) === pairKey(keys));
  const hits = [];
  for (const [loc, pack] of Object.entries(table)) {
    if (loc === 'en' || !pack || typeof pack !== 'object') continue;
    const byValue = new Map();
    for (const [k, v] of Object.entries(pack)) {
      if (!isLabel(k)) continue;
      const s = String(v).trim().toLowerCase();
      if (!s) continue;
      if (!byValue.has(s)) byValue.set(s, []);
      byValue.get(s).push(k);
    }
    for (const [value, keys] of byValue) {
      const distinct = [...new Set(keys.map(keyNorm))];
      if (distinct.length < 2) continue;
      /* A plural is not two jobs: thread/threads is one word doing one job twice. Mechanical, so the check does
       * not need an allowance for a pattern, and a pack where the singular word is wrong stays visible. */
      if (distinct.length === 2 && distinct.some((k) => distinct.includes(k + 's'))) continue;
      if (isAllowed(loc, distinct)) continue;
      hits.push({ locale: loc, value, keys: distinct.sort() });
    }
  }
  return hits;
}

if (has('self-test')) {
  const allow = { pairs: [['thread', 'threads']] };
  const cases = [];
  const planted = findTwoJobs({ es: { Apply: 'aplicar', Set: 'aplicar' } }, allow);
  cases.push(['a planted double-duty label is caught', planted.length === 1 && planted[0].keys.join(',') === 'apply,set']);
  const caseOnly = findTwoJobs({ ar: { Overlay: 'التراكب', overlay: 'التراكب' } }, allow);
  cases.push(['keys differing only by case are not a collision', caseOnly.length === 0]);
  const allowedPair = findTwoJobs({ ko: { thread: '스레드', threads: '스레드' } }, allow);
  cases.push(['an allowed pair is silent', allowedPair.length === 0]);
  const sentence = findTwoJobs({ ml: { 'The clip was saved.': 'ഒന്നും സംരക്ഷിച്ചില്ല.', 'Nothing was saved.': 'ഒന്നും സംരക്ഷിച്ചില്ല.' } }, allow);
  cases.push(['sentences are not labels', sentence.length === 0]);
  let failed = 0;
  for (const [name, ok] of cases) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; }
  console.log(`self-test: ${cases.length - failed}/${cases.length} cases passed`);
  process.exit(failed ? 1 : 0);
}

const table = flag('table');
const packs = flag('packs');
const enFile = flag('en');
const jsonOut = flag('json');

let data = null, readWhat = '';
if (table) { data = readTable(table); readWhat = table; }
else if (packs && enFile) { data = readPacks(packs, enFile); readWhat = `${packs} + ${enFile}`; }
else { console.error('usage: i18n-two-jobs.mjs --table <file> | --packs <dir> --en <file> | --self-test'); process.exit(3); }

const locales = Object.keys(data).filter((l) => l !== 'en');
const keys = locales.reduce((n, l) => n + Object.keys(data[l] || {}).length, 0);
if (!locales.length || !keys) { console.error(`FAIL: read ${readWhat} and found 0 locale(s) and 0 key(s); an empty read is a failure, not a clean result`); process.exit(3); }

if (!fs.existsSync(ALLOW)) { console.error(`FAIL: the allowlist ${ALLOW} was not read, so every benign pair would read as a finding`); process.exit(3); }
const allow = JSON.parse(fs.readFileSync(ALLOW, 'utf8'));

const hits = findTwoJobs(data, allow);
console.log(`read 1 file(s), ${locales.length} locale(s), ${keys} key(s), ${(allow.pairs || []).length} allowed pair(s) - ${hits.length} label(s) doing two jobs`);
for (const h of hits) console.log(`  ${h.locale}  ${JSON.stringify(h.value)}  <-  ${h.keys.join(' / ')}`);
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ id: 'i18n-two-jobs', report_only: true, source: readWhat, locales: locales.length, keys, allowed_pairs: (allow.pairs || []).length, hits }, null, 1) + '\n');
process.exit(0);
