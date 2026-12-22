#!/usr/bin/env node
// Turn the one list of what IDENT carries into the document a surface serves, and refuse a list that cannot
// be served. The source is tools/catalogue/source.json; this writes tools/catalogue/dist/catalogue.json.
//
// What it refuses, and why each is a refusal rather than a warning:
//   - two apps with the same id, or two operations with the same id: a catalogue keyed twice answers the
//     wrong app when someone asks for one
//   - an app with no operations: an entry that connects to nothing is a stub, and the todo this serves says
//     "real and working, not a stub"
//   - a missing licence block: "declared" and "none" are different answers, and an app with neither is a
//     question nobody wrote down
//
// usage: build.mjs [--source FILE] [--out FILE]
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

const here = path.dirname(new URL(import.meta.url).pathname);
const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? dflt : process.argv[i + 1];
};
const SOURCE = arg('--source', path.join(here, 'source.json'));
const OUT = arg('--out', path.join(here, 'dist', 'catalogue.json'));

const fail = (why) => { console.log('FAIL: ' + why); process.exit(1); };
const cannot = (why) => { console.log('NOT MEASURED: ' + why); process.exit(3); };

if (!fs.existsSync(SOURCE)) cannot(`${SOURCE} does not exist, so there is no list to serve`);
let src;
try { src = JSON.parse(fs.readFileSync(SOURCE, 'utf8')); } catch (e) { cannot(`${SOURCE} is not JSON: ${e.message}`); }

/* The rules, as a function, so --self-test drives the same validation the build runs. A fixture that
   reimplements the rules proves nothing about the build; a fixture that calls validateSource() proves the
   refusal the build would raise. */
export function validateSource(src) {
const apps = Array.isArray(src.apps) ? src.apps : fail('the source carries no apps array');
const core = Array.isArray(src.core) ? src.core : fail('the source carries no core array');

const seenApp = new Set(), seenOp = new Set();
let operations = 0;
for (const a of apps) {
  if (!a.id || !a.name) fail('an app has no id or no name: ' + JSON.stringify(a).slice(0, 120));
  if (seenApp.has(a.id)) fail(`two apps share the id ${a.id}`);
  seenApp.add(a.id);
  if (!a.licence || typeof a.licence.declared !== 'boolean') {
    fail(`${a.id} has no licence block with a declared flag; "declared" and "none" are different answers and an app with neither is a question nobody wrote down`);
  }
  if (!Array.isArray(a.operations) || a.operations.length === 0) {
    fail(`${a.id} has no operations; an entry that connects to nothing is the stub this list exists to keep out`);
  }
  for (const o of a.operations) {
    if (!o.id || !o.name) fail(`${a.id} has an operation with no id or no name`);
    // An operation has to say how to call it, or it is a name with nothing behind it. Two shapes are
    // accepted, and each says which it is so a caller knows what it is holding: a REST request (method and
    // URL) or a GraphQL operation (endpoint, query text and the variables it takes).
    if (o.kind === 'graphql') {
      if (!o.graphql || !o.graphql.endpoint || !o.graphql.query || !Array.isArray(o.graphql.variables)) {
        fail(`${o.id} is marked graphql but carries no endpoint, query and variables`);
      }
    } else if (o.kind === 'native') {
      // A native operation is one the engine already implements as its own node type - the 22 nodes that
      // shipped before any import. Naming the node is what makes it callable, so the node name is required.
      if (!o.node) fail(`${o.id} is marked native but names no node`);
    } else if (!o.request || !o.request.method || !o.request.url) {
      fail(`${o.id} carries neither a request (method and url) nor a graphql block, so nothing could call it`);
    }
    if (seenOp.has(o.id)) fail(`two operations share the id ${o.id}`);
    seenOp.add(o.id);
    operations++;
  }
}
for (const c of core) {
  if (!c.id || !c.name) fail('a core node has no id or no name');
  if (seenOp.has(c.id)) fail(`a core node reuses the operation id ${c.id}`);
  seenOp.add(c.id);
}

const declared = apps.filter((a) => a.licence.declared).length;
return { apps, core, operations, declared };
}

const selfTest = () => {
  const app = (over = {}) => ({ id: 'a', name: 'A', licence: { declared: false },
    operations: [{ id: 'a.one', name: 'one', request: { method: 'GET', url: 'https://a.example/x' } }], ...over });
  const cases = [
    ['a rest operation with a method and a url', { apps: [app()], core: [] }, 0],
    ['a graphql operation with an endpoint, a query and variables',
      { apps: [app({ operations: [{ id: 'a.q', name: 'q', kind: 'graphql',
        graphql: { endpoint: 'https://a.example/graphql', query: 'query { x }', variables: [] } }] })], core: [] }, 0],
    ['a native operation naming a node the engine implements',
      { apps: [app({ operations: [{ id: 'a.n', name: 'n', kind: 'native', node: 'a.n' }] })], core: [] }, 0],
    ['an operation with none of the three shapes',
      { apps: [app({ operations: [{ id: 'a.x', name: 'x' }] })], core: [] }, 1],
    ['two apps sharing an id', { apps: [app(), app()], core: [] }, 1],
    ['an app with no operations', { apps: [app({ operations: [] })], core: [] }, 1],
    ['an app with no licence block', { apps: [app({ licence: undefined })], core: [] }, 1],
    ['a core node reusing an operation id',
      { apps: [app()], core: [{ id: 'a.one', name: 'clash' }] }, 1],
    ['a source with no apps array', { core: [] }, 1],
  ];
  let passed = 0;
  for (const [label, src, wantFail] of cases) {
    // The rules call fail() which exits the process, so each case runs in its own child with a fixture file.
    const dir = fs.mkdtempSync('/tmp/cat-build-');
    const f = path.join(dir, 'source.json');
    fs.writeFileSync(f, JSON.stringify(src));
    const r = spawnSync(process.execPath, [new URL(import.meta.url).pathname, '--source', f, '--out', path.join(dir, 'out.json')], { encoding: 'utf8' });
    const failed = r.status !== 0;
    const good = failed === (wantFail === 1);
    if (good) passed++;
    console.log(`${good ? 'PASS' : 'FAIL'} ${label} (exit ${r.status})`);
    if (!good) console.log((r.stdout || '').split('\n').slice(0, 3).join('\n'));
  }
  console.log(`catalogue build self-test: ${passed}/${cases.length}`);
  return passed === cases.length ? 0 : 1;
};

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());

const { apps, core, operations, declared } = validateSource(src);
const doc = {
  version: src.version || 1,
  generated_from: path.relative(process.cwd(), SOURCE),
  counts: {
    apps: apps.length,
    operations,
    core_nodes: core.length,
    nodes: operations + core.length,
    licences_declared: declared,
    licences_none: apps.length - declared,
  },
  apps: apps.map((a) => ({
    id: a.id, name: a.name, category: a.category || '', auth: a.auth || '',
    licence: a.licence,
    operations: a.operations.map((o) => (o.kind === 'graphql'
      ? { id: o.id, name: o.name, kind: 'graphql', graphql: o.graphql }
      : o.kind === 'native'
        ? { id: o.id, name: o.name, kind: 'native', node: o.node }
        : { id: o.id, name: o.name, kind: 'rest', request: o.request })),
  })),
  core,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
console.log(`apps ${doc.counts.apps}, operations ${doc.counts.operations}, core nodes ${doc.counts.core_nodes}, nodes ${doc.counts.nodes}`);
console.log(`licences: ${declared} declared, ${apps.length - declared} with none recorded`);
console.log(`wrote ${OUT}`);
