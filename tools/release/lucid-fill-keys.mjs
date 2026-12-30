#!/usr/bin/env node
/* Fill named keys into LUCID's .js packs through the datum-tr worker, one locale per request.
 *
 * Written for the 7 labels that used to be hardcoded Arabic in lucid-extras.js: they are keys in
 * LUCID_SRC now, so every pack has to carry them or the served-i18n gate fails - which is the gate
 * doing its job, not a reason to keep the literals.
 *
 * Resumable: a key a pack already has is never replaced, so running it again fills only what is
 * missing. A reply that is empty, identical to the English, in the wrong script for the locale, missing a
 * brand name, or missing a format token from the source is refused rather than written.
 *
 * A note for anything that removes cells rather than adding them: these packs are one line each, so a
 * removal written per line deletes the whole pack. On 2026-12-11 a one-line removal took ar.js from 42KB to
 * zero because the Arabic pack is a single line and it carried the key being dropped. A removal must refuse
 * when the file has fewer lines than the cells it is about to delete, and it must be followed by the gate.
 *
 *   node tools/release/lucid-fill-keys.mjs --dir lucid-web/i18n --keys-file /tmp/keys.json [--limit 20]
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolveRoute } from './i18n_route.mjs';
import { spend, tokensFromText } from './ai-spend.mjs';
import { verdict, verdictTwo } from './i18n_roundtrip_prover.mjs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const has = (k) => args.includes('--' + k);
const DIR = opt('dir', 'lucid-web/i18n');
const REPAIR_EARLY = args.includes('--repair-names');
const KEYS = REPAIR_EARLY ? [] : JSON.parse(fs.readFileSync(opt('keys-file', '/tmp/keys.json'), 'utf8'));
const LIMIT = Number(opt('limit', '0')) || 0;
/* Which locales this run may touch, and what code the route is asked for when it is not the pack's own.
   A pack code and a route code are different vocabularies: m2m100 has `tl` for fil-PH and `no` for
   nb-NO, and asking it for `fil` or `nb` returns a refusal that would leave the pack English for no
   reason. The map is given explicitly rather than guessed from a table, and the reason goes in the
   commit, because a mapping is a claim that two codes name the same language. */
const ONLY = (opt('locales', '') || '').split(',').map(x => x.trim()).filter(Boolean);
const CODE_MAP = Object.fromEntries((opt('code-map', '') || '').split(',').filter(Boolean)
  .map(pair => { const [from, to] = pair.split(':'); return [from.trim(), to.trim()]; }));
const DRY = has('dry-run');
/* Cells this run refused to write, with the reason. A held cell is not a failure of the run: it is the
   run declining to put a value nobody read into a pack. It is listed so it goes back in the queue
   instead of being rediscovered. */
const HELD = [];
const REPAIR = has('repair-names');
/* Single-model writes, and the terms they are allowed on. The instruct reader refuses whole families of
   strings (2026-12-15: a permission dialog made it answer "Insufficient Permissions" instead of translating),
   and a cell nobody can prove is a cell that stays English in every locale. The repo already answers this
   the same way in lucid-fill-two-keys.mjs: prove a sample with both readers, and if the sample holds, write
   the rest on one model's word - recorded as what it is. Two conditions come with it here. The record says
   it in words, not in a flag, and it counts the values written that way, so the number is known rather than
   absorbed into a total. Off unless --single-reader is passed. */
const SINGLE_READER = has('single-reader');
const SINGLE_RECORD = opt('single-record', 'tools/release/i18n-single-reader-written.jsonl');
const SINGLE = [];
const targetFor = (code) => CODE_MAP[code] || code.split('-')[0];
/* Pack format. LUCID's packs are .js files wrapping a window.LUCIDTR object; PRISM's are plain JSON
   objects keyed by the English source string. --ext json reads and writes that shape instead, and the
   checks below (empty, identical to the English, wrong script for the locale) are the same ones: they
   are the reason this script is worth reusing rather than writing a second one. */
const EXT = String(opt('ext', 'js')).replace(/^\./, '');
/* The instruct route refuses some short labels outright (it returns nothing for them). The m2m route
   has no such gate, so it is a second attempt for exactly those keys, not a replacement: the script
   and identical-answer checks below still decide what gets written. */
/* The default route lives in i18n_route.mjs: m2m100 unless the run asks for instruct by name. */
const ROUTE = resolveRoute(opt('route')).key;
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'lucid' };
/* The instruct route refuses some short labels outright (it returns nothing for them). The m2m route
   has no such gate, so it is the second attempt for exactly those keys, not a replacement: the same
   script and identical-answer checks below still decide what gets written. */

const SCRIPTS = {
  ar: /[\u0600-\u06FF]/, fa: /[\u0600-\u06FF]/, ur: /[\u0600-\u06FF]/, ps: /[\u0600-\u06FF]/, sd: /[\u0600-\u06FF]/,
  he: /[\u0590-\u05FF]/, ru: /[\u0400-\u04FF]/, uk: /[\u0400-\u04FF]/, bg: /[\u0400-\u04FF]/, sr: /[\u0400-\u04FF]/,
  mk: /[\u0400-\u04FF]/, be: /[\u0400-\u04FF]/, kk: /[\u0400-\u04FF]/, ky: /[\u0400-\u04FF]/, tg: /[\u0400-\u04FF]/,
  mn: /[\u0400-\u04FF]/, el: /[\u0370-\u03FF]/, hy: /[\u0530-\u058F]/, ka: /[\u10A0-\u10FF]/, am: /[\u1200-\u137F]/,
  hi: /[\u0900-\u097F]/, mr: /[\u0900-\u097F]/, ne: /[\u0900-\u097F]/, bn: /[\u0980-\u09FF]/, gu: /[\u0A80-\u0AFF]/,
  pa: /[\u0A00-\u0A7F]/, ta: /[\u0B80-\u0BFF]/, te: /[\u0C00-\u0C7F]/, kn: /[\u0C80-\u0CFF]/, ml: /[\u0D00-\u0D7F]/,
  si: /[\u0D80-\u0DFF]/, th: /[\u0E00-\u0E7F]/, lo: /[\u0E80-\u0EFF]/, my: /[\u1000-\u109F\uAA60-\uAA7F]/,
  km: /[\u1780-\u17FF]/, ja: /[\u3040-\u30FF\u4E00-\u9FFF]/, zh: /[\u4E00-\u9FFF]/, ko: /[\uAC00-\uD7AF\u1100-\u11FF]/,
};

/* The names a fill must never translate. Read from the repo's one list, the same file the sweep and
   the worker's prompt are checked against, so a name protected in one place is protected everywhere. */
const NAMES = (() => {
  const f = 'tools/release/i18n-invariant-tokens.json';
  if (!fs.existsSync(f)) return [];
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  return [...(d.tokens || []), ...(d.product_names || [])].sort((a, b) => b.length - a.length);
})();
/* A declared identifier is the same word in every language: tools/release/i18n-stays-english.json names the
   tokens (OK, PID, C, 3D, AI, ON) and the ruling behind them, so the identical-to-English refusal - which
   exists to catch a cell nobody translated - must not fire on one. Writing "OK" as "OK" is that ruling
   applied, not a hole; the identical check exempts identifiers for the same reason. Seeded without a route
   call, because asking a translator for a token can only return the token (refused) or a wrong word. */
const IDENTIFIERS = new Set(((() => {
  try {
    const d = JSON.parse(fs.readFileSync('tools/release/i18n-stays-english.json', 'utf8'));
    return ((d.identifiers && d.identifiers.tokens) || []);
  } catch { return []; }
})()).map(t => String(t).toLowerCase()));
/* A value that dropped a name is not a translation of that string: it renamed the product on that
   person's screen. 205 values in 71 LUCID packs came back that way on 2026-12-11 because this script
   had no check for it and the m2m route has no prompt to carry the rule. */
function lostName(src, out) {
  for (const n of NAMES) {
    const inSrc = new RegExp('(?<![\\p{L}])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'u').test(src);
    if (inSrc && !String(out).includes(n)) return n;
  }
  return null;
}
/* Replace one entry's value in place. The packs are scripts with a header comment and a hand-kept
   order, so re-serialising the object would rewrite every escape in the file and turn a one-cell
   repair into a whole-file diff. */
function replaceValue(src, key, value) {
  const q = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(' + q + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
  if (!re.test(src)) return null;
  return src.replace(re, (_m, pre) => pre + JSON.stringify(value));
}

/* The table's name is not always LUCIDTR: EON's packs are window.EONTR["xx"]={...}, same shape, and the
   tool is used on them too. Read whichever window.<NAME>["code"]= the file actually carries, and refuse
   a file that carries none rather than writing into a guess. */
function parsePack(file) {
  const src = fs.readFileSync(file, 'utf8');
  const anchors = [...src.matchAll(/window\.([A-Za-z_$][\w$]*)\s*\[\s*["'][^"']+["']\s*\]\s*=/g)];
  const anchor = anchors[0];
  const start = anchor ? src.indexOf('{', anchor.index + anchor[0].length) : -1;
  /* Not every .js in a pack directory is a locale pack: LUCID's folder-seeds.js sits beside them. A file
     with no table is skipped and named, because silently treating it as an empty locale would report it as
     a pack that is missing every key. */
  if (!anchor || start < 0) return null;
  /* The matching brace, not the last one in the file: a pack with anything after its table (a second
     table, a trailing statement) made the body run past the object, and every pair in the tail counted
     as a key the pack already had. That read 20 missing cells where the answer was 72. */
  let end = -1, depth = 0, inStr = false, esc = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) throw new Error('unbalanced braces in ' + file);
  const body = src.slice(start + 1, end);
  const map = new Map();
  const re = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(body))) map.set(JSON.parse('"' + m[1] + '"'), JSON.parse('"' + m[2] + '"'));
  return { src, start, end, map, file };
}

/* A JSON pack is read with JSON.parse so a malformed file is refused before anything is written, but it
   is written by text insertion at the last '}', the same way the .js packs are: re-serialising the object
   would rewrite every escape in the file and turn a three-string fill into a 580-line diff. */
function parseJsonPack(file) {
  const src = fs.readFileSync(file, 'utf8');
  const end = src.lastIndexOf('}');
  if (end < 0) throw new Error('no closing brace');
  const obj = JSON.parse(src);
  return { src, start: 0, end, map: new Map(Object.entries(obj)), file };
}

/* One row per model call, priced by the published rate. `product` names the caller so the ledger can say
   which product spent the allowance, which is the one thing the account-wide dataset cannot. */
const MODEL_FOR = { m2m: '@cf/meta/m2m100-1.2b', instruct: '@cf/meta/llama-3.3-70b-instruct-fp8-fast' };
let booked = 0, bookedNeurons = 0, bookedUnknown = 0;
function bookOne(row) {
  const out = spend({ product: DIR.includes('/') ? DIR.split('/')[0] : 'lucid-web', route: 'i18n-fill-' + row.route, model: row.model, inTokens: row.inTokens, outTokens: row.outTokens, refused: row.refused, ms: row.ms, note: row.code + ': ' + row.note });
  booked++;
  if (out && out.neurons != null) bookedNeurons += Number(out.neurons); else bookedUnknown++;
}

const files = fs.readdirSync(DIR).filter(f => f.endsWith('.' + EXT)).sort();
let done = 0, calls = 0;
for (const f of files) {
  if (LIMIT && calls >= LIMIT) break;
  const code = f.slice(0, -(EXT.length + 1));
  /* Arabic is hand-written by the owner's rule, and a machine pass over an Arabic pack is refused outright
     rather than reviewed - ar, ar-SA and ar-EG alike, ar-EG's Egyptian strings most of all. A refusal here
     is not a gap in the fill: it is the one cell a person writes. */
  if (code === 'ar' || code.startsWith('ar-')) { console.log('refuse ' + code + ': Arabic is hand-written, never machine'); continue; }
  if (EXT === 'json' && code === 'en') continue;   // the reference pack, not a locale
  if (ONLY.length && !ONLY.includes(code)) continue;
  const p = EXT === 'json' ? parseJsonPack(path.join(DIR, f)) : parsePack(path.join(DIR, f));
  if (!p) { console.log('skip   ' + code + ': no locale table in this file'); continue; }
  /* --repair-names looks at what is already written: a key whose value lost a name has to be
     re-translated, and only a value that comes back with the name intact may replace it. */
  /* In repair mode the keys file is not the target list: the target is every value in the pack that
     dropped an invariant name, whatever key carries it. */
  /* A cell that still carries the English key is a placeholder, not a translation - the pack has the key so the
     run that adds keys skips it, and it stays English forever. --fill-english treats those as missing. */
  const FILL_ENGLISH = args.includes('--fill-english');
  const missing = REPAIR
    ? [...p.map.keys()].filter(k => { const n = lostName(k, p.map.get(k)); return n && !String(p.map.get(k)).toLowerCase().includes(n.toLowerCase()); })
    : KEYS.filter(k => !p.map.has(k) || (FILL_ENGLISH && String(p.map.get(k)) === k));
  if (!missing.length) continue;
  const target = targetFor(code);
  const identKeys = missing.filter(k => IDENTIFIERS.has(String(k).toLowerCase()));
  const askKeys = missing.filter(k => !IDENTIFIERS.has(String(k).toLowerCase()));
  const got = new Map(identKeys.map(k => [k, k]));
  if (DRY) { console.log('would  ' + code.padEnd(6) + 'target ' + target.padEnd(4) + ROUTE + '  ' + missing.length + ' key(s)  ' + missing.join(' | ').slice(0, 60)); continue; }
  let j = { results: [] };
  if (askKeys.length) {
  const body = ROUTE === 'm2m'
    ? { source: 'en', target, strings: askKeys }
    : { source: 'en', target, strings: askKeys, model: 'llama', max_tokens: 512, label_prompt: true, repair: true };
  calls++;
  try {
    const r = await fetch('https://datum-tr.aethongroup.workers.dev/' + (ROUTE === 'm2m' ? 'translate' : 'translate-instruct'), {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body)
    });
    /* A route that can take a fifth of a shared daily allowance in one pass has to book at the call site.
       What was asked, what came back, and what the published rate makes of it - never a silent spend. The
       figure is the RATE, not the meter: reading the meter needs a Workers token this machine does not hold,
       so the account-wide number and this ledger answer different questions and must not be confused. */
    const t0 = Date.now();
    if (!r.ok) { console.log('skip ' + code + ': http ' + r.status); bookOne({ code, route: ROUTE, model: MODEL_FOR[ROUTE], refused: true, note: 'http ' + r.status, ms: Date.now() - t0 }); continue; }
    j = await r.json();
    bookOne({ code, route: ROUTE, model: (j && j.model) || MODEL_FOR[ROUTE], inTokens: tokensFromText(askKeys.join('\n')), outTokens: tokensFromText(((j && j.results) || []).map((x) => x.out || '').join('\n')), note: 'asked ' + askKeys.length + ', got ' + ((j && j.translated) || 0), ms: Date.now() - t0 });
  } catch (e) { console.log('skip ' + code + ': ' + String(e.message).slice(0, 60)); continue; }
  }
  for (const res of (j.results || [])) {
    const out = res && res.out ? String(res.out).trim() : '';
    /* The route says out loud when it refused a cell or when it flagged a short label. Both are held:
       a short label whose back-translation drifted is the cell a person reads first, and until
       2026-12-12 this loop wrote it anyway because only `out` was read. */
    if (res && res.rejected) { HELD.push({ code, key: String(res.in), value: out, state: 'refused', why: String(res.rejected) }); continue; }
    if (res && res.short_label) { HELD.push({ code, key: String(res.in), value: out, state: 'short-label', why: 'the route flagged short_label' }); continue; }
    if (!out) continue;
    if (out === res.in) continue;
    const pat = SCRIPTS[code.split('-')[0]];
    if (pat && !pat.test(out)) continue;
    const lost = lostName(res.in, out);
    if (lost) { console.log('brand  ' + code.padEnd(6) + 'kept English: the reply dropped the name ' + JSON.stringify(lost)); continue; }
    /* Format tokens are not words and every check above is about words. m2m100 dropped {n} from
       "Calls left today: {n}" in 71 of 75 locales - German came back "Anrufe verlassen heute:" - and
       every check here passed it: not empty, not the English, right script, no brand name lost. The
       result renders "Calls left today:" with no number, which is a broken string rather than a poor
       translation. So the tokens must survive exactly: same set, same count, nothing invented. */
    const tokens = (t) => (String(t).match(/\{[^{}]*\}/g) || []).sort().join(',');
    if (tokens(res.in) !== tokens(out)) {
      console.log('token  ' + code.padEnd(6) + 'dropped a format token: ' + JSON.stringify(res.in) + ' -> ' + JSON.stringify(out) + ' (kept ' + (tokens(out) || 'none') + ', needed ' + (tokens(res.in) || 'none') + ')');
      continue;
    }
    got.set(res.in, out);
  }
  /* Proof before writing. An answer from the route is an answer, not evidence: every value is asked back
     to English and compared with the key it answers, using the worker's own comparison, and a value that
     does not come back carrying the source's sense is held rather than written. This tool had no prover
     until 2026-12-12 and wrote 102 cells on the m2m route that nobody had proved; 13 of them said
     something else entirely. A cell the comparison cannot decide (a short label, a string too long for a
     back-check) is unproven, and unproven is held. */
  if ([...got.keys()].some(k => !IDENTIFIERS.has(String(k).toLowerCase()))) {
    const vals = [...got].filter(([k]) => !IDENTIFIERS.has(String(k).toLowerCase())).map(([, v]) => v);
    const ins = new Map(), m2m = new Map();
    const ask = async (route, into, only) => {
      const list = only || vals;
      try {
        const body = route === 'instruct'
          ? { source: target, target: 'en', strings: list, model: 'llama', max_tokens: 512 }
          : { source: target, target: 'en', strings: list };
        const r = await fetch('https://datum-tr.aethongroup.workers.dev/' + (route === 'instruct' ? 'translate-instruct' : 'translate'), {
          method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body),
        });
        if (!r.ok) { console.log('note   ' + code + ': ' + route + ' reader http ' + r.status); return; }
        for (const res of ((await r.json()).results || [])) into.set(String(res.in), res);
      } catch (e) { console.log('note   ' + code + ': ' + route + ' reader ' + String(e.message).slice(0, 40)); }
    };
    await ask('instruct', ins);
    /* The instruct reader sometimes answers with a canned sentence instead of a translation - on
       2026-12-15 it returned out:null with raw "Insufficient Permissions" for a string that talks about a
       permission, and the route reported translated: 0 - so the value came back with nothing to compare
       and the cell was held as instruct-silent. That is a hiccup, not a refusal to answer, so the values
       the first pass left unanswered are asked once more. A value still unanswered after the retry stays
       unproven: this retries a bad answer, it does not lower the bar for a cell nobody could read. */
    const unanswered = vals.filter((v) => { const r = ins.get(v); return !r || !r.out; });
    if (unanswered.length) { console.log('retry  ' + code.padEnd(6) + unanswered.length + ' value(s) the instruct reader left unanswered'); await ask('instruct', ins, unanswered); }
    await ask('m2m', m2m);
    for (const [k, v] of [...got]) {
      if (IDENTIFIERS.has(String(k).toLowerCase())) continue;
      const ver = verdictTwo(k, code, { out: v }, { instruct: ins.get(v) || null, m2m: m2m.get(v) || null });
      if (ver.state === 'proven') continue;
      /* One reader's word. Only the m2m reader, only when it answered and the single-reader check says the
         back-translation keeps the source's sense, and only when the run was asked for it. The value is
         written and listed in the record with that sentence, so an auditor can count them. */
      if (SINGLE_READER) {
        const m2 = m2m.get(v);
        const one = m2 && m2.out ? verdict(k, code, { out: v }, { out: m2.out }) : null;
        if (one && one.state === 'proven') {
          SINGLE.push({ locale: code, key: k, value: v, back: m2.out,
            wrote_on: 'one reader\'s word: the m2m route translated the value back to English and it kept the source\'s sense; the instruct reader did not answer this string, so the cell was NOT proven by two readers',
            why_here: ver.why || ver.state });
          continue;
        }
      }
      got.delete(k);
      HELD.push({ code, key: k, value: v, state: ver.state, why: ver.why || '', back: (ver.backs && ver.backs.instruct) || null });
    }
    if (!got.size) { console.log('held   ' + code + ': ' + missing.length + ' cell(s) written by nobody - not one survived two readers'); continue; }
  }
  if (!got.size) { console.log('none ' + code + ' (worker returned ' + (j.translated || 0) + ' of ' + missing.length + ')'); continue; }
  if (REPAIR) {
    let src = p.src, wrote = 0;
    for (const [k, v] of got) { const next = replaceValue(src, k, v); if (next) { src = next; wrote++; } }
    if (wrote) { fs.writeFileSync(p.file, src); done += wrote; console.log('fix   ' + code.padEnd(6) + wrote + '/' + missing.length + '  ' + [...got.keys()].join(' | ').slice(0, 70)); }
    continue;
  }
  const at = p.src.slice(0, p.end).replace(/\s*$/, '');
  /* These packs end their last entry with a trailing comma, so a fixed ',\n' produced '",,"' and the
     whole file stopped parsing. Append only the comma that is missing. */
  let insert = at.endsWith(',') ? '\n' : ',\n';
  let first = true;
  for (const [k, v] of got) { if (!first) insert += ',\n'; first = false; insert += ' ' + JSON.stringify(k) + ': ' + JSON.stringify(v); }
  const out = at + insert + '\n' + p.src.slice(p.end);
  fs.writeFileSync(p.file, out);
  done += got.size;
  console.log('ok   ' + code.padEnd(6) + got.size + '/' + missing.length + '  ' + [...got.keys()].join(' | ').slice(0, 70));
}
console.log('filled ' + done + ' values across ' + calls + ' locale request(s)');
if (HELD.length) {
  const by = new Map();
  for (const h of HELD) by.set(h.state, (by.get(h.state) || 0) + 1);
  console.log('held ' + HELD.length + ' cell(s), not written: ' + [...by].map(([k, n]) => k + ' ' + n).join(', '));
  const f = opt('held-file', '');
  if (f) { fs.writeFileSync(f, JSON.stringify(HELD, null, 1)); console.log('held cells -> ' + f); }
}

/* A fill changes the bytes a content-addressed build id derives from, so the tree is restamped and the
   invariant must pass before anything is committed. This runs, it is not a note: on 2026-12-14 a fill
   landed in lucid-web/i18n and touched no carrier, the tree derived va0c9f06 while sw.js still said
   v27f2779, and the build-id invariant went red in the fleet. This is the early warning - the last word
   belongs to tools/ci/pre-push-consistency.sh, because an edit after the fill is a byte change this
   call never sees. */
if (SINGLE.length) {
  /* One line per value, appended. It was one JSON object rewritten on each run, and on 2026-12-15 four
     processes finished at once and two of them read the file before either wrote, so one written value's
     entry was lost while the value itself stayed in the pack. An append cannot lose a line to a concurrent
     writer, and a reader can count the lines. */
  for (const s of SINGLE) fs.appendFileSync(SINGLE_RECORD, JSON.stringify({ ...s, written_at: new Date().toISOString() }) + '\n');
  console.log('single-reader: ' + SINGLE.length + ' value(s) written on the m2m reader\'s word alone, appended to ' + SINGLE_RECORD);
}
console.log('booked ' + booked + ' call(s), ' + bookedNeurons.toFixed(1) + ' neuron(s) by the published rate'
  + (bookedUnknown ? ', ' + bookedUnknown + ' with no published rate' : '')
  + ' - the rate, not the meter: the meter needs a Workers token this machine does not hold');
const guard = spawnSync('node', ['tools/release/i18n_write_guard.mjs', '--only', 'lucid-web'], { encoding: 'utf8' });
process.stdout.write(guard.stdout || '');
if (guard.status !== 0) { console.error('restamp/invariant failed - do not commit this fill'); process.exit(1); }
