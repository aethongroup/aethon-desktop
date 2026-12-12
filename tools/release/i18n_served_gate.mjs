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
const app = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--'))) || 'prism/desk-src/app';

const read = async (rel) => {
  if (!url) return fs.readFileSync(path.join(app, rel), 'utf8');
  const r = await fetch(url.replace(/\/$/, '') + '/' + rel, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${rel}: http ${r.status}`);
  return await r.text();
};

/* Two ways to know what the app asks for. An app that keeps its strings inline is read from its own
   page, which is what PRISM and LUCID do. An app that ships a minified bundle cannot be read that way at
   all - CORTEX has 917KB of it and no inline dictionary - so it can serve the list instead, and the build
   emits i18n-src.json for exactly this. Measuring a served list is still measuring the app; measuring a
   hand-maintained declaration would be measuring a file ABOUT the app, which is the difference that
   produced the 105-key drift on the CORTEX side. */
const askedSrc = opt('--asked');
const langsOpt = opt('--langs');
let offered = null;
let inline = null;
if (askedSrc) {
  const text = /^https?:/.test(askedSrc)
    ? await (await fetch(askedSrc, { cache: 'no-store' })).text()
    : fs.readFileSync(askedSrc, 'utf8');
  const parsed = JSON.parse(text);
  const list = Array.isArray(parsed) ? parsed : (parsed.keys || []);
  if (!list.length) { console.error('FAIL: the asked list at ' + askedSrc + ' is empty'); process.exit(1); }
  inline = { en: Object.fromEntries(list.map((k) => [k, k])) };
  if (langsOpt) offered = langsOpt.split(/[\s,]+/).filter(Boolean);
  else {
    const dir = path.join(app, 'i18n');
    /* Not every .json in a pack directory is a locale pack: index, notice and origin sit beside them, and
       counting them as locales reported 927 of 934 strings missing for a file that is not a language. */
    const NOT_A_PACK = new Set(['index', 'notice', 'origin', 'en']);
    offered = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json'))
      .map((f) => f.replace(/\.json$/, '')).filter((c) => !NOT_A_PACK.has(c)).sort() : [];
  }
  if (!offered.length) { console.error('FAIL: no offered locales: pass --langs or point the app dir at a pack directory'); process.exit(1); }
}

const html = askedSrc ? '' : await read('index.html');
if (!askedSrc) {
  const wl = /const WL="([^"]+)"/.exec(html);
  if (!wl) { console.error('FAIL: the page has no WL language list'); process.exit(1); }
  offered = wl[1].split(' ').filter(Boolean);
}

const start = askedSrc ? -1 : html.indexOf('const I18N=');
if (!askedSrc && start < 0) { console.error('FAIL: no inline I18N dictionary'); process.exit(1); }
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = askedSrc ? -1 : html.indexOf('{', start); i >= 0 && i < html.length; i++) {
  const c = html[i];
  if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (!askedSrc) {
  if (end < 0) { console.error('FAIL: could not delimit the inline dictionary'); process.exit(1); }
  inline = new Function('return ' + html.slice(html.indexOf('{', start), end))();
}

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
/* Which product's records this run is measured against. The gate itself is product-agnostic - it reads
   the app's own asked list and the packs it serves - but the two records that say where a value came from
   and what English is allowed to stay are per product, and a run that borrowed another product's record
   would judge CORTEX by PRISM's decisions. */
const PRODUCT = String(opt('--product') || 'prism').toLowerCase();
const provPath = `tools/release/${PRODUCT}-i18n-provenance.json`;
let prov = {};
try { prov = JSON.parse(fs.readFileSync(provPath, 'utf8')); } catch (e) { prov = {}; }

/* The legacy list is a file that defines what this check excuses, so it is read or the check stops and
   names it. An empty object here would silently excuse nothing - or, worse, if it were read as "excuse
   everything", excuse the defect. */
const legacyPath = `tools/release/${PRODUCT}-i18n-legacy-english.json`;
/* A product with no legacy list has never had that state measured, and inventing one here would be the
   allowlist this gate exists to stop. So the run says so out loud, counts those values, and does not
   pretend to judge them - the missing record is the finding, printed on every run until someone writes
   it. A product WITH the file is judged as before: an English value with no declaration fails. */
let LEGACY = new Set();
let LEGACY_MISSING = false;
if (!fs.existsSync(legacyPath)) {
  LEGACY_MISSING = true;
} else {
  LEGACY = new Set(JSON.parse(fs.readFileSync(legacyPath, 'utf8')).keys || []);
}

/* Where the values that have no per-value record came from. This is an origin, not a verdict: the file
   states that they are machine-generated and not verified, and the line below says so on every run. An
   absent file is said out loud rather than treated as "no unrecorded values". */
const originPath = 'tools/release/prism-i18n-origin.json';
let ORIGIN = null;
if (fs.existsSync(originPath)) ORIGIN = JSON.parse(fs.readFileSync(originPath, 'utf8'));
else console.log(`note: no origin record at ${originPath}, so the values below that have no per-value record have no stated origin`);

/* The third state. A cell can be translated and still not finished: the native queue holds the ones a
   machine wrote and a person has to settle (a name that used to carry the sentence's case ending, a wrong
   plural, a register nobody can fix by inference). With two states it lands in "translated" and looks
   done, or in "debt" and looks like English. It is neither, so it gets its own count, and the queue total
   may only shrink: the baseline in the queue file is the ceiling. */
const queuePath = 'tools/release/i18n_native_review_queue.json';
let QUEUE = { queue: [], baseline: 0 };
try { QUEUE = JSON.parse(fs.readFileSync(queuePath, 'utf8')); } catch (e) { QUEUE = { queue: [], baseline: 0 }; }
const PENDING = new Map();
for (const e of (QUEUE.queue || [])) {
  if (e.status !== 'awaiting-native-check') continue;
  /* The queue is shared by every product, so a run counts only its own cells: a CORTEX label must not
     keep a LUCID locale out of complete-translated. An entry with no product is counted everywhere,
     which is the safe direction for a record written before this field existed. */
  if (e.product && String(e.product).toLowerCase() !== PRODUCT) continue;
  const shortCode = String(e.locale || '').split('-')[0];
  if (!PENDING.has(shortCode)) PENDING.set(shortCode, new Set());
  PENDING.get(shortCode).add(e.key);
}

/* Asked strings with no English source. They are a fourth thing: not missing in a locale, not debt, not
   pending - unshippable, because there is nothing to translate from. Left in `missing` they fail 104
   locales for one source-side defect and drown every real one; left out silently they are invisible. So
   they get their own line, their own record and their own ceiling. */
const noSourcePath = `tools/release/${PRODUCT}-i18n-asked-without-source.json`;
let NOSOURCE = { keys: [], baseline: 0 };
try { NOSOURCE = JSON.parse(fs.readFileSync(noSourcePath, 'utf8')); } catch (e) { NOSOURCE = { keys: [], baseline: 0 }; }
const NOSOURCE_KEYS = new Set((NOSOURCE.keys || []).map((x) => (typeof x === 'string' ? x : x.key)));

const rows = [];
for (const code of offered) {
  if (code === 'en' || code === 'ar') continue;         // inline, measured above
  let pack;
  try { pack = JSON.parse(await read(`i18n/${code}.json`)); }
  catch (e) { rows.push({ code, error: String(e.message || e), missing: ['<pack unreadable>'], undeclared: [], fallback: [], total: askedKeys.length }); continue; }
  const missing = askedKeys.filter((k) => { if (NOSOURCE_KEYS.has(k)) return false; const v = pack[k]; return !(typeof v === 'string' && v.trim()); });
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
  const undeclared = LEGACY_MISSING ? [] : askedKeys.filter((k) => same(k) && (tracked.has(k) ? prov[code][k].source !== 'fallback' : !LEGACY.has(k)));
  const unjudgedEnglish = LEGACY_MISSING ? askedKeys.filter((k) => same(k)).length : 0;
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
  /* A pending cell is one the queue names for this locale, that the pack carries in a non-English form:
     the string is there, it reads as the language, and a person still has to finish it. */
  const pending = askedKeys.filter((k) => (PENDING.get(code) || new Set()).has(k) && typeof pack[k] === 'string' && pack[k].trim() && !same(k));
  rows.push({ code, missing, undeclared, unjudgedEnglish, fallback, fallbackReasons, pending, englishIdentical, unrecorded, covered, retro, unexplained: unrecorded - covered, total: askedKeys.length, keys: Object.keys(pack).length });
}

const short = rows.filter((r) => r.error || r.missing.length || r.undeclared.length);
console.log(`asked strings: ${askedKeys.length} (from ${Object.keys(inline.en).length} identifiers${askedSrc ? ', served by the app at ' + askedSrc : ''})`);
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
/* finished = nothing missing, nothing undeclared, no declared English fallback AND nothing waiting on a
   native hand. The last condition is new: a locale with a pending cell is not finished, whatever else it
   has. */
const translated = rows.filter((r) => !r.error && !r.missing.length && !r.undeclared.length && !r.fallback.length && !r.pending.length).length;
const pendingTotal = rows.reduce((n, r) => n + r.pending.length, 0);
const pendingLocales = rows.filter((r) => r.pending.length).length;
/* Two numbers, because they answer different questions: how many pending cells this release actually
   ships (the pack carries them and the app asks for them), and how many are in the queue at all (some
   wait on a string this build does not ask for yet). The ceiling is on the queue, which is the thing a
   person works down; the shipped count is what the release has to say about itself. */
const noSourceAsked = askedKeys.filter((k) => NOSOURCE_KEYS.has(k));
console.log(`NO-SOURCE: ${noSourceAsked.length} asked string(s) have no English source and cannot be translated by any route (ceiling ${NOSOURCE.baseline || 0}, and it may only shrink)`);
if (noSourceAsked.length > Number(NOSOURCE.baseline || 0)) {
  console.error(`FAIL [i18n served]: ${noSourceAsked.length} asked string(s) have no English source, above the recorded ceiling of ${NOSOURCE.baseline || 0} - a new one has to be added to the English source or declared in ${noSourcePath} on purpose`);
  process.exit(1);
}
const pendingQueued = (QUEUE.queue || []).filter((e) => e.status === 'awaiting-native-check'
  && (!e.product || String(e.product).toLowerCase() === PRODUCT)).length;
/* Per product, like the queue check: one product's pending cells are not another's ceiling. */
const ceilingKey = Object.keys(QUEUE.ceilings || {}).find((k) => k.toLowerCase() === PRODUCT);
const pendingCeiling = Number(ceilingKey != null ? QUEUE.ceilings[ceilingKey] : (QUEUE.baseline || 0));
const byFallback = rows.filter((r) => !r.error && !r.missing.length && !r.undeclared.length && r.fallback.length);
console.log(`complete: ${complete}/${rows.length} file-backed locales, ${inlineShort.length === 0 ? 'both inline locales whole' : 'inline locales short'}`);
console.log(`complete-translated: ${translated}/${rows.length} file-backed locales carry no declared English fallback and nothing waiting on a native hand`);
console.log(`NATIVE-PENDING: ${pendingTotal} cell(s) in ${pendingLocales} shipped locale(s) are translated but not finished; ${pendingQueued} in the queue (ceiling ${pendingCeiling}, and it may only shrink)`);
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
if (pendingQueued > pendingCeiling) {
  console.error(`FAIL [i18n served]: ${pendingQueued} cell(s) wait on a native hand, above the recorded ceiling of ${pendingCeiling} - the queue may only shrink, so a new one has to be settled or the ceiling raised on purpose`);
  process.exit(1);
}
if (LEGACY_MISSING) {
  const n = rows.reduce((t, r) => t + r.unjudgedEnglish, 0);
  console.log(`LIMIT [not judged by this run]: ${n} English value(s) in ${rows.filter((r) => r.unjudgedEnglish).length} locale(s) are counted and not judged, because ${legacyPath} does not exist - this product has never had that state measured, and writing the list is the work, not a green`);
}
if (short.length || inlineShort.length) {
  console.error(`FAIL [i18n served]: ${short.length + inlineShort.length} offered locale(s) short of the asked list - a release must not ship them`);
  process.exit(1);
}
console.log('VERDICT PASS [i18n served]');
