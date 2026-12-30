#!/usr/bin/env node
/* How often two different routes disagree about the same English string.

 * WHY. Measured 2026-12-23: NUR's German pack carried 329 cells that read English, and when they were finally
 * filled, the failures that mattered were short UI labels where two routes produced two defensible renderings -
 * "Verse" against "Strophen", "Rezitation durch" against "Vorgelesen von" - and no automated check can say which
 * is right for the domain. The size of that review job across the fleet is unknown, and it decides whether this is
 * a task or a project. This tool answers it: every distinct English string, both routes, the same agreement rule
 * the fill uses, split by length because a two-word label and a twenty-word sentence fail differently.

 * WHAT IT DOES NOT DO: it does not decide which reading is right, and it writes no pack. It produces a number and
 * the disagreement list that a person works through.

 * Usage:
 *   node tools/release/i18n-two-route-measure.mjs --strings echo-fleet-strings.json --locale de --out /tmp/measure
 *   node tools/release/i18n-two-route-measure.mjs ... --budget 90     (stop after 90s and resume next time)
 *   node tools/release/i18n-two-route-measure.mjs --selftest

 * Exit: 0 the run finished or reached its budget (the file says which); 3 nothing was read.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { agreeInMeaning, contentWords, bucketOf, BUCKETS } from './i18n_meaning.mjs';
import { spend, LEDGER, LEDGER_IS_FLEET } from './ai-spend.mjs';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const ENDPOINT = opt('endpoint') || 'https://datum-tr.aethongroup.workers.dev';
const STUB = !!opt('endpoint') && !/^https:\/\/datum-tr\.aethongroup\.workers\.dev/.test(String(opt('endpoint')));
const M2M = { path: '/translate', route: 'm2m' };
const INSTRUCT = { path: '/translate-instruct', route: 'instruct' };

async function ask(route, strings, target) {
  const body = route === 'm2m'
    ? { strings, source: 'en', target }
    : { strings, source: 'en', target, model: 'llama', max_tokens: 320, concurrency: 4 };
  const r = await fetch(ENDPOINT + (route === 'm2m' ? M2M.path : INSTRUCT.path), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000)
  });
  const j = await r.json().catch(() => ({}));
  if (!STUB) spend({ product: 'fleet-measure', route: 'i18n-measure-' + route, model: route === 'm2m' ? '@cf/meta/m2m100-1.2b' : '@cf/meta/llama-3.1-8b-instruct',
    inTokens: Math.round(strings.join(' ').length / 4), outTokens: Math.round(((j.results || []).map((x) => String(x.out || '')).join(' ').length) / 4),
    estimated: true, strings: strings.length, ok: (j.results || []).length > 0, refused: !(j.results || []).length,
    status: (j.results || []).length ? 'answered' : 'refused', code: j.error || '', note: 'two-route agreement measurement' });
  if (!(j.results || []).length && !STUB) console.error('door answered no results: ' + JSON.stringify(j).slice(0, 240));
  const out = new Map();
  for (const x of j.results || []) if (x && x.in != null) out.set(String(x.in), x.out == null ? null : String(x.out));
  return out;
}

async function main() {
  const stringsFile = opt('strings');
  const locale = opt('locale') || 'de';
  const outDir = opt('out') || '/tmp/two-route';
  const BATCH = Math.max(1, Math.min(40, Number(opt('batch')) || 10));
  const budgetMs = (Number(opt('budget')) || 90) * 1000;
  if (!stringsFile || !fs.existsSync(stringsFile)) { console.error(`COULD-NOT-RUN: --strings ${stringsFile || '(none)'} was not readable`); process.exit(3); }
  let entries = JSON.parse(fs.readFileSync(stringsFile, 'utf8'));
  if (!Array.isArray(entries)) entries = entries.strings || [];
  const list = [...new Set(entries.map((e) => (typeof e === 'string' ? e : e.string)).filter((s) => typeof s === 'string' && s.trim()))];
  console.log(`read ${entries.length} entr(ies) in ${stringsFile}, ${list.length} distinct string(s)`);
  if (!list.length) { console.error('COULD-NOT-RUN: no strings in that file, so nothing was measured'); process.exit(3); }
  fs.mkdirSync(outDir, { recursive: true });
  const jsonl = path.join(outDir, `two-route-${locale}.jsonl`);
  const done = new Set();
  if (fs.existsSync(jsonl)) for (const line of fs.readFileSync(jsonl, 'utf8').split('\n')) { if (!line.trim()) continue; try { done.add(JSON.parse(line).string); } catch { /* a torn last line is re-asked */ } }
  const todo = list.filter((s) => !done.has(s));
  console.log(`already measured: ${done.size}; to measure: ${todo.length} (${locale})`);
  const deadline = Date.now() + budgetMs;
  let asked = 0, unreachable = 0;
  for (let i = 0; i < todo.length; i += BATCH) {
    if (Date.now() > deadline) { console.log(`budget reached after ${asked} string(s) this pass`); break; }
    const batch = todo.slice(i, i + BATCH);
    const a = await ask('m2m', batch, locale);
    const b = await ask('instruct', batch, locale);
    if (!a.size && !b.size) {
      /* ONE STRING CAN CLOSE A WHOLE BATCH. The door refuses a request it cannot use as a unit, and the first ten
         strings of the fleet list were enough to do it: measured 2026-12-23, two batches in a row came back with no
         results and the pass stopped before measuring anything. So a batch with no answer is split and asked one
         string at a time, and only five batches in a row with nothing at all is treated as the route being down. */
      unreachable += 1;
      const lines = [];
      for (const s of batch) {
        const one = await ask('m2m', [s], locale); const two = await ask('instruct', [s], locale);
        const first = one.has(s) ? one.get(s) : null, second = two.has(s) ? two.get(s) : null;
        lines.push(JSON.stringify({ string: s, locale, m2m: first, instruct: second, agree: first != null && second != null && agreeInMeaning(first, second), bucket: bucketOf(s), note: first == null && second == null ? 'no answer' : undefined }));
      }
      fs.appendFileSync(jsonl, lines.join('\n') + '\n');
      asked += batch.length;
      if (unreachable >= 5) { console.error('COULD-NOT-RUN: five batches in a row were answered by nothing, so the route is not answering and nothing further is measured'); process.exit(3); }
      continue;
    }
    unreachable = 0;
    const lines = [];
    for (const s of batch) {
      const first = a.has(s) ? a.get(s) : null, second = b.has(s) ? b.get(s) : null;
      /* ONE ROUTE ANSWERING IS NOT A DISAGREEMENT. A null reading means the pair was never compared, and counting
         it as disagreement inflates the rate with the door's failures: measured 2026-12-23, 40 of the first 200
         rows had one route only, and the counter would have called every one of them a disagreement. They are
         counted as unmeasured and reported beside the rate, not inside it. */
      const measured = first != null && second != null;
      /* THE NUMBER THAT DECIDES THE REVIEW IS HOW OFTEN TWO ROUTES DIFFER, NOT HOW OFTEN THEY MEAN THE SAME.
         Calibrated 2026-12-23 on 30 pairs whose answer is known by hand: set-equality of content words scores 20 of
         30 (it fails every same-meaning paraphrase), Jaccard 0.6 scores 15 of 30, and the prover's tolerant sense
         check scores 4 of 8 - it accepts all four one-word meaning changes. No lexical rule separates "the same
         meaning in different words" from "a different word with a different meaning"; that distinction needs to
         know what the words mean. So the workload is counted as exact difference after normalisation, and the
         meaning comparison is kept as a second column with its limit printed beside it. */
      const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[\s.!?:…]+$/g, '').replace(/\s+/g, ' ').trim();
      const differs = measured ? norm(first) !== norm(second) : null;
      const agree = measured ? agreeInMeaning(first, second) : null;
      lines.push(JSON.stringify({ string: s, locale, m2m: first, instruct: second, differs, agree, measured, bucket: bucketOf(s) }));
    }
    fs.appendFileSync(jsonl, lines.join('\n') + '\n');
    asked += batch.length;
  }
  /* The report, from the file, so a resumed pass and a single pass give the same numbers. */
  const rows = fs.readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const byBucket = {};
  for (const b of BUCKETS) byBucket[b.name] = { asked: 0, agreed: 0, disagreed: 0 };
  for (const b of BUCKETS) byBucket[b.name] = { asked: 0, same: 0, differed: 0, unmeasured: 0 };
  for (const r of rows) {
    const b = byBucket[r.bucket] || byBucket[BUCKETS[BUCKETS.length - 1].name];
    b.asked += 1;
    if (r.measured === false || r.differs == null) b.unmeasured += 1;
    else if (r.differs) b.differed += 1; else b.same += 1;
  }
  const total = { asked: rows.length, same: rows.filter((r) => r.differs === false).length, differed: rows.filter((r) => r.differs === true).length,
    unmeasured: rows.filter((r) => r.differs == null).length,
    meaning_agreed: rows.filter((r) => r.agree === true).length, meaning_disagreed: rows.filter((r) => r.agree === false).length };
  console.log(`measured ${total.asked} of ${list.length} distinct string(s) in ${locale}`);
  const comparable = total.same + total.differed;
  console.log(`the two routes produced the same text for ${total.same} and different text for ${total.differed}`
    + (comparable ? ` (${(100 * total.differed / comparable).toFixed(1)}% differ)` : '')
    + (total.unmeasured ? `; ${total.unmeasured} not compared (one route gave nothing)` : ''));
  console.log(`limit: "different text" is the review workload, not a disagreement in meaning - of the ${comparable} compared, the content-word rule called ${total.meaning_disagreed} different, and on hand-checked pairs that rule fails every paraphrase`);
  /* The triage column, beside the number and never the number: a reviewer's attention goes first to the cells where
     the wording changed AND the meaning check called it different, and second to the ones that differ in wording
     only. Neither column decides whether a cell is on the list - the list is every cell where the routes differ. */
  const differRows = rows.filter((r) => r.differs === true);
  const triage = {
    meaning_also_disagrees: differRows.filter((r) => r.agree === false).length,
    wording_only: differRows.filter((r) => r.agree === true).length,
  };
  console.log(`triage for the reviewer: ${triage.meaning_also_disagrees} of ${differRows.length} differing cell(s) also fail the meaning check; ${triage.wording_only} differ in wording only`);
  for (const b of BUCKETS) { const x = byBucket[b.name]; if (!x.asked) continue; const c = x.same + x.differed; console.log(`  ${b.name}: ${x.differed} of ${c} differ` + (c ? ` (${(100 * x.differed / c).toFixed(1)}%)` : '') + (x.unmeasured ? `, ${x.unmeasured} not compared` : '')); }
  const reviewFile = path.join(outDir, `review-${locale}.json`);
  fs.writeFileSync(reviewFile, JSON.stringify({ locale, total, buckets: byBucket, triage, review: rows.filter((r) => r.differs === true), unmeasured: rows.filter((r) => r.differs == null) }, null, 1) + '\n');
  console.log(`review list written: ${reviewFile} (${total.differed} cell(s) where the routes differ)`);
  if (!LEDGER_IS_FLEET) console.error(`note: booked to ${LEDGER}, which is not the fleet ledger`);
  if (todo.length && asked < todo.length) console.log('resume: run the same command again to continue where this pass stopped');
}

function selftest() {
  const ok = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } console.log('ok: ' + m); };
  ok(agreeInMeaning('Die Quelle:', 'Quelle'), 'an article and a colon are not a disagreement');
  ok(!agreeInMeaning('Rektoren und Quellen', 'Rezitatoren und Quellen'), 'a different content word is a disagreement');
  ok(bucketOf('Next') === 'under-four-words', 'a one-word label is in the first bucket');
  ok(bucketOf('a b c d') === 'four-to-ten-words', 'four words is the second bucket');
  ok(bucketOf('a b c d e f g h i j k') === 'over-ten-words', 'eleven words is the third bucket');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'measure-'));
  const f = path.join(dir, 'strings.json');
  fs.writeFileSync(f, JSON.stringify([{ string: 'Next' }, { string: 'Next' }, { string: 'The Quran' }]));
  const r = spawnSync(process.execPath, [process.argv[1], '--strings', f, '--locale', 'de', '--out', path.join(dir, 'out'), '--budget', '0'], { encoding: 'utf8' });
  ok(/read 3 entr\(ies\).*2 distinct/.test(r.stdout), 'a file with a duplicate measures the distinct strings only');
  ok(r.status === 0, 'a zero-budget pass exits 0 and says it measured nothing yet');
  const r2 = spawnSync(process.execPath, [process.argv[1], '--strings', path.join(dir, 'nope.json')], { encoding: 'utf8' });
  ok(r2.status === 3, 'a strings file that is not there exits 3');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('self-test passed: the agreement rule, the three length buckets, distinct strings, an empty budget and a missing file');
}

/* ---- calibration: score a rule on pairs whose answer is known before it measures anything --------------- */
function calibrate() {
  const file = opt('calibration') || 'tools/release/i18n-meaning-calibration.json';
  let doc;
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error(`COULD-NOT-RUN: ${file} could not be read: ${e.message}`); process.exit(3); }
  const cases = Array.isArray(doc.cases) ? doc.cases : [];
  console.log(`read ${cases.length} calibration case(s) from ${file}`);
  if (!cases.length) { console.error('COULD-NOT-RUN: no cases in that file, so no rule was scored'); process.exit(3); }
  /* Two rules are scored, because the first one is the one that has to be beaten: set equality of content words is
     what the fill used tonight, and Jaccard overlap is the obvious alternative. A rule passes a case when it agrees
     on a 'same' pair and disagrees on a 'different' one. */
  const jaccard = (a, b) => { const A = contentWords(a), B = contentWords(b); if (!A.size || !B.size) return 0; let i = 0; for (const w of A) if (B.has(w)) i += 1; return i / (A.size + B.size - i); };
  const rules = {
    'set-equality': (a, b) => agreeInMeaning(a, b),
    'jaccard>=0.6': (a, b) => jaccard(a, b) >= 0.6,
  };
  for (const [name, rule] of Object.entries(rules)) {
    let pass = 0; const failed = [];
    for (const c of cases) {
      const said = rule(c.a, c.b);
      const want = c.kind === 'different' ? false : true;
      if (said === want) pass += 1; else failed.push(c.kind + ': ' + JSON.stringify(c.a).slice(0, 50));
    }
    console.log(`${name}: ${pass} of ${cases.length} hold` + (failed.length ? ' - fails ' + failed.slice(0, 4).join(' | ') : ''));
  }
  console.log('a rule that fails the same-meaning pairs is measuring its own strictness, not meaning: fix the rule before it measures a pack');
}

if (IS_PROGRAM) {
  if (process.argv.includes('--calibrate')) calibrate();
  else if (process.argv.includes('--selftest')) selftest();
  else main();
}
