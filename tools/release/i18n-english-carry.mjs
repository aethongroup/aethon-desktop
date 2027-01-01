#!/usr/bin/env node
/* How much of each locale is still English, and how much of that a ruling explains.
 *
 * Why this exists: a key-counting gate says a locale carries a string when the pack holds any value
 * for it. A pack holding the English text carries the key and renders English, so "97 locales carry
 * all 150 asked strings" can be true while 58 of them are reading English. REDLINE 0.8.52 shipped
 * that way: the site lane read the packaged table out of app.asar and found 58 of 97 desktop locales
 * carrying the two failure sentences as the English text verbatim, sn with 96 of its 210 keys
 * identical to English.
 *
 * The rule: a value identical to its English source is EXPLAINED only when one of the ruling classes
 * in tools/release/i18n-stays-english.json covers the key - a brand or product name, a feature name,
 * an identifier (a name, an abbreviation, a unit, a name followed by a version), or a string with no
 * letters in it at all. Everything else is UNEXPLAINED: it is a string that should have been
 * translated and was not. No "another pack keeps it too" exemption: ninety packs sharing a hole is
 * still a hole.
 *
 * Two numbers are printed for every locale, because one alone misleads:
 *   identical  every value equal to its English source after whitespace normalisation
 *   unexplained  those not covered by a ruling - the only number that says "this language is partial"
 *
 * Usage:
 *   node tools/release/i18n-english-carry.mjs --table <i18n-data.js|json> [--report] [--json out.json]
 *   node tools/release/i18n-english-carry.mjs --packs <dir> --en <en.json> [--report]
 *
 * Exit: 0 when every locale has no unexplained English (or --report), 1 when some locale does,
 * 3 when it read nothing - an empty read is a failure, not a clean result.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const has = (name) => argv.includes(name);
const RULES = 'tools/release/i18n-stays-english.json';
const TOKENS = 'tools/release/i18n-invariant-tokens.json';
const report = has('--report');
const jsonOut = flag('--json');

const table = flag('--table');
const packs = flag('--packs');
const enFile = flag('--en');

/* A SELF-TEST FOR THE STOP ITSELF. The rule is "read the config or stop and name it", and a rule nobody has
 * watched refuse is the rule that turns back into a default the next time somebody tidies the branch. This
 * plants a tree with the rulings present and the invariant-token list missing, runs this file there, and
 * requires exit 3 with the sentence naming the file - then plants the list and requires the run to get past
 * that check. */
if (has('--self-test')) {
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'english-carry-'));
  fs.mkdirSync(path.join(dir, 'tools', 'release'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tools', 'release', 'i18n-stays-english.json'),
    JSON.stringify({ identifiers: { tokens: [] }, units: { tokens: [] }, feature_names: { names: [] },
      measurements: { values: ['1% low', '0.1% low', '30 fps', '60 fps, best'] } }));
  let pass = 0, fail = 0;
  const check = (name, ok, detail) => {
    if (ok) { pass++; console.log('PASS: ' + name); }
    else { fail++; console.log('FAIL: ' + name + (detail ? ' - ' + detail : '')); }
  };
  const run = () => spawnSync(process.execPath, [process.argv[1]], { cwd: dir, encoding: 'utf8' });
  const missing = run();
  check('a run with no invariant-token list stops with exit 3', missing.status === 3, 'exit ' + missing.status);
  check('and names the file it could not read',
    /invariant-token list was not read/.test(missing.stdout + missing.stderr) && /i18n-invariant-tokens\.json/.test(missing.stdout + missing.stderr),
    (missing.stdout + missing.stderr).trim().slice(0, 240));
  fs.writeFileSync(path.join(dir, 'tools', 'release', 'i18n-invariant-tokens.json'), JSON.stringify({ tokens: [], product_names: [] }));
  const present = run();
  check('with the list present the same run does not stop on it',
    !/invariant-token list was not read/.test(present.stdout + present.stderr),
    (present.stdout + present.stderr).trim().slice(0, 240));
  /* THE MEASUREMENTS CLASS, BOTH WAYS, on a table this test writes: the four ruled strings must be explained
     and a phrase that is not a measurement must stay a hole. A class that explains whatever it is given is the
     shape that makes a gate green about nothing. */
  fs.writeFileSync(path.join(dir, 'table.json'), JSON.stringify({
    de: { '30 fps': '30 fps', '1% low': '1% low', '60 fps, best': '60 fps, best', 'Frame pacing': 'Frame pacing' },
  }));
  const t = spawnSync(process.execPath, [process.argv[1], '--table', 'table.json', '--report', '--json', 'out.json'], { cwd: dir, encoding: 'utf8' });
  let out = {};
  try { out = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')); } catch (e) { out = {}; }
  const row = (out.locales || [])[0] || {};
  check('the measurements class explains a number with its unit', row.explained === 3, 'explained ' + row.explained + ' of 4 (' + t.stdout.trim().slice(0, 120) + ')');
  check('and leaves a phrase that is not a measurement as a hole', row.unexplained === 1 && (row.unexplained_keys || []).includes('Frame pacing'), JSON.stringify(row.unexplained_keys));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`english-carry self-test: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

/* The rulings. A missing rules file is not "no rules" - it would silently turn every brand name into a
 * hole, or worse, turn nothing into a hole and pass. It stops the run. */
if (!fs.existsSync(RULES)) { console.error(`FAIL: the stays-English rules were not read: ${RULES} does not exist, so nothing here knows what a ruling is`); process.exit(3); }
const rules = JSON.parse(fs.readFileSync(RULES, 'utf8'));
/* The token list is read or the run stops. It is the list that makes a product name or a unit an identifier
 * rather than a hole; a pass without it would report thousands of holes it cannot explain, and a count nobody
 * can act on is the same as no count. */
if (!fs.existsSync(TOKENS)) { console.error(`FAIL: the invariant-token list was not read: ${TOKENS} does not exist, so this pass could not tell an identifier from a hole`); process.exit(3); }
const tokens = JSON.parse(fs.readFileSync(TOKENS, 'utf8'));

/* The identifiers class is the explicit token list plus the product and feature names, and it is the
 * only exemption this gate grants. Case is ignored: "OK" and "ok" are one token. */
const IDENT = new Set();
for (const t of (rules.identifiers && rules.identifiers.tokens) || []) IDENT.add(String(t).trim().toLowerCase());
/* Units and symbols: CPU, GPU, MHz, n/a. A class of its own since 2026-12-19, because on the 0.8.52
 * read most of the unexplained cells were units, and a number that calls a unit a hole is a number
 * nobody can act on. A word is never a unit: Close and Fan stay holes. */
for (const t of (rules.units && rules.units.tokens) || []) IDENT.add(String(t).trim().toLowerCase());
if (tokens) {
  for (const t of tokens.tokens || []) IDENT.add(String(t).trim().toLowerCase());
  for (const t of tokens.product_names || []) IDENT.add(String(t).trim().toLowerCase());
}
const FEATURES = new Set(((rules.feature_names && rules.feature_names.names) || []).map((s) => String(s).trim().toLowerCase()));

const letters = (s) => [...s].some((c) => /\p{L}/u.test(c));
/* A value is explained when the key itself is not prose: no letters at all, a bare identifier from the
 * rulings, or a name followed by a version number. A sentence that happens to contain a brand is not
 * explained by it - the rest of the sentence is still untranslated prose. */
/* A MEASUREMENT IS NOT PROSE. "30 fps" and "1% low" are numbers with their unit, and the class is a list of
 * whole strings because the number is part of the measurement: "fps" alone is a unit token, "30 fps" is a
 * reading. Ruled 2027-01-01 after the 0.8.59 read found 345 of the 3,725 unexplained cells were four of them.
 * The self-test proves the class is closed: a word or a phrase that lands in it by accident still counts as a
 * hole, because "Frame pacing" is something a person reads. */
const MEASURED = new Set(((rules.measurements && rules.measurements.values) || []).map((v) => String(v).toLowerCase()));
const explained = (key) => {
  const t = String(key).replace(/<[^>]+>/g, '').trim();
  if (!letters(t)) return true;
  const low = t.toLowerCase();
  if (IDENT.has(low) || FEATURES.has(low) || MEASURED.has(low)) return true;
  if (/^[\p{L}\d ._-]+\s+\d+(\.\d+)*$/u.test(t) && IDENT.has(t.split(/\s+/)[0].toLowerCase())) return true;  // "DATUM firmware 1.0"
  return false;
};

const collapse = (s) => String(s).replace(/\s+/g, ' ').trim();

/* Reading the table. Two shapes ship in this fleet:
 *   one object:  { locale: { key: value } }  - REDLINE and CORTEX desktop, keyed by the English string
 *   one file per locale: i18n/<code>.json with an en.json reference
 * Both are read into { locale: { key: value } } plus the English reference per key. */
const fleet = {};
let filesRead = 0;
if (table) {
  if (!fs.existsSync(table)) { console.error(`FAIL: the table ${table} does not exist, so nothing was read`); process.exit(3); }
  const raw = fs.readFileSync(table, 'utf8');
  let obj = null;
  const at = raw.indexOf('{', Math.max(0, raw.indexOf('I18N_DATA')));
  if (at >= 0) {
    /* The file is a script that assigns the table. Slice the object out and evaluate it as data. The
     * slice is delimited by brace counting outside strings, the same way the identical gate does it,
     * so a brace inside a translated sentence cannot end it early. */
    let depth = 0, end = -1, inStr = null, esc = false;
    for (let i = at; i < raw.length; i++) {
      const c = raw[i];
      if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
      if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
      if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    if (end < 0) { console.error(`FAIL: ${table} holds an I18N_DATA assignment whose object could not be delimited, so nothing was read`); process.exit(3); }
    try { obj = new Function('return ' + raw.slice(at, end))(); }
    catch (e) { console.error(`FAIL: ${table} did not parse as a table: ${e.message}`); process.exit(3); }
  } else {
    try { obj = JSON.parse(raw); }
    catch (e) { console.error(`FAIL: ${table} is neither a script table nor JSON: ${e.message}`); process.exit(3); }
  }
  filesRead = 1;
  for (const [code, pack] of Object.entries(obj || {})) {
    if (!pack || typeof pack !== 'object') continue;
    fleet[code] = pack;
  }
} else if (packs) {
  if (!fs.existsSync(packs)) { console.error(`FAIL: the pack directory ${packs} does not exist, so nothing was read`); process.exit(3); }
  if (!enFile || !fs.existsSync(enFile)) { console.error(`FAIL: the English reference ${enFile || '(none given)'} was not read, so nothing can be compared`); process.exit(3); }
  const en = JSON.parse(fs.readFileSync(enFile, 'utf8'));
  for (const f of fs.readdirSync(packs)) {
    if (!f.endsWith('.json')) continue;
    const code = f.slice(0, -5);
    if (code === 'en') continue;
    try { fleet[code] = JSON.parse(fs.readFileSync(path.join(packs, f), 'utf8')); }
    catch (e) { console.error(`FAIL: ${packs}/${f} does not parse`); process.exit(3); }
    filesRead += 1;
  }
  fleet.__en = en;
} else {
  console.error('FAIL: nothing to read. Give --table <file> or --packs <dir> --en <file>.');
  process.exit(3);
}

/* The English for a key. In the one-object shape the key is the English; in the pack shape it is the
 * en.json value. */
const enOf = (code, key) => (fleet.__en ? (fleet.__en[key] !== undefined ? fleet.__en[key] : key) : key);

const locales = Object.keys(fleet).filter((c) => c !== '__en');
if (!locales.length) { console.error(`FAIL: read ${filesRead} file(s) and found no locale in it - an empty read is not a clean result`); process.exit(3); }

let totalKeys = 0, totalIdentical = 0, totalExplained = 0;
const rows = [];
for (const code of locales) {
  const pack = fleet[code];
  let keys = 0, identical = 0, explainedN = 0;
  const unexplainedKeys = [];
  for (const [key, value] of Object.entries(pack)) {
    if (typeof value !== 'string' || !value.trim()) continue;
    keys += 1;
    if (collapse(value) !== collapse(enOf(code, key))) continue;
    identical += 1;
    if (explained(key)) explainedN += 1;
    else unexplainedKeys.push(key);
  }
  const unexplained = identical - explainedN;
  totalKeys += keys; totalIdentical += identical; totalExplained += explainedN;
  rows.push({ locale: code, keys, identical, explained: explainedN, unexplained, pct: keys ? Math.round((unexplained / keys) * 1000) / 10 : 0, unexplained_keys: unexplainedKeys });
}

rows.sort((a, b) => b.unexplained - a.unexplained || a.locale.localeCompare(b.locale));
const complete = rows.filter((r) => r.unexplained === 0);
const partial = rows.filter((r) => r.unexplained > 0);
const unexplainedTotal = rows.reduce((n, r) => n + r.unexplained, 0);

console.log(`read ${filesRead} file(s), ${locales.length} locale(s), ${totalKeys} key(s) - ${totalIdentical} value(s) identical to English, ${totalExplained} of those explained by a ruling, ${unexplainedTotal} unexplained`);
console.log('locale  keys  identical  explained  unexplained  pct-of-locale');
for (const r of rows) {
  if (report ? true : r.unexplained > 0) console.log(`${r.locale}\t${r.keys}\t${r.identical}\t${r.explained}\t${r.unexplained}\t${r.pct}%`);
}
console.log(`locales with no unexplained English: ${complete.length} of ${locales.length}${partial.length ? `; partial: ${partial.map((r) => `${r.locale} ${r.unexplained}`).join(', ')}` : ''}`);
if (jsonOut) {
  fs.writeFileSync(jsonOut, JSON.stringify({
    id: 'i18n-english-carry',
    question: 'How many keys per locale are still the English text, and how many of those a ruling explains.',
    measured_at: new Date().toISOString(),
    source: table || packs,
    method: 'A value equal to its English source after whitespace normalisation is identical. It is explained only when the key is a brand, feature name, identifier or has no letters at all, per tools/release/i18n-stays-english.json. Every other identical value is unexplained, which is what makes a locale partial.',
    caveat: 'This counts keys, not what a person sees. A key the app never asks still counts here if the pack carries it, and a string written at runtime as a literal is not a key at all. The rendered-page gate is the only thing that says what was painted.',
    locales: rows,
    total: { locales: locales.length, keys: totalKeys, identical: totalIdentical, explained: totalExplained, unexplained: unexplainedTotal },
    complete: complete.map((r) => r.locale),
  }, null, 1));
}
if (unexplainedTotal > 0 && !report) {
  console.error(`FAIL: ${partial.length} of ${locales.length} locale(s) carry English where no ruling explains it (${unexplainedTotal} key(s)); a locale that is part English is not a translated locale and must not be counted as one`);
  process.exit(1);
}
console.log(`VERDICT ${report ? 'REPORT' : 'PASS'} [i18n english-carry] (${locales.length} locale(s) read, ${complete.length} with no unexplained English, ${unexplainedTotal} unexplained key(s))`);
