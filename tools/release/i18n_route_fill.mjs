import fs from 'fs'; import vm from 'vm';
import { bundlePath, writeBundleCell } from './i18n-bundle.mjs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { spawnSync, execFileSync } from 'child_process';
import { check as fragmentCheck, shape as shapeCheck } from './i18n_fragment_lint.mjs';
import { resolveRoute } from './i18n_route.mjs';
import { verdict as proofVerdict, senseWords } from './i18n_roundtrip_prover.mjs';
import { contentWords, agreeInMeaning } from './i18n_meaning.mjs';
import { spend, LEDGER, LEDGER_IS_FLEET } from './ai-spend.mjs';
import { fillRefusal } from './i18n_plural_forms.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { refusalSentence, classifyRefusal, clearsFor } from './door-refusal.mjs';
import { judgeCounts, refusalOrder, defaultRecordPath, unmarkedCells, markPackProvenance } from './i18n-fill-report.mjs';
import { packsDigest, stampRecord } from './i18n-record.mjs';
import { askedFor, announce, countRefusedSingleToken } from './i18n-asked.mjs';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
/* THIS FILE SPENDS MONEY WHEN IT RUNS, SO IT REFUSES TO BE IMPORTED. Its body is the program - there is no
   `if (IS_PROGRAM) main()` at the bottom - so reading it runs a fill. Measured 2026-12-24: `node -e
   "import('i18n_route_fill.mjs')"` printed the fill's own lines and stopped only because the argv named no
   product; an argv shaped like a fill's would have run one. The pure helpers live in i18n-fill-report.mjs,
   which is importable, and this file says so in one line instead of exiting on a lucky argv. */
if (!IS_PROGRAM) throw new Error('i18n_route_fill.mjs is a program, not a module: importing it would run a fill. Import i18n-fill-report.mjs for the helpers.');
/* ONE SPELLING, OR THE FLAG IS NOT A GUARD. This file has always answered --selftest; every other script in the
   fleet, and every reader, types --self-test - and a flag that is not recognised is not ignored here, it falls
   through to a real fill. Measured 2026-12-23: `i18n_route_fill.mjs orbit cortex/desk-src/app/i18n json 1
   --route auto --self-test` filled cells in eo, eu, haw and ku and stopped on product_cap_reached, while the
   caller believed it was running a suite. Both spellings are accepted now, and a run that asks for the suite
   AND names a product is refused rather than resolved by precedence: a test and a fill are not the same run. */
import { sourceFor, sourceDefect, cellVerdict } from './i18n-cell-rules.mjs';

const WANTS_SELF_TEST = process.argv.includes('--selftest') || process.argv.includes('--self-test');
if (WANTS_SELF_TEST && process.argv[2] && !process.argv[2].startsWith('-')) {
  console.error('FAIL: --self-test was given with a product ("' + process.argv[2] + '"). A self-test and a fill are not the same run; give one or the other.');
  process.exit(2);
}
/* AN ARGUMENT THIS SCRIPT DOES NOT UNDERSTAND IS REFUSED, NOT IGNORED. The two spellings above fix one instance;
   this is the rule behind it. A script that ignores what it does not understand will, on some future night, be
   given a flag by someone who expects it to mean "don't" and will do the thing instead - which is what happened
   on 2026-12-23, when --self-test fell through to a fill that spent cells. Named here, and checked before the
   product, the route or the packs are read, so a typo costs an exit code and not a neuron. */
const VALUE_FLAGS = new Set(['endpoint', 'key', 'locales', 'provenance', 'rate-limited-gap', 'route', 'skip-file', 'sources-file', 'stale-file']);
const BOOL_FLAGS = new Set(['no-prove', 'no-spend-check', 'self-test', 'selftest']);
{
  const unknown = [];
  let positionals = 0;
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a.startsWith('--')) {
      const name = a.slice(2).split('=')[0];
      if (a.includes('=') && (VALUE_FLAGS.has(name) || BOOL_FLAGS.has(name))) continue;
      if (BOOL_FLAGS.has(name)) continue;
      if (VALUE_FLAGS.has(name)) { i++; continue; }
      unknown.push(a);
    } else {
      positionals++;
    }
  }
  if (unknown.length) {
    console.error('FAIL: unknown argument(s): ' + unknown.join(' ') + '. Known flags: --' + [...VALUE_FLAGS, ...BOOL_FLAGS].join(', --') + '. Nothing was read and nothing was spent.');
    process.exit(2);
  }
  if (positionals > 4) {
    console.error('FAIL: ' + positionals + ' positional argument(s); this script takes product, dir, kind and budget only. Nothing was read and nothing was spent.');
    process.exit(2);
  }
}
/* THE EIGHTEEN CODES m2m100 HAS NO VOCABULARY FOR. This is not the fill's scope any more - the scope is read
   off the pack, below - but it is still the set the instruct route exists for, and a code in it that the pack
   does not carry at all is a gap worth naming out loud. Measured 2026-12-30 on ident's pack: it carried 96
   locales and five of these eighteen were not among them (as dv mi tk ug). */
const ROUTE_ONLY_CODES = "as dv eo eu haw ku ky la mi mt ny rw sm sn te tg tk ug".split(' ');
const [,, name, dir, kind, budgetMin] = process.argv;
/* A DIRECTORY THAT CARRIES A BUNDLE - one JSON file holding every locale, which is how ident ships - is read
   and written through tools/release/i18n-bundle.mjs. The append path below assumes one file per locale and
   would write a single locale's text over every language at once. */
const bundleFile = dir ? bundlePath(dir) : null;
const bundleLocale = (code) => {
  if (!bundleFile) return null;
  try { return JSON.parse(fs.readFileSync(bundleFile, 'utf8'))[code] || null; } catch { return null; }
};
if (bundleFile) console.log('bundle: ' + bundleFile + ' holds every locale in one file, so its cells are read and written through it');
/* THE SCOPE IS THE PACK, NOT A LIST IN THIS FILE. Until 2026-12-30 the default set was the eighteen codes
   m2m100 has no vocabulary for, held as a literal below. ident's pack carries 96 locales, so 83 of them - 1,330
   cells still identical to their English key - were never looked at by any run: the queue rule was right inside
   its scope and the scope was the gap, which is the shape that leaves a product's languages quietly unfilled
   while every gate says the queue is drained. A locale that needs cells and is not queued is a gap whether or
   not the rule inside the scope is right, so the default set is now read off the pack and the route map decides
   which of those locales have a route. */
const packLocales = () => {
  if (bundleFile) {
    try {
      const b = JSON.parse(fs.readFileSync(bundleFile, 'utf8'));
      return Object.keys(b).filter((k) => !k.startsWith('_') && b[k] && typeof b[k] === 'object').sort();
    } catch { return []; }
  }
  const ext = new RegExp('\\.' + kind + '$');
  try {
    return fs.readdirSync(dir).filter((f) => ext.test(f)).map((f) => f.replace(ext, ''))
      .filter((c) => /^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,4})?$/.test(c)).sort();
  } catch { return []; }
};
// Usage: node i18n_route_fill.mjs <PRODUCT> <dir> <json|js> <budget-minutes>
// Fills only the values that are still identical to their English key, in the eighteen locales the
// m2m100 vocabulary has no codes for, and writes a per-locale record: what was filled, what was kept
// English and why, and every short-label result with its back-translation. Run it as a background job
// with its own log file, not inside a two-minute shell call: the process outlives the shell and will
// keep writing packs with no record if it is killed without being waited for.
/* Read before anything uses it: the route label in the record below asks for --route. */
const opt = (k) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : undefined; };
/* THE DOOR CAN BE POINTED AT A LOCAL STUB, so a refusal path can be proved without spending a neuron.
   Unset means the real door; only a test passes it. */
const ENDPOINT = opt('endpoint') || 'https://datum-tr.aethongroup.workers.dev';
/* A STUB IS NOT THE DOOR, AND A STUB CALL IS NOT A CALL. A refusal path is proved against a local server, and
   a fixture run that booked its fake calls into a ledger would put rows nobody spent in front of whoever reads
   the day's total. So a non-door endpoint books nothing and says so once. */
const STUB = !!opt('endpoint') && !/^https:\/\/datum-tr\.aethongroup\.workers\.dev/.test(String(opt('endpoint')));
if (STUB) console.error('endpoint: ' + opt('endpoint') + ' is not the door, so nothing is booked to the spend ledger');

/* A STALE CELL IS NOT A CANDIDATE BY THE FILL'S OWN RULE. The default set is the cells whose value still equals the
   English key, and a cell that translates an older sentence of the same key has a translated value, so the fill
   would walk past it - the same blindness that let 96 SENTRIX cells sit behind every gate on 2026-12-21. --stale-file
   is the drift gate's list of exactly those cells: its locales are added to the targets and its keys are the slots,
   so the two instruments cannot disagree about what needs redoing. */
const staleFile = opt('stale-file');
const staleByLocale = staleFile ? JSON.parse(fs.readFileSync(staleFile, 'utf8')) : null;
if (staleFile) {
  if (!staleByLocale || typeof staleByLocale !== 'object' || Array.isArray(staleByLocale)) { console.error(`COULD-NOT-RUN: --stale-file ${staleFile} is not the { "<locale>": ["<key>", ...] } object the drift gate writes`); process.exit(3); }
  console.log('stale-file: ' + staleFile + ' (' + Object.keys(staleByLocale).length + ' locale(s), ' + Object.values(staleByLocale).reduce((n, a) => n + a.length, 0) + ' cell(s) the source drift gate found)');
}
const deadline = Date.now() + (Number(budgetMin || 8) * 60000);
/* HOW MANY TIMES ONE BATCH MAY BE ASKED WHEN THE DOOR IS BUSY. The wait doubles from --rate-limited-gap and the
   budget decides whether another one fits, so this is only the guard against a loop that cannot end. */
const MAX_ATTEMPTS = 8;
/* WHAT THE PRODUCT'S CODE ASKS FOR, ONCE, FOR BOTH THE QUEUE AND THE WRITE. The queue builds it inside the
   per-locale function and the write-time check runs in another one, so it lives here rather than being rebuilt or
   threaded through four call sites. Measured 2027-01-02: the write-time check read a name from an enclosing scope
   that its own function could not see, so every fill died with "asked is not defined" the moment it had an answer
   to write - after the first locale had already been paid for, and with the rest of the queue never asked. */
let ASKED = null;
const askedSet = () => (ASKED && ASKED.keys ? ASKED.keys : null);
const log = { product: name, date: '2026-12-10', proven: process.argv.includes('--no-prove') ? 'OFF: every written cell is unproven (--no-prove)' : 'back-translation per batch', route: resolveRoute(opt('route')).label + ', guard v6', short_label_path: {}, english_kept: {}, filled: {} };
const load = (p) => {
  if (!fs.existsSync(p)) return null;
  if (kind === 'json') { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } }
  const ctx = { window: {} }; vm.createContext(ctx);
  try { vm.runInContext(fs.readFileSync(p, 'utf8'), ctx); } catch (e) { return null; }
  const T = ctx.window.LUCIDTR || ctx.window.EONTR;
  const k = Object.keys(T || {})[0];
  return k ? T[k] : null;
};
/* May this answer be written? The plain route has no back-translation gate, so the fill asks for one and
   this decides. It is a separate function because the decision is what a self-test can prove offline:
   a refusal and a drift both keep the English, a short label is written but never recorded as proven, and
   only a proven cell is recorded as machine-translated. --no-prove turns the back-translation off, says so
   in the record, and leaves every written cell unproven; it exists so a run can be stopped, not so a lane
   can skip the proof by saying nothing. */
const PROVE = !process.argv.includes('--no-prove');
/* A SHORT LABEL IS THE BULK OF EVERY UI PACK AND IT WAS WRITTEN UNCHECKED. Measured 2026-12-23 on NUR's German:
   157 of 275 recorded cells were written under "short label: no back-translation can prove it", because the prover
   skips short strings - and one of them came back "Reciters and sources" -> "Rektoren und Quellen", where Rektoren
   are rectors, not reciters. A plausible word in the wrong domain is invisible to a back-translation of three
   words, so the proof for a short label is a SECOND, INDEPENDENT rendering from the other route, and the two must
   agree. Agreement is evidence; disagreement goes to a person, with both readings recorded, rather than to a coin
   flip. --no-second-reader turns it off and says so in the record. */
const SECOND_READER = !process.argv.includes('--no-second-reader');
/* THE DOOR TRIMS; THE APP CONCATENATES. Restore only the whitespace the source actually has - never invent a space
   it does not have - so ' days' comes back as ' Tage' and the pack still reads "5 Tage" instead of "5Tage". The
   words are the door's; the spacing is the source's. The record marks a restored cell so nobody reads it as a
   translation the door produced. */
function restoreShape(source, value) {
  if (typeof source !== 'string' || typeof value !== 'string') return null;
  const lead = (source.match(/^\s+/) || [''])[0];
  const trail = (source.match(/\s+$/) || [''])[0];
  let core = value.trim();
  if (!core) return null;
  /* THE MARK THE SOURCE HAS IS RESTORED; THE MARK IT DOES NOT HAVE IS NEVER ADDED. 'Text: ' comes back as 'Text'
     and the colon is the label's, not a choice: putting it back is fidelity. A value that already ends in a mark of
     its own keeps it, and a source with no mark never gains one. Measured 2026-12-23: six NUR cells were refused
     only because the door dropped the colon or the period along with the space. */
  const srcMark = (source.trim().match(/([.!?:…])$/) || [''])[0];
  const valMark = (core.match(/([.!?:…])$/) || [''])[0];
  if (srcMark && !valMark) core += srcMark;
  const out = lead + core + trail;
  return out === value ? null : out;
}
/* THE OTHER ROUTE, ONE CALL FOR THE WHOLE BATCH. Asking per cell made a second reader cost one invocation per
   label, which is exactly the shape the door's subrequest cap punishes: measured 2026-12-23, a 40-cell batch cost
   40 extra invocations and the run moved eight cells a minute. The short labels of a batch go in one request, so
   the second opinion costs one invocation per batch instead of one per cell. */
async function secondRenderings(list, code) {
  const out = new Map();
  try {
    const r = await fetch(ENDPOINT + '/translate-instruct', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
      body: JSON.stringify({ strings: list.map(String), source: 'en', target: bare(code), model: 'llama', max_tokens: 320, concurrency: 4 }),
      signal: AbortSignal.timeout(60000)
    });
    const j = await r.json().catch(() => ({}));
    const results = j.results || [];
    if (!STUB) spend({ product: name.toLowerCase(), route: 'i18n-second-reader', model: '@cf/meta/llama-3.1-8b-instruct',
      inTokens: Math.round(list.join(' ').length / 4), outTokens: Math.round(results.map((x) => String(x.out || '')).join(' ').length / 4),
      estimated: true, strings: list.length, ok: results.length > 0, refused: results.length === 0,
      status: results.length ? 'answered' : 'refused', code: j.error || '', note: 'second reader for the short labels of one batch' });
    for (const x of results) if (x && x.in != null) out.set(String(x.in), x.out == null ? null : String(x.out));
  } catch { /* an unanswered second reader is a cell kept English, not a crash */ }
  return out;
}
/* The other route, one string at a time: a genuinely different reader, not the same model asked twice. */
async function secondRendering(text, code) {
  try {
    const r = await fetch(ENDPOINT + '/translate-instruct', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
      body: JSON.stringify({ strings: [String(text)], source: 'en', target: bare(code), model: 'llama', max_tokens: 320, concurrency: 1 }),
      signal: AbortSignal.timeout(60000)
    });
    const j = await r.json().catch(() => ({}));
    if (!STUB) spend({ product: name.toLowerCase(), route: 'i18n-second-reader', model: '@cf/meta/llama-3.1-8b-instruct',
      inTokens: Math.round(String(text).length / 4), outTokens: Math.round(String((((j.results || [])[0] || {}).out) || '').length / 4),
      estimated: true, strings: 1, ok: Boolean((j.results || [])[0] && (j.results || [])[0].out), refused: !((j.results || [])[0] && (j.results || [])[0].out),
      status: 'answered', code: '', note: 'second reader for a short label' });
    const one = (j.results || [])[0];
    return one && one.out ? String(one.out) : null;
  } catch { return null; }
}
let rateRetried = false;
function admit(source, out, back, rejected) {
  if (rejected || out == null || String(out).trim() === '') return { state: 'refused' };
  const v = proofVerdict(source, 'x', { out }, back ? { out: back } : null);
  if (v.state === 'drift') return { state: 'drift', back: v.back };
  if (v.state === 'skipped') return { state: 'short-label', out: v.out };
  if (v.state === 'unproven') return { state: 'unproven', out: v.out };
  if (v.state === 'refused') return { state: 'refused' };
  return { state: 'proven', out: v.out, back: v.back };
}

/* IS THIS ANSWER THE DOOR SAYING NO, RATHER THAN A VERDICT ON A STRING? Two shapes, and only one of them was
   ever handled: a 429 (or 403) is the door refusing, and a 200 whose every result says account_quota is the
   model route saying the allocation is spent. The second shape is the one that cost 305 retried requests on
   2026-12-18. One refused cell among answered ones is a cell, not a closed door, so the whole batch has to be
   refused before the run stops. Pure, so the self-test can prove each shape offline. */
/* WHAT THE BODY SAYS THE CAUSE IS, WHICHEVER FIELD IT SAYS IT IN. The door has been seen to name a cause in
   `error`, in `message`, and in `errors[0].code` / `errors[0].message`; a reader that knows only one of them turns
   a named refusal into "the edge refused and named no cause", which is the code that stops a run. Pure, so the
   self-test can prove every shape without a door. */
function bodyCause(j) {
  if (!j || typeof j !== 'object') return '';
  const e0 = Array.isArray(j.errors) && j.errors[0] && typeof j.errors[0] === 'object' ? j.errors[0] : null;
  return [j.error, j.message, e0 && e0.code, e0 && e0.message]
    .filter((x) => typeof x === 'string' && x.trim())
    .join(' · ')
    .slice(0, 240);
}
function poolRefusalFrom(status, j) {
  /* THE EDGE NAMES ITS CAUSE IN MORE THAN ONE SHAPE, AND AN UNREAD CAUSE STOPS THE RUN. This read only `error`, so a
     429 whose body said {errors:[{code:"rate_limited"}]} arrived as a bare "http 429", classified as http_429 -
     which is the code that means "the edge refused and named no cause" and stops the whole run instead of skipping
     the one locale. Measured 2027-01-02: the rate-skip proof planted exactly that body and the fill never asked the
     second locale. A door that changes the shape of its own refusal must not turn a rate limit into a stop, so every
     field the door has been seen to use is read here, and the string still goes through the one classifier. */
  if (status === 429 || status === 403) {
    const named = bodyCause(j);
    return 'http ' + status + (named ? ' ' + named.slice(0, 80) : '');
  }
  const res = (j && j.results) || [];
  if (res.length && res.every((x) => x && x.rejected === 'account_quota')) {
    return 'account_quota: ' + String((res[0] && res[0].message) || 'the Workers AI allocation is spent').slice(0, 160);
  }
  /* THE OLDER BUILD SAYS THE SAME THING UNDER A DIFFERENT WORD. It answers rejected:'model_error' with 4006 - "you
     have used up your daily free allocation" - inside the message (tools/release/i18n_pack_add_missing.mjs has
     known both shapes since 2026-12-22). This check knew only the newer one, so against the older build a spent
     allocation looked like a per-cell model error: every later batch was asked, refused, and booked, and the run
     reported hundreds of kept cells instead of stopping on the one cause that cannot clear before the UTC day
     turns. Measured 2026-12-23: ORBIT's af and am kept 1,136 cells, 669 of them model_error - the message that
     would have named the cause was dropped (see the per-cell branch below) and the shape was not recognised here. */
  if (res.length && res.every((x) => x && x.rejected === 'model_error' && /4006|daily free allocation|allocation is spent/i.test(String(x.message || '')))) {
    return 'account_quota: ' + String((res[0] && res[0].message) || 'the Workers AI allocation is spent').slice(0, 160);
  }
  /* THE SAME ONE-FIELD READ, ONE BRANCH DOWN. This looked for account_quota and pool_cooling in `error` alone, so a
     body that named its cause in errors[0].code or in message was not a quota at all and the run kept asking,
     refused, and booked - the exact shape the comment above records for 2026-12-23. Both branches read the same
     helper now, so a door that changes which field it names cannot turn a spent allocation into a per-cell error. */
  const cause = bodyCause(j);
  if (/account_quota|pool_cooling/.test(cause)) return cause.slice(0, 240);
  return null;
}
/* Prove the door offline, before any run can lean on it. Each case names the branch it is meant to hit,
   because a case that hits the wrong branch passes while proving nothing: "Amount due" was written as a
   refusal case and is a short label, so it exercised the skip branch and read as though the refusal path
   were proved. The label in each line is the branch, not a description of the sentence.
     drift          a lost half of a sentence keeps the English
     refused        a quota refusal, a model error, and an answer with no back-translation keep the English
     proven         a faithful round trip is writable
     short-label    a short label and a one-word source are written and never claimed as proven Every branch that keeps the English is proved
   here with the answer that would have been written, so a fill cannot quietly write a cell the prover
   refused -- the failure mode is a plausible value in a pack, and nobody goes back to look at it. */
/* THE SIZE THE NEXT BATCH IS ASKED AT AFTER A SUBREQUEST REFUSAL, pure so the self-test can prove it. Half is the
   ceiling - one refusal must not collapse the run - and how many cells the door answered is the floor, because that
   is the number its invocation actually carried. */
function nextBatchSize(size, answered) {
  return Math.max(1, Math.min(Math.floor(size / 2), Math.max(1, answered | 0)));
}

/* THE SOURCE A CELL IS TRANSLATED FROM, AND THE FOURTH CHECK, live in i18n-cell-rules.mjs: the slot list decides
   which cells a run asks for and the fill decides which answers are written, and two copies of that rule is how a
   queue ends up disagreeing with its guard. The defect they exist for: ORBIT's keys are identifiers, the batch sent
   the key itself as the string to translate, and 87 cells came back as the key answered in the target language
   ("s3_reset_q weergawe") while every shape check passed. */
/* A NAME ON THE LIST, NOT EVERY RUN OF CAPITALS. A product name inside a string stays Latin: the short-label
   guard fails a value that lost it, so a fill that drops CORTEX is a wrong value however well it reads.
   Brand-bearing keys are not skipped - that would leave whole locales English - they are translated and then
   checked for the name.
   THE RULE USED TO BE "any run of three or more capitals in the source must appear unchanged in the answer",
   which reads a time-zone abbreviation as a brand. Measured 2026-12-23: PRISM's Arabic cell "Auto captions have
   reached today's free limit ... resets at midnight UTC ..." was kept English as "1 x brand" because the answer
   rendered UTC in Arabic, and no answer that rendered it could ever have been written - a real gap made
   permanently unfillable by a rule about capitals. The names are the ones in
   tools/release/i18n-invariant-tokens.json: the same list orion-web's check-tree reads, and the one
   tools/release/brand-terms-parity.mjs holds the two copies together with. A run of capitals that is not on
   that list is just capitals.
   A list that cannot be read falls back to the old rule and says so: refusing too much is the safe direction,
   silently refusing nothing is not. */
const BRAND_LIST = (() => {
  const p = fileURLToPath(new URL('./i18n-invariant-tokens.json', import.meta.url));
  try {
    const t = JSON.parse(fs.readFileSync(p, 'utf8')).tokens;
    if (Array.isArray(t) && t.length) return t.filter((x) => typeof x === 'string' && x.trim().length > 1);
    console.error('WARNING: ' + p + ' carries no tokens, so every run of capitals is treated as a brand name again');
  } catch (e) {
    console.error('WARNING: ' + p + ' could not be read (' + (e && e.message) + '), so every run of capitals is treated as a brand name again');
  }
  return null;
})();
const brandCheck = (k, out) => (BRAND_LIST
  ? BRAND_LIST.some((b) => k.includes(b) && !out.includes(b))
  : (k.match(/[A-Z]{3,}/g) || []).some((b) => !out.includes(b)));
/* packsDigest lives in i18n-record.mjs now: the workflow's write-back needs the same digest, and a
   second copy of it is how the two writers came to disagree about what a record is judged by. */
/* Pure, so the self-test can prove every branch without a repository: digest first, commit second, refuse when
   neither is present. */
function recordVerdict(prov, haveDigest, gitHasCommit) {
  const digest = prov && prov._packs_digest;
  const landed = prov && prov._landed_in;
  if (digest) {
    if (haveDigest === digest) return { ok: true, by: 'digest' };
    return { ok: false, by: 'digest', why: 'carries a digest of the packs it describes and the packs in this tree are ' + (haveDigest ? 'different bytes' : 'unreadable') };
  }
  if (landed) {
    if (gitHasCommit) return { ok: true, by: 'commit' };
    return { ok: false, by: 'commit', why: 'names commit ' + landed + ', which this tree does not have' };
  }
  return { ok: false, by: 'none', why: 'names no commit and carries no digest of its packs, so it describes bytes that never landed' };
}
/* The marker a JSON pack carries in place of a comment header. See the call site for why it exists. */
const JSON_MARKER = 'MACHINE TRANSLATION, UNREVIEWED';
/* WHO DECIDES THAT A PACK MAY SAY IT IS MACHINE: tools/i18n-provenance.json, and nothing else.
   The first version of this stamp fired when the run had written cells for the locale, and the product's own
   check refused it in run 52468055462 - "FAIL eu: the pack claims machine provenance that
   tools/i18n-provenance.json does not record". A run writing cells does not make a pack machine; the record
   says which locales are, and a pack that claims it without the record is a false claim in the other
   direction. The record is read from the tree this run is filling, so a fill against another repository's
   packs reads that repository's record. */
export function provenanceRecord() {
  try { return JSON.parse(fs.readFileSync(fileURLToPath(new URL('../../tools/i18n-provenance.json', import.meta.url)), 'utf8')); }
  catch (e) { return {}; }
}
export function markerWanted(record, code) {
  const rec = record && record[code];
  return Boolean(rec && rec.source === 'machine');
}
export function stampJsonMarker(text, path) {
  if (!String(path).endsWith('.json')) return text;
  if (text.includes(JSON_MARKER)) return text;
  const open = text.indexOf('{');
  if (open < 0) return text;
  const next = text.slice(0, open + 1) + '"' + '_provenance' + '": "' + JSON_MARKER + '",' + text.slice(open + 1);
  try { JSON.parse(next); } catch (e) { return text; }
  return next;
}

if ((IS_PROGRAM && WANTS_SELF_TEST)) {
  const bad = []; const ok = (c, m) => { if (!c) bad.push(m); };
  ok(admit('No iOS build yet - see all platforms', 'x', 'see all platforms').state === 'drift', 'a lost half must keep the English');
  ok(admit('The call limit could not be checked, so nothing was sent. Try again in a moment.', 'x', null, 'account_quota').state === 'refused', 'a quota refusal must keep the English');
  ok(admit('Amount due', 'x', null, 'model_error').state === 'refused', 'a model error must keep the English');
  /* These two cases used 'x' as the answer, which is a placeholder the answer dropped: since the prover
     started refusing a changed placeholder set (140ae8eee) they were hitting the drift branch and failing
     while the fill's own self-test said nothing, because this file was never re-run after that commit. The
     answer now keeps the placeholder, so each case hits the branch it names. */
  /* A CELL WHOSE PROOF NEVER ARRIVED IS WRITTEN UNPROVEN, NOT THROWN AWAY. It was 'refused' here until 2027-01-02,
     which the write path reads as "keep the English" - so a truncated or failed back-translation call discarded a
     translation that had already been paid for. Only evidence that the sense was lost (the next case) replaces a
     value with English. */
  ok(admit('Calls left today: {n}', 'Anrufe heute: {n}', null).state === 'unproven', 'an answer with no back-translation is written unproven, not discarded');
  ok(admit('Calls left today: {n}', 'Anrufe heute: {n}', 'Calls left today: {n}').state === 'proven', 'a faithful round trip must be writable');
  ok(admit('Calls left today: {n}', 'Anrufe heute', 'Calls left today: {n}').state === 'drift', 'an answer that dropped the placeholder must be a drift, not a fill');
  ok(admit('Photo', 'x', 'Photo').state === 'short-label', 'a short label is written but never recorded as proven');
  ok(admit('Paid', 'x', 'Paid').state === 'short-label', 'a one-word source is written but never recorded as proven');
  /* And it is left out of the proof request: asking for a back-translation that the prover will skip
     anyway is a request paid for nothing. This is the predicate the batch uses. */
  const preOf = (src, out) => proofVerdict(src, 'x', { out }, null);
  ok(preOf('Photo', 'Photo').why === 'short-label', 'a short label must be recognisable before the proof request is built');
  ok(preOf('Calls left today: {n}', 'Heutige Anrufe: {n}').why !== 'short-label', 'a sentence must still be sent for proof');
  /* The door itself: a cell that cannot be right alone is not in the batch, and a sentence is. */
  const srcList = ['{n} chats', '{n} files', 'Model', '0 tokens', '1 tokens', 'chats.one', 'chats.other'];
  const ru = splitFillable(srcList, srcList, 'ru');
  ok(!ru.fillable.includes('{n} chats'), 'a bare count template must not reach a Russian batch');
  ok(ru.fillable.includes('Model'), 'a plain sentence must still be filled');
  ok(ru.fillable.includes('0 tokens'), 'a literal count sentence is fillable: translating it as written is right');
  ok(ru.refused.some((r) => r.why === 'form-set'), 'a form set member must be refused');
  const de = splitFillable(srcList, srcList, 'de');
  ok(de.fillable.includes('{n} chats'), 'German has two categories and may take one form');
  /* A REFUSAL STOPS THE RUN. A 200 whose every result says account_quota is the door saying no, exactly as a
     429 is; one refused cell among answered ones is a cell and must not stop anything. */
  ok(poolRefusalFrom(429, { error: 'pool_cooling' }) !== null, 'a 429 must be read as the door refusing');
  ok(poolRefusalFrom(200, { results: [{ rejected: 'account_quota' }, { rejected: 'account_quota' }] }) !== null, 'a 200 whose every result is account_quota must be read as the door refusing');
  ok(poolRefusalFrom(200, { results: [{ out: 'Hola' }, { rejected: 'account_quota' }] }) === null, 'one refused cell among answered ones must not stop the run');
  ok(poolRefusalFrom(200, { results: [{ rejected: 'model_error', message: '4006: you have used up your daily free allocation of 10,000 neurons' }, { rejected: 'model_error', message: '4006: you have used up your daily free allocation of 10,000 neurons' }] }) !== null,
    "the older build's quota shape, a model_error carrying 4006, must stop the run like account_quota");
  ok(poolRefusalFrom(200, { results: [{ rejected: 'model_error', message: 'invalid data for language' }, { rejected: 'model_error', message: 'invalid data for language' }] }) === null,
    'a model error that does not name the allocation must not stop the run: it is a per-cell cause, not the day');
  ok(poolRefusalFrom(200, { results: [{ out: 'Hola' }] }) === null, 'an answered batch must not stop the run');
  /* THE RECORD IS JUDGED BY ITS BYTES WHEN IT CARRIES THEM, so a shallow clone cannot make a record unreadable. */
  ok(recordVerdict({ _packs_digest: 'sha256:abc', _landed_in: 'deadbee' }, 'sha256:abc', false).ok === true, 'a record whose digest matches the packs is used even when git does not have the commit it names');
  /* THE CASE THE WORKFLOW'S OWN STAMP CREATED, 2026-12-31: a record carrying a commit this tree cannot find AND
     a digest that matches its packs. It must be judged by the digest, and the verdict must say so - ok alone
     would pass if the commit arm had answered instead. */
  ok(recordVerdict({ _packs_digest: 'sha256:abc', _landed_in: '1619b4f' }, 'sha256:abc', false).by === 'digest',
    'a record carrying both a commit this tree does not have and a matching digest is judged by the digest, not by the commit');
  ok(recordVerdict({ _packs_digest: 'sha256:abc', _landed_in: 'deadbee' }, 'sha256:def', true).ok === false, 'a record whose digest does not match the packs is refused even when git does have the commit');
  ok(recordVerdict({ _landed_in: 'deadbee' }, null, true).ok === true, 'a record from before the digest still uses its commit stamp when the tree has that commit');
  ok(recordVerdict({ _landed_in: 'deadbee' }, null, false).ok === false, 'a record from before the digest is refused when the tree does not have the commit, which is the shallow-clone case');
  ok(recordVerdict({}, null, false).ok === false, 'a record with neither a digest nor a commit is refused');
  {
    const d = fs.mkdtempSync('/tmp/rec-digest-');
    fs.writeFileSync(d + '/a.json', '{"x":1}'); fs.writeFileSync(d + '/b.json', '{"y":2}');
    const one = packsDigest(d);
    fs.writeFileSync(d + '/b.json', '{"y":3}');
    const two = packsDigest(d);
    ok(one.startsWith('sha256:') && one !== two, 'the digest changes when a pack byte changes');
    ok(packsDigest(d) === two, 'the digest is stable for the same bytes');
    const stamped = stampRecord({}, d, 'f'.repeat(40));
    ok(stamped._packs_digest === two && stamped._landed_in === 'f'.repeat(40),
      'stampRecord writes the digest and the whole commit together, so a record it writes cannot carry only the weaker identity');
    ok(recordVerdict(stamped, two, false).by === 'digest',
      'and a record it wrote is judged by its digest even when this tree has never seen the commit');
    fs.rmSync(d, { recursive: true, force: true });
  }
  /* THE MARKER A JSON PACK CAN CARRY. Proved both ways: a machine pack written as JSON comes out carrying
     _provenance, a human pack (a .js pack, or a JSON pack the fill did not write) does not, and a pack that
     already says it is not stamped twice. The fourth case is the one that matters most: a pack that would not
     parse after the insertion must come back byte-identical, because the alternative is a corrupt pack in the
     tree with the run reported green. */
  {
    const jsonPack = '{\n  "_meta": { "locale": "eo" },\n  "Amount due": "Pagenda sumo"\n}\n';
    const stamped = stampJsonMarker(jsonPack, 'ident-web/i18n/eo.json');
    let parsed = null; try { parsed = JSON.parse(stamped); } catch (e) { /* asserted below */ }
    ok(parsed !== null, 'a stamped JSON pack is still JSON');
    ok(parsed && parsed._provenance === JSON_MARKER, 'a machine JSON pack comes out carrying _provenance');
    ok(parsed && parsed['Amount due'] === 'Pagenda sumo', 'stamping adds a key and changes no value');
    ok(stamped.indexOf('"_meta"') > stamped.indexOf('"_provenance"'), 'the marker is the first key, where a header would be');
    ok(stampJsonMarker(jsonPack, 'ident-web/i18n/eo.js') === jsonPack, 'a .js pack is left to its comment header and is not stamped');
    ok(stampJsonMarker(stamped, 'ident-web/i18n/eo.json') === stamped, 'a pack that already says it is not stamped twice');
    ok(stampJsonMarker('not json at all', 'ident-web/i18n/eo.json') === 'not json at all', 'a file that does not parse is left exactly as it was');
    ok(stampJsonMarker('', 'ident-web/i18n/eo.json') === '', 'an empty file is left exactly as it was');
    ok(markerWanted({ eo: { source: 'machine' } }, 'eo') === true, 'the record decides: a locale it calls machine is stamped');
    ok(markerWanted({ eu: { source: 'machine', keys: 4 } }, 'eo') === false, 'a locale the record does not list is not stamped');
    ok(markerWanted({ eu: { source: 'human' } }, 'eu') === false, 'a locale the record calls human is not stamped, even though a run just wrote cells into it');
    ok(markerWanted({}, 'eo') === false, 'an empty record stamps nothing');
  }
  /* THE BRAND RULE IS THE LIST, NOT THE CAPITALS. Proved on the cell that made it a defect and on the names it
     is actually for, so a rule that stops protecting CORTEX fails here rather than in a pack. */
  ok(BRAND_LIST && BRAND_LIST.length >= 20, 'the brand list is read from tools/release/i18n-invariant-tokens.json, not guessed from capitals');
  ok(brandCheck('Auto captions have reached today\'s free limit. They come back when it resets at midnight UTC. Your audio and captions were not changed.',
    'ترجمات تلقائية: تم بلوغ الحد المجاني اليومي، ويعود عند منتصف الليل بالتوقيت العالمي. لم يتغير شيء.' ) === false,
    'a run of capitals that is not a name (UTC) must not make a cell unfillable');
  ok(brandCheck('Reset ORBIT and erase everything?', 'ORBIT zurücksetzen und alles löschen?') === false, 'an answer that keeps the name passes');
  ok(brandCheck('Reset ORBIT and erase everything?', 'Alles zurücksetzen und löschen?') === true, 'an answer that drops the name is refused');
  ok(brandCheck('Open CORTEX', 'CORTEX öffnen') === false, 'a name at the start of a short label passes');
  ok(brandCheck('A product of DATUM TECHNOLOGY GROUP', 'DATUM TECHNOLOGY GROUP ürünü') === false, 'a compound name kept in full passes');
  ok(brandCheck('Sync with Google Drive', 'Google Drive ile eşitle') === false, 'a name that is not on the list is not required to survive');
  /* The shape rule, proved on the cells it exists for. */
  ok(shapeCheck(' days', 'Tage') === 'leading-space-lost', 'a fragment that loses its leading space is refused, because the app concatenates it');
  ok(shapeCheck(' days', ' Tage') === null, 'a fragment that keeps its leading space passes');
  ok(shapeCheck(' of surah ', ' der Sure ') === null, 'a fragment that keeps both spaces passes');
  ok(shapeCheck('Ready?', 'Bereit') === 'terminal-mark-?-to-none', 'a lost question mark is refused');
  ok(shapeCheck('{n} pages', 'Seiten') === 'placeholder', 'a dropped placeholder is refused');
  ok(shapeCheck('A new version of the app is ready.', 'Eine neue Version der App ist bereit.') === null, 'an ordinary sentence passes');
  /* THE FOURTH CHECK: A CELL MUST ANSWER ITS SOURCE, NOT ITS KEY. */
  ok(sourceFor('s3_reset_q', { s3_reset_q: 'Reset ORBIT and erase everything?' }).src === 'Reset ORBIT and erase everything?', 'a keyed cell is translated from its English value, never from the key');
  ok(sourceFor('s3_reset_q', {}).from === 'none', 'an identifier key with no English value has no source at all');
  ok(sourceFor('Hello there', { 'Hello there': '' }).from === 'key-prose', 'a prose key with an empty en value is its own source, so the cortex lane still fills');
  ok(sourceDefect('s3_reset_q', 's3_reset_q', 's3_reset_q weergawe') === 'no-english-source', 'an identifier key is refused before it can reach the door');
  ok(sourceDefect('a_about', 'About ORBIT', 'Oor a_about') === 'key-echo', 'a value that repeats its own key is refused, which is the cell that proved it');
  ok(sourceDefect('Hello there', 'Hello there', 'Hallo daar') === null, 'a prose-key cell that answers the key is a translation, not an echo');
  /* THE KEY THE CODE ASKS FOR IS COPY, AND THE ONE IT DOES NOT IS STILL AN IDENTIFIER. Both halves are asserted,
     because the second is the one that would silently stop working if the asks-set were ever ignored. */
  /* THE WRITE PATH SEES THE SAME ASKS-SET THE QUEUE USED. This is the assertion that would have caught the landed
     defect: the write-time check read a name its own function could not see, so every fill died at the first write.
     Here the holder is exercised exactly as the write path reads it - empty before a locale, then the queue's set -
     and a revert to a scoped name makes this line throw rather than making a fill die after it has paid. */
  ok(askedSet() === null, 'before a locale is read the write path sees no asks-set, which is the fail-closed state');
  ASKED = { keys: new Set(['build']) };
  ok(sourceDefect('build', 'build', 'x', askedSet()) === null && sourceDefect('s3_reset_q', 's3_reset_q', 'x', askedSet()) === 'no-english-source',
    'the write path reads the queue\'s asks-set: a key it names is copy and one it does not is still an identifier');
  ASKED = null;
  /* THE DOOR'S CAUSE IS READ FROM EVERY FIELD IT USES. Each shape below is one the door has been seen to send, and
     each is a fixture: a reader that knows only `error` fails the second and third lines. */
  ok(poolRefusalFrom(429, { error: 'rate_limited' }).includes('rate_limited'), 'a 429 naming its cause in error is classified from error');
  ok(classifyRefusal(poolRefusalFrom(429, { errors: [{ code: 'rate_limited' }] })).code === 'rate_limited',
    'a 429 naming its cause in errors[0].code is the rate limit it says it is, not an edge refusal with no cause');
  ok(classifyRefusal(poolRefusalFrom(429, { errors: [{ message: 'pool_cooling: the pool is cooling' }] })).code !== 'http_429',
    'a 429 naming its cause only in errors[0].message is still a named cause');
  ok(/account_quota/.test(String(poolRefusalFrom(400, { errors: [{ code: 'account_quota' }] }) || '')),
    'a quota named in errors[0].code is a quota, so the run stops on the cause that cannot clear before the day turns');
  ok(sourceDefect('build', 'build', 'x', new Set(['build'])) === null,
    'a single-token key the product asks for is copy and gets no defect, which is what makes it a cell a fill asks for');
  ok(sourceDefect('s3_reset_q', 's3_reset_q', 'x', new Set(['build'])) === 'no-english-source',
    'a single-token key the product does NOT ask for keeps the refusal, so the asks-set narrows the rule instead of removing it');
  ok(sourceDefect('s3_reset_q', 's3_reset_q', 'x') === 'no-english-source',
    'and with no asks-set at all the rule is exactly what it was, which is the fail-closed case');
  ok(sourceDefect('a_about', 'About ORBIT', 'Oor ons') === null, 'an ordinary keyed cell passes the fourth check');
  /* THE BATCH AFTER A SUBREQUEST REFUSAL IS THE NUMBER THE DOOR ANSWERED, capped at half. */
  ok(nextBatchSize(40, 6) === 6, 'a batch of 40 that answered 6 goes to 6, not to 20: the lost cells were paid for');
  ok(nextBatchSize(40, 0) === 1, 'a batch that answered nothing still moves, to one cell, and never to zero');
  ok(nextBatchSize(40, 39) === 20, 'a single refusal late in a batch still halves rather than staying at 40');
  ok(nextBatchSize(8, 3) === 3, 'a small batch follows the answered count the same way');
  ok(nextBatchSize(1, 0) === 1, 'a one-cell batch is the floor and does not go to zero');
  ok(restoreShape(' days', 'Tage') === ' Tage', 'the source leading space is restored, and only it');
  ok(restoreShape(' of surah ', 'der Sure') === ' der Sure ', 'both source spaces are restored');
  ok(restoreShape('Ready', 'Bereit') === null, 'a source with no space never gains one');
  ok(restoreShape(' days', ' Tage') === null, 'a value that already carries the space is left alone');
  ok(restoreShape('Text: ', 'Text') === 'Text: ', 'the colon the source has is restored with its space');
  ok(restoreShape('no. ', 'nein') === 'nein. ', 'the period the source has is restored');
  ok(restoreShape('Ready', 'Bereit!') === null, 'a mark the source does not have is never added, and a value that has its own keeps it');
  ok(restoreShape('Text: ', 'Text.') === 'Text. ', 'a value that already ends in a mark is not given a second one');
  ok(agreeInMeaning('Die Quelle:', 'Quelle') === true, 'an article and a colon are not a disagreement');
  ok(agreeInMeaning('Der Koran: Vers', 'Koran: Vers') === true, 'word order and articles are not a disagreement');
  ok(agreeInMeaning('Rektoren und Quellen', 'Rezitatoren und Quellen') === false, 'a different content word IS a disagreement, and this is the cell that proved it');
  ok(agreeInMeaning('Verse', 'Strophen') === false, 'verses against stanzas is a disagreement');
  ok(agreeInMeaning('Versionen', 'Version') === false, 'a plural against a singular is a disagreement');
  ok(agreeInMeaning('Positionsgenauigkeit', 'Positionsgenauigkeit ±') === true, 'a stray symbol is not a disagreement');
  if (bad.length) { bad.forEach((b) => console.error('self-test FAILED: ' + b)); process.exit(1); }
  console.log('self-test passed: the batch after a subrequest refusal is the number the door answered, capped at half; a cell is translated from its English value and never from its key, and an identifier key with no English value is refused by name; a door refusal stops the run after one attempt and a single refused cell does not; '
    + 'drift, a quota refusal and a model error keep the English, while a missing back-translation is written unproven rather than thrown away; '
    + 'a proven cell is the only one written as proven; a short label is written and never claimed as proven; '
    + 'a count cell that cannot be right on its own never reaches a batch');
  process.exit(0);
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const only = (process.env.ONLY_LOCALES || '').split(',').filter(Boolean);
// Two routes, chosen per locale rather than per product, because they fail differently. The instruct
// route carries context and is the only one that works for the eighteen codes m2m100 has no vocabulary
// for, but it invents plausible words for the languages it does not know. The plain /translate route is
// the one that has been filling the mainstream locales all along. `--locales` overrides the eighteen.
// No option has a silent default: a run that was not told what to do says what it is doing instead of
// doing something plausible. --route is required; --locales and --key print which branch they took.
/* The route comes from i18n_route.mjs, where the default lives. Absent --route this is m2m100, and the run
   says which branch it took instead of doing something plausible: the expensive route is never inherited by
   saying nothing. `--route translate` is the old spelling of m2m and still works. */
const R = resolveRoute(opt('route'));
/* ONE ROUTE FOR A WHOLE RUN WAS THE DEFECT. The cheap route cannot do the eighteen, and the capable route costs
 * about fifteen times more per string, so neither is a default that can be left alone: a dispatch that changes
 * nothing either spends on a route that cannot do the set, or spends fifteen times too much on the locales the
 * cheap one could have done. --route auto (the new default) picks per locale: m2m where m2m100 has the language,
 * instruct where it does not, and prints what each side will take before the first call. */
const routeMode = R.key === 'auto' ? 'auto' : (R.key === 'm2m' ? 'translate' : 'instruct');
let route = routeMode === 'auto' ? 'translate' : routeMode;
console.log(`route: ${routeMode === 'auto' ? 'auto - m2m where m2m100 has the language, instruct where it does not' : R.label}`);
const localesArg = opt('locales');
const list = (localesArg || '').split(',').filter(Boolean);
const packScope = packLocales();
if (!localesArg) console.log('no --locales: every locale the pack carries (' + packScope.length + '), m2m where m2m100 has the language and instruct where it does not');
/* A pack with no locale in it is not an empty queue: it is a tree this run cannot read, and the difference
   between "nothing to do" and "nothing I could see" is the whole of this lane's history. */
if (!list.length && !packScope.length) {
  console.error('COULD-NOT-RUN: ' + (bundleFile || dir) + ' names no locale, so there is no scope to fill and an empty queue would mean nothing');
  console.error('  Nothing was sent and nothing was spent.');
  process.exit(3);
}

/* M2M100 DECLARES 100 LANGUAGES AND NONE OF THE EIGHTEEN IS ONE OF THEM. Measured 2026-12-21 from the model
   card's own frontmatter: the eighteen route-only codes are absent from its list. So a dispatch that leaves both
   defaults alone asks m2m100 for eighteen languages it has never had - on 2026-12-21 that spent 149.7 neurons on
   sixteen calls, every one answered "unsupported_language", and wrote no cell. The route cannot do these, so this
   refuses before the first call instead of after the last, and a mixed list is narrowed rather than paid for. */
const M2M_DOC = JSON.parse(fs.readFileSync('tools/release/m2m100-languages.json', 'utf8'));
const M2M_LANGS = M2M_DOC.languages;
const staleCodes = staleByLocale ? Object.keys(staleByLocale) : [];
const requested = [...new Set([...(list.length ? list : (staleCodes.length ? [] : packScope)), ...staleCodes])];
/* THE PLAN LIST AND THE PACK DISAGREE, AND THAT IS A FINDING RATHER THAN A SCOPE. The fill used to carry the
   eighteen as its default set, so a code in it that the pack does not carry was invisible: nothing queued it,
   nothing named it, and the run read as a complete pass over the languages this product is meant to ship. */
if (!list.length) {
  const absentRouteOnly = ROUTE_ONLY_CODES.filter((c) => !packScope.includes(c));
  if (absentRouteOnly.length) console.log('scope: ' + absentRouteOnly.length + ' of the ' + ROUTE_ONLY_CODES.length + ' codes m2m100 has no vocabulary for are not in this pack at all, so nothing can be filled for them: ' + absentRouteOnly.join(' ') + ' (the pack carries ' + packScope.length + ' locale(s))');
}
const bare = (c) => (/^zh-TW$/i.test(c) ? c : (c.includes('-') ? c.split('-')[0] : c));
/* THREE OF OUR CODES ARE ANOTHER SPELLING OF A LANGUAGE m2m100 DOES HAVE: fil is tl, nb is no, jw is jv. Sending
 * our spelling made them instruct-only and put them on the route that costs about fifteen times more, for a
 * language the cheap route has. The pack keeps its own name; only the code sent to the door is mapped, and the
 * provenance records the code that was actually sent when the two differ.
 * zh-TW is deliberately NOT mapped to zh: zh is Simplified, and a Simplified string in a Traditional pack is a
 * wrong value, not a near miss. */
const M2M_ALIAS = M2M_DOC.aliases || {};
const doorCode = (c) => M2M_ALIAS[bare(c)] || bare(c);
const m2mCanDo = requested.filter((c) => M2M_LANGS.includes(doorCode(c)));
if (routeMode === 'translate' && m2mCanDo.length === 0) {
  console.error('COULD-NOT-RUN: route m2m (m2m100) has no vocabulary for any of the ' + requested.length +
    ' locale(s) asked for: ' + requested.join(' '));
  console.error('  m2m100 declares 100 languages and none of these is among them (tools/release/m2m100-languages.json). ' +
    'The instruct route carries them: pass --route instruct.');
  console.error('  Nothing was sent and nothing was spent.');
  process.exit(3);
}
if (routeMode === 'translate' && m2mCanDo.length < requested.length) {
  const dropped = requested.filter((c) => !m2mCanDo.includes(c));
  console.error('route m2m cannot do ' + dropped.length + ' of ' + requested.length + ' locale(s), so they are not asked: ' +
    dropped.join(' ') + ' - they need --route instruct');
}
/* With auto, every locale has a route, so nothing is dropped; with a named route, the targets are the ones that
   route can do. */
const targets = routeMode === 'auto' ? requested : (routeMode === 'translate' ? m2mCanDo : requested);
const routeFor = (code) => (routeMode === 'auto' ? (M2M_LANGS.includes(doorCode(code)) ? 'translate' : 'instruct') : routeMode);
{
  const onM2M = targets.filter((c) => routeFor(c) === 'translate');
  const onInstruct = targets.filter((c) => routeFor(c) === 'instruct');
  const aliased = onM2M.filter((c) => doorCode(c) !== bare(c));
  console.log('plan: ' + onM2M.length + ' locale(s) on m2m (cheap), ' + onInstruct.length + ' on instruct (about fifteen times ' +
    'the price per string)' + (onInstruct.length ? ': ' + onInstruct.join(' ') : '') +
    (aliased.length ? '; ' + aliased.length + ' of the cheap ones are our spelling of a language m2m100 has (' +
      aliased.map((c) => c + ' as ' + doorCode(c)).join(', ') + ')' : ''));
  if (onInstruct.length) console.log('plan: the expensive route is the only one that carries those codes; the cost is ' +
    'printed here, before the first call, so it is chosen rather than discovered');
}
const onlyKey = opt('key');
/* A fill is only worth a cell the gate counts. --sources-file is the slot list the gate dumped, so the
   two cannot disagree about what a slot is: a locale's targets are the intersection of "still English"
   and "a slot the gate counts". Without it the target is every cell equal to its key, which includes
   short labels and tokens the gate excludes - fills that move no number. */
/* A value written without a record of where it came from is indistinguishable from one nobody checked, and
   the served gate counts those as an unsized limit. So a fill writes its own provenance as it writes the
   value: route, model and date, in the sidecar the product's gate already reads. */
/* Refuse to start when the spend cannot be recorded. A route that can be spent without a row is the same
   defect as a deploy that cannot be traced to a commit: at 05:10 the account's whole daily allowance went
   to a second translation worker (aethon-translate, driven by the rooms app lane's fill) and no ledger
   row existed to say so, which is why two cells sat red for four hours while nobody could name the
   spender. The preflight books a zero-cost row and reads it back; if the row is not there, nothing is
   sent. It costs nothing and it fails before the first string, not after the last.
   Proving it: use a normal temp path made unwritable (a regular file where a directory is expected), not
   /proc. Node's mkdirSync with recursive:true hangs on a /proc path instead of failing, so a guard tested
   only that way looks broken when it is working -- it cost an hour of my night to learn which of the two
   was wrong. */
(function preflight() {
  if (process.argv.includes('--no-spend-check')) { console.error('WARNING: --no-spend-check given, so this run can spend the shared allowance without recording it'); return; }
  const row = spend({ product: name.toLowerCase(), route: 'i18n-fill-preflight', model: 'none', inTokens: 0, outTokens: 0, ok: true, note: 'preflight: proves the ledger is writable before any string is sent' });
  let back = null;
  try {
    const lines = fs.readFileSync(LEDGER, 'utf8').trim().split('\n');
    back = JSON.parse(lines[lines.length - 1]);
  } catch (e) { back = null; }
  if (!back || back.ts !== row.ts || back.route !== 'i18n-fill-preflight') {
    console.error('COULD-NOT-RUN: the spend ledger at ' + LEDGER + ' is not writable, so this fill would spend the account\'s shared allowance with no record of it');
    console.error('  fix the path or its permissions, or set AI_SPEND_LEDGER to the fleet ledger:');
    console.error('    AI_SPEND_LEDGER=<checkout of aethongroup/ai-spend>/ai-spend.jsonl');
    console.error('  do not pass --no-spend-check to get past this');
    process.exit(3);
  }
})();
if (!LEDGER_IS_FLEET) console.error('WARNING: booking to ' + LEDGER + ', which is not the fleet ledger in aethongroup/ai-spend; set AI_SPEND_LEDGER or AI_SPEND_REPO before a real fill, or the row exists only on this machine');
/* THE RECORD THAT SURVIVES THE RUN. Without one, every run pays again for cells an earlier run already
   bought: the candidate set is "every value still identical to its English key", which includes the cells a
   previous run filled with a legitimate English answer, and it also re-asks cells a refusal already settled for
   the day. Measured 2026-12-23: the cortex fill bought 59 cells, stopped on rate_limited, and the next run would
   have bought them again. So the record holds, per locale and key, whether the cell was filled (never pay twice)
   or refused and with which code (re-ask only when that code clears on its own; a product cap or the day's
   allocation does not clear until the day turns). */
const CODES_THAT_DO_NOT_CLEAR_TODAY = ['product_cap_reached', 'account_quota', '4006'];
const RECORD_DAY = new Date().toISOString().slice(0, 10);
function alreadyPaid(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.source === 'machine' || entry.source === 'hand' || entry.proven) return true;
  if (entry.source === 'refused') {
    const code = String(entry.code || '');
    if (!CODES_THAT_DO_NOT_CLEAR_TODAY.some((c) => code.includes(c))) return false;
    /* NOT FOREVER: "not until the day turns" means the next day asks again. The record was written with the
       date and nothing read it, so a product_cap_reached or an account_quota refusal on one day would have
       suppressed those cells for every day after it - a permanent hole in the queue, recorded as a memory.
       An entry with no date cannot prove it is current, so it is asked again. */
    return String(entry.at || '') === RECORD_DAY;
  }
  return false;
}
/* A FILL WITH NO RECORD CANNOT AVOID REPEATING ITSELF. Measured 2026-12-24: the first nightly run passed the
   preflight with "record could not look - no record at ident-web/i18n-fill-record.json", kept no memory of what
   it refused, and the next dispatch could only be stopped by the repeat guard reading state this run wrote
   afterwards. With no --provenance the run now reads and writes the record where the preflight looks. */
const provFile = opt('provenance') || defaultRecordPath(dir);
/* A first run has nothing to remember, and the comment below says so - but the code read the file
   unconditionally and threw ENOENT on a first run, so the one case the comment excuses was the one that
   crashed. A record that does not exist yet starts empty. */
const provExisted = provFile ? fs.existsSync(provFile) : false;
let prov = provFile ? (provExisted ? JSON.parse(fs.readFileSync(provFile, 'utf8')) : {}) : null;
/* A RECORD IS ONLY EVIDENCE ABOUT THE TREE THAT CARRIES IT. Measured 2026-12-23: CORTEX's fill bought 59 cells
   and died before its write-back step, so the record was never committed - and the same record had been uploaded
   as a run artifact, where the next run could have adopted it. A record whose bytes never landed says "filled"
   about cells that are still English, and every later run would skip them: a permanent hole recorded as a memory.
   So the write-back stamps the commit its packs landed in, and a record whose stamp is absent, or names a commit
   this tree does not have, is not used. It is refused as a record - the run continues with an empty one and says
   so, because refusing the run would wall the queue behind a file nobody can fix from inside the run. */
/* ONLY A RECORD THAT EXISTS IS JUDGED. An absent record is a first run, and the empty object that stands for it
   is truthy - so this block ran on nothing, found no stamp and printed REFUSED RECORD on every first run: measured
   2026-12-23 on ORBIT's third fill, which said "names no commit, so it describes bytes that never landed" about a
   file that does not exist on the branch it checked out. A refusal aimed at a file that was never there sends the
   reader looking for a record to fix. */
if (prov && provExisted) {
  const landed = prov._landed_in;
  let gitHasCommit = false;
  if (landed) {
    const r = spawnSync('git', ['-C', dirname(resolve(provFile)), 'cat-file', '-e', String(landed) + '^{commit}'], { stdio: 'ignore' });
    gitHasCommit = r.status === 0;
  }
  let haveDigest = null;
  if (prov._packs_digest) { try { haveDigest = packsDigest(dir); } catch (e) { haveDigest = null; } }
  const verdict = recordVerdict(prov, haveDigest, gitHasCommit);
  if (!verdict.ok) {
    console.error('REFUSED RECORD: ' + provFile + ' ' + verdict.why + '. Not used: this run has no memory and will pay for those cells again, and the record it writes will carry a digest of its own packs.');
    prov = {};
    /* AND IT WRITES THAT DIGEST NOW, NOT ONLY AT THE END. Measured 2026-12-31: under a closed cap every run
       refused this record and then died at the door before the end-of-run write, so no digest was ever
       written and every later run was refused for the same reason. A run that fills nothing can still leave
       the next one able to be judged on content. */
    try {
      prov = stampRecord(prov, dir, null);
      fs.writeFileSync(provFile, JSON.stringify(prov, null, 1));
      console.log('record: refused, and re-stamped with the digest of the packs it was compared against (' + prov._packs_digest + '), so the next run is judged on bytes even if this one fills nothing');
    } catch (e) {
      console.error('record: the refused record could not be re-stamped (' + e.message + '), so the next run will be refused for the same reason');
    }
  } else if (verdict.by === 'digest') {
    console.log('record digest: the packs in ' + dir + ' are the bytes ' + provFile + ' describes, so the record is used without asking git about a commit this checkout may not carry');
  }
}
if (provFile) console.log('provenance: ' + provFile);
/* No provenance file means no memory: the candidate set is "every value still identical to its English
   key", so a run without this file pays again for every cell it filled last time, including the ones whose
   answer legitimately is the English. It is not refused, because a first run has nothing to remember, but
   it says so loudly and the spend is booked. */
if (!opt('provenance')) console.log('record: no --provenance was named, so this run reads and writes ' + provFile + ' - a fill that keeps no record of what it refused pays for the same cells again');
const sourcesFile = opt('sources-file');
const sourcesByLocale = sourcesFile ? JSON.parse(fs.readFileSync(sourcesFile, 'utf8')) : null;
if (sourcesFile) console.log('sources-file: ' + sourcesFile);

if (!onlyKey) console.log('no --key: every cell still identical to its English key is a target');
// A one-character key is a unit or a format token, not a word: m2m100 reads "m" as an abbreviation and
// answers "M oor" for Afrikaans and "M M" for Czech. Those cells are left English and counted as English
// rather than filled with a plausible wrong word. A short key that comes back as a stretched phrase is
// refused for the same reason. Keys the route has already refused once are skipped by --skip-file so a
// second pass does not re-ask the same hundred questions.
// A single key can be filled across every pack without dragging the rest of a half-translated pack
// through the route: --key asks for exactly that one source string.
const skipFile = opt('skip-file');
if (skipFile && !fs.existsSync(skipFile)) {
  console.error(`FAIL: --skip-file ${skipFile} does not exist; nothing was run`);
  process.exit(2);
}
/* THE RECORD ALREADY REMEMBERS REFUSALS, so this line has to say which memory is in force. It said "every
   key the route refuses is asked again this run" while a --provenance file was loaded and alreadyPaid() was
   filtering exactly those keys out - measured 2026-12-23, when the reader of the cortex fill's log was sent to
   wire a second mechanism for a rule the first one already keeps. The skip-file stays as an addition for a
   lane with no record yet; it is not the record's replacement. */
if (skipFile) console.log('skip-file: ' + skipFile + ' (added to the record\'s own refusal memory)');
else if (provFile) console.log('no --skip-file: refusals come from the record at ' + provFile + ', so a code that clears on its own is asked again and one that does not waits for the day to turn');
else console.log('no --skip-file and no --provenance file: every key the route refuses is asked again this run');
const skip = new Set(skipFile ? JSON.parse(fs.readFileSync(skipFile, 'utf8')) : []);
const refuses = (k, out) => k.length < 2 || !/[A-Za-z]/.test(k) || (k.length <= 3 && out.length > Math.max(6, k.length * 3));
/* A count string is not one cell to fill. Filled on its own it produces a value that is right for the number
   in it and wrong for every other number the language distinguishes, and neither a key count nor a
   back-translation sees it: "2 ядер" round-trips to "2 cores" perfectly. So the refusal is asked per cell
   before any request is built, and a refused cell keeps its English and is counted with the reason and the
   shape the source needs. The rule lives in i18n_plural_forms.mjs, which owns it; this is the door.
   A whole form set is refused the same way rather than filled in one request: the request would carry the
   English shapes of the forms, and the categories a language has are not in the source to carry. */
function splitFillable(keys, allSources, code) {
  const fillable = [], refused = [];
  for (const k of keys) {
    const r = fillRefusal(k, allSources, code, keys);
    if (r) refused.push({ key: k, ...r }); else fillable.push(k);
  }
  return { fillable, refused };
}
/* How many strings go in one request. The worker takes up to 200 per call and answers them at its own
   concurrency, so batch size is purely how many Worker requests a fill costs: at 10 a full pack run was
   thousands of requests, about a quarter of the account's daily quota on 2026-12-10. 40 is the default
   because it is a 4x cut that keeps a single request well inside a client timeout; --batch=N raises it
   for a fast route. */
const BATCH = Math.min(200, Math.max(1, Number((process.argv.find((a) => a.startsWith('--batch=')) || '').split('=')[1]) || 40));
/* The size a batch is ASKED at, which is not always BATCH: the door's own subrequest budget refuses the tail of a
   batch that is too large, and the run halves this when it happens. */
let size = BATCH;
/* THE INSTRUCT ROUTE'S INVOCATION IS SMALLER THAN THE BATCH, SO IT STARTS SMALLER. Measured 2026-12-23 on ORBIT's
   af: at batch 40 the door answered 6 cells and refused 34 with "Too many subrequests by single Worker invocation",
   so 34 cells were paid for and lost in one request. The m2m route answers a 40-cell batch without complaint; the
   instruct route carries a per-invocation subrequest budget and starts at 8 here. A run only ever lowers this, never
   raises it, so a refusal in an earlier locale is not undone by a later one. */
const INSTRUCT_START = Math.min(BATCH, 8);
let askedTotal = 0;   /* batches actually sent: an empty backlog and a silent route are different answers */
/* ONE ATTEMPT, THEN NOTHING FOR FIFTEEN MINUTES. The door's cooldown runs from the last attempt: measured
 * 2026-12-21 by another lane with three probes fifteen minutes apart (12:23Z, 12:50Z and 13:16Z came back with
 * until-times of 12:38, 13:05 and 13:31), so a retry does not wait the window out - it restarts it, for every
 * other lane sharing the account. A refusal therefore stops the run, names the locales that were not asked, and
 * exits non-zero, because the night was refused rather than empty. */
/* ---- the account's ration, asked before every batch ----
   tools/release/ration.mjs is the one owner of the account's day: it reads the account's own record, holds each
   product's portion, and remembers a refusal. i18n-daily-fill.mjs has asked it since it was written. THIS fill
   never did, and this is the fill that runs every night: measured 2026-12-30, the route fill spent and was
   refused with 429 account_quota at 00:41Z while the gate that exists for exactly that was never consulted.
   The ask is per batch, not once per run, because the defect this file names two hundred lines below is that the
   money is spent inside the iteration that was refused: a grant taken at the start says nothing about batch nine.
   A refusal here is REFUSED-BEFORE-SPEND and exit 3 - nothing was sent, so the run is neither a verdict on the
   strings nor a red against the tree. AI_RATION_LEDGER moves the ledger so a test cannot write into the tree's. */
const RATION = fileURLToPath(new URL('./ration.mjs', import.meta.url));
const rationArgs = (...a) => [RATION, '--product', 'aethon-desktop/' + name, ...a, ...(process.env.AI_RATION_LEDGER ? ['--ledger', process.env.AI_RATION_LEDGER] : [])];
function askRation(cells) {
  try {
    return JSON.parse(execFileSync(process.execPath, rationArgs('--cells', String(cells), '--route', route), { encoding: 'utf8' }));
  } catch (e) {
    const body = String(e.stdout || '');
    try { return JSON.parse(body); } catch (err) {
      return { verdict: 'refuse', grant_cells: 0, why: 'the ration owner could not be read, and an unread day is not a grant: ' + String(e.stderr || e.message).slice(0, 200) };
    }
  }
}
function recordRationRefusal(why) {
  try { execFileSync(process.execPath, rationArgs('--refused', String(why).slice(0, 300)), { encoding: 'utf8' }); } catch (e) { /* the ledger is not the fill's to break */ }
}
let poolRefusal = null; const notAsked = [];
/* LOCALES THE RATE LIMITER TOOK OUT OF THIS RUN, named so the next dispatch does not read their unchanged packs
   as "nothing to do here". A 429 is not a pool window: it clears on its own schedule, and one language hitting it
   must not end a queue of ninety-seven. Measured 2026-12-26, run 51897152505: two refusals ninety seconds apart in
   ku ended a 3,377-cell fill over 97 locales, and twelve locales were never asked. */
const rateSkipped = [];
/* every refusal, in the order it happened, so the run says which came first */
const refusalLog = [];
const unmarkedTotal = [];
/* Routes that did not answer at all this run: a timeout or a failed request, each already booked as a
   refused call. Any entry here ends the run 3 - the fill did not run, and the run says which route it
   could not reach instead of dying on a stack trace. */
const unreachable = [];
/* THE QUEUE, NAMED BEFORE IT SPENDS. A run whose queue is reconstructed from its bill cannot be argued with, and a
   number that means three things at once cannot be fixed. Measured 2026-12-23: ORBIT reported "filled 0, kept
   English 14" in seventeen locales, and the 14 were a plural form-set refused as a set, the zeros were keys the
   queue never contained, and the queue itself was the drift list rather than the debt. So the queue is computed in
   one place, printed for every locale before the first call, and the same computation is what the loop fills. */
function queueFor(code) {
  const p = bundleFile || `${dir}/${code}.${kind}`;
  const pack = bundleFile ? bundleLocale(code) : load(p);
  if (!pack) return { p, pack: null, keys: [], held: [], paid: 0, source: 'no pack' };
  const staleKeys = staleByLocale && Array.isArray(staleByLocale[code]) ? staleByLocale[code] : [];
  /* When the gate dumped the slots, its list is the definition of a target, not "the value equals the key".
     The gate counts a slot when the value reads as English, and a cell can read as English without being
     byte-identical to the key: EON zh-TW had 47 counted slots and the equality test found none of them, so
     a fill that looked like it ran moved nothing. Filling one set and counting another is how a number
     stops meaning anything. */
  const allow = (sourcesByLocale || staleKeys.length)
    ? new Set([...(sourcesByLocale ? sourcesByLocale[code] || [] : []), ...staleKeys])
    : null;
  /* The English pack is the list of strings the product actually asks for, so a slot the gate counted and
     this pack lacks can be written, and a stale slot the English pack does not carry cannot. */
  const enPack = load(`${dir}/en.${kind}`) || {};
  /* WHAT THE CODE ASKS FOR, ASKED OF THE CODE. A single-token key whose source is the key itself is refused by
     sourceDefect as an identifier, which is right for "s3_reset_q" and wrong for "build" - the word the About
     panel prints. The answer is the product's own evidence (a shipped asks-list, or the callee its pack keys are
     passed to), and when there is none the rule keeps refusing and this run says so loudly. */
  const asked = askedFor(resolve(dir, '..'), dir, Object.keys(enPack));
  ASKED = asked;
  /* ONE ROW PER RUN, AND IT IS LOUD WHEN IT HAS SOMETHING TO SAY. A product whose evidence cannot be read keeps
     today's refusal, and this is where that becomes visible instead of looking like a decision. */
  announce(name, asked, countRefusedSingleToken(dir, asked));
  /* EON keeps no en pack: English lives in the code, and the gate's slot list is derived from it. So when
     there is no en pack to check against, the slot list itself is the authority on which keys exist. */
  const enHas = Object.keys(enPack).length ? (k) => k in enPack : () => true;
  /* A PAID CELL IS NOT A RIGHT CELL. The record says a previous run bought this key; it does not say the answer was
     to the question asked. Measured 2026-12-23: the 87 ORBIT cells that kept check-tree red were recorded as
     'machine' by the run that wrote them, so every later run skipped them as already paid and no fill could ever
     repair them. A record that cannot forget is worse than no record. */
  const defective = (k) => (typeof pack[k] === 'string' ? cellVerdict(k, enPack, pack[k], asked.keys).defect : null);
  const paid = (k) => Boolean(prov && prov[code] && alreadyPaid(prov[code][k])) && !defective(k);
  const eligible = allow
    ? [...allow].filter((k) => !skip.has(k) && (!onlyKey || k === onlyKey) && (typeof pack[k] === 'string' || enHas(k)))
    : Object.entries(pack).filter(([k, v]) => typeof v === 'string' && v === k && !skip.has(k) && (!onlyKey || k === onlyKey)).map(([k]) => k);
  /* A cell the record already paid for is counted and left out, so the queue line says how much of it a previous
     run bought rather than pretending the queue was always this size. */
  const already = eligible.filter(paid);
  const keys = eligible.filter((k) => !paid(k));
  /* The cells the record called paid and this run asks again anyway, counted so the queue line cannot be read as a
     run that ignored its own memory. */
  const reAsked = eligible.filter((k) => defective(k) && prov && prov[code] && alreadyPaid(prov[code][k])).length;
  /* Every string this product asks for, so a count string can see its siblings. The English pack is that
     list; when a product keeps no English pack (EON), the keys in hand are all there is, which still catches
     a form set whose members are both in this run. */
  const allSources = Object.keys(enPack).length ? Object.keys(enPack) : keys;
  const split = splitFillable(keys, allSources, code);
  return { p, pack, keys: split.fillable, held: split.refused, paid: already.length, reAsked, source: allow ? 'the slot list' : 'value equals the key' };
}
/* BEFORE THE FIRST CALL: what this run is about to ask for, per locale and in total. A locale with nothing to do is
   named with its zero rather than left out, because a locale missing from a log and a locale with an empty queue
   are different facts and the log used to say neither. The budget can still stop the run before it reaches every
   locale; the total is what the run would ask for if it reached them all. */
/* A LOCALE WITH NO ROUTE, OR NO PACK, IS A STATE THE RECORD CARRIES - not a console line and then a silence.
   With --route auto every locale has a route, so the route half is empty there; with a named route the narrowing
   above drops the locales that route cannot carry, and those cells are debt the next dispatch and the product's
   own gate both need to see. A locale named in --locales that the tree does not carry is the other half: that is
   not an empty queue, it is a locale this tree cannot answer for. */
{
  const unrouted = requested.filter((c) => !targets.includes(c));
  const noPack = targets.filter((c) => !queueFor(c).pack);
  if (unrouted.length || noPack.length) {
    log.no_route = {};
    for (const c of unrouted) {
      const q = queueFor(c);
      log.no_route[c] = { state: 'no-route', route: routeMode, cells: q.keys.length + q.held.length,
        reason: 'm2m100 has no vocabulary for ' + doorCode(c) + ' and this run named the ' + (routeMode === 'translate' ? 'm2m' : routeMode) + ' route, so its cells were not asked; --route auto or --route instruct carries this locale' };
    }
    for (const c of noPack) {
      log.no_route[c] = { state: 'no-pack', route: routeFor(c), cells: null,
        reason: 'the scope names this locale but ' + (bundleFile || dir) + ' carries no pack for it, so nothing here can be filled' };
    }
    const held = Object.values(log.no_route).reduce((a, r) => a + (r.cells || 0), 0);
    console.log('no route: ' + Object.keys(log.no_route).length + ' locale(s) cannot be filled by this run, holding ' + held + ' cell(s): '
      + Object.entries(log.no_route).map(([c, r]) => c + '(' + (r.cells === null ? 'no pack' : r.cells) + ')').join(' ')
      + ' - each is in the fill log with its count and the reason, so it is reported rather than silent');
  }
}
const plan = new Map();
{
  let ask = 0, paidTotal = 0, heldTotal = 0, withWork = 0, seen = 0;
  for (const code of targets) {
    if (only.length && !only.includes(code)) continue;
    const q = queueFor(code);
    plan.set(code, q);
    if (!q.pack) continue;
    seen += 1;
    const n = q.keys.length + q.held.length + q.paid;
    if (!n) continue;
    withWork += 1; ask += q.keys.length; paidTotal += q.paid; heldTotal += q.held.length;
    console.log(`queue ${q.keys.length} cell(s) for ${code}, of which ${q.paid} already filled and ${q.held.length} held as form-sets (source: ${q.source})` + (q.reAsked ? `, and ${q.reAsked} paid cell(s) asked again because the value cannot be an answer to its English source` : ''));
  }
  console.log(withWork
    ? `queue: ${ask} cell(s) to ask across ${withWork} of ${seen} locale(s), ${paidTotal} already paid and skipped, ${heldTotal} held as form-sets`
    : `queue: 0 cell(s) across ${seen} locale(s) - nothing to ask, so this run spends nothing`);
}
for (const code of targets) {
  if (poolRefusal) { notAsked.push(code); continue; }
  route = routeFor(code);
  /* The starting size follows the route, and only downward: a batch a previous locale proved too large stays small. */
  if (route === 'instruct') size = Math.min(size, INSTRUCT_START);
  if (only.length && !only.includes(code)) continue;
  const q = plan.get(code) || queueFor(code);
  const { p, pack } = q;
  if (!pack) continue;
  const keys = q.keys.slice();
  /* THE SOURCE TEXT IS THE ENGLISH VALUE, NEVER THE KEY. Measured 2026-12-23: ORBIT's keys are identifiers
     (s3_reset_q), and the batch sent the key itself as the string to translate, so 87 cells came back as the key
     answered in the target language ("s3_reset_q weergawe") while every shape check passed. The English pack is
     the source; a cell with no English value is not translatable and keeps its English with that reason (the
     fourth check below refuses it by name). */
  const enSrc = (bundleFile ? bundleLocale('en') : load(`${dir}/en.${kind}`)) || {};
  const srcText = (k) => sourceFor(k, enSrc).src;
  if (!keys.length && !q.held.length) continue;
  /* The cells written into the pack as they are accepted; the loop below pushes to it and the write-back reads it. */
  const add = [];
  /* THIS LOCALE, NOT THE RUN. The retry budget and the abandon flag are per locale: a limiter that takes out one
     language must not also spend the next language's second attempt. */
  let abandon = false;
  rateRetried = false;
  let text = fs.readFileSync(p, 'utf8');
  let filled = 0; const slp = []; const kept = [];
  for (const r of q.held) kept.push({ key: r.key, why: 'plural: ' + r.why, note: r.note });
  if (q.held.length) console.log(`${code}: ${q.held.length} count cell(s) kept English - ${q.held.map((r) => r.key + ' (' + r.why + ')').join(', ')}`);
  for (let i = 0; i < keys.length; i += size) {
    if (Date.now() > deadline) { console.log(`STOPPED at budget in ${code} after ${filled} fills`); break; }
    /* THE BATCH LOOP STOPS TOO. Setting poolRefusal and breaking the attempt loop left the next batch to be asked,
       refused and booked again: measured 2026-12-23 with a stub answering 4006, 75 cells over two batches printed
       "STOPPED after one attempt" twice and made two calls, and a 1,097-cell locale would have made twenty-eight
       after the day's allocation was already spent. The refusal is a fact about the run, not about the batch. */
    if (poolRefusal || abandon) break;
    const batchKeys = keys.slice(i, i + size);
    /* A CELL WITH NO ENGLISH SOURCE IS NOT ASKED FOR AT ALL. An identifier key has nothing to translate, and
       sending it both invites the model to answer the key - the 87-cell defect - and pays for the cell. It is
       recorded here, before the request, so the log and the record both say it was never asked, and the batch is
       built from the cells that have a real source. */
    const askable = [];
    for (const k of batchKeys) {
      const s = sourceFor(k, enSrc);
      if (s.from === 'none') {
        kept.push({ key: k, why: 'no english source: the pack carries no value for this key, so there is nothing to translate and the key is not a sentence' });
        if (prov) { prov[code] = prov[code] || {}; prov[code][k] = { source: 'refused', code: 'no-english-source', at: RECORD_DAY }; }
        continue;
      }
      askable.push({ key: k, src: s.src });
    }
    if (!askable.length) continue;
    const batch = askable.map((a) => a.src);
    /* ASKED BEFORE THE MONEY, EVERY BATCH. A refusal stops the run here, before a single string is sent. */
    const ration = askRation(batch.length);
    if (ration.verdict !== 'grant' || !(Number(ration.grant_cells) > 0)) {
      console.error('REFUSED-BEFORE-SPEND ration: ' + (ration.why || 'the ration owner granted no cells for this batch') + ' (nothing was sent; nothing was spent)');
      process.exit(3);
    }
    if (Number(ration.grant_cells) < batch.length) {
      console.log(`${code}: the ration granted ${ration.grant_cells} of ${batch.length} cell(s) for this batch; the rest waits for the next grant`);
      batch.length = Number(ration.grant_cells);
      askable.length = Number(ration.grant_cells);
    }
    const endpoint = route === 'translate' ? '/translate' : '/translate-instruct';
    /* LUCID names its packs with a region (he-IL, gu-IN, mr-IN) and the route has no such target, so it
       answered nothing and the run printed filled 0 three times. The route target is the bare code; the
       pack keeps its own name. zh-TW is deliberately not stripped: zh is Simplified, and a Simplified
       string in a Traditional pack is a wrong value, not a near miss. */
    /* The code the door is asked for. On m2m it is the mapped spelling (fil is sent as tl); on instruct it is ours,
       because that route carries the code we use and mapping it would change what the model is told for no reason. */
    const target = route === 'translate' ? doorCode(code) : bare(code);
    const payload = route === 'translate'
      ? { strings: batch, source: 'en', target }
      : { strings: batch, source: 'en', target, model: 'llama', max_tokens: 320, concurrency: 4 };
    askedTotal += 1;
    /* A TIMEOUT IS AN ANSWER ABOUT THE ROUTE, NOT A CRASH. Until 2026-12-23 this fetch had no catch, so a
       request that hit the 60s abort threw a DOMException out of the loop and killed the whole process:
       runs 51211793946 (cortex) and 51211802795 (ident) planned 18 locales, asked once, timed out, and
       died with a stack trace - booking no row, so the workflow then failed with "this run booked no row
       at all". Nothing was spent and nothing was reported, which is the worst pair. Now the batch is booked
       as the refused call it was, the route is named, and the run ends 3 saying what it could not reach. */
    /* ONE EXPLICIT SECOND ATTEMPT, AND ONLY FOR rate_limited - the same rule as the driver's, for the same
       reason: a refused call is not a spent cell, and a limiter that clears on its own schedule is cleared by
       asking again later, not by waiting for a pool window. It prints that it is a second attempt, what the
       first refusal was, how long it waited and then the outcome, so a log with two attempts explains itself. */
    let r = null, j = null, gaveUp = false;
    for (let attempt = 0; attempt < MAX_ATTEMPTS && !gaveUp; attempt++) {
    try {
      r = await fetch(ENDPOINT + endpoint, {
        method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(60000)
      });
    } catch (e) {
      const timedOut = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
      const why = timedOut
        ? `the route did not answer within 60s (${endpoint} for target "${target}")`
        : `the request failed: ${(e && e.message) || e}`;
      console.error(`${code}: ${why}; this batch was not translated and nothing is claimed about it`);
      try {
        if (!STUB) spend({
          product: name.toLowerCase(),
          route: 'i18n-fill-' + (route === 'translate' ? 'm2m' : 'instruct'),
          model: route === 'translate' ? '@cf/meta/m2m100-1.2b' : '@cf/meta/llama-3.1-8b-instruct',
          inTokens: Math.round(batch.join(' ').length / 4), outTokens: 0, estimated: true, strings: batch.length,
          ok: false, refused: true, status: 'refused', code: timedOut ? 'timeout' : 'fetch-error', note: why
        });
      } catch (e2) { /* accounting never breaks the fill */ }
      unreachable.push(why);
      gaveUp = true;
      break;
    }
    j = await r.json().catch(() => ({}));
    /* Book the spend at the call site: the account's allowance is shared by every product, and a fill
       that does not book its own rows is why nobody could say which lane spent the day. Tokens are
       estimated from the characters when the route does not return a count, and the row says so. */
    try {
      const inTok = Math.round(batch.join(' ').length / 4);
      const outTok = Math.round(((j.results || []).map((x) => String(x.out || '')).join(' ').length) / 4);
      if (!STUB) spend({
        product: name.toLowerCase(),
        route: 'i18n-fill-' + (route === 'translate' ? 'm2m' : 'instruct'),
        model: route === 'translate' ? '@cf/meta/m2m100-1.2b' : '@cf/meta/llama-3.1-8b-instruct',
        inTokens: inTok, outTokens: outTok, estimated: true, strings: batch.length,
        ok: !!(j.results || []).length,
        refused: !(j.results || []).length,
        /* What happened, and the upstream code when there was one. A refusal that lands in the ledger as
           ok:false with a note is a row nothing can count by kind; "cloudflare 4006" is the shape a spent
           allocation arrives in, and the day line has to be able to say how many of them there were. */
        status: (j.results || []).length ? 'answered' : 'refused',
        code: j.error || ((j.results || [])[0] && (j.results || [])[0].rejected) || ('http ' + r.status),
        note: j.error || (j.results || [])[0] && (j.results || [])[0].rejected || ''
      });
    } catch (e) { /* accounting never breaks the fill */ }
    /* THE DOOR SAID NO, SO THE RUN STOPS HERE. The refused call is booked above as the refused call it was;
       what it must not do is lead to the next batch. */
    const pool = poolRefusalFrom(r.status, j);
    if (pool) refusalLog.push({ at: new Date().toISOString(), code: classifyRefusal(pool).code, raw: String(pool).slice(0, 120), locale: code });
    if (pool && classifyRefusal(pool).code === 'rate_limited') {
      /* A BUSY DOOR IS NOT AN UNATTEMPTED CELL. This used to be one retry and then a skip: measured 2027-01-02 in
         run 53289242710, twelve locales were skipped at the limiter and 732 of 889 queued cells belonged to them -
         the run spent its budget being refused and then recorded the result as a partial, in a sentence that reads
         like an honest report of a busy door. So: back off inside the run's own budget, ask the same batch again,
         and record the locale as owed only when another wait would not fit before the deadline. The wait doubles
         from --rate-limited-gap so a long limiter costs fewer and fewer requests, and MAX_ATTEMPTS only stops a
         loop that could not otherwise end. */
      const base = Number(opt('rate-limited-gap') || 90);
      const wait = Math.min(600, base * Math.pow(2, Math.max(0, attempt - 1)));
      const left = Math.round((deadline - Date.now()) / 1000);
      if (attempt + 1 < MAX_ATTEMPTS && left > wait + 5) {
        rateRetried = true;
        console.error(`${code}: rate limited (${pool}) on attempt ${attempt + 1} - backing off ${wait}s and asking the same batch again, ${left}s of budget left`);
        await new Promise((res) => setTimeout(res, wait * 1000));
        continue;
      }
      console.error(`${code}: still rate limited after ${attempt + 1} attempt(s) and ${left}s of budget left - the batch is recorded as owed and the run carries on with the rest`);
    }
    if (pool && classifyRefusal(pool).code === 'rate_limited') {
      /* THE SECOND ATTEMPT WAS REFUSED TOO, SO THIS LOCALE IS SKIPPED AND THE RUN CARRIES ON. A run that fills
         eighty-five languages and names twelve it could not is worth more than a run that fills one and stops, and
         the twelve are recorded as owed rather than lost: the cells are written into the record as refused with
         this code, which is what makes the next run ask them again. The exit stays 0 so the packs this run did fill
         are committed - a non-zero exit here would throw away eighty-five languages' work to report a limiter. */
      rateSkipped.push({ code, why: pool });
      abandon = true;
      if (prov) {
        prov[code] = prov[code] || {};
        for (const k of batchKeys) if (!prov[code][k]) prov[code][k] = { source: 'refused', code: 'rate_limited', at: RECORD_DAY, note: 'not asked: the door was rate limiting on every attempt the budget allowed' };
        try { prov._packs_digest = packsDigest(dir); fs.writeFileSync(provFile, JSON.stringify(prov, null, 1)); } catch (e) { /* written again at the end of the locale */ }
      }
      console.error(`${code}: skipped at the limiter (${pool}); its cells stay owed and are recorded as refused`);
      break;
    }
    if (pool) {
      poolRefusal = pool;
      /* THE DOOR'S REFUSAL IS RECORDED WHERE EVERY OTHER FILL CAN SEE IT. A refusal that only this process
         remembers is how two fills discovered each other through a 4006 at four in the morning; the ration owner
         holds a cool-off for the whole account, and it can only hold one it was told about. */
      if (!STUB) recordRationRefusal(pool);
      /* The batch was never asked, so every cell in it is recorded as refused with this code: the next run
         re-asks the ones whose code clears on its own and leaves the rest until the day turns. */
      if (prov) {
        prov[code] = prov[code] || {};
        const codeOf = classifyRefusal(pool).code;
        for (const k of batchKeys) if (!prov[code][k]) prov[code][k] = { source: 'refused', code: codeOf, at: RECORD_DAY, note: 'not asked: the door refused the batch' };
        try { prov._packs_digest = packsDigest(dir); fs.writeFileSync(provFile, JSON.stringify(prov, null, 1)); } catch (e) { /* the record is written again at the end of the locale */ }
      }
      console.error(`STOPPED after one attempt in ${code}: the door refused (${pool}).`);
      console.error('  Nothing further is asked this run: ' + refusalSentence(pool));
      break;
    }
    /* AN ANSWERED BATCH IS NOT ASKED AGAIN. The loop that exists for the rate_limited second attempt had no break
       on the ordinary path, so every batch went to the door twice: measured 2026-12-23 against a counting stub, a
       75-cell run over two batches made four calls (40, 40, 35, 35) and filled 75, because the second answer was
       written over the first and nothing showed the double. Every fill since that loop was written has paid twice
       for every cell, which is where most of the "spend that produced nothing" came from - the cells were filled,
       by the first call, and the second call bought the same answer again. */
    break;
    }  /* end of the one-second-attempt loop */
    /* A REFUSAL ENDS THE BATCH, NOT JUST THE ATTEMPT. The pool break above leaves the attempt loop and everything
       below it then ran anyway: the second reader for short labels was asked after the door had already said the
       day's allocation was spent, so a refused batch paid for one more request that bought nothing. Measured
       2026-12-25 against a stub that refuses every call: the same batch, byte-identical, sent twice at the same
       second, and only then the STOPPED line. The batch loop's own `if (poolRefusal) break` at the top is one
       iteration too late - the money is spent inside the iteration that was refused. */
    if (poolRefusal || abandon) break;
    /* A BATCH THE ROUTE NEVER ANSWERED HAS NO BODY TO READ. The timeout fix above promised that an unreachable
       route ends the run with "COULD-NOT-RUN: the route did not answer this run" - and the next line dereferenced
       the null body, so the run still died on a stack trace and the promised line never printed. Measured
       2026-12-23 against a port with nothing on it. `unreachable` already holds the reason and the run's own check
       turns that into exit 3; there is nothing else to do with this batch. */
    if (!j) continue;
    /* The door echoes the string it was sent, which is now the English value. Each answer is keyed back to the
       pack's key by position, and the source text travels with it so every check below compares the value with
       the English it was asked to translate. Nothing downstream can see the key as a source again. */
    (j.results || []).forEach((x, idx) => {
      const a = askable[idx];
      if (a) { x.src = a.src; x.in = a.key; }
    });
    /* An empty answer is not a clean run. The worker returns no results at all for a target code it has no
       vocabulary for (zh-TW against m2m100 is one), and that used to print "filled 0" and read as "nothing
       to do here". It is a route gap and it says so. */
    if (!(j.results || []).length) { console.error(`${code}: route returned no results for target "${target}"${j.error ? ' - ' + j.error : ''}; nothing was written for this batch`); }
    /* The proof: one extra request per batch, the answers translated back to English. A batch whose
       back-translation count does not match is not a proof, so every cell in it keeps its English. */
    let backs = []; const backByIn = new Map();
    if (PROVE) {
      /* A short label cannot be proven by any back-translation: the prover skips it, and asking anyway
         pays for a request whose answer is thrown away. Those cells are written but not proven, which is
         already the record's verdict for them, so they are left out of the proof request entirely. */
      const asked = (j.results || []).filter((x) => {
        if (!x.out || String(x.out).trim() === '') return false;
        const pre = proofVerdict(x.src != null ? x.src : x.in, 'x', { out: x.out }, null);
        return !(pre.state === 'skipped' && pre.why === 'short-label');
      });
      if (asked.length) {
        const br = await fetch(ENDPOINT + '/translate', {
          method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)' },
          body: JSON.stringify({ strings: asked.map((x) => String(x.out)), source: target, target: 'en' }),
          signal: AbortSignal.timeout(60000)
        });
        const bj = await br.json().catch(() => ({}));
        try {
          if (!STUB) spend({
        product: name.toLowerCase(),
        route: 'i18n-proof-' + (route === 'translate' ? 'm2m' : 'instruct'),
        model: route === 'translate' ? '@cf/meta/m2m100-1.2b' : '@cf/meta/llama-3.1-8b-instruct',
        inTokens: Math.round(asked.map((x) => String(x.out)).join(' ').length / 4),
        outTokens: Math.round(((bj.results || []).map((x) => String(x.out || '')).join(' ').length) / 4),
        estimated: true, strings: asked.length,
        ok: (bj.results || []).length === asked.length,
        status: (bj.results || []).length ? 'answered' : 'refused',
        code: bj.error || ((bj.results || [])[0] && (bj.results || [])[0].rejected) || ''
      });
        } catch (e) { /* same */ }
        backs = (bj.results || []).length === asked.length ? bj.results : [];
        if (backs.length) asked.forEach((x, i) => backByIn.set(x.in, backs[i]));
        if (!backs.length) console.error(`${code}: the back-translation did not come back for ${asked.length} cell(s); they keep their English this batch`);
      }
    }
    /* One request for every short label this batch will produce, before the per-cell loop decides anything. */
    let secondByIn = new Map();
    if (SECOND_READER) {
      const shortOnes = batch.filter((s) => { const n = senseWords(String(s)).length; return n > 0 && n <= 2; });
      if (shortOnes.length) secondByIn = await secondRenderings(shortOnes, code);
    }
    for (const x of j.results || []) {
      /* Every refusal is kept English and recorded, model_error included. Dropping model_error silently made
         a locale report "filled 3, kept 0" out of thirteen targets, which reads as if ten strings had never
         been asked for. They were asked for and the route failed them. */
      if (!x.out) {
        /* THE CODE IS A BUCKET; THE MESSAGE IS THE CAUSE. model_error alone can mean the day's allocation is spent
           (4006), an input the model cannot use (8006 "invalid data for language"), or a model fault, and the
           deploy's own check prints one.get('message') for exactly that reason. This branch kept the code and threw
           the message away, so a run could report "669 x route: model_error" and nobody could say which. */
        const said = x.message ? String(x.message).replace(/\s+/g, ' ').slice(0, 120) : '';
        const why = 'route: ' + (x.rejected || 'no output') + (said ? ' - ' + said : '');
        kept.push({ key: x.in, why }); log.refused = log.refused || {}; (log.refused[code] = log.refused[code] || []).push([x.in, x.rejected || 'no output', said]);
        /* A refusal is recorded with its code, so the next run knows whether to ask again. */
        if (prov) { prov[code] = prov[code] || {}; prov[code][x.in] = { source: 'refused', code: x.rejected || 'no output', at: RECORD_DAY }; }
        continue;
      }
      // The worker's guard cannot see an instruction appended to a Latin-script value - "Color" ->
      // "Color \nshould be \nColores" passed it twice - so the pack-side lint runs here, before the
      // write, and a value it refuses is kept English rather than written and reverted later.
      /* WHICH CHECK KEPT IT, named. "kept English 14" with no reason is indistinguishable from a refusal the
         route never explained: measured 2026-12-23, ORBIT's eighteen route-only codes each reported
         "filled 0, kept English 14" and the log carried no reason for any of them, so a reader could not tell
         a guard from a silent refusal. The reason is recorded with the cell and printed per locale. */
      /* THE SOURCE IS THE ENGLISH VALUE, NOT THE KEY. Every check below compares the value with the English it
         was asked to translate, so a check that looks at the source (the brand terms, the spacing, the
         placeholders) sees the sentence the person will read. */
      const src = x.src != null ? String(x.src) : String(x.in);
      /* THE FOURTH SHAPE CHECK: AN ANSWER TO THE WRONG QUESTION IS NOT AN ANSWER. Measured 2026-12-23: 87 ORBIT
         cells answered their key in the target language ("s3_reset_q weergawe", "items_hier_folders_en_bestande")
         and every shape check passed, because a check on the shape of an answer cannot tell whether the answer
         is to the question asked. A cell whose pack carries no English value has nothing to translate - the key
         is an identifier, not a sentence - and a value that repeats its own key is answering the key. Both are
         refused and kept English with the reason, so the next run sees the cell was never translatable. */
      const defect = sourceDefect(x.in, src, x.out, askedSet());
      if (defect) {
        const why = defect === 'no-english-source'
          ? 'no english source: the pack carries no value for this key, so there is nothing to translate and the key is not a sentence'
          : 'key-echo: the value repeats the key itself, so it answers the key and not the source';
        kept.push({ key: x.in, why });
        if (prov) { prov[code] = prov[code] || {}; prov[code][x.in] = { source: 'refused', code: defect, at: RECORD_DAY }; }
        continue;
      }
      const keptBy = fragmentCheck(src, x.out) ? 'fragment' : brandCheck(src, x.out) ? 'brand' : refuses(src, x.out) ? 'guard v6' : null;
      if (keptBy) { kept.push({ key: x.in, why: keptBy }); continue; }
      /* A VALUE MUST KEEP THE SHAPE OF ITS SOURCE. NUR's German work list carries 41 fragments - ' days', ' min',
         ' of surah ' - which the app concatenates beside a number or a name, and a translation that drops the
         space renders as "5Tage". Nothing refused that before: the fragment lint looks for leaked instructions,
         the prover for placeholders and brand names, and neither looked at whitespace or terminal punctuation.
         The reason says WHY, because the person who finds a cell still in English needs to know it was the shape
         and not the words. */
      /* THE DOOR'S TRIMMING IS NOT A TRANSLATION DEFECT. If the only thing wrong is the whitespace the source
         carries, restore it from the source and say so on the cell. */
      let restoredWhitespace = false;
      if (shapeCheck(src, x.out)) {
        const fixed = restoreShape(src, x.out);
        if (fixed && !shapeCheck(src, fixed)) { x.out = fixed; restoredWhitespace = true; }
      }
      const badShape = shapeCheck(src, x.out);
      if (badShape) {
        const why = badShape === 'trailing-space-lost'
          ? 'shape: the source ends with a space and the value does not, so the app concatenates the next word onto it'
          : badShape === 'leading-space-lost'
            ? 'shape: the source begins with a space and the value does not, so the app concatenates it without one'
            : 'shape: ' + badShape + ' (the value must keep the source spacing, terminal mark and placeholders byte-identical)';
        kept.push({ key: x.in, why });
        continue;
      }
      const back = PROVE ? (backByIn.get(x.in) || null) : null;
      const adm = PROVE ? admit(src, x.out, back && back.out, x.rejected) : { state: 'unproven', out: x.out };
      /* A SHORT LABEL NEEDS A SECOND READER. The first rendering is the door's; the second comes from the other
         route; agreement is the only thing that lets a three-word cell be called translated. A disagreement keeps
         the English and records both readings, so a person decides and not a coin. */
      /* A SECOND READING FROM THE SAME ROUTE IS NOT A SECOND OPINION. Measured 2026-12-23: a run with --route
         instruct asked the instruct route for its own second reading, the two agreed because they were the same
         model, and the cell was recorded as agreed. That is a repetition wearing the name of a check. So a
         short label in an instruct run is written UNPROVEN, with that reason, and no call is spent pretending
         otherwise. */
      let sameRouteOnly = false;
      if (adm.state === 'short-label' && SECOND_READER && route !== 'translate') {
        sameRouteOnly = true;
        adm.state = 'unproven';
        log.same_route_unproven = (log.same_route_unproven || 0) + 1;
      } else if (adm.state === 'short-label' && SECOND_READER) {
        const other = secondByIn.has(String(src)) ? secondByIn.get(String(src)) : await secondRendering(src, code);
        const first = String(adm.out).trim();
        const second = other == null ? null : String(other).trim();
        log.second_reader = log.second_reader || {};
        (log.second_reader[code] = log.second_reader[code] || []).push([x.in, first, second]);
        if (!second || !agreeInMeaning(first, second)) {
          kept.push({ key: x.in, why: 'two readers disagree: m2m "' + first + '" / instruct "' + (second || 'nothing') + '"' });
          if (prov) { prov[code] = prov[code] || {}; prov[code][x.in] = { source: 'refused', code: 'readers-disagree', at: RECORD_DAY, first, second }; }
          continue;
        }
        /* The first rendering is written; the second is the evidence. Both are recorded so the agreement can be
           read later, and the cell says it was agreed rather than proven. */
        adm.state = 'proven-by-agreement';
        /* BOTH READINGS GO IN THE RECORD. A cell that agreed is only as good as the pair that agreed, and a
           measurement of how often the two routes disagree cannot be made later from a record that kept only the
           winner. */
        log.agreements = log.agreements || {};
        (log.agreements[code] = log.agreements[code] || []).push([x.in, first, second]);
      }
      if (adm.state === 'drift' || adm.state === 'refused') {
        kept.push({ key: x.in, why: 'drift: the back-translation lost the sense' });
        log.drift = log.drift || {}; (log.drift[code] = log.drift[code] || []).push([x.in, x.out, adm.back || adm.state]);
        continue;
      }
      /* A BUNDLE IS WRITTEN ONCE, AT THE END, FROM THIS LIST. The replacement path below mutates `text` and
         counts the cell immediately, and a bundle has no per-locale text to mutate: measured in the rehearsal on
         2026-12-30, a replaced cell printed "filled 1" and the file was byte-identical, because the only flush is
         the one the bundle branch skips. So in bundle mode every cell - replaced or appended - is collected here
         and the merge is the only thing that writes and the only thing that counts. */
      if (bundleFile) { add.push([x.in, x.out]); continue; }
      const re = new RegExp('("' + esc(JSON.stringify(x.in).slice(1, -1)) + '"\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
      /* A key the pack does not carry is not a kept-English cell, it is a cell the reader gets in English
         because the pack has no entry. The gate counts it, so the fill has to be able to write it. It is
         collected here and appended once the locale is done, then the whole pack is reloaded and compared
         against the copy read at the start: a pack that comes back different is reverted, not trusted. */
      if (!re.test(text)) { add.push([x.in, x.out]); continue; }
      text = text.replace(re, (_, a) => a + JSON.stringify(x.out));
      filled++;
      if (prov) {
        prov[code] = prov[code] || {};
        if (restoredWhitespace) { prov[code][x.in] = { source: 'machine', proven: 'shape restored from the source (spacing and/or terminal mark the door dropped): the app concatenates and the label carries its own punctuation', route: route === 'translate' ? 'm2m' : 'instruct', model: route === 'translate' ? 'm2m100' : 'llama', at: new Date().toISOString().slice(0, 10), whitespace_restored: true }; }
        else prov[code][x.in] = adm.state === 'proven'
          ? { source: 'machine', proven: adm.state === 'proven-by-agreement' ? 'two routes agreed in meaning' : 'back-translation kept the sense', second: adm.state === 'proven-by-agreement' ? (log.agreements[code] || []).slice(-1)[0][2] : undefined, back: adm.back, route: route === 'translate' ? 'm2m' : 'instruct', model: route === 'translate' ? 'm2m100' : 'llama', at: new Date().toISOString().slice(0, 10) }
          : { source: 'machine', proven: sameRouteOnly ? 'not proven: the only reading came from the same route that wrote it' : adm.state === 'short-label' ? 'short label: no back-translation can prove it' : adm.state === 'unproven' ? 'not proven: no back-translation came back, so this cell is written unproven and a later pass can prove or replace it' : 'not proven', route: route === 'translate' ? 'm2m' : 'instruct', model: route === 'translate' ? 'm2m100' : 'llama', at: new Date().toISOString().slice(0, 10) };
      }
    }
    /* THE DOOR'S SUBREQUEST BUDGET IS A HARD CLOUDFLARE BOUND, AND THE FILL HAS TO LIVE INSIDE IT. Measured
       2026-12-23: ORBIT's eo kept 49 of 65 cells with "model_error - Too many subrequests by single Worker
       invocation" (eu 52 of 60, haw 50 of 62, ku 29 of 35). Those counts are not multiples of the batch size, so
       the refusal is per cell inside a batch: the door spends at least one subrequest per cell and its invocation
       runs out partway through, so the tail of every batch is refused. The fill cannot batch the door's calls for
       it, but it can stop asking for more than the door can answer in one invocation: on that refusal the batch
       halves and the new size is kept for the rest of the run, and the refused cells stay English with the cause
       named. A wasted halving costs one batch; asking 40 cells at a door that answers 10 costs the cap. */
    /* THE DOOR NOW NAMES THIS BUDGET, so the test reads the name first and the older word second: a door that
       has not been redeployed still says model_error with the sentence inside it, and both must halve the batch
       rather than one of them quietly stopping. */
    const tooMany = (j.results || []).filter((x) => x && (x.rejected === 'subrequest_budget' || (x.rejected === 'model_error' && /too many subrequests/i.test(String(x.message || '')))));
    if (tooMany.length && size > 1) {
      /* HOW MANY IT ANSWERED IS THE EVIDENCE, NOT HALF THE ASK. Halving 40 to 20 when the door answered 6 costs the
         next batch 14 more lost cells; the answered count is the number the invocation actually carried, so the next
         size is that, capped at half so a single refusal late in a batch cannot shrink the run to nothing. */
      const answered = Math.max(0, (j.results || []).length - tooMany.length);
      const next = nextBatchSize(size, answered);
      console.error(`${code}: ${tooMany.length} of ${(j.results || []).length} cell(s) refused for the door's subrequest budget at batch ${size}; halving to ${next} for the rest of this run`);
      log.subrequest_batches = (log.subrequest_batches || []).concat([{ code, size, refused: tooMany.length, of: (j.results || []).length }]);
      size = next;
    } else if (tooMany.length) {
      /* ONE CELL IS THE SMALLEST ASK THERE IS. If the door refuses that too, its invocation cannot carry a
         translation at all tonight, and asking the remaining cells one at a time is the same refusal a thousand
         times over. The run stops and says so instead. */
      poolRefusal = 'subrequest budget: the door refused even a one-cell invocation (' + String((tooMany[0] && tooMany[0].message) || '').slice(0, 120) + ')';
      console.error(`${code}: the door refused a single-cell batch for its subrequest budget, so nothing further is asked this run`);
      break;
    }
    for (const s of j.short_label_path || []) slp.push(s);
  }
  if (add.length && bundleFile) {
    /* ONE FILE, EVERY LANGUAGE. The merge replaces only the named cells, and it puts the original bytes back
       if the result does not read back the same. When that happens the RUN STOPS: a restore means the writer
       has just proved it cannot verify its own write, so nothing after it can be trusted to describe the file,
       and a run that carried on would report "filled N" about a file whose last write was undone. The cells
       already written stay in the tree and the sentence says how many. */
    /* A WRITE THAT THROWS IS A STOP TOO, WITH ITS OWN SENTENCE. Measured 2026-12-30: a read-only bundle made
       writeBundleCell throw EACCES and the fill died on a stack trace, which is the one shape this lane never
       accepts - an inability must be a sentence naming what it could not do, and the exit code must say the
       run did not finish. */
    let r;
    try { r = writeBundleCell(bundleFile, code, Object.fromEntries(add)); }
    catch (e) {
      console.error(`${code}: the bundle could not be written - ${e && e.code ? e.code + ' ' : ''}${e && e.message ? e.message : e}`);
      console.error(`STOPPED after the bundle refused the write at ${code}: ${Object.keys(log.filled).length} locale(s) were written before the stop and are in the tree; nothing further was asked`);
      try { fs.writeFileSync(`/tmp/filllog-${name.replace(/\W/g, '')}.json`, JSON.stringify(log, null, 1)); } catch { /* the packs are the record that matters */ }
      process.exit(3);
    }
    if (!r.ok) {
      console.error(`${code}: ${add.length} cell(s) refused - ${r.reason}`);
      console.error(`STOPPED after the bundle restored the original bytes at ${code}: ${Object.keys(log.filled).length} locale(s) were written before the stop and are in the tree; nothing further was asked`);
      try { fs.writeFileSync(`/tmp/filllog-${name.replace(/\W/g, '')}.json`, JSON.stringify(log, null, 1)); } catch { /* the packs are the record that matters */ }
      process.exit(3);
    }
    /* the count is what the merge says it wrote, not what this loop believes it asked for */
    filled += r.wrote;
    text = fs.readFileSync(bundleFile, 'utf8');
    if (prov) for (const [k] of add) { prov[code] = prov[code] || {}; prov[code][k] = { source: 'machine', route: route === 'translate' ? 'm2m' : 'instruct', model: route === 'translate' ? 'm2m100' : 'llama', at: new Date().toISOString().slice(0, 10), added: true }; }
    console.log(`${code}: ${r.wrote} cell(s) merged into the bundle, every other language left as it was`);
  } else if (add.length) {
    /* WHAT THE PACK SHOULD READ BACK AS IS `text`, NOT THE COPY READ AT THE START. A locale can both replace an
       existing value and gain a missing key in the same run, and the comparison below used the pack as it was
       before either: measured 2026-12-23 in a rehearsal over ORBIT's es, 71 missing keys were appended, one echoed
       cell was replaced, and the whole append was reverted because the replaced cell no longer matched the stale
       copy - "filled 1, kept English 71", a run that had done the work and thrown it away. */
    const parseText = (src) => {
      if (kind === 'json') { try { return JSON.parse(src); } catch { return null; } }
      const ctx = { window: {} }; vm.createContext(ctx);
      try { vm.runInContext(src, ctx); } catch { return null; }
      const T = ctx.window.LUCIDTR || ctx.window.EONTR;
      const k = Object.keys(T || {})[0];
      return k ? T[k] : null;
    };
    const expect = parseText(text) || pack;
    /* THE CLOSING BRACE IS THE LAST ONE, NOT THE LAST ONE IN THE FILE. `text.lastIndexOf('}')` finds the brace
       inside a value - es.json carries "sin elementos." and "{n} núcleos" - so the append landed inside a string
       and the file stopped being JSON: measured 2026-12-23 in the ORBIT rehearsal, 71 keys reverted and the pack
       left as it was. The end of the object is the last non-space character when it is a brace. */
    let cut = text.length - 1;
    while (cut >= 0 && /\s/.test(text[cut])) cut -= 1;
    if (text[cut] !== '}') cut = text.lastIndexOf('}');
    const added = add.map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(', ');
    const next = text.slice(0, cut) + (text.slice(0, cut).trimEnd().endsWith('{') ? '' : ', ') + added + text.slice(cut);
    fs.writeFileSync(p, next);
    const after = load(p);
    /* A VALUE THAT IS AN OBJECT IS NEVER === TO ITS RE-PARSE. Every pack carries a _meta object, so the check
       below reverted every append it was ever given: measured 2026-12-23 in the ORBIT rehearsal, 71 keys reverted
       with "the pack did not read back the same" while the pack had read back exactly the same. Compared as text. */
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const ok = Boolean(after) && add.every(([k, v]) => same(after[k], v)) &&
      Object.keys(expect).every((k) => same(after[k], expect[k]));
    if (!ok) { fs.writeFileSync(p, text); kept.push(...add.map(([k]) => ({ key: k, why: 'reverted: the pack did not read back the same' }))); console.error(`${code}: ${add.length} new key(s) reverted - the pack did not read back the same`); }
    else { filled += add.length; text = next;
      if (prov) for (const [k] of add) { prov[code] = prov[code] || {}; prov[code][k] = { source: 'machine', route: route === 'translate' ? 'm2m' : 'instruct', model: route === 'translate' ? 'm2m100' : 'llama', at: new Date().toISOString().slice(0, 10), added: true }; }
    }
  }
  /* A JSON PACK CANNOT CARRY A COMMENT, SO IT CARRIES THE MARKER AS METADATA. ident ships i18n/<code>.json,
     and tools/i18n-translate.mjs writes "MACHINE TRANSLATION, UNREVIEWED" into a comment header for the .js
     packs only - so every JSON pack the fill wrote said nothing about being machine-written while
     tools/i18n-provenance.json said it was. Measured 2026-12-29 in run 52466504856: the fill moved eo 43->33
     and eu 43->39 and the commit gate refused eo with "provenance says machine but the pack does not say
     MACHINE TRANSLATION, UNREVIEWED", so 20 verified cells were thrown away. _-prefixed keys are metadata
     everywhere else in this fleet, and the marker test reads the file's text, so the key is the container the
     claim fits in. The insertion is text-level, like the key appends above, so the pack's formatting survives;
     a pack that does not parse after the insertion is left exactly as it was. */
  /* STAMPED ONLY WHERE THE PACK IS MACHINE-WRITTEN, because a marker on a pack a person wrote is a false claim
     in the other direction. The run's own writes for this code, or a record that already says this code is
     machine, are the two facts that justify it; a pack the run touched and did not write stays as it is. */
  if (!bundleFile) {
    /* the marker and the write-back are per-locale-file things; a bundle was written by the merge above */
    if (markerWanted(provenanceRecord(), code)) text = stampJsonMarker(text, p);
    fs.writeFileSync(p, text);
  }
  /* the pack says where its strings came from, in the same run that wrote them */
  const wrote = (add || []).map(([k]) => k);
  const marked = markPackProvenance(dir, code, wrote);
  if (marked) console.log(`${code}: ${marked} cell(s) marked machine in the pack's own provenance`);
  const unmarked = unmarkedCells(dir, code, wrote);
  if (unmarked.length) { unmarkedTotal.push(...unmarked.map((k) => code + '|' + k)); console.error(`${code}: ${unmarked.length} written cell(s) have no provenance entry (${unmarked.slice(0, 4).join(', ')}) - the pack ships with no origin until they do`); }
  if (prov) { prov._packs_digest = packsDigest(dir); fs.writeFileSync(provFile, JSON.stringify(prov, null, 1)); }
  log.filled[code] = filled;
  log.short_label_path[code] = slp;
  log.english_kept[code] = kept;
  // Written after every locale, not at the end: a killed run that leaves packs changed and no record
  // is the mistake this file exists to prevent.
  fs.writeFileSync(`/tmp/filllog-${name.replace(/\W/g, '')}.json`, JSON.stringify(log, null, 1));
// A fill changes the bytes a content-addressed build id derives from, so the tree is restamped and the
// invariant must pass after every locale, not only at the end: a run killed halfway must not leave a
// product describing bytes it no longer has. This runs, it is not a note.
const guard = spawnSync('node', ['tools/release/i18n_write_guard.mjs', '--only', dir], { encoding: 'utf8' });
if (guard.status !== 0) {
  // The guard's reason used to be one line of stdout, and a guard that dies before printing leaves that line
  // empty: run 50334674329 printed "restamp/invariant failed" and nothing else, which is the shape of failure
  // this fleet keeps paying for. Both streams are printed, in full, when it fails.
  process.stdout.write('restamp/invariant guard output:\n' + (guard.stdout || '') + (guard.stderr || '') + '\n');
  console.error('restamp/invariant failed - do not commit this fill');
  process.exit(1);
}
process.stdout.write((guard.stdout || '').split('\n').slice(-1)[0] + '\n');
  /* The reasons, counted and shown. A kept cell with no reason was the one thing this line could not say. */
  const why = {};
  for (const k of kept) { const w = (k && k.why) || 'no reason recorded'; why[w] = (why[w] || 0) + 1; }
  /* THREE STATES, NOT TWO. A short label cannot be proved by a back-translation, so the prover skips it; a skip
     used to read as a clean cell beside a proven one. Measured 2026-12-24: a two-word source passed on a wrong
     two-word answer and nothing in the count said so. Unjudged is neither a pass nor a failure - it is a cell
     nobody has judged, counted so the number cannot look clean while it is not. */
  const { agreed, judgedWrong, unjudged } = judgeCounts(log.agreements && log.agreements[code], slp.length, kept);
  console.log(`${code}: filled ${filled} (judged-agreeing ${agreed}, unjudged ${unjudged}), kept English ${kept.length}`
    + (judgedWrong ? ' (of which judged-wrong ' + judgedWrong + ')' : '')
    + (kept.length ? ' -> ' + Object.entries(why).sort((a, b) => b[1] - a[1]).map(([w, n]) => n + ' x ' + w).join('; ') : ''));
}
fs.writeFileSync(`/tmp/filllog-${name.replace(/\W/g, '')}.json`, JSON.stringify(log, null, 1));
/* A FILL THAT WRITES NOTHING IS A FAILURE, NOT A QUIET NIGHT. On 2026-12-21 a run spent 149.7 neurons, was told
   "unsupported_language" on every call, wrote no cell, and reported success - the same shape as a check that
   cannot fail. It would burn the ration nightly and look green. This exits non-zero and says how many locales it
   could not do, so the next dispatch knows before it reads the log. */
/* A STOPPED RUN IS NOT A QUIET NIGHT. The refusal belongs to the door, not to the strings, and the exit says
   so: nothing was retried, and the locales that were never asked are named, so the next dispatch does not read
   their unchanged packs as "nothing to do here". */
if (poolRefusal) {
  console.error('FAIL: the fill stopped after one refusal (' + poolRefusal + '); ' + notAsked.length + ' locale(s) were not asked: ' + (notAsked.join(' ') || 'none'));
  /* Four codes, four clearing conditions. This line used to say "wait for the door's window (fifteen minutes)"
     whatever the code was, which is true for pool_cooling and wrong for the other three: on 2026-12-23 a
     rate_limited refusal was reported with the pool instruction while the 30-minute probe was answering ok. */
  console.error('  Nothing was retried. ' + refusalSentence(poolRefusal));
  /* TWO FATES, TWO LINES. A locale that was never asked carries no record and returns on the next dispatch; a
     cell inside a batch that WAS asked is recorded refused with this code and waits for it to clear. The single
     sentence "the strings were never refused, only the door was busy" was true of the door and false of the
     record, which is the shape we spent 31 Dec removing from every other line in this file. */
  let askedRefused = 0;
  try {
    for (const c of Object.keys(prov || {})) {
      if (c.startsWith('_') || !prov[c] || typeof prov[c] !== 'object') continue;
      for (const k of Object.keys(prov[c])) {
        const v = prov[c][k];
        if (v && v.source === 'refused' && String(v.code) === String(poolRefusal) && String(v.at) === RECORD_DAY) askedRefused += 1;
      }
    }
  } catch (e) { askedRefused = 0; }
  console.error('  Asked and refused: ' + askedRefused + ' cell(s) recorded with code ' + poolRefusal + ', which clears when ' + clearsFor(poolRefusal) + '.');
  console.error('  Never asked: ' + notAsked.length + ' locale(s) (' + (notAsked.join(' ') || 'none') + '), which carry no record and return on the next dispatch.');
  if (refusalLog.length > 1) console.error('  Refusals in the order they happened: ' + refusalOrder(refusalLog));
  process.exit(1);
}
/* A ROUTE THAT NEVER ANSWERED IS COULD-NOT-RUN, AND IT SAYS SO BEFORE THE "WROTE NOTHING" CHECK BELOW.
   A timeout is not an empty backlog and it is not a route that cannot do the language: nothing was measured,
   so nothing is claimed. The attempts are already booked as refused calls with their reason, so the ledger
   has the row the run could not write. */
if (unreachable.length) {
  console.error('COULD-NOT-RUN: the route did not answer this run, so nothing is claimed about ' + targets.length + ' locale(s): ' + unreachable.join('; '));
  console.error('  Every attempt is booked in the ledger as a refused call with its reason. Dispatch again when the door is reachable; nothing here says the strings cannot be translated.');
  process.exit(3);
}
/* A FILL THAT WROTE CELLS IT DID NOT MARK IS A FAILED FILL: the cells exist, the count went down, and the tree
   cannot ship. It fails here rather than in the ship gate, where the person who finds it cannot fix it. */
if (unmarkedTotal.length) {
  console.error('FAIL: ' + unmarkedTotal.length + ' written cell(s) carry no provenance entry, so the packs ship with no origin: ' + unmarkedTotal.slice(0, 8).join(', '));
  console.error('  Mark them in tools/provenance/<locale>.provenance.json in this same change; a cell with no origin is a cell nobody can trace.');
  process.exit(1);
}
const wroteTotal = Object.values(log.filled).reduce((a, b) => a + (b || 0), 0);
const emptyLocales = Object.entries(log.filled).filter(([, n]) => !n).map(([c]) => c);
if (askedTotal === 0) {
  /* Nothing to ask is not a failure and not a success: the locales were already filled, so this run cost nothing
     and says so. Counting it as a failure would make a no-op look like a route defect. */
  console.log('nothing to fill: 0 cell(s) across ' + targets.length + ' locale(s) still match their English key, so no call was made and nothing was spent.');
} else if (wroteTotal === 0) {
  console.error('FAIL: this fill asked ' + askedTotal + ' batch(es) and wrote 0 cell(s) across ' + targets.length +
    ' locale(s), so it did not translate anything.');
  console.error('  ' + emptyLocales.length + ' locale(s) reported filled 0: ' + emptyLocales.join(' '));
  console.error('  Read the route\'s answer above for each locale. A route that cannot do a language is a route choice, ' +
    'not an empty backlog, and this run is not a success.');
  process.exit(1);
}
if (emptyLocales.length) console.log(emptyLocales.length + ' of ' + targets.length + ' locale(s) wrote nothing: ' + emptyLocales.join(' '));
/* A SKIPPED LOCALE IS NOT A QUIET NIGHT AND IT IS NOT A FAILED RUN. The work this run did is committed - the exit
   stays 0 - and the gap is named where a person and the next dispatch both see it: an annotation on the run, the
   count in the log, and the list in the fill log the workflow keeps. Twelve locales left unasked with no line
   saying so is how the queue went quiet the first time. */
if (rateSkipped.length) {
  const owedList = rateSkipped.map((x) => x.code).join(' ');
  log.rate_skipped = rateSkipped.map((x) => ({ code: x.code, why: String(x.why).slice(0, 160) }));
  try { fs.writeFileSync(`/tmp/filllog-${name.replace(/\W/g, '')}.json`, JSON.stringify(log, null, 1)); } catch (e) { /* the per-locale write already has the packs */ }
  console.error('::warning::PARTIAL: ' + rateSkipped.length + ' locale(s) hit the rate limiter on both attempts and were skipped, so the rest of the queue ran: ' + owedList);
  /* WHAT "STILL OWED" MEANS, SAID ACCURATELY. These locales WERE asked, twice, and the door refused both times;
     their cells are recorded refused with the code the door gave, so they wait for that code to clear rather
     than for someone to re-ask them by hand. The sentence used to say the opposite. */
  const owedCodes = [...new Set(rateSkipped.map((x) => x.code))].join(', ');
  console.error('PARTIAL: filled ' + wroteTotal + ' cell(s) across ' + Object.keys(log.filled).length + ' locale(s) reached, ' + askedTotal + ' batch(es) asked; still owed: ' + owedList + '.');
  console.error('  Asked and refused: ' + rateSkipped.length + ' locale(s) on code ' + owedCodes + ', which clears when ' + clearsFor(owedCodes.split(',')[0] || '') + '; their cells are recorded and re-ask themselves when it does.');
  console.error('  Locales never reached by this run carry no record and return on the next dispatch.');
}

// A fill changes the bytes a content-addressed build id derives from, so the tree must be restamped
// and the invariant must pass before anything is committed. This runs, it is not a note.
const guard = spawnSync('node', ['tools/release/i18n_write_guard.mjs', '--only', dir], { encoding: 'utf8' });
if (guard.status !== 0) {
  process.stdout.write('restamp/invariant guard output:\n' + (guard.stdout || '') + (guard.stderr || '') + '\n');
  console.error('restamp/invariant failed - do not commit this fill');
  process.exit(1);
}
process.stdout.write(guard.stdout || '');
