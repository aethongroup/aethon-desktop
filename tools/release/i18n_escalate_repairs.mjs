#!/usr/bin/env node
/* Escalate the repaired-but-unproven cells to the second reader, and write only what both readers prove.
 *
 * The single-family pass repaired 48 cells and a sample of twenty showed six of them did not hold up with
 * the other reader, so none was written. This is the escalation: both readers on every one, the same bar
 * the fill uses, and a value is written only when they agree.
 *
 *   node tools/release/i18n_escalate_repairs.mjs [--write] [--from 0] [--to 16]
 */
import fs from 'node:fs';
import path from 'node:path';
import { verdictTwo , machineWriteRefusal } from './i18n_roundtrip_prover.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);
const WRITE = has('--write');
const FROM = Number(opt('--from', '0'));
const TO = Number(opt('--to', '9999'));
const REC = opt('--record', 'tools/release/lucid-polarity-repair.json');
const UA = 'aethon-translate-client/1.0 (+https://aethongroup.com)';
const BASE = 'https://datum-tr.aethongroup.workers.dev';
const DIR = 'lucid-web/i18n';

async function post(route, body) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(BASE + route, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA }, body: JSON.stringify(body) });
      if (r.status === 429) return { error: 'rate_limited' };
      if (!r.ok) return { error: 'http ' + r.status };
      return await r.json();
    } catch (e) { await new Promise((s) => setTimeout(s, 800)); }
  }
  return { error: 'failed' };
}
function replaceValue(text, key, value) {
  const q = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(' + q + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
  if (!re.test(text)) return null;
  return text.replace(re, (_m, pre) => pre + JSON.stringify(value));
}


/* A value that dropped an invariant name is not a translation of that string: it renamed the product on
   that person's screen. The fill tool has had this check since 205 cells in 71 packs came back without
   their name; these two did not, and one of them wrote "Web 1.0, boud út de nûmer." for a string about
   DATUM. The sweep caught it, which is the gate working, but the writer should never have produced it. */
const INVARIANT_NAMES = (() => {
  try {
    const d = JSON.parse(fs.readFileSync('tools/release/i18n-invariant-tokens.json', 'utf8'));
    return [...(d.tokens || []), ...(d.product_names || [])].sort((a, b) => b.length - a.length);
  } catch (e) { return []; }
})();
function lostName(src, out) {
  for (const n of INVARIANT_NAMES) {
    const re = new RegExp('(?<![\\p{L}])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'u');
    if (re.test(src) && !String(out).includes(n)) return n;
  }
  return null;
}

const rec = JSON.parse(fs.readFileSync(REC, 'utf8'));
const todo = (rec.cells || []).filter((c) => c.state === 'repaired').slice(FROM, TO);
console.log(`escalating ${todo.length} cell(s) (${FROM}..${TO})`);

const out = [];
for (const c of todo) {
  /* Arabic is hand-written, never machine. A cell that both readers happen to prove is still a machine
     sentence, and the register is the thing that matters in Arabic - so these are refused here, not
     judged. */
  const refusal = machineWriteRefusal(c.code);
  if (refusal) { out.push({ ...c, escalation: 'held', why: refusal }); console.log(`  held ${c.code} ${refusal}`); continue; }
  const lost = lostName(c.key, c.offered);
  if (lost) { out.push({ ...c, escalation: 'held', why: 'dropped-the-name:' + lost }); console.log(`  held ${c.code} dropped-the-name:${lost}`); continue; }
  const lang = c.code.split('-')[0];
  const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [c.offered], model: 'llama', max_tokens: 512 });
  if (bi.error) { out.push({ ...c, escalation: 'held', why: bi.error }); console.log(`  held ${c.code} ${bi.error}`); continue; }
  const bm = await post('/translate', { source: lang, target: 'en', strings: [c.offered] });
  const bir = (bi.results || [])[0];
  const bmr = bm && !bm.error ? (bm.results || [])[0] : null;
  const v = verdictTwo(c.key, c.code, { out: c.offered }, { instruct: bir || null, m2m: bmr || null });
  if (v.state !== 'proven') {
    out.push({ ...c, escalation: 'held', why: v.state + (v.why ? ':' + v.why : ''), instruct_back: bir && bir.out || null });
    console.log(`  held ${c.code.padEnd(7)} ${v.state}:${v.why || ''}`);
    continue;
  }
  if (WRITE) {
    const file = path.join(DIR, c.code + '.js');
    const text = fs.readFileSync(file, 'utf8');
    const next = replaceValue(text, c.key, c.offered);
    if (!next) { out.push({ ...c, escalation: 'held', why: 'key-not-in-pack' }); continue; }
    fs.writeFileSync(file, next);
  }
  out.push({ ...c, escalation: WRITE ? 'written' : 'passed', instruct_back: bir && bir.out || null, m2m_back: bmr && bmr.out || null });
  console.log(`  ok   ${c.code.padEnd(7)} ${JSON.stringify(c.offered).slice(0, 40)}`);
}

const part = `tools/release/lucid-polarity-escalation-${FROM}-${TO}.json`;
fs.writeFileSync(part, JSON.stringify({ from: FROM, to: TO, cells: out }, null, 1) + '\n');
const w = out.filter((x) => x.escalation === (WRITE ? 'written' : 'passed')).length;
console.log(`\nescalated ${out.length}: ${WRITE ? 'written' : 'passed'} ${w}, held ${out.length - w}${WRITE ? '' : ' (dry run)'} -> ${part}`);
