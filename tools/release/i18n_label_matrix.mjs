#!/usr/bin/env node
/* Produce the short-label matrix: every label in the inventory, for every locale, as one file a reader can
 * review row by row. Nothing here writes a pack. The packs are written from the reviewed table, because a
 * bulk table is produced by a route in bulk and the review is what stands in for the per-cell guards.
 *
 * Why a matrix and not 480 fills: Irish "Tá sé" and Welsh "Ymchwiliad" for "EON AI" are fluent words with no
 * relation to the source. In a table a reader sees that once, in one cell, and the fix applies to every locale
 * at the same time. Cell by cell the same error has to be caught forty times by a guard that cannot read the
 * language, which is how it reached the packs in the first place.
 *
 *   node tools/release/i18n_label_matrix.mjs --out tools/release/i18n-label-matrix.json [--locales ku,my] [--budget 5]
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
// defaulted-input-ok: OUT is this tool's own working file - it is written back to this same path at
// the end of a run - so a missing one means 'start a fresh table', not a caller's input quietly guessed.
const OUT = opt('out', 'tools/release/i18n-label-matrix.json');
const BUDGET = Number(opt('budget', '5')) * 60000;
/* Ten labels per request, not eighty-nine. A single request carrying the whole inventory came back with
   model_error on 217 of 225 cells, while the same labels in tens come back translated with sensible
   back-translations: the limit is the request, not the label. */
const BATCH = Number(opt('batch', '10'));
const deadline = Date.now() + BUDGET;

const inv = JSON.parse(fs.readFileSync('tools/release/i18n-short-labels.json', 'utf8')).labels;
const labels = Object.entries(inv).filter(([, c]) => c === 'translate').map(([k]) => k);
// A table that is not there yet is not a measurement: it is the first run. Say so, naming the file,
// the way the allowlist reads elsewhere in this tree do, instead of defaulting in silence.
let matrix;
if (fs.existsSync(OUT)) matrix = JSON.parse(fs.readFileSync(OUT, 'utf8'));
else {
  console.log(`note: no reviewed table at ${OUT} yet, so this run starts a fresh one`);
  matrix = { note: 'Reviewed table of short labels. Read a row, not a cell. `rows` holds one entry per label with the value and its back-translation per locale; `refused` holds what the route would not produce.', labels, rows: {}, refused: {} };
}

const dump = JSON.parse(fs.readFileSync('/tmp/d2.json', 'utf8'));
const locales = [...new Set(Object.values(dump).flatMap((p) => Object.keys(p)))].sort();
const only = (opt('locales', '') || '').split(',').filter(Boolean);
const list = only.length ? only : locales;

for (const code of list) {
  if (Date.now() > deadline) { console.log('budget reached at ' + code); break; }
  const base = /^zh-TW$/i.test(code) ? 'zh-TW' : code.split('-')[0];
  const missing = labels.filter((l) => !matrix.rows[l] || !matrix.rows[l][code]);
  if (!missing.length) continue;
  let ok = 0, asked = 0;
  for (let i = 0; i < missing.length; i += BATCH) {
  if (Date.now() > deadline) { console.log('budget reached inside ' + code); break; }
  const chunk = missing.slice(i, i + BATCH);
  asked += chunk.length;
  const r = await fetch('https://datum-tr.aethongroup.workers.dev/translate-instruct', {
    method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'aethon-translate-client/1.0 (+https://aethongroup.com)' },
    body: JSON.stringify({ strings: chunk, source: 'en', target: base, model: 'llama', max_tokens: 320, concurrency: 4 }),
  });
  const j = await r.json().catch(() => ({}));
  for (const x of j.results || []) {
    if (!x.out) { (matrix.refused[x.in] = matrix.refused[x.in] || {})[code] = x.rejected || 'no output'; continue; }
    matrix.rows[x.in] = matrix.rows[x.in] || {};
    /* back is the evidence a reviewer reads: a label whose back-translation does not match the label is the
       one to look at first, and the column makes that visible without reading the language. */
    matrix.rows[x.in][code] = { value: x.out, back: x.back || null };
    ok++;
  }
  }
  console.log(`${code}: ${ok} of ${asked} labels, refused ${asked - ok}`);
  fs.writeFileSync(OUT, JSON.stringify(matrix, null, 1));
}
console.log('labels ' + labels.length + ', locales ' + list.length + ', written ' + OUT);
