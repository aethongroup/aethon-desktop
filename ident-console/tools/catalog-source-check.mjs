#!/usr/bin/env node
/* The catalogue's Arabic prose is a copy of the engine source's own template descriptions.
 *
 * WHY THIS EXISTS. `ident-web/catalog.js` is checked against `android/sentrix/assets/catalog.js` by
 * `ident-web/build.mjs --check`, and the desk copy is a digest of the same file - so those two copies cannot
 * drift. The file they are copies OF has no generator in this tree, and the sentence a person reads on the
 * Templates screen lives twice: once in the engine source (`src/templates.js`, which this repo carries as the
 * port `sentrix-engine/port/worker.ported.mjs`) and once in the catalogue. Editing the catalogue alone fixes
 * what ships and leaves the engine saying the old sentence, which is how a fix expires on the next build
 * nobody in this repo can run. Measured 2026-12-30: 26 of 26 descriptions were rewritten in the catalogue and
 * the engine still said "lead", "hot", "cold" and نود, with nothing in the tree to say so.
 *
 * WHAT IT COMPARES, and only this: every template id in the engine source against the same id in the
 * catalogue, on `descriptionAr`. Two ids the other side does not have is a failure in both directions, because
 * a template added to one side and not the other is the same silent drift.
 *
 * It does not judge the Arabic. The register rules - chrome in MSA, prose in Egyptian, one noun one word -
 * are a native reader's, not a string comparison's, and a check that pretended to make them would be the
 * Latin scan all over again: green on everything it can see and blind to the one class that matters.
 *
 * Usage: node ident-console/tools/catalog-source-check.mjs [--self-test]
 * Exit:  0 the engine source and the catalogue say the same thing, 1 they do not, 3 a file was not found.
 */
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..', '..');
const ENGINE = path.join(root, 'sentrix-engine/port/worker.ported.mjs');
const CATALOGUE = path.join(root, 'android/sentrix/assets/catalog.js');

/* Read the template ids and their Arabic descriptions out of the engine source. A regex over one block, not
 * an eval: the file is a bundle, importing it runs a Worker. The block is bounded by `var TEMPLATES = [` and
 * the `];` that closes it, so a description added elsewhere in the file cannot be counted as a template's. */
export function engineDescriptions(src) {
  const at = src.indexOf('var TEMPLATES = [');
  if (at < 0) throw new Error('the engine source carries no `var TEMPLATES = [` block, so nothing was compared');
  const rest = src.slice(at);
  const end = rest.indexOf('\n    ];');
  if (end < 0) throw new Error('the engine source has a TEMPLATES block that is never closed at the expected indent');
  const block = rest.slice(0, end);
  const out = new Map();
  /* One pass over the entries so an id and its description cannot be paired from two different templates: the
   * split is on the entry brace at the block's own indent. */
  for (const entry of block.split('\n      {')) {
    const id = entry.match(/\n        id: "([^"]+)",/);
    if (!id) continue;
    const d = entry.match(/descriptionAr: "((?:[^"\\]|\\.)*)"/);
    if (!d) continue;
    out.set(id[1], d[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'));
  }
  return out;
}

export function catalogueDescriptions(text) {
  const at = text.indexOf('window.SXCATALOG=');
  if (at < 0) throw new Error('the catalogue carries no `window.SXCATALOG=` assignment');
  const json = text.slice(at + 'window.SXCATALOG='.length).trim().replace(/;$/, '');
  const cat = JSON.parse(json);
  const out = new Map();
  for (const t of cat.templates || []) if (typeof t.descriptionAr === 'string') out.set(t.id, t.descriptionAr);
  return out;
}

export function compare(engine, catalogue) {
  const lines = [];
  let bad = 0;
  for (const [id, d] of engine) {
    if (!catalogue.has(id)) { lines.push(`only in the engine source: ${id}`); bad++; continue; }
    const c = catalogue.get(id);
    if (c !== d) {
      bad++;
      lines.push(`differs: ${id}\n    engine   : ${d}\n    catalogue: ${c}`);
    }
  }
  for (const id of catalogue.keys()) if (!engine.has(id)) { lines.push(`only in the catalogue: ${id}`); bad++; }
  return { bad, lines, compared: engine.size };
}

const SELF = process.argv.includes('--self-test');

if (SELF) {
  /* The control proves the comparison can fail: a planted difference on a real pair must be caught, and an
   * identical pair must pass. A check that has only ever been seen to pass is not a check. */
  const engine = new Map([['a', 'عقدة'], ['b', 'ساخنة']]);
  const clean = compare(engine, new Map(engine));
  const planted = compare(engine, new Map([['a', 'عقدة'], ['b', 'hot']]));
  const missing = compare(engine, new Map([['a', 'عقدة']]));
  const ok = clean.bad === 0 && planted.bad === 1 && missing.bad === 1;
  console.log(`self-test: identical pair -> ${clean.bad} findings; planted Latin word -> ${planted.bad}; missing id -> ${missing.bad}`);
  console.log(ok ? 'self-test: PASS, the comparison catches a planted difference and clears an identical pair' : 'self-test: FAIL, the comparison does not do what it says');
  process.exit(ok ? 0 : 1);
}

for (const [p, what] of [[ENGINE, 'engine source'], [CATALOGUE, 'catalogue']]) {
  if (!fs.existsSync(p)) { console.log(`COULD-NOT-RUN: the ${what} ${path.relative(root, p)} is not in this checkout`); process.exit(3); }
}

const engine = engineDescriptions(fs.readFileSync(ENGINE, 'utf8'));
const catalogue = catalogueDescriptions(fs.readFileSync(CATALOGUE, 'utf8'));
const { bad, lines, compared } = compare(engine, catalogue);

if (bad) {
  console.log(`FAIL: the catalogue and the engine source do not say the same thing (${bad} of ${compared} template descriptions):`);
  for (const l of lines) console.log('  ' + l);
  console.log('The catalogue is what ships; the engine source is what a future build reads. Change both.');
  process.exit(1);
}
console.log(`PASS: all ${compared} template descriptions in the catalogue are the engine source's own (${compared} compared, 0 differ)`);
