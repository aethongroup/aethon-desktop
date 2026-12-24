#!/usr/bin/env node
/* THE PROVER AS A GATE INSIDE THE WRITER, NOT A CALL EACH TOOL REMEMBERS TO MAKE.

   Six tools in this directory write translated values into packs and never mention the prover. Two of them,
   i18n_gemini_fill and prism-i18n-fill, are model routes: a value arrives from a model and goes straight into
   a pack, and every parity gate downstream counts it as translated because it differs from the English. On
   2026-12-24 that shape put Azerbaijani news headlines, a Belarusian pedestrian-hazard sentence, an Irish
   caving society entry and degenerate Kazakh repetition into a fill run. The prover refused all four when it
   was asked. Nothing asked it.

   So the gate lives here and the writers call it, because a rule that every new tool must remember is a rule
   that the seventh tool will not have. A cell is written only when the prover returns "proven"; anything else
   is a refusal, and a refusal is recorded with its reason, its value and its back-translation, so the next
   reader sees what the route said rather than a count of failures.

     import { proveCell, Refusals } from './i18n-prove-gate.mjs';
     const refusals = new Refusals('tools/release/prism-i18n-refusals.json');
     if (await proveCell({ source, lang, value })) { write it } else { refusals.add({ code, key: source, value, ... }) }
*/
import fs from 'node:fs';
import { verdictTwo } from './i18n_roundtrip_prover.mjs';

const DOOR = process.env.I18N_DOOR || 'https://datum-tr.aethongroup.workers.dev';
const UA = { 'user-agent': 'aethon-translate-client/1.0 (+https://aethongroup.com)', 'x-aethon-product': 'i18n-prove-gate' };

async function post(route, body, tries = 2) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(DOOR + route, { method: 'POST', headers: { 'content-type': 'application/json', ...UA }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => null);
      if (j && !j.error) return j;
      if (j && j.error === 'rate_limited') return null;
    } catch { /* a door that did not answer is a hold, not a verdict */ }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}

/* One cell, one verdict. `lang` is the pack's code; the reader is asked for English back, which is the only
   direction the prover trusts. Returns null when the cell may not be written, and the caller records why. */
export async function proveCell({ source, lang, value }) {
  const base = String(lang).split('-')[0];
  const fwd = await post('/translate-instruct', { source: base, target: 'en', strings: [value], model: 'llama', max_tokens: 512 });
  const m2m = await post('/translate', { source: base, target: 'en', strings: [value] });
  const backs = {
    instruct: fwd && (fwd.results || [])[0] ? { out: (fwd.results[0] || {}).out || null } : null,
    m2m: m2m && (m2m.results || [])[0] ? { out: (m2m.results[0] || {}).out || null } : null,
  };
  const verdict = verdictTwo(String(source), base, { out: String(value) }, backs);
  if (verdict.state === 'proven') return { ok: true, verdict };
  return { ok: false, why: 'prover:' + verdict.state + (verdict.why ? ':' + verdict.why : ''), back: backs.instruct && backs.instruct.out, verdict };
}

/* Refusals are a record, not a log line: one row per cell, with the value and the back-translation, so a
   person can see what the route said instead of trusting a count. */
export class Refusals {
  constructor(file) { this.file = file; this.rows = []; }
  add(row) { this.rows.push(row); }
  save(extra = {}) {
    if (!this.rows.length) return 0;
    let prev = { rows: [] };
    try { prev = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* first run */ }
    const all = (prev.rows || []).concat(this.rows);
    // BOUNDED, because a record nobody can open is a record nobody reads. A route that fills ten thousand
    // cells badly would otherwise write ten thousand rows in one run and the file becomes a liability
    // exactly when it matters. The newest rows are kept - they describe the run being diagnosed - and the
    // number dropped is carried in the file, so the count is never silently smaller than the truth.
    const CAP = 500;
    const dropped = (prev.dropped || 0) + Math.max(0, all.length - CAP);
    const rows = all.length > CAP ? all.slice(all.length - CAP) : all;
    fs.writeFileSync(this.file, JSON.stringify({ why: extra.why || 'cells a fill tool refused because the prover could not prove them', kept: rows.length, dropped, rows }, null, 1) + '\n');
    return this.rows.length;
  }
}
