#!/usr/bin/env node
/* i18n_roundtrip_prover.mjs - prove a machine translation kept its sense before it is allowed into a pack.

Why this exists: the deployed /translate route has no back-translation gate. It returns {in, out} or
{in, out:null, rejected, message}, and nothing else, so a machine answer carries no proof that it means
what the source meant. /translate-instruct has a gate, with two holes (needsBackcheck skips a single word
under five letters, and shortLabel lets a two-word source pass on a three-word answer). The fill therefore
cannot lean on the route: it asks for the answer, then asks the route to translate the answer back to
English, and applies the worker's own comparison to decide whether the sense survived.

The comparison functions below are copied from tools/translation-worker/worker.js on purpose. A second
truth would drift, so the copy is pinned by a self-test that fails if the behaviour changes, and the day
the worker exports them this file should import them instead.

A refusal is not a drift. The first run of this measurement counted a quota refusal as a wrong
translation and reported 0 proven / 100 drift on a route that had simply run out of neurons. The
classification here has four outcomes, and --self-test proves that a rejection cannot land in `drift`:

  proven    the back-translation keeps the source's sense
  drift     it does not, so the cell stays English and is counted
  refused   the route declined (quota, model error); nothing was measured
  skipped   the cell is too short for a back-check to mean anything (the worker's own rule)

What a proof does not say. This file proves sense, not style: a source that comes back in the other
person or another tense ("Could not check for updates" answered as "Can't check for updates") is drift
here, because the comparison reads person and tense as part of the sense. So a rejection rate from this
file is not a damage estimate. On 2026-12-12 it rejected 64 of 84 values carrying one key; read one by
one, 13 were actually wrong and the other 51 differed only in tense or kept "updates" as a loanword.
Read the rejections before counting them as defects, and never quote a raw rejection rate as the number
of broken strings.

Usage
  node tools/release/i18n_roundtrip_prover.mjs --cells cells.json --target ja [--batch 20] [--json out.json]
  node tools/release/i18n_roundtrip_prover.mjs --selftest

cells.json is [{"source": "Fixture with {n} slots"}, ...] or a flat list of strings. The example is
synthetic on purpose: a real product string here would be read by a key scanner as a product key that no
pack carries, and a hygiene check would count this file's fixture as a missing translation.

Endings: 0 every measured cell proven, 1 at least one drift, 3 the route refused, so nothing was proven.
*/
const BASE = process.env.DATUM_TR;
// No default host. A prover that talks to a real deployment by default is a test whose result depends on
// the internet, and its green means "the network was up" as much as "the translations are right".
if (!BASE) {
  console.log('COULD-NOT-RUN: DATUM_TR is not set, so which route this proves against is unknown. Name it: DATUM_TR=https://<worker> node tools/release/i18n_roundtrip_prover.mjs ...');
  process.exit(3);
}

/* The self-test's own strings, and deliberately not a product string: a scanner that walks .mjs files for
   translatable text picked the old fixture, which read like a real product sentence, out of this file and a hygiene check
   counted it as a product key missing from every pack. A fixture that looks like a key is a key to every
   tool that cannot tell the difference. */
const FIXTURE = 'Fixture with {n} slots';
const FIXTURE_OUT = 'Fijación con {n} ranuras';

/* ---- the worker's own comparison, copied from tools/translation-worker/worker.js (~lines 270-300) ---- */
const STOP = new Set(['the', 'a', 'an', 'to', 'of', 'in', 'on', 'and', 'or', 'is', 'are', 'your', 'you', 'it',
  'this', 'that', 'for', 'with', 'as', 'at', 'by', 'be', 'from', 'not', 'has', 'have']);
const senseWords = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !STOP.has(w));
function near(a, b) {
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  if (n < 3) return false;
  const k = Math.min(4, n);
  return a.slice(0, k) === b.slice(0, k) || a.startsWith(b) || b.startsWith(a);
}
function senseKept(src, back) {
  const S = senseWords(src), B = senseWords(back);
  if (!S.length) return true;
  const hit = S.filter((w) => B.some((b) => near(w, b))).length;
  if (S.length <= 3) return hit === S.length;
  return hit / S.length >= 0.5;
}
function needsBackcheck(input) {
  const t = String(input).trim();
  if (t.length > 48) return false;
  const ws = senseWords(t);
  if (!ws.length) return false;
  if (ws.length === 1 && ws[0].length < 5) return false;
  return true;
}
function shortLabel(input, out) {
  const src = senseWords(input).length;
  const ans = senseWords(out == null ? '' : out).length;
  return src > 0 && src <= 2 && ans > 0 && ans <= 3;
}
/* ---- end of the copied comparison ---- */

/* Placeholders are the part of a string that is not language: {v1}, {n}, {0}, %s, %d, %1$s. A translation
   may move them and may reorder the sentence around them, but it may not drop one, rename one, or add one,
   because whatever fills them reads the name, not the sentence. This is the defect no coverage count can
   see: the key is present, the value is not English, and the string is broken at runtime. So a cell whose
   placeholder set changed is not proven, whatever its back-translation says, and it is reported as a drift
   with its own reason so the record says which kind of refusal it was. */
export function placeholders(text) {
  const s = String(text == null ? '' : text);
  const out = [];
  for (const m of s.matchAll(/\{\{\s*([A-Za-z0-9_.]+)\s*\}\}|\{\s*([A-Za-z0-9_.]+)\s*\}|%(\d+\$)?[sdif]/g)) {
    out.push((m[1] || m[2] || m[0]).trim());
  }
  return out.sort();
}
export function placeholdersKept(source, out) {
  const a = placeholders(source), b = placeholders(out);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/* One cell's verdict, from the answer and its back-translation. A rejection is checked before anything
   else, because that is the bug the first run had. */
export function verdict(source, target, answer, back) {
  if (answer && answer.rejected) return { state: 'refused', why: answer.rejected, message: answer.message || '' };
  if (answer && (answer.out == null || String(answer.out).trim() === '')) return { state: 'refused', why: 'empty', message: answer.message || '' };
  const out = String(answer.out);
  /* Before the sense check and before the short-label skip: a two-word source with a placeholder is exactly
     the shape shortLabel lets through, and it is the shape a dropped placeholder hides in. */
  if (!placeholdersKept(source, out)) {
    return { state: 'drift', why: 'placeholder', out, placeholders: { source: placeholders(source), answer: placeholders(out) } };
  }
  if (shortLabel(source, out)) return { state: 'skipped', why: 'short-label', out };
  /* Two different skips, said apart. needsBackcheck refuses a source over 48 characters, and until
     2026-12-12 both refusals reported "too-short-to-backcheck": a long sentence was skipped for being
     too long while the reason on the row said the opposite, which is how two EON sentences were counted
     as proven-by-skip. A skip is not a proof either way, and the reason has to name the right one. */
  if (String(source).trim().length > 48) return { state: 'skipped', why: 'too-long-to-backcheck', out };
  if (!needsBackcheck(source)) return { state: 'skipped', why: 'too-short-to-backcheck', out };
  const b = back && back.out != null ? String(back.out) : '';
  if (!b) return { state: 'refused', why: 'no-back-translation', message: (back && back.message) || '', out };
  return senseKept(source, b) ? { state: 'proven', out, back: b } : { state: 'drift', out, back: b };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(path, body, tries = 3) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => null);
      if (j) return j;
      last = new Error('HTTP ' + r.status + ' with no JSON body');
    } catch (e) { last = e; }
    await sleep(1200 * (i + 1));
  }
  throw last;
}

async function prove(cells, target, batch) {
  const results = [];
  for (let i = 0; i < cells.length; i += batch) {
    const slice = cells.slice(i, i + batch);
    const fwd = await post('/translate', { strings: slice.map((c) => c.source), source: 'en', target });
    const answers = (fwd && fwd.results) || [];
    /* Anything other than one answer per string is a refusal, not a result: a route that returns more or
       fewer answers than it was asked for has not answered the question. */
    if (answers.length !== slice.length) {
      for (const c of slice) results.push({ ...c, state: 'refused', why: 'answer-count', message: 'asked ' + slice.length + ', got ' + answers.length });
      continue;
    }
    const usable = slice.map((c, k) => ({ c, a: answers[k] })).filter(({ c, a }) => !a.rejected && a.out != null && String(a.out).trim() !== '');
    let backs = [];
    if (usable.length) {
      const b = await post('/translate', { strings: usable.map(({ a }) => String(a.out)), source: target, target: 'en' });
      backs = (b && b.results) || [];
      if (backs.length !== usable.length) backs = [];
    }
    let k = 0;
    for (const { c, a } of slice.map((c, k2) => ({ c, a: answers[k2] }))) {
      if (a.rejected || a.out == null || String(a.out).trim() === '') { results.push({ ...c, ...verdict(c.source, target, a, null) }); continue; }
      const back = backs[k++] || null;
      results.push({ ...c, ...verdict(c.source, target, a, back) });
    }
    await sleep(250);
  }
  return results;
}

function selftest() {
  /* Each case names the outcome it must produce. A case that lands in the wrong branch passes a weaker
     assertion than it looks like it makes -- the fill's first refusal case turned out to be a short label. */
  const bad = [];
  const ok = (cond, why) => { if (!cond) bad.push(why); };
  /* a real translation round trip keeps its sense */
  ok(verdict(FIXTURE, 'ja', { out: FIXTURE_OUT }, { out: FIXTURE }).state === 'proven',
    'a faithful round trip must be proven');
  /* a different meaning does not */
  ok(verdict('No iOS build yet - see all platforms', 'ja', { out: 'すべてのプラットフォームを見る' }, { out: 'see all platforms' }).state === 'drift',
    'a dropped half of the sentence must be drift');
  /* a refusal is never drift -- the bug the first run had */
  const q = verdict(FIXTURE, 'ja', { rejected: 'account_quota', message: '4006' }, null);
  ok(q.state === 'refused', 'a quota rejection must classify as refused, not drift');
  ok(verdict('The call limit could not be checked, so nothing was sent. Try again in a moment.', 'ja', { out: null, rejected: 'model_error' }, null).state === 'refused',
    'a model_error rejection must classify as refused');
  /* the worker's two holes, kept as skips rather than proofs */
  ok(verdict('Photo', 'ja', { out: '写真' }, { out: 'Photo' }).state === 'skipped', 'a short label must be a skip, not a proof');
  ok(verdict('Paid', 'ja', { out: '支払済' }, { out: 'Paid' }).state === 'skipped', 'a one-word short source must be a skip');
  /* an empty answer is a refusal even when the route calls it a result */
  ok(verdict('Amount due', 'ja', { out: '   ' }, null).state === 'refused', 'an empty answer must classify as refused');
  /* the comparison itself: the worker's near() must not prove unrelated words */
  /* Placeholders: a renamed one, a dropped one and an added one are broken strings, and the back-translation
     can look perfect in every case because the placeholder is not language. Each case also has its
     known-right twin, so the rule cannot pass by refusing everything. */
  ok(placeholdersKept('Battery is {v1}.', 'Batterie ist {v1}.'), 'a placeholder kept in place must pass');
  ok(!placeholdersKept('Battery is {v1}.', 'Batterie: {v2}.'), 'a renamed placeholder must not pass');
  ok(!placeholdersKept('Battery is {v1}.', 'Batterie.'), 'a dropped placeholder must not pass');
  ok(!placeholdersKept('Battery is {v1}.', 'Batterie {v1} {v2}.'), 'an added placeholder must not pass');
  const renamed = verdict('Battery is {v1}.', 'de', { out: 'Batterie: {v2}.' }, { out: 'Battery is {v2}.' });
  ok(renamed.state === 'drift' && renamed.why === 'placeholder', 'a renamed placeholder must be a drift with its own reason');
  const keptPh = verdict(FIXTURE, 'ja', { out: FIXTURE_OUT }, { out: FIXTURE });
  ok(keptPh.state === 'proven', 'a kept placeholder must still be proven');
  ok(verdict('Photo {n}', 'ja', { out: '写真 {n}' }, null).state !== 'proven', 'a short label with a placeholder is never proven on the label rule');
  ok(!near('payment', 'payslip'), 'near() must not match unrelated words that share a prefix by accident of length');
  ok(senseKept('Total amount due', 'Total amount due'), 'an identical back-translation must keep sense');
  if (bad.length) { bad.forEach((b) => console.error('self-test FAILED: ' + b)); return 1; }
  console.log('self-test passed: a faithful round trip is proven, a lost half is drift, a refusal is refused and never drift, '
    + 'a short label and a one-word source are skips rather than proofs, an empty answer is a refusal, and the comparison '
    + 'does not prove an unrelated word, and a placeholder that is renamed, dropped or added is a drift with its own reason');
  return 0;
}

async function main() {
  const argv = process.argv.slice(2);
  const arg = (n, d) => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
  if (argv.includes('--selftest')) return selftest();
  const cellsPath = arg('cells');
  const target = arg('target');
  if (!cellsPath || !target) { console.error('COULD-NOT-RUN: --cells and --target are required'); return 3; }
  const fs = await import('node:fs');
  const raw = JSON.parse(fs.readFileSync(cellsPath, 'utf8'));
  const cells = (Array.isArray(raw) ? raw : raw.cells || []).map((c) => (typeof c === 'string' ? { source: c } : c))
    .filter((c) => c && c.source);
  if (!cells.length) { console.error('COULD-NOT-RUN: no cells in ' + cellsPath); return 3; }
  const results = await prove(cells, target, parseInt(arg('batch', '20'), 10));
  const by = results.reduce((m, r) => (m[r.state] = (m[r.state] || 0) + 1, m), {});
  const out = { target, route: BASE, cells: results.length, by, results };
  const outPath = arg('json');
  if (outPath) fs.writeFileSync(outPath, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ target, cells: results.length, by, drift: results.filter((r) => r.state === 'drift').slice(0, 10) }, null, 1));
  if ((by.refused || 0) === results.length) { console.error('COULD-NOT-RUN: the route refused every cell, so nothing was proven'); return 3; }
  return (by.drift || 0) > 0 ? 1 : 0;
}

/* Importable: the fill calls verdict() to decide whether a cell may be written, so this file must not
   run a measurement when it is imported. */
const invokedDirectly = process.argv[1] && /i18n_roundtrip_prover\.mjs$/.test(process.argv[1]);
if (invokedDirectly) main().then((rc) => process.exit(rc)).catch((e) => { console.error('COULD-NOT-RUN: ' + e.message); process.exit(3); });
