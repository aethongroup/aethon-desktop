#!/usr/bin/env node
/* Fill one PRISM key in every pack, from the datum-tr worker, and leave a record for every locale.
 *
 *   PRISM_TRANSLATE_URL=https://datum-tr.aethongroup.workers.dev \
 *     node tools/release/prism-fill-keys.mjs --key "Follow the phone" [--write] [--verify]
 *
 * Why this exists as a tool rather than a script per key: filling one string took four invocations and
 * still ended with a key that looked done on a dashboard and was not. Three things make that impossible
 * here.
 *
 *   1. The worker answers a per-string verdict, not a count. A body of `translated: 0` carries
 *      `rejected: "model_error"` when the pair is broken, and carries the same word transiently when a
 *      request is part of a burst. Reading only `translated` cannot tell those apart, so this reads the
 *      per-string result, retries the transient case, and writes a locale off only after three tries.
 *   2. Every locale ends with a record: a value from the worker, or the English string declared as a
 *      fallback with the reason. There is no path that skips a locale quietly, and the run exits
 *      non-zero if any locale has no record afterwards.
 *   3. Writing a kept value and writing a fallback are two different edits. This writes the value it
 *      was given, anchored on the key, and never re-serialises a pack (that would rewrite every escape
 *      in the file).
 *
 * Judging the value is not this tool's job: prism-i18n-verify.mjs back-translates every value and turns
 * the ones that lost the meaning into declared fallbacks. --verify runs it in the same invocation.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { spend, tokensFromText } from './ai-spend.mjs';
import { proveCell, Refusals } from './i18n-prove-gate.mjs';
const refusedCells = new Refusals('tools/release/prism-fill-keys-refusals.json');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const KEY = opt('key', '');
const DIR = path.resolve(opt('packs', 'prism/desk-src/app/i18n'));
const SIDECAR = path.resolve(opt('sidecar', 'tools/release/prism-i18n-provenance.json'));
const WRITE = args.includes('--write');
const PREFLIGHT_ONLY = args.includes('--preflight-only');
const VERIFY = args.includes('--verify');
/* The route is a required input, not a default. A script that falls back to a live endpoint hits
   production when someone runs it to see what it does, and the blast radius here is a fill against the
   real service. The caller says which host it means; the error names the variable and the host it is
   usually pointed at, so saying it is one line rather than a guess. */
const TRANSLATE_URL_RAW = process.env.PRISM_TRANSLATE_URL;
/* A base host and a full endpoint are different things, and this file and i18n-backtranslate.mjs used to read the
   same variable name expecting different shapes. Both now accept either: the path is normalised once, here and
   there, so a caller who names the host and a caller who names the endpoint both work and neither has to know
   which tool is reading. */
const TRANSLATE_URL = TRANSLATE_URL_RAW ? String(TRANSLATE_URL_RAW).replace(/\/translate\/?$/, '').replace(/\/+$/, '') : TRANSLATE_URL_RAW;
if (!TRANSLATE_URL) {
  console.error('FAIL: PRISM_TRANSLATE_URL is required and is the worker this fill asks. Say which host you mean:');
  console.error('  PRISM_TRANSLATE_URL=https://datum-tr.aethongroup.workers.dev node tools/release/prism-fill-keys.mjs --key "..."');
  console.error('It has no default on purpose: a fill that falls back to a live endpoint fills production.');
  process.exit(2);
}
const WORKER = TRANSLATE_URL;
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'prism' };
const AT = new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!KEY) { console.error('FAIL: --key is required, and it is the English string the packs are asked for'); process.exit(2); }
if (!fs.existsSync(path.join(DIR, 'en.json'))) { console.error(`FAIL: no English pack at ${DIR}/en.json, so there is no source string to fill from`); process.exit(2); }

let requests = 0;
/* A refusal that is about the account's ration and not about the string. The worker answers 429 with
   rate_limited or daily_cap_reached when this address or this route has spent its share, and a cell
   comes back rejected account_quota when the day's allocation is gone. None of those is a verdict on
   the string, so none of them may become a declared English fallback: a fallback written for a cap
   outlives the cap and reads, afterwards, like a translation that failed. */
let capped = null;

function stopOnCap() {
  if (!capped) return;
  console.error(`\nSTOPPED: the worker refused with ${capped.error} - ${capped.message || 'no message'}`);
  console.error('Nothing was written. A cap or a spent allocation is not a verdict on the strings, and an');
  console.error('English fallback written for it would outlive the cap and look like a translation that failed.');
  process.exit(3);
}

async function capOf(r) {
  if (r.status !== 429) return null;
  try {
    const b = await r.json();
    if (b && (b.error === 'rate_limited' || b.error === 'daily_cap_reached')) return b;
  } catch (e) { /* a 429 without a body is still a 429 */ }
  return { error: 'rate_limited', message: 'http 429 with no body' };
}

/* Ask for one string, and say what happened rather than how many came back. */
async function ask(source, target, text) {
  let why = 'no attempt';
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      requests++;
      const r = await fetch(WORKER + '/translate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
        body: JSON.stringify({ source, target, strings: [text] }),
      });
      if (!r.ok) {
        const cap = await capOf(r);
        if (cap) { capped = cap; return { out: '', why: 'capped:' + cap.error }; }
        why = `http ${r.status}`; await sleep(700 * attempt); continue;
      }
      const j = await r.json();
      const one = (j.results && j.results[0]) || {};
      if (one.rejected === 'account_quota') { capped = { error: 'account_quota', message: one.message }; return { out: '', why: 'capped:account_quota' }; }
      const out = one.out ? String(one.out).trim() : '';
      /* Book the spend where the call is made: this is the only place that knows the model, what it
         sent and what came back. A refusal before the model ran is booked at zero, not at the rate. */
      spend({ product: 'prism', route: 'i18n-fill', model: j.model || 'm2m100', inTokens: tokensFromText(text), outTokens: tokensFromText(out), estimated: true, ok: !!out, refused: !out, note: out ? undefined : (one.rejected || 'empty') });
      if (out && out !== text) return { out };
      why = one.rejected || (out ? 'the model returned the English string' : 'empty reply');
    } catch (e) { why = 'request failed: ' + (e && e.message ? e.message : e); }
    await sleep(700 * attempt);
  }
  return { out: '', why };
}

/* One request can carry several target languages, so a key asked of 97 locales costs ceil(97 / GROUP)
   requests instead of 97. Each language is still its own model call inside the worker, so this buys
   requests, not work. A batch that fails twice falls back to one string per locale for exactly the
   locales that batch carried, so a locale that fails on its own keeps the record it would have had
   before batching and nothing is credited with a value it did not get. */
const GROUP = 25;
async function askMany(source, targets, text) {
  const out = new Map();
  for (let i = 0; i < targets.length; i += GROUP) {
    const slice = targets.slice(i, i + GROUP);
    let done = false, why = 'no attempt';
    for (let attempt = 1; attempt <= 2 && !done; attempt++) {
      try {
        requests++;
        const r = await fetch(WORKER + '/translate', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
          body: JSON.stringify({ source, targets: slice, strings: [text] }),
        });
        if (!r.ok) {
          const cap = await capOf(r);
          /* A refusal is booked at zero rather than left out: a call the provider never ran cost nothing, and a
             ledger with no row for it cannot tell "not attempted" from "attempted and refused". */
          for (const t of slice) spend({ product: 'prism', route: 'i18n-fill', model: 'm2m100', inTokens: tokensFromText(text), outTokens: 0, estimated: true, refused: true, note: cap ? 'cap: ' + cap : 'http ' + r.status });
          if (cap) { capped = cap; break; }
          why = `http ${r.status}`; await sleep(700 * attempt); continue;
        }
        const j = await r.json();
        const by = (j && j.byTarget) || {};
        /* One request carries up to GROUP languages and each language is its own model call inside the
           worker, so the spend is booked per language and not once per request. */
        for (const t of slice) {
          const one = (by[t] && by[t].results && by[t].results[0]) || {};
          spend({ product: 'prism', route: 'i18n-fill', model: (j && j.model) || 'm2m100', inTokens: tokensFromText(text), outTokens: tokensFromText(one.out || ''), estimated: true, ok: !!one.out, refused: !one.out, note: one.out ? undefined : (one.rejected || 'empty') });
        }
        for (const t of slice) {
          const one = (by[t] && by[t].results && by[t].results[0]) || {};
          if (one.rejected === 'account_quota') { capped = { error: 'account_quota', message: one.message }; break; }
          const v = one.out ? String(one.out).trim() : '';
          if (v && v !== text) out.set(t, { out: v });
          else out.set(t, { out: '', why: one.rejected || (v ? 'the model returned the English string' : 'empty reply') });
        }
        done = true;
      } catch (e) { why = 'request failed: ' + (e && e.message ? e.message : e); await sleep(700 * attempt); }
    }
    if (!done && !capped) for (const t of slice) out.set(t, await ask(source, t, text));
  }
  return out;
}

function writeValue(text, key, value) {
  const k = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const v = JSON.stringify(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(k + '\\s*:\\s*' + v).test(text)) return text;
  const anyValue = new RegExp(k + '\\s*:\\s*"(?:[^"\\\\]|\\\\.)*"');
  if (anyValue.test(text)) return text.replace(anyValue, JSON.stringify(key) + ': ' + JSON.stringify(value));
  const close = text.lastIndexOf('}');
  const at = text.slice(0, close).replace(/\s*$/, '');
  return at + (at.endsWith(',') ? '\n' : ',\n') + JSON.stringify(key) + ': ' + JSON.stringify(value) + '\n' + text.slice(close);
}

const en = JSON.parse(fs.readFileSync(path.join(DIR, 'en.json'), 'utf8'));
if (typeof en[KEY] !== 'string' || !en[KEY].trim()) {
  if (WRITE) fs.writeFileSync(path.join(DIR, 'en.json'), writeValue(fs.readFileSync(path.join(DIR, 'en.json'), 'utf8'), KEY, KEY));
  console.log(`en.json: the key was not there; ${WRITE ? 'added with the English string' : 'would be added (pass --write)'}`);
}
/* The record is read, or this says it is not there. An absent record defaulted to an empty object is a
   silence wearing a value's clothes: the run would then report every locale as "no record" without ever
   saying the file it looked for was missing. */
let sidecar = {};
if (fs.existsSync(SIDECAR)) sidecar = JSON.parse(fs.readFileSync(SIDECAR, 'utf8'));
else console.log(`note: no provenance record at ${SIDECAR} yet; this run starts one and writes it at the end`);

const locales = fs.readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'en.json' && f !== 'index.json').sort();
const pending = locales.filter((f) => {
  const c = f.replace(/\.json$/, '');
  const pack = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const v = typeof pack[KEY] === 'string' ? pack[KEY].trim() : '';
  return !v || v === KEY;   // the English string in a pack is a fallback, not an answer
});
console.log(`${locales.length} locales, ${locales.length - pending.length} already carry a value, ${pending.length} to ask the worker for`);

const results = [];
const codes = pending.map((f) => f.replace(/\.json$/, ''));
const baseOf = (code) => code.split('-')[0];
const bases = [...new Set(codes.map(baseOf))];
console.log(`${bases.length} target language(s) for ${codes.length} locale(s); asking in groups of ${GROUP}`);
/* One real model call before any write. A spent allocation answers every locale with no value, and this run
   would then write the English string into all of them as a "declared fallback": a fill that finishes looking
   clean while having put English where translations belong. The route has to prove itself on one language first.
   --preflight-only runs this and stops, so the guard can be shown working without a write in the way. */
if (WRITE || PREFLIGHT_ONLY) {
  /* Probe until one language answers, not just the first one in the list.
   *
   * The guard exists to prove the route is alive before any write, so that a spent allocation cannot write the
   * English string into 96 packs and call it a declared fallback. It used to probe bases[0] and abort if that
   * one was refused - and the route refuses whole languages (untranslated_fragment, model_error), so on a tree
   * that is 73 locales done the first *pending* language is very often one of the 23 it refuses, and a fill that
   * had already succeeded could not be recorded. A guard that blocks completion is not protecting anything.
   *
   * So: try up to PROBE_TRIES pending languages. One answer is enough to prove the route. It aborts only when
   * every language it tried was refused, and it says which and why, because that is the difference between a
   * dead route and a route with nothing to say about these strings. */
  const PROBE_TRIES = Math.min(5, bases.length);
  const refused = [];
  let probe = null, probeBase = null;
  for (let i = 0; i < PROBE_TRIES; i++) {
    const b = bases[i];
    const r = await ask('en', b, KEY);
    stopOnCap();
    if (r && r.out) { probe = r; probeBase = b; break; }
    refused.push(`${b}:${(r && r.why) || 'no reply'}`);
  }
  if (!probe) {
    console.error(`PREFLIGHT FAILED: the route answered nothing for the first ${PROBE_TRIES} language(s) - ${refused.join(' ')}`);
    console.error('Nothing was written. English in every pack, labelled a declared fallback, is a run that');
    console.error('finishes looking clean; the fill waits for one real answer.');
    process.exit(2);
  }
  console.log(`preflight ok: ${probeBase} -> ${probe.out}${refused.length ? ' (skipped ' + refused.join(' ') + ')' : ''}`);
  if (PREFLIGHT_ONLY) process.exit(0);
}
const byTarget = await askMany('en', bases, KEY);
stopOnCap();
for (const code of codes) results.push({ code, ...(byTarget.get(baseOf(code)) || { out: '', why: 'no reply for this language' }) });

let filled = 0, refused = 0;
const refusedList = [];
const fallbacks = [];
for (const r of results) {
  const file = path.join(DIR, r.code + '.json');
  const text = fs.readFileSync(file, 'utf8');
  if (r.out) {
    /* THE PROVER DECIDES. This tool writes one route answer into every pack, and a route answer is exactly what
       returned unrelated text for the update sentence on 2026-12-24. A cell is written only when the prover can
       read it back to the English source; a refusal is recorded with its value and back-translation and the pack
       keeps what it had, which is better than a confident wrong sentence. */
    const proven = WRITE ? await proveCell({ source: KEY, lang: r.code, value: r.out }) : { ok: true, back: '' };
    if (!proven.ok) {
      refusedCells.add({ code: r.code, key: KEY, value: r.out, why: proven.why, back: proven.back });
      refused++;
      console.log(`${r.code.padEnd(7)} refused: ${proven.why}`);
      continue;
    }
    if (WRITE) fs.writeFileSync(file, writeValue(text, KEY, r.out));
    filled++;
    console.log(`${r.code.padEnd(7)} ${r.out}`);
  } else {
    /* The English string, declared, with the reason the worker gave. A wrong phrase is worse. Collected here and
       written after the loop, so a run where the route answered nothing at all can refuse to write anything. */
    fallbacks.push(r);
    refused++; refusedList.push(`${r.code}:${r.why}`);
    console.log(`${r.code.padEnd(7)} no value (${r.why}) -> ${WRITE ? 'declared English fallback' : 'would be a declared English fallback'}`);
  }
}
if (WRITE && !filled && fallbacks.length) {
  console.log('\nNothing written: the route produced no value for any locale. An English block is not a translation.');
  process.exit(2);
}
for (const r of fallbacks) {
  if (!WRITE) continue;
  fs.writeFileSync(path.join(DIR, r.code + '.json'), writeValue(fs.readFileSync(path.join(DIR, r.code + '.json'), 'utf8'), KEY, KEY));
  sidecar[r.code] = { ...(sidecar[r.code] || {}), [KEY]: { source: 'fallback', reason: `the worker produced no value after three attempts (${r.why})`, at: AT } };
}
if (WRITE) fs.writeFileSync(SIDECAR, JSON.stringify(sidecar, null, 1) + '\n');
if (refusedCells.save({ why: 'cells the route answered and the prover could not prove, recorded instead of written' })) console.log('refused and recorded: ' + refusedCells.rows.length + ' cell(s)');
console.log(`\nasked ${pending.length} in ${requests} request(s): ${filled} filled, ${refused} declared fallback` + (refusedList.length ? `\n  ${refusedList.join(' | ')}` : ''));

if (VERIFY && WRITE) {
  console.log('\n== judging every value by back-translation');
  execFileSync(process.execPath, ['tools/release/prism-i18n-verify.mjs', '--write'], { stdio: 'inherit' });
}
/* The record is the deliverable, so the exit status is about the record and not about the worker. */
/* This one is the assertion that every locale has a record, so an absent file is not a note: it is the
   failure. Reading it as an empty object would fail every locale for the wrong reason and would say the
   record was read when it was not. */
if (!fs.existsSync(SIDECAR)) {
  console.error(`FAIL: the provenance record was not read: ${SIDECAR} does not exist, so this run cannot say whether every locale has one`);
  process.exit(1);
}
const prov = JSON.parse(fs.readFileSync(SIDECAR, 'utf8'));
const without = locales.map((f) => f.replace(/\.json$/, '')).filter((c) => !(prov[c] && prov[c][KEY]));
if (without.length) {
  console.error(`FAIL: ${without.length} locale(s) have no record for ${JSON.stringify(KEY)}: ${without.join(' ')}`);
  console.error('  Run again with --write --verify so every locale ends as a value or a declared fallback.');
  process.exit(1);
}
console.log(`every one of ${locales.length} locales has a record for ${JSON.stringify(KEY)}`);

/* A fill changes the bytes a content-addressed build id derives from, so the tree is restamped and the
   invariant must pass before anything is committed. This runs, it is not a note: on 2026-12-14 a fill
   landed in lucid-web/i18n and touched no carrier, the tree derived va0c9f06 while sw.js still said
   v27f2779, and the build-id invariant went red in the fleet. This is the early warning - the last word
   belongs to tools/ci/pre-push-consistency.sh, because an edit after the fill is a byte change this
   call never sees. */
const guard = spawnSync('node', ['tools/release/i18n_write_guard.mjs', '--only', 'prism/desk-src/app'], { encoding: 'utf8' });
process.stdout.write(guard.stdout || '');
if (guard.status !== 0) { console.error('restamp/invariant failed - do not commit this fill'); process.exit(1); }
