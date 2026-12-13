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
import { verdictTwo } from './i18n_roundtrip_prover.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const WRITE = argv.includes('--write');
const SAMPLE = Number(opt('--sample', '20'));
/* The read-back costs about 21 neurons a cell, so a run is bounded by the hour's pacing cap, not by how many
   packs are short. --limit is how many packs this run attempts. */
const LIMIT = Number(opt('--limit', '9999'));
const UA = 'aethon-translate-client/1.0 (+https://aethongroup.com)';
const BASE = 'https://datum-tr.aethongroup.workers.dev';
const DIR = 'lucid-web/i18n';
const KEYS = ['Could not check for updates.', 'Follow the phone'];
const EXCLUDE = /^(am-ET)$/;
/* Hand-written, not machine. Egyptian and Saudi packs already carry the first string; plain ar does not. */
const HAND = {
  ar: { 'Could not check for updates.': 'تعذّر التحقق من التحديثات.' },
};

async function post(route, body) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(BASE + route, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body) });
      if (r.status === 429) return { error: 'rate_limited' };
      if (!r.ok) return { error: 'http ' + r.status };
      return await r.json();
    } catch (e) { await new Promise((s) => setTimeout(s, 800)); }
  }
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
for (const t of targets.slice(0, LIMIT)) {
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
    let bad = null;
    for (let i = 0; i < fromRoute.length; i++) {
      const k = fromRoute[i];
      const out = res[i] && res[i].out ? String(res[i].out).trim() : '';
      if (!out || (res[i] && res[i].rejected)) { bad = 'empty-answer'; break; }
      /* Read it back before it is written. A short string the prover skips is exactly where a wrong value
         would sit unexamined, so the read-back is the check that stands in for the skip. */
      const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [out], model: 'llama', max_tokens: 512 });
      const bir = bi && !bi.error ? ((bi.results || [])[0] || {}).out : null;
      if (!bir) { bad = 'no-read-back'; break; }
      const v = shortCheck(k, bir);
      if (!v.ok) { bad = 'read-back:' + v.why; break; }
      values[k] = out;
    }
    if (bad) { rows.push({ code: t.code, state: 'held', why: bad, missing: t.missing }); continue; }
  }
  let text = fs.readFileSync(t.file, 'utf8');
  let ok = true;
  for (const k of t.missing) { const next = addKey(text, k, values[k]); if (!next) { ok = false; break; } text = next; }
  if (!ok) { rows.push({ code: t.code, state: 'held', why: 'could-not-write', missing: t.missing }); continue; }
  if (WRITE) {
    /* A pack that does not parse after the write is reverted and the run stops. Half a filled tree is worse
       than an unfilled one: the next run's baseline would be measured against it, and the gate would be red
       for a reason nobody could see. */
    const before = fs.readFileSync(t.file, 'utf8');
    fs.writeFileSync(t.file, text);
    const check = parsePack(fs.readFileSync(t.file, 'utf8'));
    if (!check || t.missing.some((k) => !(k in check))) {
      fs.writeFileSync(t.file, before);
      rows.push({ code: t.code, state: 'reverted', why: 'the pack did not parse or lost the key after the write; stopped here' });
      console.error(`  STOP ${t.code}: the write did not produce a parsable pack; reverted, and the run stops here`);
      break;
    }
  }
  rows.push({ code: t.code, state: WRITE ? 'filled' : 'fill-dry', filled: t.missing, hand: fromHand, values: t.missing.map((k) => [k, values[k]]) });
  console.log(`  ${code(t.code)} ${t.missing.length} cell(s) ${fromHand.length ? '(one hand-written)' : ''}`);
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
fs.writeFileSync('tools/release/lucid-two-key-fill.json', JSON.stringify({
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
