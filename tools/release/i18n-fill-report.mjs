#!/usr/bin/env node
/* THE PURE PARTS OF A FILL'S REPORT, in a file that can be imported.
 *
 * WHY THIS FILE EXISTS. i18n_route_fill.mjs is a program: its body runs when the file is read, because it has no
 * `if (IS_PROGRAM) main()` at the bottom. Found on 2026-12-24 while testing something else - importing it printed
 * the fill's own "no --locales" and "COULD-NOT-RUN" lines and stopped only because the argv named no product; an
 * argv shaped like a fill's would have run one and spent money. So the helpers other code wants to import live
 * here, and the program imports them from here. The program also refuses to be imported at all.
 */
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

/* THREE STATES OF A CELL A RUN TOUCHED, counted in one place so the line and the test cannot disagree:
   judged-agreeing, judged-wrong (the readers disagreed, the cell kept its English), unjudged (a short label no
   reading could settle). */
export function judgeCounts(agreements, shortLabels, kept) {
  const agreed = Array.isArray(agreements) ? agreements.length : 0;
  const judgedWrong = (kept || []).filter((k) => k && /^two readers disagree/.test(k.why || '')).length;
  const unjudged = Math.max(0, (shortLabels || 0) - agreed);
  return { agreed, judgedWrong, unjudged };
}

/* WHICH REFUSAL CAME FIRST, said by the run rather than inferred later. Run 51510914953 recorded a door refusal,
   then stopped on product_cap_reached, and the annotation named only the cap. */
export function refusalOrder(log) {
  const rows = Array.isArray(log) ? log : [];
  if (!rows.length) return '';
  return rows.map((r, i) => `${i + 1}) ${r.code}${r.raw ? ' (' + r.raw + ')' : ''} at ${r.at}${r.locale ? ' in ' + r.locale : ''}` +
    (i === rows.length - 1 ? ' - this one stopped the run' : '')).join('; ');
}

/* WHERE A RUN WITH NO --PROVENANCE KEEPS ITS MEMORY: beside the product directory, where the preflight looks. */
export function defaultRecordPath(dir) { return resolve(dir, '..', 'i18n-fill-record.json'); }

/* WHAT MUST BE TRUE AFTER THE WRITE: every cell this run wrote has an entry in the pack's own provenance. A run
   that writes --provenance and not the pack's file produces a tree the ship gate refuses. */
export function unmarkedCells(dir, code, keys) {
  if (!keys || !keys.length) return [];
  const file = resolve(dir, '..', 'tools', 'provenance', code + '.provenance.json');
  let doc = null;
  /* No provenance is not the same as proven-by-nobody: absent, every cell is reported as having no recorded
     origin, and that is a claim this report makes only after naming the file it could not find. */
  if (!fs.existsSync(file)) {
    console.error(`${code}: no provenance at ${file}, so every cell is reported as having no recorded origin`);
  } else {
    try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { doc = null; }
  }
  const origin = (doc && doc.origin) || {};
  return keys.filter((k) => !(k in origin));
}

/* MARK THE PACK AS IT IS WRITTEN, never overwriting a mark already there: a cell a person wrote is not this run's
   to relabel. */
export function markPackProvenance(dir, code, keys) {
  if (!keys || !keys.length) return 0;
  const file = resolve(dir, '..', 'tools', 'provenance', code + '.provenance.json');
  let doc;
  if (!fs.existsSync(file)) {
    console.error(`${code}: no provenance at ${file}, so this run starts one and the cells it writes carry no prior origin`);
    doc = { origin: {}, reviewed: [] };
  } else
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { console.error(`${code}: the pack's provenance at ${file} could not be read (${e.message}), so ${keys.length} cell(s) were written and NOT marked - the ship gate will refuse them`); return 0; }
  doc.origin = doc.origin || {};
  if (!Array.isArray(doc.reviewed)) doc.reviewed = [];
  let added = 0;
  for (const k of keys) if (!(k in doc.origin)) { doc.origin[k] = 'machine'; added += 1; }
  if (!added) return 0;
  doc.origin = Object.fromEntries(Object.keys(doc.origin).sort().map((k) => [k, doc.origin[k]]));
  fs.mkdirSync(resolve(dir, '..', 'tools', 'provenance'), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(doc, null, 1) + '\n');
  return added;
}

if (IS_PROGRAM && process.argv.includes('--self-test')) {
  const bad = []; const ok = (c, m) => { if (!c) bad.push(m); };
  ok(judgeCounts([[1, 2, 3], [4, 5, 6]], 5, [{ why: 'two readers disagree: m2m "a" / instruct "b"' }]).unjudged === 3, 'a short label nobody judged is counted unjudged, not passed');
  ok(judgeCounts([[1, 2, 3]], 1, []).unjudged === 0 && judgeCounts([[1, 2, 3]], 1, []).agreed === 1, 'a short label the second reader confirmed is judged-agreeing');
  ok(judgeCounts([], 2, [{ why: 'two readers disagree: m2m "a" / instruct "nothing"' }]).judgedWrong === 1, 'a disagreement is counted judged-wrong');
  ok(refusalOrder([{ at: 'T1', code: 'door-refusal', raw: '429' }, { at: 'T2', code: 'product_cap_reached' }]).indexOf('1) door-refusal') === 0, 'the first refusal is named first');
  ok(refusalOrder([{ at: 'T1', code: 'door-refusal' }, { at: 'T2', code: 'product_cap_reached' }]).endsWith('this one stopped the run'), 'the run says which refusal stopped it');
  ok(refusalOrder([]) === '', 'a run with no refusal prints no order');
  ok(defaultRecordPath('/t/ident-web/i18n') === '/t/ident-web/i18n-fill-record.json', 'a run with no --provenance writes its record where the preflight looks for it');
  const t = fs.mkdtempSync('/tmp/prov-');
  fs.mkdirSync(t + '/lang', { recursive: true });
  fs.mkdirSync(t + '/tools/provenance', { recursive: true });
  fs.writeFileSync(t + '/tools/provenance/zz.provenance.json', JSON.stringify({ origin: { old: 'authored' }, reviewed: [] }));
  const wrote = ['new1', 'new2'];
  ok(unmarkedCells(t + '/lang', 'zz', wrote).length === 2, 'a fill that wrote cells and not their provenance fails the check');
  ok(markPackProvenance(t + '/lang', 'zz', wrote) === 2, 'marking writes both cells');
  ok(unmarkedCells(t + '/lang', 'zz', wrote).length === 0, 'a fill that wrote both passes the check');
  ok(JSON.parse(fs.readFileSync(t + '/tools/provenance/zz.provenance.json', 'utf8')).origin.old === 'authored', 'a mark that was already there is never overwritten');
  if (bad.length) { console.log('SELF-TEST FAILED: ' + bad.join('; ')); process.exit(1); }
  console.log('i18n-fill-report self-test passed: the three states of a cell, the order of refusals, the record path, and the pack provenance written and then checked');
}
