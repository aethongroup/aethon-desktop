#!/usr/bin/env node
// Does the catalogue a surface actually serves carry everything the source says we ship?
//
// This is the gate the todo asked for: it counts what is SERVED and fails when that is lower than the
// source, so a catalogue that quietly loses half its entries cannot pass. Counting the source alone would
// pass on the day the served copy was truncated; counting the served copy alone would pass on the day the
// source lost an app. The comparison is the check.
//
// usage: check.mjs --served FILE|URL [--source FILE]
//        check.mjs --self-test
// Exit 0 served carries at least the source, 1 it does not (and the missing entries are named), 3 the served
// document could not be read - an absence is not a pass.
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf(n); return i === -1 ? d : process.argv[i + 1]; };
const SOURCE = arg('--source', path.join(here, 'source.json'));
const SERVED = arg('--served', '');

const cannot = (why) => { console.log('NOT MEASURED: ' + why); process.exit(3); };
const fail = (why) => { console.log('FAIL: ' + why); process.exit(1); };

async function readDoc(target) {
  if (/^https?:\/\//.test(target)) {
    const res = await fetch(target, { headers: { 'user-agent': 'ident-catalogue-check' } });
    const text = await res.text();
    if (!res.ok) cannot(`${target} answered ${res.status}, so nothing was compared: ${text.slice(0, 160)}`);
    return { doc: JSON.parse(text), where: target };
  }
  if (!fs.existsSync(target)) cannot(`${target} does not exist, so nothing was compared`);
  return { doc: JSON.parse(fs.readFileSync(target, 'utf8')), where: target };
}

function compare(source, served, where) {
  const want = new Map(source.apps.map((a) => [a.id, a.operations.length]));
  const wantOps = [...want.values()].reduce((x, y) => x + y, 0);
  const got = Array.isArray(served.apps) ? served.apps : null;
  if (!got) fail(`${where} carries no apps array, so it is not a catalogue`);

  const gotIds = new Set(got.map((a) => a.id));
  const missing = [...want.keys()].filter((id) => !gotIds.has(id));
  const gotOps = got.reduce((n, a) => n + (Array.isArray(a.operations) ? a.operations.length : 0), 0);
  const thin = got
    .filter((a) => want.has(a.id))
    .map((a) => ({ id: a.id, served: (a.operations || []).length, source: want.get(a.id) }))
    .filter((x) => x.served < x.source);

  console.log(`source: ${want.size} apps, ${wantOps} operations`);
  console.log(`served: ${got.length} apps, ${gotOps} operations  (${where})`);

  if (missing.length) {
    fail(`the served catalogue is missing ${missing.length} app(s) the source carries: ${missing.join(', ')}`);
  }
  if (thin.length) {
    fail(`the served catalogue carries fewer operations than the source for: ${thin.map((t) => `${t.id} (served ${t.served}, source ${t.source})`).join(', ')}`);
  }
  if (gotOps < wantOps) fail(`the served catalogue carries ${gotOps} operations and the source carries ${wantOps}`);
  console.log(`PASS: the served catalogue carries every app and operation the source lists (${got.length} apps, ${gotOps} operations)`);
  return 0;
}

async function main() {
  if (!fs.existsSync(SOURCE)) cannot(`${SOURCE} does not exist, so there is nothing to compare against`);
  const source = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
  if (!SERVED) cannot('no --served given, so nothing was compared');
  const { doc, where } = await readDoc(SERVED);
  return compare(source, doc, where);
}

function selfTest() {
  const dir = fs.mkdtempSync('/tmp/cat-');
  const source = { apps: [{ id: 'a', name: 'A', licence: { declared: false }, operations: [{ id: 'a.one', name: 'one' }, { id: 'a.two', name: 'two' }] },
                   { id: 'b', name: 'B', licence: { declared: false }, operations: [{ id: 'b.one', name: 'one' }] }], core: [] };
  fs.writeFileSync(path.join(dir, 'source.json'), JSON.stringify(source));
  const served = (apps) => { const p = path.join(dir, `served-${Math.random().toString(36).slice(2)}.json`); fs.writeFileSync(p, JSON.stringify({ apps })); return p; };
  const run = (servedPath) => {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--source', path.join(dir, 'source.json'), '--served', servedPath], { encoding: 'utf8' });
    return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
  };
  const cases = [
    ['served carries everything', served([{ id: 'a', operations: [{ id: 'a.one' }, { id: 'a.two' }] }, { id: 'b', operations: [{ id: 'b.one' }] }]), 0, 'PASS'],
    ['served lost an app', served([{ id: 'a', operations: [{ id: 'a.one' }, { id: 'a.two' }] }]), 1, 'missing 1 app(s) the source carries: b'],
    ['served lost an operation', served([{ id: 'a', operations: [{ id: 'a.one' }] }, { id: 'b', operations: [{ id: 'b.one' }] }]), 1, 'fewer operations than the source for: a (served 1, source 2)'],
    ['served carries no apps array', served(undefined), 1, 'not a catalogue'],
  ];
  let ok = 0;
  for (const [label, p, wantCode, wantText] of cases) {
    const { code, out } = run(p);
    const good = code === wantCode && out.includes(wantText);
    if (good) ok++;
    console.log(`${good ? 'PASS' : 'FAIL'} ${label} (exit ${code})${good ? '' : ` - wanted exit ${wantCode} containing "${wantText}"`}`);
    if (!good) console.log(out.split('\n').slice(0, 4).join('\n'));
  }
  const missingFile = path.join(dir, 'does-not-exist.json');
  const { code, out } = run(missingFile);
  const good = code === 3 && out.includes('NOT MEASURED');
  if (good) ok++;
  console.log(`${good ? 'PASS' : 'FAIL'} a served document that cannot be read is NOT MEASURED (exit ${code})`);
  console.log(`catalogue check self-test: ${ok}/${cases.length + 1}`);
  return ok === cases.length + 1 ? 0 : 1;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());
main().then((c) => process.exit(c)).catch((e) => cannot(`the comparison threw: ${e.message}`));
