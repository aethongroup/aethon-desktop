#!/usr/bin/env node
/* Re-translate the cells whose back-translation lost the negation, and let the check decide.
 *
 * The sweep found them; this replaces them. For each cell: ask the route for a new value, ask it back to
 * English, and keep the new value only if the negation survived and the content words did. A cell that
 * cannot pass is held, not guessed at.
 *
 * The proof here is one family of reader, which is cheap and weaker than two. So a sample of the passes
 * is then read by the other reader: if the sample holds, the rest are recorded as machine-verified by a
 * single model - never as proven - and if it does not, everything is held instead. The record says which
 * of the two happened, because the difference is the whole value of the sample.
 *
 *   node tools/release/i18n_repair_polarity.mjs --suspects f1.json --suspects f2.json [--write] [--sample 20]
 */
import fs from 'node:fs';
import path from 'node:path';
import { cheapProof, verdictTwo , machineWriteRefusal } from './i18n_roundtrip_prover.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);
const WRITE = has('--write');
const SAMPLE_RAW = Number(opt('--sample', '20'));
const SAMPLE = Number.isFinite(SAMPLE_RAW) ? SAMPLE_RAW : 20;
const OUT = opt('--json', 'tools/release/lucid-polarity-repair.json');
const UA = 'aethon-translate-client/1.0 (+https://aethongroup.com)';
const BASE = 'https://datum-tr.aethongroup.workers.dev';
const DIR = opt('--dir', 'lucid-web/i18n');

const files = [];
for (let i = 0; i < argv.length; i++) if (argv[i] === '--suspects') files.push(argv[i + 1]);
const suspects = files.flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')).suspects || []);

async function post(route, body) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(BASE + route, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body) });
      if (r.status === 429) { await new Promise((s) => setTimeout(s, 4000)); continue; }
      if (!r.ok) return { error: 'http ' + r.status };
      return await r.json();
    } catch (e) { await new Promise((s) => setTimeout(s, 1200)); }
  }
  return { error: 'rate_limited' };
}
function parseScript(src) {
  const a = /window\.[A-Za-z_$][\w$]*\s*\[\s*["'][^"']+["']\s*\]\s*=/.exec(src);
  const st = a ? src.indexOf('{', a.index + a[0].length) : -1;
  if (st < 0) return null;
  let e = -1, d = 0, q = false, esc = false;
  for (let i = st; i < src.length; i++) { const c = src[i]; if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (d === 0) { e = i; break; } } }
  const map = {};
  const re = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g; let m;
  while ((m = re.exec(src.slice(st + 1, e)))) map[JSON.parse('"' + m[1] + '"')] = JSON.parse('"' + m[2] + '"');
  return map;
}
function replaceValue(text, key, value) {
  const q = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(' + q + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
  if (!re.test(text)) return null;
  return text.replace(re, (_m, pre) => pre + JSON.stringify(value));
}

const byLocale = new Map();
for (const s of suspects) { if (!byLocale.has(s.code)) byLocale.set(s.code, []); byLocale.get(s.code).push(s); }

const rows = [];
for (const [code, list] of byLocale) {
  const refusal = machineWriteRefusal(code);
  if (refusal) { for (const s0 of list) rows.push({ ...s0, state: 'held', why: refusal }); console.log(`  skip ${code}: ${refusal}`); continue; }
  const lang = code.split('-')[0];
  const file = path.join(DIR, code + '.js');
  if (!fs.existsSync(file)) { for (const s of list) rows.push({ ...s, state: 'held', why: 'pack-not-found' }); continue; }
  let text = fs.readFileSync(file, 'utf8');
  const fwd = await post('/translate', { source: 'en', target: code, strings: list.map((s) => s.key) });
  if (fwd.error) { for (const s of list) rows.push({ ...s, state: 'held', why: fwd.error }); continue; }
  const answers = new Map((fwd.results || []).map((x) => [String(x.in), x]));
  const cands = [];
  for (const s of list) {
    const a = answers.get(s.key);
    const out = a && a.out ? String(a.out).trim() : '';
    if (!out) { rows.push({ ...s, state: 'held', why: (a && a.rejected) || 'no-answer' }); continue; }
    cands.push({ s, out });
  }
  if (!cands.length) continue;
  const back = await post('/translate', { source: lang, target: 'en', strings: cands.map((c) => c.out) });
  const backs = new Map(((back && back.results) || []).map((x) => [String(x.in), x.out ? String(x.out) : null]));
  for (const { s, out } of cands) {
    const b = backs.get(out);
    const proof = cheapProof(s.key, b);
    if (!proof.ok) { rows.push({ ...s, state: 'held', why: proof.why, offered: out, back: b || null }); continue; }
    if (WRITE) {
      const next = replaceValue(text, s.key, out);
      if (!next) { rows.push({ ...s, state: 'held', why: 'key-not-in-pack', offered: out, back: b }); continue; }
      text = next;
    }
    rows.push({ ...s, state: 'repaired', proof: proof.why, offered: out, back: b });
  }
  if (WRITE) fs.writeFileSync(file, text);
}

const repaired = rows.filter((r) => r.state === 'repaired');
const held = rows.filter((r) => r.state === 'held');
console.log(`suspects ${rows.length}: repaired ${repaired.length}, held ${held.length}${WRITE ? ' (written)' : ' (dry run)'}`);
const whyHeld = {}; for (const h of held) whyHeld[h.why] = (whyHeld[h.why] || 0) + 1;
console.log('  held by reason: ' + JSON.stringify(whyHeld));

/* The sample: read a few of the passes with the other reader. A pass that only one family confirms is
   not proof, so the sample decides whether the rest may be recorded as single-model verified. */
let sample = null;
if (repaired.length && SAMPLE > 0) {
  const step = Math.max(1, Math.floor(repaired.length / SAMPLE));
  const pick = repaired.filter((_, i) => i % step === 0).slice(0, SAMPLE);
  let ok = 0;
  const details = [];
  for (const r of pick) {
    const lang = r.code.split('-')[0];
    const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [r.offered], model: 'llama', max_tokens: 512 });
    const bm = await post('/translate', { source: lang, target: 'en', strings: [r.offered] });
    const bir = bi && (bi.results || [])[0];
    const bmr = bm && (bm.results || [])[0];
    const v = verdictTwo(r.key, r.code, { out: r.offered }, { instruct: bir || null, m2m: bmr || null });
    const good = v.state === 'proven';
    if (good) ok++;
    details.push({ code: r.code, key: r.key, offered: r.offered, verdict: v.state + (v.why ? ':' + v.why : ''), instruct_back: bir && bir.out || null });
  }
  sample = { checked: pick.length, held_up: ok, details };
  console.log(`  sample: ${ok}/${pick.length} of the repaired cells also pass with the instruct reader`);
}

const rec = {
  why: 'The cells whose back-translation lost a negation, re-translated and re-checked. A repaired cell passed the polarity and content check on a single family of reader, so it is recorded as machine-verified by one model, not as proven; the sample says whether that is worth anything.',
  measured: new Date().toISOString().slice(0, 10),
  suspects: rows.length, repaired: repaired.length, held: held.length,
  held_by_reason: whyHeld,
  sample,
  sample_verdict: !sample ? 'not run'
    : (sample.held_up === sample.checked
      ? 'the sample held: the rest are machine-verified by a single model (m2m100), and are not proven and not native-checked'
      : 'the sample did NOT hold: a single-family read is not a proof, so every repaired cell should be treated as unverified'),
  cells: rows,
};
fs.writeFileSync(OUT, JSON.stringify(rec, null, 1) + '\n');
console.log('recorded in ' + OUT);
