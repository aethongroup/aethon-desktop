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
import { spawnSync } from 'node:child_process';
import { verdictTwo } from './i18n_roundtrip_prover.mjs';

const DOOR = process.env.I18N_DOOR || 'https://datum-tr.aethongroup.workers.dev';
const UA = { 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'i18n-prove-gate' };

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

/* THE QUOTA IS A LIVE CONSTRAINT, so a run's cost is bounded where the cost is spent rather than in each
   tool's own budget arithmetic. One cell is two Worker calls (/translate-instruct and /translate), so a
   full-fleet pass over ten thousand cells is twenty thousand calls - one run, and the day's allocation is
   gone. Two limits, both counted per process (= per run):

     above 200 cells a run refuses unless --bulk is passed, because a bulk pass is a decision and a decision
     should be typed; with --bulk it prints the call count it is about to spend.
     above 5,000 cells it refuses with no flag, because a mistake should cost a run and not a day of quota.

   The counter lives in the prover, so every writer that asks for a verdict is bounded without remembering to
   ask - the same reason the verdict itself lives here. */
export const BULK = process.argv.includes('--bulk');
const SOFT_CELLS = 200;
const HARD_CELLS = 5000;
let SPENT = 0;
export function charge() {
  if (SPENT >= HARD_CELLS) {
    throw new Error('refused: this run has asked the prover about ' + SPENT + ' cells, past the hard ceiling of '
      + HARD_CELLS + ' cells a run (' + (HARD_CELLS * 2) + ' Worker calls). No flag lifts this one - split the work '
      + 'across runs, because a mistake should cost a run and not a day of quota.');
  }
  if (SPENT >= SOFT_CELLS && !BULK) {
    throw new Error('refused: this run is past ' + SOFT_CELLS + ' cells (' + SPENT + ' so far), and each cell is two '
      + 'Worker calls. Pass --bulk to say the bulk pass is intended; it prints what it is about to spend, and '
      + 'the hard ceiling of ' + HARD_CELLS + ' cells still applies.');
  }
  SPENT += 1;
  if (BULK && SPENT === SOFT_CELLS + 1) {
    console.log('prover budget: bulk mode, ' + SPENT + ' cell(s) so far, 2 Worker calls each (' + (SPENT * 2)
      + ' calls spent); hard ceiling ' + HARD_CELLS + ' cells = ' + (HARD_CELLS * 2) + ' calls for this run.');
  }
  return SPENT;
}
export const spent = () => SPENT;

/* One cell, one verdict. `lang` is the pack's code; the reader is asked for English back, which is the only
   direction the prover trusts. Returns null when the cell may not be written, and the caller records why. */
export async function proveCell({ source, lang, value }) {
  charge();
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
    // cells badly would write ten thousand rows in one run, and the file becomes a liability exactly when
    // someone needs it. The newest rows are kept - they describe the run being diagnosed - and the number
    // dropped is carried in the file, so the count is never silently smaller than the truth.
    const CAP = 500;
    const dropped = (prev.dropped || 0) + Math.max(0, all.length - CAP);
    const rows = all.length > CAP ? all.slice(all.length - CAP) : all;
    fs.writeFileSync(this.file, JSON.stringify({ why: extra.why || 'cells a fill tool refused because the prover could not prove them', kept: rows.length, dropped, rows }, null, 1) + '\n');
    return this.rows.length;
  }
}

/* THE RESTAMP BELONGS TO THE FILL, NOT TO THE COMMIT AFTER IT.

   A tool that writes pack bytes changes what the build id derives from, so a fill that does not restamp leaves
   a tree whose carriers describe a tree that no longer exists. Measured 2026-12-24: the stale-update sentence
   landed in 50 packs, the parity gate went green, and the deploy then refused at "The tree carries the id its
   own bytes derive" - derived v24fe1e5 against carried v3b6acd1. Two gates, one green and one red, about the
   same commit, because the restamp was treated as housekeeping that follows a fill rather than the last step
   of one.

   So it is the last step here. A fill cannot finish without restamping what it changed, and the red arrives at
   commit time rather than at deploy time. Products whose stamp tool differs are named in STAMPERS; a product
   with no entry is stamped by the shared tool, which refuses rather than writing a half stamp. */
const STAMPERS = {
  lucid: { tool: 'tools/release/lucid-stamp.mjs', args: (dir, build) => ['--dir', dir, '--build', build] },
};

export function restampAfterWrite({ product, dir }) {
  const build = require_build_id(product, dir);
  if (!build) return { ok: false, why: 'no build id could be derived, so nothing was stamped' };
  const s = STAMPERS[product] || { tool: 'tools/release/stamp-build.mjs', args: (d, b) => ['--src', d, '--build', b, '--version-authority-is-this-tree'] };
  const r = spawnSync(process.execPath, [s.tool, ...s.args(dir, build)], { encoding: 'utf8' });
  if (r.status !== 0) return { ok: false, why: 'the stamp tool refused: ' + String(r.stderr || r.stdout).trim().split('\n').pop(), build };
  return { ok: true, build, out: String(r.stdout || '').trim() };
}

function require_build_id(product, dir) {
  const r = spawnSync('python3', ['tools/release/build-id.py', product, '--from-tree', dir], { encoding: 'utf8' });
  /* The tool prints a line about what it derived before the id itself; the id is the token, not the last line. */
  const m = String(r.stdout || '').match(/v[0-9a-f]{6,12}/);
  return m ? m[0] : null;
}
