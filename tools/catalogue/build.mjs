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
    operations: a.operations.map((o) => ({ id: o.id, name: o.name })),
  })),
  core,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
console.log(`apps ${doc.counts.apps}, operations ${doc.counts.operations}, core nodes ${doc.counts.core_nodes}, nodes ${doc.counts.nodes}`);
console.log(`licences: ${declared} declared, ${apps.length - declared} with none recorded`);
console.log(`wrote ${OUT}`);
