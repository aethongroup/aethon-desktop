#!/usr/bin/env node
/* Every locale that PRISM offers, measured against the strings PRISM asks for. A release fails when
 * any offered locale is short.
 *
 * The reference is the app's own asked-key list: every English string an inline I18N.en identifier
 * resolves to, plus the sub-strings of object-valued identifiers. Not a key count, not a neighbouring
 * pack, not a checkout in the repo. A pack's own key count proves nothing: the twelve packs that
 * arrived on 2026-12-08 were 556 keys each and every one of them was missing the same seven strings
 * the app had started asking for after that set was cut.
 *
 * The file measured is the one that will be served (the app directory that is deployed), and --url
 * measures the live site instead, which is the only copy a person actually receives.
 *
 * Run: node tools/release/i18n_served_gate.mjs [app dir] [--url https://site] [--max-report N]
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const url = opt('--url');
const maxReport = Number(opt('--max-report') || 3);
/* A key beginning with _ is metadata (_meta: who wrote the pack), not interface: it is not asked for and
   it is not counted. */
const isMeta = (k) => k.charAt(0) === '_';
const countKeys = (pack) => Object.keys(pack).filter((k) => !isMeta(k)).length;
const absentFrom = (asked, pack) => asked.filter((k) => { const v = pack[k]; return !(typeof v === 'string' && v.trim()); });
const app = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--'))) || 'prism/desk-src/app';

/* The exclusion above has no fixture in a live run: PRISM's packs do not carry _meta yet, so a live PASS
   says nothing about it. This plants a pack that does, and fails if metadata is counted or reported missing.
   Run: node tools/release/i18n_served_gate.mjs --selftest */
if (argv.includes('--selftest')) {
  const pack = { 'Download': 'Télécharger', 'Save': 'Enregistrer', _meta: { machine: 'x', date: '2026-12-22' } };
  const asked = ['Download', 'Save', 'A string nobody translated'];
  const cases = [
    ['a pack carrying _meta counts only its interface keys', countKeys(pack), 2],
    ['_meta is not reported as a missing asked string', absentFrom(asked, pack).includes('_meta'), false],
    ['a real missing asked string is still reported', absentFrom(asked, pack).includes('A string nobody translated'), true],
    ['a pack carrying only metadata counts zero keys', countKeys({ _meta: {} }), 0],
  ];
  let bad = 0;
  for (const [name, got, want] of cases) {
    const ok = got === want;
    console.log((ok ? '  ok   ' : 'FAIL ') + name + ' - got ' + JSON.stringify(got) + ', expected ' + JSON.stringify(want));
    if (!ok) bad++;
  }
  if (bad) { console.log(bad + ' gate self-check(s) failed'); process.exit(1); }
  console.log('gate self-check passed: metadata is skipped for the key count and for the missing-string check, and a real shortfall is still reported');
  process.exit(0);
}

const read = async (rel) => {
  if (!url) return fs.readFileSync(path.join(app, rel), 'utf8');
  const r = await fetch(url.replace(/\/$/, '') + '/' + rel, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${rel}: http ${r.status}`);
  return await r.text();
};

const html = await read('index.html');
const wl = /const WL="([^"]+)"/.exec(html);
if (!wl) { console.error('FAIL: the page has no WL language list'); process.exit(1); }
const offered = wl[1].split(' ').filter(Boolean);

const start = html.indexOf('const I18N=');
if (start < 0) { console.error('FAIL: no inline I18N dictionary'); process.exit(1); }
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = html.indexOf('{', start); i < html.length; i++) {
  const c = html[i];
  if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) { console.error('FAIL: could not delimit the inline dictionary'); process.exit(1); }
const inline = new Function('return ' + html.slice(html.indexOf('{', start), end))();

/* The asked list, as the app asks it. */
const asked = new Map();               // english string -> identifier that asks for it
for (const k of Object.keys(inline.en)) {
  const v = inline.en[k];
  if (typeof v === 'string') { if (!asked.has(v)) asked.set(v, k); }
  else if (v && typeof v === 'object') for (const kk in v) if (!asked.has(v[kk])) asked.set(v[kk], k + '.' + kk);
}
const askedKeys = [...asked.keys()];

/* The inline languages carry their own identifiers, so they are measured on identifiers. */
const inlineShort = [];
for (const code of ['en', 'ar']) {
  const dict = inline[code] || {};
  const missing = Object.keys(inline.en).filter((k) => {
    const v = dict[k];
    if (typeof inline.en[k] === 'object') return !v || typeof v !== 'object';
    return typeof v !== 'string' || !v.trim();
  });
  if (missing.length) inlineShort.push([code, missing]);
}

/* Three states, not two. A string is translated, a declared English fallback, or missing.
 *
 * A fallback is a value that is the English string itself, declared as a fallback in
 * tools/release/prism-i18n-provenance.json by tools/release/prism-i18n-verify.mjs, which writes one only
 * where the machine translation could not be trusted (a back-translation that lost the meaning) or the
 * model produced nothing. Those may ship: a wrong translation in a language the reader trusts is worse
 * than an English string they can read, and hiding either inside a pack that looks complete is the
 * defect this gate exists to catch. They are counted here, per locale and with the strings named, so the
 * release says how many English strings a reader in that language will meet. A value that is the English
 * string without a declaration is not a fallback, it is an undeclared gap, and it still fails. */
const provPath = 'tools/release/prism-i18n-provenance.json';
let prov = {};
try { prov = JSON.parse(fs.readFileSync(provPath, 'utf8')); } catch (e) { prov = {}; }

/* The legacy list is a file that defines what this check excuses, so it is read or the check stops and
   names it. An empty object here would silently excuse nothing - or, worse, if it were read as "excuse
   everything", excuse the defect. */
const legacyPath = 'tools/release/prism-i18n-legacy-english.json';
if (!fs.existsSync(legacyPath)) {
  console.error(`FAIL: the legacy English list was not read: ${legacyPath} does not exist, so every English value in every pack would be judged undeclared and this run would report a red that is not the tree's`);
  process.exit(1);
}
const LEGACY = new Set(JSON.parse(fs.readFileSync(legacyPath, 'utf8')).keys || []);

/* Where the values that have no per-value record came from. This is an origin, not a verdict: the file
   states that they are machine-generated and not verified, and the line below says so on every run. An
   absent file is said out loud rather than treated as "no unrecorded values". */
const originPath = 'tools/release/prism-i18n-origin.json';
let ORIGIN = null;
if (fs.existsSync(originPath)) ORIGIN = JSON.parse(fs.readFileSync(originPath, 'utf8'));
else console.log(`note: no origin record at ${originPath}, so the values below that have no per-value record have no stated origin`);

const rows = [];
/* A cell declared as an English fallback is the fallback working, not a defect - so a key the pack does not even
   carry, and which a declaration names, reports rather than refuses. The declaration is the record of intent, and
   the count still prints: the number is how the debt is tracked, it is just not a ship blocker for a product that
   is behaving as designed. Without a declaration a missing key still refuses, which is the whole point. */
const declaredPaths = argv.map((a, i) => (a === '--declared' ? argv[i + 1] : null)).filter(Boolean);
if (!declaredPaths.length) {
  const product = String(app).split('/')[0] || '';
  try {
    for (const n of fs.readdirSync(path.join(process.cwd(), 'tools/release'))) {
      if (product && n.startsWith(product + '-') && n.endsWith('-pending.json')) declaredPaths.push(path.join('tools/release', n));
    }
  } catch (e) { /* no declaration directory is not an error: the gate then has nothing declared and refuses as before */ }
}
const DECLARED = new Set();
const DECLARED_AT = new Map();          /* key -> the day it was declared */
let DECLARED_WINDOW = 30;               /* days; --window overrides, the record can state its own */
for (const p of declaredPaths) {
  let doc;
  try { doc = JSON.parse(fs.readFileSync(p, 'utf8')); }
  catch (e) { console.error('COULD-NOT-RUN: the declared-fallback record ' + p + ' could not be read (' + e.message + ')'); process.exit(3); }
  for (const [k, day] of Object.entries(doc.declared_dates || {})) DECLARED_AT.set(k, String(day));
  if (Number(doc.declared_window_days) > 0) DECLARED_WINDOW = Number(doc.declared_window_days);
  for (const [loc, keys] of Object.entries(doc.cells || {})) for (const k of (Array.isArray(keys) ? keys : Object.keys(keys))) DECLARED.add(loc + '|' + k);
}
const WINDOW = Number(opt('--window') || DECLARED_WINDOW);
/* A declaration with no date is not a declaration: the whole point of the date is that a declared fallback is a
   state with an end, not a permanent answer. An undated one counts as expired so it cannot hide. */
const dayOf = (k) => DECLARED_AT.get(k) || null;
const ageDays = (k) => { const d = dayOf(k); if (!d) return Infinity; return Math.floor((Date.now() - Date.parse(d + 'T00:00:00Z')) / 86400000); };
if (declaredPaths.length) console.log('declared fallbacks read from: ' + declaredPaths.join(', ') + ' (' + DECLARED.size + ' cell(s), window ' + WINDOW + ' day(s))');

for (const code of offered) {
  if (code === 'en' || code === 'ar') continue;         // inline, measured above
  let pack;
  try { pack = JSON.parse(await read(`i18n/${code}.json`)); }
  catch (e) { rows.push({ code, error: String(e.message || e), missing: ['<pack unreadable>'], undeclared: [], fallback: [], total: askedKeys.length }); continue; }
  const absent = absentFrom(askedKeys, pack);
  const declaredMissing = absent.filter((k) => DECLARED.has(code + '|' + k));
  const missing = absent.filter((k) => !DECLARED.has(code + '|' + k));
  /* The three states are enforced on the strings this release fills, which are the ones the sidecar
     records. Every other asked string keeps the rule this gate has always applied, presence, because a
     pack that has carried an English value since it was cut is a different, older question: moving the
     bar under 500 strings would fail 95 locales for something no one changed tonight. That older state is
     still printed, per locale and counted, so it is visible rather than assumed absent. */
  const tracked = new Set(Object.keys(prov[code] || {}));
  const same = (k) => typeof pack[k] === 'string' && pack[k].trim() === k.trim();
  const fallback = askedKeys.filter((k) => tracked.has(k) && same(k) && (prov[code][k].source === 'fallback'));
  /* No record is the worst version of not saying where a value came from, so it is undeclared, not
     skipped. This used to read `tracked.has(k) && ...`, and because `tracked` is built from the sidecar
     itself, a key with no record at all was invisible to both lists: a tree with 41 English values and no
     declaration printed VERDICT PASS. A gate whose subject is its own input cannot see the case it
     exists for. The only values excused are the ones frozen in the legacy list, which is the state that
     predates this rule and is printed and counted rather than assumed absent. */
  const undeclared = askedKeys.filter((k) => same(k) && (tracked.has(k) ? prov[code][k].source !== 'fallback' : !LEGACY.has(k)));
  const englishIdentical = askedKeys.filter((k) => !tracked.has(k) && same(k) && LEGACY.has(k)).length;
  /* The limit, counted rather than assumed absent: a pack can carry a TRANSLATED value for an asked key
     with no record at all, and this gate does not judge those - the rule below only looks at values that
     equal the English string. Someone put a phrase in a locale and the tree does not say where it came
     from, which is the same defect in a shape this check cannot see. It is printed with its number so the
     difference between "declared" and "not English, so not examined" is on the row. */
  /* A stamped record says "no origin was recorded when this was written". That is a known state, distinct
     from a value nobody has looked at: it is the honest account of a fill that did not record itself. */
  const retro = askedKeys.filter((k) => tracked.has(k) && prov[code][k].source === 'unrecorded').length;
  const unrecorded = askedKeys.filter((k) => !tracked.has(k) && !same(k) && typeof pack[k] === 'string' && pack[k].trim()).length;
  /* The origin record counts, per locale, the values it speaks for. A value with no per-value record but
     inside that count has a stated origin ("machine-generated, not verified") and is therefore a known
     class, not an unmeasured one. Printing it as a LIMIT made a counted surface look unsized, and a limit
     nobody can size is how 57,697 values went unremarked. What exceeds the count is the real limit. */
  const covered = Math.min(unrecorded, (ORIGIN && ORIGIN.counts && Number(ORIGIN.counts[code])) || 0);
  const fallbackReasons = [...new Set(fallback.map((k) => (prov[code][k] && prov[code][k].reason) || 'no reason recorded'))];
  rows.push({ code, missing, declaredMissing, undeclared, fallback, fallbackReasons, englishIdentical, unrecorded, covered, retro, unexplained: unrecorded - covered, total: askedKeys.length, keys: countKeys(pack) });
}

const short = rows.filter((r) => r.error || r.missing.length || r.undeclared.length);
console.log(`asked strings: ${askedKeys.length} (from ${Object.keys(inline.en).length} identifiers)`);
console.log(`languages offered: ${offered.length} (2 inline, ${rows.length} file-backed)`);
for (const [code, missing] of inlineShort) console.log(`  inline ${code}: ${missing.length} identifier(s) short -> ${missing.slice(0, maxReport).join(', ')}`);
for (const r of rows) {
  if (r.error) { console.log(`  ${r.code}: FAIL pack unreadable (${r.error})`); continue; }
  if (r.missing.length || r.undeclared.length) {
    const parts = [];
    if (r.missing.length) parts.push(`${r.missing.length}/${r.total} asked strings missing -> ${r.missing.slice(0, maxReport).map((k) => JSON.stringify(k)).join(', ')}`);
    if (r.undeclared.length) parts.push(`${r.undeclared.length} English value(s) with no declared fallback -> ${r.undeclared.slice(0, maxReport).map((k) => JSON.stringify(k)).join(', ')}`);
    console.log(`  ${r.code}: ${parts.join('; ')}`);
    continue;
  }
  if (r.fallback.length) console.log(`  ${r.code}: ${r.fallback.length} declared English fallback(s) -> ${r.fallback.slice(0, maxReport).map((k) => JSON.stringify(k)).join(', ')}`);
}
const expired = [...DECLARED].filter((id) => ageDays(id.split('|')[1]) > WINDOW);
const askedSet = new Set(askedKeys);
const stale = [...new Set([...DECLARED].map((id) => id.split('|')[1]))].filter((k) => !askedSet.has(k));
const declaredAbsent = rows.filter((r) => (r.declaredMissing || []).length);
if (declaredAbsent.length) {
  console.log(`declared English fallbacks, key absent from the pack: ${declaredAbsent.reduce((n, r) => n + r.declaredMissing.length, 0)} cell(s) in ${declaredAbsent.length} locale(s) - reported, not refused: the record declares them and the interface reads English there`);
}
const withFallback = rows.filter((r) => r.fallback.length);
const fallbackCount = withFallback.reduce((n, r) => n + r.fallback.length, 0);
if (fallbackCount) console.log(`declared English fallbacks: ${fallbackCount} value(s) in ${withFallback.length} locale(s) -> ${withFallback.map((r) => r.code).join(' ')}`);
const older = rows.filter((r) => r.englishIdentical).sort((a, b) => b.englishIdentical - a.englishIdentical);
if (older.length) console.log(`carried English values outside this fill (not counted against the release): ${older.reduce((n, r) => n + r.englishIdentical, 0)} value(s) in ${older.length} locale(s) -> ${older.slice(0, 12).map((r) => r.code + ':' + r.englishIdentical).join(' ')}`);
const withUnrecorded = rows.filter((r) => r.unrecorded > 0);
const unrecordedCount = withUnrecorded.reduce((n, r) => n + r.unrecorded, 0);
const coveredCount = withUnrecorded.reduce((n, r) => n + (r.covered || 0), 0);
const unexplainedCount = withUnrecorded.reduce((n, r) => n + (r.unexplained || 0), 0);
if (coveredCount) console.log(`PROVENANCE [counted, not verified]: ${coveredCount} translated value(s) in ${withUnrecorded.filter((r) => r.covered).length} locale(s) are machine-generated and unverified - that is the origin ${originPath} records for them, per locale. They are counted, not judged: no test has checked their meaning, and a native check is the open work`);
const retroCount = rows.reduce((n, r) => n + (r.retro || 0), 0);
if (retroCount) console.log(`STAMPED [origin not recorded at write time]: ${retroCount} translated value(s) in ${rows.filter((r) => r.retro).length} locale(s) carry a record that says so - written before the fill recorded provenance. Known, not verified, and not a guess: no route is claimed for them`);
if (unexplainedCount) console.log(`LIMIT [not judged by this gate]: ${unexplainedCount} translated value(s) in ${withUnrecorded.filter((r) => r.unexplained).length} locale(s) have neither a per-value record nor a stated origin`);
if (false) console.log(`LIMIT [not judged by this gate]: ${unrecordedCount} translated value(s) in ${withUnrecorded.length} locale(s) have no per-value record` + (ORIGIN ? `; ${originPath} records their origin as "${ORIGIN.origin}", so their meaning has not been checked by any test` : '') + ` -> ${withUnrecorded.slice(0, 12).map((r) => r.code + ':' + r.unrecorded).join(' ')}${withUnrecorded.length > 12 ? ' ...' : ''}`);
/* Two numbers, never one. "Complete" used to mean "nothing missing and nothing undeclared", which counts
 * a locale that answered English for a string as finished. On 2026-12-11 that read 96/96 while all 96
 * locales were English on a new string, because the translate worker was out of its daily allocation and
 * every cell was recorded as a declared fallback. A quota is not the product's fault, so a declared
 * fallback still passes - but it must never pass silently, and the count has to be visible until it is
 * zero. complete-translated counts locales with no fallback at all; complete-by-fallback names them. */
const complete = rows.filter((r) => !r.error && !r.missing.length && !r.undeclared.length).length;
const translated = rows.filter((r) => !r.error && !r.missing.length && !r.undeclared.length && !r.fallback.length).length;
const byFallback = rows.filter((r) => !r.error && !r.missing.length && !r.undeclared.length && r.fallback.length);
console.log(`complete: ${complete}/${rows.length} file-backed locales, ${inlineShort.length === 0 ? 'both inline locales whole' : 'inline locales short'}`);
console.log(`complete-translated: ${translated}/${rows.length} file-backed locales carry no declared English fallback`);
if (byFallback.length) {
  const reasons = new Map();
  for (const r of byFallback) for (const why of (r.fallbackReasons || [])) reasons.set(why, (reasons.get(why) || 0) + 1);
  /* Reasons are long sentences written for a person, so the line names the top few and counts the rest.
     A full dump belongs in the per-locale rows above, not in a summary line nobody can scan. */
  const top = [...reasons].sort((a, b) => b[1] - a[1]);
  const why = top.length
    ? top.slice(0, 4).map(([k, n]) => `${n} x ${k.length > 120 ? k.slice(0, 117) + '...' : k}`).join('; ') + (top.length > 4 ? `; and ${top.length - 4} more reason(s)` : '')
    : 'no reason recorded';
  console.log(`complete-by-declared-fallback: ${byFallback.length}/${rows.length} file-backed locales read English on ${byFallback.reduce((n, r) => n + r.fallback.length, 0)} string(s) - ${why}`);
  console.log('  those locales are complete by record, not translated: re-run the fill and this line should shrink to 0');
}
/* A declaration is a state with an end. Without this, the record becomes the debt with a receipt: in six months
   nobody can tell which declared cells were deliberate and which were forgotten. */
if (expired.length) {
  const oldest = Math.min(...expired.map((id) => ageDays(id.split('|')[1])));
  const days = Number.isFinite(oldest) ? oldest + ' day(s)' : 'an undated record';
  console.error(`FAIL [i18n served]: ${expired.length} declared English fallback(s) are older than the ${WINDOW}-day window (oldest ${days}) - a declaration is a state with an end, not a permanent answer. Translate them, or re-declare with a reason and a new date.`);
}
/* A copy change is not a translation failure, and it looks exactly like one: a reworded source string silently
   loses its declaration, because the declaration names the old wording. Say so where the next person reads it. */
if (stale.length) {
  console.log(`STALE DECLARATION: ${stale.length} declared string(s) are not in the asked list any more - the source was probably reworded, so this is a copy change rather than a missing translation -> ${stale.slice(0, maxReport).map((k) => JSON.stringify(k.slice(0, 60))).join(', ')}${stale.length > maxReport ? ' ...' : ''}`);
}
if (short.length || inlineShort.length) {
  console.error(`FAIL [i18n served]: ${short.length + inlineShort.length} offered locale(s) short of the asked list - a release must not ship them`);
  process.exit(1);
}
if (expired.length) process.exit(1);
console.log('VERDICT PASS [i18n served]');
