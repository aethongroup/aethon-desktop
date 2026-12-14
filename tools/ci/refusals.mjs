#!/usr/bin/env node
// A script declares its refusals by id; its self-test says which id each case fires; the coverage gate compares
// ids. No regex over source text, so there is no spelling to fall behind - four spellings were discovered in one
// evening (st_case, st_bad, ap_case, st_ok, expectFail, expectPass) and a fifth was already waiting in a file
// nobody had read.
//
// The contract, in three calls:
//   declare('engine-without-entry', 'FAIL: --engine was given without --engine-entry, ...')  at the refusal site
//   fired('engine-without-entry')                                                           in the case that fires it
//   dump()                                                                                  prints both lists as JSON
//
// A case that fires an id nobody declared is an error at the moment it fires, not a gap discovered later, and a
// declaration that nothing fires is reported by the gate. Those are the two reds the gate proves.
//
// usage: import { declare, fired, dump } from './refusals.mjs'
//        node script.mjs --refusals     prints {"declared":[{"id","sentence"}],"fired":["id",...]}

const declared = new Map();
const firedIds = new Set();

export function declare(id, sentence) {
  if (!id) throw new Error('refusals.declare: an id is required');
  if (declared.has(id)) throw new Error(`refusals.declare: ${id} is declared twice`);
  declared.set(id, String(sentence || ''));
  return id;
}

export function fired(id) {
  if (!declared.has(id)) {
    throw new Error(`refusals.fired: ${id} is not a declared refusal - a case naming an id that does not exist is a failure, not a pass`);
  }
  firedIds.add(id);
  return id;
}

export function dump() {
  const out = {
    declared: [...declared.entries()].map(([id, sentence]) => ({ id, sentence })),
    fired: [...firedIds].sort(),
  };
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
  return out;
}

export function unfired() {
  return [...declared.keys()].filter((id) => !firedIds.has(id)).sort();
}

export function selfTest() {
  // The two reds, proved here so the module is trustworthy before any file uses it.
  let bad = 0;
  const fresh = () => { declared.clear(); firedIds.clear(); };
  fresh();
  declare('a', 'FAIL: a');
  declare('b', 'FAIL: b');
  fired('a');
  if (unfired().join(',') !== 'b') { console.log('SELF-TEST FAIL: an unfired declaration is not reported'); bad = 1; }
  else console.log('PASS self-test: a declared refusal with no case is reported as unfired');
  fresh();
  declare('a', 'FAIL: a');
  try { fired('nope'); console.log('SELF-TEST FAIL: a case naming an undeclared id did not throw'); bad = 1; }
  catch { console.log('PASS self-test: a case naming an id nobody declared throws'); }
  fresh();
  declare('a', 'FAIL: a');
  try { declare('a', 'FAIL: a again'); console.log('SELF-TEST FAIL: a duplicate id did not throw'); bad = 1; }
  catch { console.log('PASS self-test: a duplicate id throws'); }
  fresh();
  declare('a', 'FAIL: a'); fired('a');
  if (unfired().length !== 0) { console.log('SELF-TEST FAIL: a fully covered set still reports unfired'); bad = 1; }
  else console.log('PASS self-test: a declaration that a case fires is covered');
  if (bad) { console.log('SELF-TEST FAIL'); process.exit(1); }
  console.log('refusals: 4 cases, both reds and the duplicate');
  process.exit(0);
}

if (process.argv[1] && process.argv[1].endsWith('refusals.mjs')) {
  if (process.argv.includes('--self-test')) selfTest();
  else if (process.argv.includes('--dump')) dump();
}
