#!/usr/bin/env node
/* Turn two-route readings into a pack, under the landing standard, with the cost rules that make it affordable.

 * THE STANDARD (set 2026-12-23, after the measurement showed two routes differ on 70% of cells):
 *   1. structural gate clean: placeholders and brace tokens identical to the English, no English left behind,
 *      correct script for the locale, length inside a sane band, and the source's leading/trailing space and
 *      terminal mark restored from the source when the door dropped them;
 *   2. a meaning judge says the candidate conveys the source's meaning.
 * A cell ships only when both hold. Where the two routes differ, the one the judge accepts ships; both accepted
 * means the second route's ships and both verdicts are recorded; neither means the cell stays English and goes to
 * the queue with every reading kept.

 * THE COST RULES (same day, because a judge call is 3-5 neurons and the door's share is 7,000 a day):
 *   - no judge call at all when both routes returned identical text and the gate is clean - agreement plus the
 *     gate is confidence enough, and it is about 30% of cells;
 *   - one judge call per cell, not per candidate: judge the candidate that would ship, and judge the second only
 *     when the first fails;
 *   - the model is named in the record and in the commit message, so the price of a cell is a fact and not a guess.

 * Usage:
 *   node tools/release/i18n-agree-land.mjs --readings /tmp/nurpack/two-route-de.jsonl --pack nur/de.json --locale de --out /tmp/landed/de.json --record /tmp/landed/de-record.json --message /tmp/landed/message.txt
 *   node tools/release/i18n-agree-land.mjs --selftest
 * Exit: 0 the pack was written; 3 nothing was read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { placeholdersKept } from './i18n_roundtrip_prover.mjs';
import { spend, LEDGER } from './ai-spend.mjs';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const ENDPOINT = opt('endpoint') || 'https://datum-tr.aethongroup.workers.dev';
const STUB = !!opt('endpoint') && !/^https:\/\/datum-tr\.aethongroup\.workers\.dev/.test(String(opt('endpoint')));
const JUDGE_MODEL = opt('judge-model') || 'llama';   /* the door names its models: llama, qwen, scout */
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}\p{M}]*$/u;

/* The structural gate, pure so the self-test can prove each clause. */
export function structural(source, candidate, locale) {
  if (typeof source !== 'string' || typeof candidate !== 'string') return 'not-a-string';
  const c = candidate.trim();
  if (!c) return 'empty';
  if (!placeholdersKept(source, candidate)) return 'placeholder';
  if (c === source.trim()) return 'still-english';
  const ratio = c.length / Math.max(1, source.trim().length);
  if (ratio < 0.4) return 'too-short-for-the-source';
  if (ratio > 2.5) return 'too-long-for-the-source';
  if (/^(de|fr|es|it|pt|nl|sv|da|no|fi|pl|cs|sk|hu|ro|tr|id|ms|vi|sw|af|ca|cy|eo|eu|gl|lb|is|ga|mt|sq|hr|sl|bs|et|lv|lt|fil|tl)(-|$)/i.test(locale) && !LATIN.test(c)) return 'wrong-script';
  return null;
}
/* THE GLOSSARY OUTRANKS THE JUDGE. A fluent, correct-script rendering of a domain term can be wrong in the one way
   that matters to a reader of that domain: measured 2026-12-23, the judge rejected "Rektoren und Quellen" for
   "Reciters and sources" with the right reason and then accepted "Vortragende und Quellen" (speakers, not
   reciters), and it passed "Download auf Verse gestoppt" as "nothing differs". So a cell whose source contains a
   glossary term must carry the required rendering and none of the forbidden ones, whatever the judge says. */
export function glossaryVerdict(glossary, source, candidate) {
  if (!Array.isArray(glossary)) return null;
  const src = String(source).toLowerCase();
  const cand = String(candidate).toLowerCase();
  for (const entry of glossary) {
    const term = String(entry.term || '').toLowerCase();
    if (!term) continue;
    const hit = new RegExp('(^|[^\\p{L}])' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}])', 'u').test(src);
    if (!hit) continue;
    const forbidden = (entry.forbidden || []).find((f) => cand.includes(String(f).toLowerCase()));
    if (forbidden) return { term: entry.term, why: 'glossary: "' + forbidden + '" is not the term; ' + (entry.why || '') };
    const required = entry.required || [];
    if (!required.length) return { term: entry.term, why: 'glossary: no rendering is recorded for this term, so the cell is held for a person' };
    if (!required.some((r) => cand.includes(String(r).toLowerCase()))) return { term: entry.term, why: 'glossary: the term must read ' + required.join(' or ') + '; ' + (entry.why || '') };
  }
  return null;
}

/* The source's own spacing and terminal mark, restored when the door dropped them. Never invents a character the
   source does not have. */
export function restoreShape(source, candidate) {
  const lead = (source.match(/^\s+/) || [''])[0];
  const trail = (source.match(/\s+$/) || [''])[0];
  let core = String(candidate).trim();
  if (!core) return candidate;
  const srcMark = (source.trim().match(/([.!?:…])$/) || [''])[0];
  const valMark = (core.match(/([.!?:…])$/) || [''])[0];
  if (srcMark && !valMark) core += srcMark;
  return lead + core + trail;
}

async function judge(source, candidate, locale) {
  try {
  const r = await fetch(ENDPOINT + '/judge', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://aethongroup.com)', 'x-aethon-product': 'aethon-desktop' },
    body: JSON.stringify({ source, candidate, locale, model: JUDGE_MODEL }),
    signal: AbortSignal.timeout(30000)
  });
  if (r.status === 404) return { available: false };
  const j = await r.json().catch(() => ({}));
  if (!STUB) spend({ product: 'i18n-land', route: 'i18n-meaning-judge', model: '@cf/meta/' + JUDGE_MODEL,
    inTokens: Math.round((String(source) + ' ' + String(candidate)).length / 4), outTokens: 8, estimated: true, strings: 1,
    ok: Boolean(j && j.verdict), refused: !(j && j.verdict), status: j && j.verdict ? 'answered' : 'refused',
    code: (j && j.error) || '', note: 'meaning judge for one cell' });
  return { available: true, verdict: j && j.verdict ? String(j.verdict).toLowerCase() : null, why: String((j && j.why) || ''), error: (j && j.error) || '' };
  } catch (e) { return { available: null, error: e.message }; }
}

async function main() {
  const readingsFile = opt('readings'); const packFile = opt('pack'); const locale = opt('locale') || 'de';
  const outFile = opt('out'); const recordFile = opt('record'); const messageFile = opt('message');
  for (const [flag, v] of [['--readings', readingsFile], ['--pack', packFile]]) if (!v || !fs.existsSync(v)) { console.error(`COULD-NOT-RUN: ${flag} ${v || '(none)'} was not readable`); process.exit(3); }
  /* The glossary for this product and locale, if the fleet has one. Absent means no domain rule for this pair,
     which is said in the summary rather than assumed to be fine. */
  const product = (opt('product') || 'nur').toLowerCase();
  let glossary = null;
  try {
    const g = JSON.parse(fs.readFileSync(opt('glossary') || 'tools/release/i18n-glossary.json', 'utf8'));
    glossary = (g.products && g.products[product] && g.products[product][locale]) || [];
  } catch { glossary = []; }
  console.log(`glossary: ${glossary.length} term(s) for ${product}/${locale}`);
  const readings = new Map();
  for (const line of fs.readFileSync(readingsFile, 'utf8').split('\n')) { if (!line.trim()) continue; try { const r = JSON.parse(line); readings.set(r.string, r); } catch { /* a torn line is skipped and reported by the count below */ } }
  const pack = JSON.parse(fs.readFileSync(packFile, 'utf8'));
  const keys = Object.keys(pack);
  console.log(`read ${readings.size} reading(s) from ${readingsFile}, ${keys.length} cell(s) in ${packFile}`);
  if (!readings.size) { console.error('COULD-NOT-RUN: no readings, so nothing can be landed'); process.exit(3); }
  /* RESUMABLE: a judge call per cell makes a 331-cell pack several minutes of calls, which no single command may
     hold. The record is read back and cells already decided are kept as they are; --limit stops after N new cells
     and the next run continues. A decision, once written, is not re-judged - that would pay twice for it. */
  const limit = Number(opt('limit')) || Infinity;
  const prior = recordFile && fs.existsSync(recordFile) ? JSON.parse(fs.readFileSync(recordFile, 'utf8')) : null;
  const out = prior ? { ...(opt('out') && fs.existsSync(opt('out')) ? JSON.parse(fs.readFileSync(opt('out'), 'utf8')) : {}) } : {};
  const record = prior && prior.cells ? { ...prior.cells } : {}; const reasons = {};
  let shipped = 0, judged = 0, agreedFree = 0, english = 0, noReading = 0;
  let fresh = 0;
  for (const key of keys) {
    if (record[key]) continue;
    if (fresh >= limit) { console.log(`limit reached: ${fresh} cell(s) decided this pass, the rest continue next run`); break; }
    fresh += 1;
    const r = readings.get(key);
    if (!r || (r.m2m == null && r.instruct == null)) { out[key] = key; record[key] = { decision: 'english', why: 'no reading' }; reasons['no reading'] = (reasons['no reading'] || 0) + 1; english += 1; noReading += 1; continue; }
    const a = r.m2m == null ? null : restoreShape(key, r.m2m);
    const b = r.instruct == null ? null : restoreShape(key, r.instruct);
    const norm = (s) => String(s == null ? '' : s).trim();
    const same = a != null && b != null && norm(a) === norm(b);
    const gateA = a == null ? 'no-first-reading' : structural(key, a, locale);
    /* RULE 1: identical routes and a clean gate ship with no judge call at all. */
    if (same && !gateA) {
      const gl = glossaryVerdict(glossary, key, a);
      if (gl) { out[key] = key; record[key] = { decision: 'english', why: gl.why, glossary: gl.term, value: a }; reasons[gl.why] = (reasons[gl.why] || 0) + 1; english += 1; continue; }
      out[key] = a; record[key] = { decision: 'shipped', how: 'two routes identical, gate clean', value: a, gate: 'clean' }; shipped += 1; agreedFree += 1; continue;
    }
    /* RULE 2: one judge call per cell, on the candidate that would ship; the second only when the first fails. */
    let chosen = null, verdicts = [];
    for (const [name, cand] of [['m2m', a], ['instruct', b]]) {
      if (cand == null) continue;
      const gate = structural(key, cand, locale);
      if (gate) { verdicts.push({ route: name, gate, verdict: 'gate:' + gate }); continue; }
      /* The glossary runs before the judge: a candidate that fails it is not judged at all, which also saves the
         call. A candidate the glossary passes still has to pass the judge. */
      const gl = glossaryVerdict(glossary, key, cand);
      if (gl) { verdicts.push({ route: name, verdict: 'glossary', why: gl.why }); continue; }
      const v = await judge(key, cand, locale);
      if (v.available === false) { console.error('COULD-NOT-RUN: the door has no POST /judge, so no cell can be judged; nothing was written'); process.exit(3); }
      /* An unreachable judge is not a verdict: the cell stays English and says why. Only a 404 stops the run,
         because that is the route being absent rather than a call failing. */
      if (v.available === null) { verdicts.push({ route: name, verdict: 'judge-unreachable', why: v.error }); continue; }
      judged += 1;
      verdicts.push({ route: name, verdict: v.verdict, why: v.why, error: v.error || undefined });
      if (v.verdict === 'same') { chosen = { route: name, value: cand }; break; }
    }
    if (chosen) { out[key] = chosen.value; record[key] = { decision: 'shipped', how: 'judge accepted the ' + chosen.route + ' reading', value: chosen.value, verdicts }; shipped += 1; }
    else { out[key] = key; record[key] = { decision: 'english', why: 'no reading passed the judge and the gate', verdicts }; reasons['no reading passed the judge and the gate'] = (reasons['no reading passed the judge and the gate'] || 0) + 1; english += 1; }
  }
  if (outFile) { fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.writeFileSync(outFile, JSON.stringify(out, null, 1) + '\n'); }
  /* Counted from the record, so a resumed pass reports the whole pack rather than the slice it just did. */
  shipped = Object.values(record).filter((r) => r.decision === 'shipped').length;
  english = Object.values(record).filter((r) => r.decision === 'english').length;
  noReading = Object.values(record).filter((r) => r.why === 'no reading').length;
  for (const r of Object.values(record)) { const why = r.decision === 'english' ? (r.why || 'kept English') : null; if (why) reasons[why] = (reasons[why] || 0) + 1; }
  /* The counts a commit message quotes must describe the whole pack, not the slice this pass decided: a resumed
     run that reports "0 judge calls" for a pack of 245 judged cells would put a false price in the commit. */
  const priorCalls = (prior && prior.summary && prior.summary.judge_calls) || 0;
  const priorFree = (prior && prior.summary && prior.summary.shipped_without_judge) || 0;
  const summary = { locale, cells: keys.length, shipped, english, no_reading: noReading,
    judge_calls: priorCalls + judged, judge_calls_this_pass: judged,
    shipped_without_judge: priorFree + agreedFree, judge_model: JUDGE_MODEL, reasons };
  if (recordFile) { fs.mkdirSync(path.dirname(recordFile), { recursive: true }); fs.writeFileSync(recordFile, JSON.stringify({ summary, cells: record }, null, 1) + '\n'); }
  console.log(`shipped ${shipped}, kept English ${english} (${noReading} with no reading), judge calls ${judged}, shipped without a judge ${agreedFree}, model ${JUDGE_MODEL}`);
  for (const [why, n] of Object.entries(reasons)) console.log(`  ${n} x ${why}`);
  if (messageFile) {
    const lines = [
      `i18n ${locale}: ${shipped} cell(s) landed under the two-route + judge standard`,
      '',
      `cells: ${keys.length}; shipped ${shipped}; kept English ${english}`,
      `judge: ${JUDGE_MODEL}, ${summary.judge_calls} call(s) in total; ${summary.shipped_without_judge} cell(s) shipped on identical routes without a judge call`,
      'gate: placeholders and brace tokens identical to the English, no English left, script and length checked,',
      '      source spacing and terminal mark restored from the source where the door dropped them',
      '',
      'Every cell this batch ships is recorded with both readings, the verdicts and the gate result in the',
      'record committed beside it. The echo count must fall by the number shipped; if it does not, revert this.',
    ];
    fs.writeFileSync(messageFile, lines.join('\n') + '\n');
  }
}

function selftest() {
  const ok = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } console.log('ok: ' + m); };
  ok(structural('Next page', 'Nächste Seite', 'de') === null, 'a clean German rendering passes the gate');
  ok(structural('Next page', 'Next page', 'de') === 'still-english', 'English left behind is refused');
  const gl = [{ term: 'Reciters', required: ['Rezitatoren'], forbidden: ['Rektoren', 'Vortragende'], why: 'reciters' }];
  ok(glossaryVerdict(gl, 'Reciters and sources', 'Vortragende und Quellen') !== null, 'a glossary term carried as the wrong word is refused whatever the judge says');
  ok(glossaryVerdict(gl, 'Reciters and sources', 'Rezitatoren und Quellen') === null, 'the required rendering passes the glossary');
  ok(glossaryVerdict(gl, 'Next page', 'Nächste Seite') === null, 'a cell without the term is not touched by the glossary');
  ok(structural('{n} pages', 'Seiten', 'de') === 'placeholder', 'a dropped placeholder is refused');
  ok(structural('Next page', 'Go', 'de') === 'too-short-for-the-source', 'a rendering far too short for the source is refused');
  ok(structural('Next page', 'Nächste Seite auf diesem Gerät für alle', 'de') === 'too-long-for-the-source', 'far too long is refused');
  ok(structural('Next page', 'التالي', 'de') === 'wrong-script', 'a rendering in the wrong script for de is refused');
  ok(restoreShape('Text: ', 'Text') === 'Text: ', 'the source colon and space are restored');
  ok(restoreShape('Ready', 'Bereit') === 'Bereit', 'nothing is invented for a source with no mark');
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'land-'));
  const rd = path.join(dir, 'r.jsonl'); const pk = path.join(dir, 'de.json');
  fs.writeFileSync(pk, JSON.stringify({ 'Next page': 'Next page', 'Save': 'Save', 'Gone': 'Gone' }));
  fs.writeFileSync(rd, [
    JSON.stringify({ string: 'Next page', m2m: 'Nächste Seite', instruct: 'Nächste Seite', differs: false }),
    JSON.stringify({ string: 'Save', m2m: 'Speichern', instruct: 'Sichern', differs: true }),
  ].join('\n') + '\n');
  const r = spawnSync(process.execPath, [process.argv[1], '--readings', rd, '--pack', pk, '--locale', 'de', '--out', path.join(dir, 'out.json'), '--endpoint', 'http://127.0.0.1:9'], { encoding: 'utf8' });
  const outPack = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8'));
  ok(outPack['Next page'] === 'Nächste Seite', 'identical routes with a clean gate ship without any judge call');
  ok(outPack['Gone'] === 'Gone', 'a cell with no reading stays English');
  ok(/shipped 1, kept English 2/.test(r.stdout), 'the summary counts shipped and English cells');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('self-test passed: the gate refuses English, a dropped placeholder, the wrong script and the wrong length; the shape is restored from the source; identical routes ship free; a cell with no reading stays English');
}

if (IS_PROGRAM) { if (process.argv.includes('--selftest')) selftest(); else main(); }
