#!/usr/bin/env node
/* The worker's prompt and the repo's invariant list must name the same products.
 *
 * A Worker cannot read tools/release/i18n-invariant-tokens.json at runtime, so the prompt carries a
 * copy. On 2026-12-11 that copy was an older, shorter list with no "Code Canvas", and 205 values in 71
 * packs came back with a translated product name: the prompt was asked to protect a name it had never
 * been given, and the m2m route has no prompt at all. Two lists that are supposed to be one are a
 * defect waiting for a fill.
 *
 *   node tools/translation-worker/test-invariant-names.mjs          # compare, exit 1 on drift
 *   node tools/translation-worker/test-invariant-names.mjs --fault  # drop a name and prove it fails
 */
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '../..');
const fault = process.argv.includes('--fault');

const inv = JSON.parse(fs.readFileSync(path.join(root, 'tools/release/i18n-invariant-tokens.json'), 'utf8'));
const repo = [...(inv.tokens || []), ...(inv.product_names || [])];

const src = fs.readFileSync(path.join(here, 'worker.js'), 'utf8');
const m = src.match(/const INVARIANT_NAMES = \[([\s\S]*?)\];/);
if (!m) { console.log('FAIL: worker.js has no INVARIANT_NAMES array, so nothing can be compared'); process.exit(2); }
let inWorker = [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => JSON.parse('"' + x[1] + '"'));
if (fault) inWorker = inWorker.filter((n) => n !== 'Code Canvas');

const missing = repo.filter((n) => !inWorker.includes(n));
const extra = inWorker.filter((n) => !repo.includes(n));

if (missing.length || extra.length) {
  if (missing.length) console.log('FAIL: the repo says these are invariant and the prompt never names them: ' + missing.join(', '));
  if (extra.length) console.log('FAIL: the prompt names these and the repo does not: ' + extra.join(', '));
  console.log('FAILED: ' + repo.length + ' name(s) in the repo, ' + inWorker.length + ' in the prompt. The sweep and the prompt must be the same list.');
  process.exit(1);
}
console.log('PASS: the prompt names all ' + repo.length + ' invariant name(s) the sweep checks, and no others');
if (fault) { console.log('FAIL: --fault removed a name and the check still passed, so it proves nothing'); process.exit(1); }
