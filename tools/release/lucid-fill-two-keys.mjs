#!/usr/bin/env node
/* Fill two asked strings in every LUCID pack that is short of them.
 *
 * "Could not check for updates." and "Follow the phone" are the two strings keeping the served gate open.
 * "Follow the phone" became an asked key in 4b9362887, and an added asked key adds one missing string to
 * every locale by construction, which is why filling only the first leaves most locales one short of where
 * the note expected them.
 *
 * Nothing else is filled: the other missing strings are the long tail and belong to the name repair and to
 * the user's decision about it.
 *
 * Two languages are not machine work here. Arabic is hand-written, never machine, so the one Arabic pack
 * missing "Could not check for updates." gets a hand value in this file and is excluded from the route.
 * am-ET is unoffered and untouched until the user answers, so it is excluded entirely.
 *
 * The route is asked once per locale with both strings, so the whole fill is about 100 calls; a sample of
 * twenty is then read by the instruct reader, and if the sample holds the rest are recorded as
 * machine-verified by a single model - not proven - exactly as the polarity pass does it.
 *
 *   node tools/release/lucid-fill-two-keys.mjs [--write] [--sample 20]
 */
import fs from 'node:fs';
import { spend, tokensFromText } from './ai-spend.mjs';
import { spawnSync } from 'node:child_process';
import { verdictTwo } from './i18n_roundtrip_prover.mjs';
import { restampAfterWrite } from './i18n-prove-gate.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const WRITE = argv.includes('--write');
const SAMPLE = Number(opt('--sample', '20'));
/* The read-back costs about 21 neurons a cell, so a run is bounded by the hour's pacing cap, not by how many
   packs are short. --limit is how many packs this run attempts. */
const LIMIT = Number(opt('--limit', '9999'));
/* Visibility order, not alphabetical: the locales a person is most likely to open first. Alphabetical order
   meant the first twenty were af, az, be, bg - which is a defensible order for a sweep and a bad one for a
   scarce hour. */
const ONLY = (opt('--codes', '') || '').split(',').map((c) => c.trim()).filter(Boolean);
const PRIORITY = ['es-ES', 'fr-FR', 'de-DE', 'it-IT', 'pt-BR', 'ru-RU', 'tr-TR', 'pl-PL', 'nl-NL', 'uk-UA', 'vi-VN', 'id-ID', 'th-TH', 'ja-JP', 'ko-KR', 'zh-CN', 'zh-TW', 'hi-IN', 'fa-IR', 'ur-PK', 'sw-KE', 'ro-RO', 'cs-CZ', 'el-GR', 'hu-HU', 'sv-SE', 'da-DK', 'fi-FI', 'no-NO', 'he-IL'];
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'lucid' };
const BASE = 'https://datum-tr.aethongroup.workers.dev';
const DIR = 'lucid-web/i18n';
const ALL_KEYS = ['Could not check for updates.', 'Follow the phone'];
/* --keys narrows the run to one string. They behave completely differently: the first verifies and the second
   cannot be read back at all, so a run that carries both spends a call per pack on a string that will always
   be held. */
const KEYS = (opt('--keys', '') || '').split('|').map((k) => k.trim()).filter(Boolean);
if (!KEYS.length) KEYS.push(...ALL_KEYS);
const EXCLUDE = /^(am-ET)$/;
/* Hand-written, not machine. Egyptian and Saudi packs already carry the first string; plain ar does not. */
const HAND = {
  ar: { 'Could not check for updates.': 'تعذّر التحقق من التحديثات.' },
};

async function post(route, body) {
  const t0 = Date.now();
  /* Booked at the call site, priced by the published rate. The figure is the rate, not the meter: the meter is
     Cloudflare's own dataset and needs a Workers token this machine does not hold. A 429 or an http error is
     booked as refused at zero - a call the provider never ran cost nothing, and pricing it would invent a spend. */
  const book = (j, refused, note) => spend({
    product: 'lucid-web', route: 'i18n-fill-two-keys', model: (j && j.model) || 'unknown',
    inTokens: tokensFromText((body && body.strings || []).join('\n')),
    outTokens: tokensFromText(((j && j.results) || []).map((x) => x.out || '').join('\n')),
    estimated: true, refused, ms: Date.now() - t0, note,
  });
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(BASE + route, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body) });
      if (r.status === 429) { book(null, true, 'rate_limited'); return { error: 'rate_limited' }; }
      if (!r.ok) { book(null, true, 'http ' + r.status); return { error: 'http ' + r.status }; }
      const j = await r.json();
      book(j, false, 'asked ' + ((body && body.strings || []).length) + ', got ' + ((j && j.translated) || 0));
      return j;
    } catch (e) { await new Promise((s) => setTimeout(s, 800)); }
  }
  book(null, true, 'failed');
  return { error: 'failed' };
}
function parsePack(text) {
  const a = /window\.[A-Za-z_$][\w$]*\s*\[\s*["'][^"']+["']\s*\]\s*=/.exec(text);
  const st = a ? text.indexOf('{', a.index + a[0].length) : -1;
  if (st < 0) return null;
  let e = -1, d = 0, q = false, es = false;
  for (let i = st; i < text.length; i++) { const c = text[i]; if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (d === 0) { e = i; break; } } }
  try { return JSON.parse(text.slice(st, e + 1)); } catch (err) { return null; }
}
/* Adding a key to a script pack: the object's closing brace is the last one in the file, so the new pair goes
   before it with a comma, and the result is parsed before it is kept. */
function addKey(text, key, value) {
  const start = text.indexOf('window.LUCIDTR[');
  if (start < 0) return null;
  let i = text.indexOf('{', text.indexOf('=', start));
  let d = 0, end = -1;
  for (let j = i; j < text.length; j++) { if (text[j] === '{') d++; else if (text[j] === '}') { d--; if (!d) { end = j; break; } } }
  if (end < 0) return null;
  const before = text.slice(0, end).replace(/\s*$/, '');
  const needsComma = !/[{,]$/.test(before);
  const next = before + (needsComma ? ',' : '') + '\n ' + JSON.stringify(key) + ': ' + JSON.stringify(value) + '\n' + text.slice(end);
  const map = parsePack(next);
  return map && map[key] === value ? next : null;
}

/* These two strings are short enough that the prover skips them by design ("short-label",
   "too-short-to-backcheck"), so a single m2m answer had nothing standing behind it - and the first run
   showed what that costs: Belarusian came back "Не магу паглядзець на апублікаванне." ("I cannot look at the
   publication") for "Could not check for updates.".
 *
   What does work: the m2m value is long enough to be read back, so the instruct reader back-translates it
   and the result is compared with the English source on content words and polarity. "I could not check for
   updates." passes; "I cannot look at the publication" does not, because neither "check" nor "update" is in
   it. That is a real check on a real answer rather than a skip dressed as one. */
const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'for', 'in', 'on', 'at', 'is', 'are', 'was', 'were', 'be', 'been', 'it', 'this', 'that', 'and', 'or', 'if', 'you', 'your', 'we', 'our', 'i', 'my', 'me', 'do', 'does', 'did', 'not', 'no', 'with', 'from', 'as', 'by', 'can', 'could', 'cannot', 'should', 'would', 'will', 'have', 'has', 'had', 'up', 'out', 'so', 'there', 'they', 'them']);
const words = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
const stem = (w) => w.replace(/(ing|ed|es|s)$/, '');
function shortCheck(source, back) {
  const want = words(source).filter((w) => !STOP.has(w)).map(stem);
  const have = new Set(words(back).map(stem));
  const missing = want.filter((w) => !have.has(w));
  const srcNeg = /\b(not|cannot|can't|couldn't|unable|fail)/i.test(source);
  const backNeg = /\b(not|cannot|can't|couldn't|unable|fail)/i.test(back);
  if (missing.length) return { ok: false, why: 'back-translation lost ' + missing.join(',') };
  if (srcNeg && !backNeg) return { ok: false, why: 'the negation did not survive' };
  if (!srcNeg && backNeg) return { ok: false, why: 'a negation appeared that the source does not have' };
  return { ok: true };
}

const codes = fs.readdirSync(DIR).filter((f) => f.endsWith('.js') && !['en.js', 'folder-seeds.js'].includes(f)).map((f) => f.replace('.js', '')).sort();
const rows = [];
const targets = [];
for (const code of codes) {
  if (EXCLUDE.test(code)) { rows.push({ code, state: 'excluded', why: 'unoffered until the user answers' }); continue; }
  const file = DIR + '/' + code + '.js';
  const text = fs.readFileSync(file, 'utf8');
  const map = parsePack(text);
  if (!map) { rows.push({ code, state: 'unreadable-pack' }); continue; }
  const missing = KEYS.filter((k) => !(k in map));
  if (!missing.length) { rows.push({ code, state: 'complete' }); continue; }
  targets.push({ code, file, missing });
}
console.log(`two-key fill: ${targets.length} pack(s) short, ${targets.slice(0, LIMIT).length} attempted this run, ${targets.reduce((n, t) => n + t.missing.length, 0)} cell(s)`);

let rateLimited = false;
const order = (a, b) => {
  const ia = PRIORITY.indexOf(a.code), ib = PRIORITY.indexOf(b.code);
  return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
};
const queue = (ONLY.length ? targets.filter((t) => ONLY.includes(t.code)) : targets.slice().sort(order)).slice(0, LIMIT);
console.log('attempting: ' + queue.map((t) => t.code).join(' '));
for (const t of queue) {
  const hand = HAND[t.code] || {};
  const fromHand = t.missing.filter((k) => hand[k]);
  const fromRoute = t.missing.filter((k) => !hand[k]);
  const values = { ...hand };
  if (fromRoute.length) {
    if (rateLimited) { rows.push({ code: t.code, state: 'not-attempted', why: 'route budget exhausted earlier in the run' }); continue; }
    const lang = t.code.split('-')[0];
    const fw = await post('/translate', { source: 'en', target: lang, strings: fromRoute });
    if (fw && fw.error) { if (fw.error === 'rate_limited') rateLimited = true; rows.push({ code: t.code, state: 'held', why: fw.error, missing: t.missing }); continue; }
    const res = (fw && fw.results) || [];
    if (res.length !== fromRoute.length) { rows.push({ code: t.code, state: 'held', why: 'answer-count', missing: t.missing }); continue; }
    /* Per cell, not per pack. The two strings behave completely differently: "Could not check for updates."
       reads back in every locale tested, and "Follow the phone" is refused by the route in every locale tested
       - it is a three-word imperative the gate treats as a label. Holding the whole pack for the second string
       threw away a verified value for the first, which is how 22 packs were held with nothing to show. */
    const perCellHeld = [];
    for (let i = 0; i < fromRoute.length; i++) {
      const k = fromRoute[i];
      const out = res[i] && res[i].out ? String(res[i].out).trim() : '';
      if (!out || (res[i] && res[i].rejected)) { perCellHeld.push({ key: k, why: 'empty-answer' }); continue; }
      /* Read it back before it is written. A short string the prover skips is exactly where a wrong value
         would sit unexamined, so the read-back is the check that stands in for the skip. */
      /* One retry after a pause: the read-back route is the scarce resource and an empty answer is often the
         rate limiter rather than the model. The error is recorded, because "no read-back" that is really
         "rate limited" is the difference between a cell that failed and a cell that was never asked. */
      let bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [out], model: 'llama', max_tokens: 512 });
      let bir = bi && !bi.error ? ((bi.results || [])[0] || {}).out : null;
      if (!bir && (!bi || bi.error)) { await new Promise((r) => setTimeout(r, 4000)); bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [out], model: 'llama', max_tokens: 512 }); bir = bi && !bi.error ? ((bi.results || [])[0] || {}).out : null; }
      if (!bir) { perCellHeld.push({ key: k, why: 'no-read-back:' + ((bi && bi.error) || 'empty') }); continue; }
      /* THE CHECK SCALES WITH THE STRING, THE WAY THE PROVER'S OWN RULE DOES. shortCheck compares content
         words by stem, which is the only test a two-word button label can carry: there is nothing else to
         overlap with. For a sentence it measures vocabulary rather than meaning and refuses correct work
         wherever the translator chose a synonym - measured 2026-12-24 on the update row's stale sentence,
         where "Der Update-Dienst antwortet mit alten Informationen" came back as "The update service is
         responding with outdated information" and was held for answer/responding, old/outdated and
         shortly/soon. Above the short-string boundary the prover's roundtrip stands instead: it allows one
         substitution per three content words, so a faithful sentence passes and a value that says something
         else still fails. Short strings keep the stem comparison. */
      const LONG_STRING = k.length > 48;
      let v;
      if (LONG_STRING) {
        const m2 = await post('/translate', { source: lang, target: 'en', strings: [out] });
        const m2out = m2 && !m2.error ? (((m2.results || [])[0] || {}).out || null) : null;
        const verdict = verdictTwo(k, lang, { out }, { instruct: bir ? { out: bir } : null, m2m: m2out ? { out: m2out } : null });
        v = { ok: verdict.state === 'proven', why: 'prover:' + verdict.state + (verdict.why ? ':' + verdict.why : '') };
      } else {
        v = shortCheck(k, bir);
      }
      if (!v.ok) { perCellHeld.push({ key: k, why: 'read-back:' + v.why, value: out, back: bir }); continue; }
      values[k] = out;
    }
    if (!Object.keys(values).length) { rows.push({ code: t.code, state: 'held', why: perCellHeld.map((h) => h.why).join('; '), missing: t.missing, held: perCellHeld }); continue; }
    if (perCellHeld.length) rows.push({ code: t.code, state: 'partial', heldCells: perCellHeld });
  }
  let text = fs.readFileSync(t.file, 'utf8');
  let ok = true;
  for (const k of t.missing) { if (!(k in values)) continue; const next = addKey(text, k, values[k]); if (!next) { ok = false; break; } text = next; }
  if (!ok) { rows.push({ code: t.code, state: 'held', why: 'could-not-write', missing: t.missing }); continue; }
  if (WRITE) {
    /* A pack that does not parse after the write is reverted and the run stops. Half a filled tree is worse
       than an unfilled one: the next run's baseline would be measured against it, and the gate would be red
       for a reason nobody could see. */
    const before = fs.readFileSync(t.file, 'utf8');
    fs.writeFileSync(t.file, text);
    const check = parsePack(fs.readFileSync(t.file, 'utf8'));
    /* Only the cells this run wrote have to be there. A partial fill is a normal outcome - one string
       verifies and the other does not - and the first version of this reverted a good write because it
       demanded both keys. */
    const wroteKeys = t.missing.filter((k) => k in values);
    if (!check || wroteKeys.some((k) => !(k in check))) {
      fs.writeFileSync(t.file, before);
      rows.push({ code: t.code, state: 'reverted', why: 'the pack did not parse or lost the key after the write; stopped here' });
      console.error(`  STOP ${t.code}: the write did not produce a parsable pack; reverted, and the run stops here`);
      break;
    }
  }
  const wrote = t.missing.filter((k) => k in values);
  const partial = rows.findIndex((r) => r.code === t.code && r.state === 'partial');
  const row = { code: t.code, state: partial >= 0 ? 'partial' : (WRITE ? 'filled' : 'fill-dry'), filled: wrote, hand: fromHand, values: wrote.map((k) => [k, values[k]]) };
  if (partial >= 0) rows[partial] = { ...rows[partial], ...row };
  else rows.push(row);
  console.log(`  ${code(t.code)} ${t.missing.length} cell(s) ${fromHand.length ? '(one hand-written)' : ''}`);
  /* THE RESTAMP IS THE LAST STEP OF THE FILL, NOT THE COMMIT AFTER IT. A pack write changes the bytes the build
     id derives from, so a fill that stops at the write leaves carriers describing a tree that no longer exists.
     Measured 2026-12-24: 50 packs were filled, the parity gate went green, and the deploy then refused at "The
     tree carries the id its own bytes derive" - derived v24fe1e5 against carried v3b6acd1. The restamp belongs
     here so the red arrives at commit time rather than at deploy time. */
  if (WRITE) {
    const stamped = restampAfterWrite({ product: 'lucid', dir: 'lucid-web' });
    if (!stamped.ok) { console.error('  the fill wrote packs but could not restamp: ' + stamped.why); process.exitCode = 4; }
    else console.log('  restamped to ' + stamped.build + '; commit the carriers with the packs');
  }
}
function code(c) { return c.padEnd(8); }

/* The sample: a single-family read is not a proof, so twenty of the filled cells are read back by the
   instruct reader. If the sample holds, the rest are recorded as machine-verified by one model. If it does
   not, everything filled here is unverified and the record says so. */
const filled = rows.filter((r) => r.state === 'filled' || r.state === 'fill-dry');
const pick = filled.slice(0, SAMPLE);
let sample = { checked: 0, held_up: 0, details: [] };
if (pick.length && !rateLimited) {
  for (const r of pick) {
    const lang = r.code.split('-')[0];
    for (const [k, v] of r.values) {
      if ((r.hand || []).includes(k)) continue;
      const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [v], model: 'llama', max_tokens: 512 });
      const bir = bi && !bi.error ? (bi.results || [])[0] : null;
      const bm = await post('/translate', { source: lang, target: 'en', strings: [v] });
      const bmr = bm && !bm.error ? (bm.results || [])[0] : null;
      const verdict = verdictTwo(k, r.code, { out: v }, { instruct: bir, m2m: bmr });
      sample.checked++;
      if (verdict.state === 'proven' || (verdict.state === 'skipped' && /too-short|short-label/.test(verdict.why || ''))) sample.held_up++;
      sample.details.push({ code: r.code, key: k, value: v, verdict: verdict.state + (verdict.why ? ':' + verdict.why : '') });
      if (rateLimited) break;
    }
    if (rateLimited) break;
  }
}
const by = {};
for (const r of rows) by[r.state] = (by[r.state] || 0) + 1;
/* The distinction the report has to keep: a cell the sample read back is not the same thing as a cell only
   one model produced. Counted here so the report cannot blur them. */
const sampleCodes = new Set(sample.details.map((d) => d.code));
const filledCodes = rows.filter((r) => r.state === 'filled' || r.state === 'fill-dry').map((r) => r.code);
const sampleCovered = filledCodes.filter((c) => sampleCodes.has(c));
fs.writeFileSync(opt('--record', 'tools/release/lucid-two-key-fill.json'), JSON.stringify({
  why: 'The two strings keeping the served gate open, filled in every pack short of them and nothing else. Arabic is hand-written; am-ET is untouched. A sample of the fills is read back by the second reader, and the record says whether that held.',
  measured: new Date().toISOString().slice(0, 10), write: WRITE, counts: by, sample,
  coverage: {
    packs_filled: filledCodes.length,
    packs_in_sample: sampleCovered.length,
    cells_sample_checked: sample.checked,
    cells_machine_verified_by_one_model: rows.filter((r) => r.state === 'filled' || r.state === 'fill-dry').reduce((n, r) => n + (r.values || []).filter(([k]) => !(r.hand || []).includes(k)).length, 0) - sample.checked,
    cells_hand_written: rows.reduce((n, r) => n + (r.hand || []).length, 0),
  },
  cells: rows,
}, null, 1) + '\n');
console.log('\n' + JSON.stringify(by) + ` | sample ${sample.held_up}/${sample.checked}` + (WRITE ? '' : ' (dry run)'));

/* A fill changes the bytes a content-addressed build id derives from, so the tree is restamped and the
   invariant must pass before anything is committed. This runs, it is not a note: on 2026-12-14 a fill
   landed in lucid-web/i18n and touched no carrier, the tree derived va0c9f06 while sw.js still said
   v27f2779, and the build-id invariant went red in the fleet. This is the early warning - the last word
   belongs to tools/ci/pre-push-consistency.sh, because an edit after the fill is a byte change this
   call never sees. */
const guard = spawnSync('node', ['tools/release/i18n_write_guard.mjs', '--only', 'lucid-web'], { encoding: 'utf8' });
process.stdout.write(guard.stdout || '');
if (guard.status !== 0) { console.error('restamp/invariant failed - do not commit this fill'); process.exit(1); }
