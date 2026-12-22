#!/usr/bin/env node
// Grow the catalogue from a documented source, with the source named on every entry.
//
// The rule this tool holds itself to: an entry is a real HTTP operation or it is not added. Each operation
// carries the method and the URL it would call, so the engine can run it through the http.request node that
// already exists - the fallback stays the executor, and the catalogue is the knowledge of what to call.
// An app whose spec yields no operations is skipped rather than listed with none.
//
// Where the data comes from: apis.guru's public directory of OpenAPI specs (https://api.apis.guru/v2).
// Every app records the spec URL it was read from, so a wrong entry can be traced to its document instead of
// to a guess. The licence is whatever the spec's info.license says, and when the spec names none the app is
// recorded as declared:false - "nobody has read this vendor's licence" is a fact, and a field filled with
// "unknown" would hide it.
//
// The licence rule, written down because it is the thing that keeps this list from becoming a list of
// guesses: an app declares a licence only when the document it was read from declares one, and a grouped app
// declares one only when every spec merged into it declares the same one - one declared spec among
// twenty-seven does not make the vendor's terms known. Everything else is recorded as declared:false, which
// reads as "nobody has read this vendor's licence", and that is a fact rather than a gap to fill in.
//
// usage: import.mjs --from apis-guru [--limit N] [--start N] [--match a,b,c] [--source FILE]
//        import.mjs --from hubspot [--limit N] [--start N]
//        import.mjs --from spec --url URL --id ID [--name NAME]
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
const arg = (n, d) => { const i = process.argv.indexOf(n); return i === -1 ? d : process.argv[i + 1]; };
const SOURCE = arg('--source', path.join(here, 'source.json'));
const LIMIT = Number(arg('--limit', '25'));
const START = Number(arg('--start', '0'));
const LIST = 'https://api.apis.guru/v2/list.json';


// One vendor, one app. A person looking for AWS expects one AWS and then a choice of what to do with it, so
// the twenty-seven amazonaws.com specs become one app whose operations keep their service in the id
// (aws.acm.<operation>). The test for adding a row here is the question a person asks: would you look for
// this under one name? Operations stay separate - that is what the list is for - but the app is one.
const GROUPS = [
  { test: /^amazonaws\.com/, id: 'aws', name: 'Amazon Web Services', category: 'cloud' },
  { test: /^googleapis\.com/, id: 'google', name: 'Google APIs', category: 'productivity' },
  { test: /^azure\.com/, id: 'azure', name: 'Microsoft Azure', category: 'cloud' },
  { test: /^microsoft\.com/, id: 'microsoft', name: 'Microsoft', category: 'productivity' },
  { test: /^windows\.net/, id: 'windows', name: 'Windows APIs', category: 'system' },
  { test: /^atlassian\.com/, id: 'atlassian', name: 'Atlassian (Jira, Confluence)', category: 'productivity' },
  { test: /^xero\.com/, id: 'xero', name: 'Xero', category: 'finance' },
  { test: /^salesforce\.com/, id: 'salesforce', name: 'Salesforce', category: 'crm' },
];
const groupOf = (key) => GROUPS.find((g) => g.test.test(key)) || null;
const serviceOf = (key) => slug(key.replace(/^[^/]*\/?/, '')) || 'api';

const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const opSlug = (m, p) => slug(`${m} ${p}`) || `${m}`;

async function getJson(url, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'ident-catalogue-import' }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error('http ' + res.status);
      return await res.json();
    } catch (e) {
      if (i === tries) throw e;
      await new Promise((r) => setTimeout(r, 400 * i));
    }
  }
}

function baseUrlOf(spec) {
  if (Array.isArray(spec.servers) && spec.servers.length) {
    return String(spec.servers[0].url || '').replace(/\/+$/, '');
  }
  const scheme = Array.isArray(spec.schemes) && spec.schemes.length ? spec.schemes[0] : 'https';
  if (spec.host) return `${scheme}://${spec.host}${String(spec.basePath || '').replace(/\/+$/, '')}`;
  return '';
}

// An operation a user could actually call has to be on a public host. A spec whose server is
// http://1password.local or 127.0.0.1 describes a program running on the reader's own machine, and listing it
// in a catalogue of integrations would be an entry nobody can use - the same lie as a stub, with a URL.
function publicBase(base) {
  try {
    const u = new URL(base);
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local') || h === '127.0.0.1' || h === '0.0.0.0') return false;
    if (/^(10|127)\./.test(h) || /^192\.168\./.test(h)) return false;
    return h.includes('.');
  } catch { return false; }
}

function operationsOf(spec, appId, base) {
  const ops = [];
  const seen = new Set();
  const paths = spec.paths && typeof spec.paths === 'object' ? spec.paths : {};
  for (const [p, item] of Object.entries(paths)) {
    if (!item || typeof item !== 'object') continue;
    for (const m of ['get', 'post', 'put', 'patch', 'delete']) {
      const op = item[m];
      if (!op || typeof op !== 'object') continue;
      const name = String(op.summary || op.operationId || `${m.toUpperCase()} ${p}`).replace(/\s+/g, ' ').trim().slice(0, 90);
      // Two long paths can truncate to the same slug, and a catalogue keyed twice answers the wrong
      // operation. The id is made unique inside the app rather than silently dropped, and the path stays
      // readable in the name.
      let opId = `${appId}.${opSlug(m, p)}`;
      for (let n = 2; seen.has(opId); n++) opId = `${appId}.${opSlug(m, p)}-${n}`;
      seen.add(opId);
      ops.push({ id: opId, name, request: { method: m.toUpperCase(), url: base + p } });
      if (ops.length >= 25) return ops;
    }
  }
  return ops;
}


// HubSpot publishes a catalogue of its own OpenAPI specs at a stable URL, and each entry carries the spec
// link. One vendor, one app: the 138 API groups become operations under `hubspot.<group>.<operation>`, which
// is how a person looks for HubSpot - one HubSpot, then a choice of what to do with it.
async function importHubSpot(src, limit, start) {
  const CATALOG = 'https://api.hubapi.com/public/api/spec/v1/specs';
  const cat = await getJson(CATALOG);
  const groups = (cat.results || []).slice(start, start + limit);
  let added = 0, skipped = 0, failed = 0;
  let app = src.apps.find((a) => a.id === 'hubspot');
  const haveOp = new Set(app ? app.operations.map((o) => o.id) : []);
  for (const g of groups) {
    const versions = g.versions || [];
    // Prefer a stable version; fall back to the first one listed, and say which was read in `from`.
    const pick = versions.find((v) => /stable|ga|general/i.test(String(v.stage || ''))) || versions[0];
    if (!pick || !pick.openApi) { failed++; continue; }
    let spec;
    try { spec = await getJson(pick.openApi); } catch { failed++; continue; }
    const base = baseUrlOf(spec);
    if (!base || !publicBase(base)) { skipped++; continue; }
    const groupSlug = slug(g.group || g.name || 'api');
    const ops = operationsOf(spec, groupSlug, base).map((o) => ({
      ...o,
      id: `hubspot.${groupSlug}.${o.id.split('.').slice(1).join('.')}`,
    }));
    if (!ops.length) { skipped++; continue; }
    if (!app) {
      const lic = (spec.info && spec.info.license) || {};
      app = { id: 'hubspot', name: 'HubSpot', category: 'crm', auth: 'oauth2',
        licence: lic.name ? { declared: true, name: String(lic.name).slice(0, 80), url: lic.url || '' } : { declared: false },
        from: `hubspot catalogue ${CATALOG}`, specs: 0, operations: [] };
      src.apps.push(app);
    }
    let n = 0;
    for (const o of ops) { if (!haveOp.has(o.id)) { app.operations.push(o); haveOp.add(o.id); n++; } }
    app.specs = (app.specs || 0) + 1;
    if (n) added++;
  }
  return { added, skipped, failed, groups: groups.length };
}


// A GraphQL API is one endpoint and a schema, and that is how a growing number of vendors publish: Shopify's
// REST Admin API is legacy and new public apps must use GraphQL. So an operation here carries its query text
// and its variable names and types, and says kind:"graphql" - a caller holding it can see what it has, and the
// same http.request node executes it (POST, JSON body {query, variables}).
//
// The schema comes from the vendor's own introspection endpoint, which Shopify publishes unauthenticated at
// shopify.dev/admin-graphql-direct-proxy/<version>. Operations are generated from it, not typed by hand, and
// the query text selects __typename so it is valid against the schema without inventing a field selection.
const INTROSPECTION = `query IntrospectionQuery { __schema { queryType { name } mutationType { name }
  types { kind name fields(includeDeprecated: false) { name args { name type { kind name ofType { kind name ofType { kind name } } } } } } } }`;

async function introspect(endpoint) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'ident-catalogue-import' },
    body: JSON.stringify({ query: INTROSPECTION }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error('http ' + res.status);
  const body = await res.json();
  if (body.errors) throw new Error('introspection answered errors: ' + JSON.stringify(body.errors).slice(0, 200));
  return body.data.__schema;
}

const typeName = (t) => {
  let cur = t, suffix = '';
  while (cur) {
    if (cur.kind === 'NON_NULL') { suffix = '!'; cur = cur.ofType; continue; }
    if (cur.kind === 'LIST') { suffix = ']' + suffix; cur = cur.ofType; if (cur && cur.kind !== 'NON_NULL') suffix = '[' + suffix; continue; }
    return (cur.name || 'String') + suffix;
  }
  return 'String';
};

function graphqlOperations(schema, appId, endpoint, cap) {
  const ops = [];
  for (const [kind, typeRef] of [['query', schema.queryType], ['mutation', schema.mutationType]]) {
    if (!typeRef) continue;
    const t = schema.types.find((x) => x.name === typeRef.name);
    if (!t || !Array.isArray(t.fields)) continue;
    for (const f of t.fields) {
      const args = (f.args || []).filter((a) => a && a.name);
      const vars = args.map((a) => ({ name: a.name, type: typeName(a.type) }));
      const varDefs = vars.map((v) => `$${v.name}: ${v.type}`).join(', ');
      const call = args.map((a) => `${a.name}: $${a.name}`).join(', ');
      const query = `${kind}${varDefs ? ` (${varDefs})` : ''} { ${f.name}${call ? `(${call})` : ''} { __typename } }`;
      ops.push({
        id: `${appId}.${kind}.${slug(f.name)}`,
        name: `${kind === 'mutation' ? 'Mutation' : 'Query'}: ${f.name}`,
        kind: 'graphql',
        graphql: { endpoint, query, variables: vars },
      });
      if (ops.length >= cap) return ops;
    }
  }
  return ops;
}


/* The cases, run through the same functions the import uses. Two of these are the ones that would have let a
   bad entry in: a spec whose server is on the reader's own machine, and two long paths that truncate to one
   slug - the second is what the build refused on the first real import, which is how the collision was found. */
function selfTest() {
  const cases = [
    ['a public https base is allowed', publicBase('https://api.stripe.com') === true],
    ['a *.local host is refused', publicBase('http://1password.local/activity') === false],
    ['a loopback is refused', publicBase('http://127.0.0.1:8080/x') === false],
    ['a 10.x private address is refused', publicBase('http://10.1.2.3/x') === false],
    ['a 192.168 address is refused', publicBase('http://192.168.1.5/x') === false],
  ];
  const long = 'x'.repeat(90);
  const spec = { paths: { [`/a/${long}1`]: { get: { summary: 'one' } }, [`/a/${long}2`]: { get: { summary: 'two' } } } };
  const ops = operationsOf(spec, 'app', 'https://a.example');
  cases.push(['two long paths that truncate to one slug both survive, with unique ids',
    ops.length === 2 && new Set(ops.map((o) => o.id)).size === 2]);
  const unknown = spawnSync(process.execPath, [new URL(import.meta.url).pathname, '--from', 'nonsense'], { encoding: 'utf8' });
  cases.push(['an unknown source is refused', unknown.status === 1 && /FAIL/.test(unknown.stdout || '')]);
  let passed = 0;
  for (const [label, ok] of cases) {
    if (ok) passed++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  }
  console.log(`catalogue import self-test: ${passed}/${cases.length}`);
  return passed === cases.length ? 0 : 1;
}

async function main() {
  const from = arg('--from', '');
  const src = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
  if (from === 'hubspot') {
    const r = await importHubSpot(src, Number(arg('--limit', '20')), Number(arg('--start', '0')));
    src.apps.sort((a, b) => a.id.localeCompare(b.id));
    fs.writeFileSync(SOURCE, JSON.stringify(src, null, 1) + '\n');
    const app = src.apps.find((a) => a.id === 'hubspot');
    console.log(`hubspot: read ${r.groups} group(s), ${r.added} with operations added, ${r.skipped} skipped (no operations or a non-public server), ${r.failed} that could not be read`);
    console.log(`hubspot now: ${app ? app.operations.length : 0} operations from ${app ? app.specs : 0} spec(s)`);
    return;
  }
  // --from graphql reads the vendor's introspection endpoint and generates an operation per field, so the
  // catalogue can hold GraphQL APIs without pretending they are REST.
  if (from === 'graphql') {
    const introspectAt = arg('--endpoint', ''), id = slug(arg('--id', '')), name = arg('--name', '');
    const callEndpoint = arg('--call', ''), cap = Number(arg('--limit', '120'));
    if (!introspectAt || !id || !callEndpoint) { console.log('FAIL: --from graphql needs --endpoint (introspection), --call (the endpoint a workflow calls) and --id'); process.exit(1); }
    let schema;
    try { schema = await introspect(introspectAt); } catch (e) { console.log('NOT MEASURED: the schema could not be read from ' + introspectAt + ': ' + e.message); process.exit(3); }
    const ops = graphqlOperations(schema, id, callEndpoint, cap);
    if (!ops.length) { console.log('NOT MEASURED: the schema carries no query or mutation fields'); process.exit(3); }
    let app = src.apps.find((a) => a.id === id);
    if (!app) {
      app = { id, name: name || id, category: '', auth: 'oauth2', licence: { declared: false },
        from: `graphql introspection ${introspectAt}`, specs: 0, operations: [] };
      src.apps.push(app);
    }
    const haveOp = new Set(app.operations.map((o) => o.id));
    let n = 0;
    for (const o of ops) { if (!haveOp.has(o.id)) { app.operations.push(o); haveOp.add(o.id); n++; } }
    app.specs = (app.specs || 0) + 1;
    src.apps.sort((a, b) => a.id.localeCompare(b.id));
    fs.writeFileSync(SOURCE, JSON.stringify(src, null, 1) + '\n');
    console.log(`${id}: added ${n} graphql operation(s) from ${introspectAt}; app now ${app.operations.length} operation(s)`);
    return;
  }
  // One vendor at a time, from the vendor's own published spec. This is the path for every app apis.guru
  // does not carry: the URL is named on the command line, recorded on the app, and read again next time.
  if (from === 'spec') {
    const url = arg('--url', ''), id = slug(arg('--id', '')), name = arg('--name', '');
    if (!url || !id) { console.log('FAIL: --from spec needs --url and --id'); process.exit(1); }
    const spec = await getJson(url);
    const base = baseUrlOf(spec);
    if (!base || !publicBase(base)) { console.log(`NOT MEASURED: ${url} names no public server (${base || 'none'}), so its operations cannot be called`); process.exit(3); }
    const ops = operationsOf(spec, id, base);
    if (!ops.length) { console.log(`NOT MEASURED: ${url} carries no operations`); process.exit(3); }
    const lic = (spec.info && spec.info.license) || {};
    let app = src.apps.find((a) => a.id === id);
    if (!app) {
      app = { id, name: name || (spec.info && spec.info.title) || id, category: '', auth: '',
        licence: lic.name ? { declared: true, name: String(lic.name).slice(0, 80), url: lic.url || '' } : { declared: false },
        from: url, specs: 0, operations: [] };
      src.apps.push(app);
    }
    const haveOp = new Set(app.operations.map((o) => o.id));
    let n = 0;
    for (const o of ops) { if (!haveOp.has(o.id)) { app.operations.push(o); haveOp.add(o.id); n++; } }
    app.specs = (app.specs || 0) + 1;
    src.apps.sort((a, b) => a.id.localeCompare(b.id));
    fs.writeFileSync(SOURCE, JSON.stringify(src, null, 1) + '\n');
    console.log(`${id}: added ${n} operation(s) from ${url}; app now ${app.operations.length} operation(s) from ${app.specs} spec(s)`);
    return;
  }
  if (from !== 'apis-guru') { console.log('FAIL: --from takes apis-guru, hubspot, spec or graphql'); process.exit(1); }
  const have = new Set(src.apps.map((a) => a.id));
  const list = await getJson(LIST);
  // --match keeps the growth pointed at the apps a person would actually reach for, instead of walking the
  // alphabet. Substrings are matched against the spec key, case-insensitively.
  const match = (arg('--match', '') || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const all = Object.keys(list).sort();
  const keys = (match.length ? all.filter((k) => match.some((m) => k.toLowerCase().includes(m))) : all)
    .slice(match.length ? 0 : START, match.length ? LIMIT : START + LIMIT);
  let added = 0, skippedNoOps = 0, skippedKnown = 0, failed = 0;
  for (const key of keys) {
    const g = groupOf(key);
    const appId = g ? g.id : slug(key.replace(/\.(com|io|org|net|co|ai|dev|app|gov|edu|us|uk|de|fr|nl|se|ca|au)$/i, ''));
    if (!appId) { skippedKnown++; continue; }
    if (!g && have.has(appId)) { skippedKnown++; continue; }
    const v = list[key];
    const pv = v.versions[v.preferred];
    if (!pv || !pv.swaggerUrl) { failed++; continue; }
    let spec;
    try { spec = await getJson(pv.swaggerUrl); } catch { failed++; continue; }
    const base = baseUrlOf(spec);
    const ops = base && publicBase(base) ? operationsOf(spec, appId, base) : [];
    if (!ops.length) { skippedNoOps++; continue; }
    const info = pv.info || spec.info || {};
    const lic = info.license || {};
    const licBlock = lic.name ? { declared: true, name: String(lic.name).slice(0, 80), url: lic.url || '' } : { declared: false };
    const service = serviceOf(key);
    const prefixed = g ? ops.map((o) => ({ ...o, id: `${appId}.${service}.${o.id.split('.').slice(1).join('.')}` })) : ops;
    let app = g ? src.apps.find((a) => a.id === appId) : null;
    if (app) {
      const haveOp = new Set(app.operations.map((o) => o.id));
      let n = 0;
      for (const o of prefixed) { if (!haveOp.has(o.id)) { app.operations.push(o); haveOp.add(o.id); n++; } }
      app.specs = (app.specs || 1) + 1;
      // A grouped app declares a licence only when every spec merged into it declares the same one. One
      // declared spec among twenty does not make the vendor's terms known.
      if (!licBlock.declared || app.licence.name !== licBlock.name) app.licence = { declared: false };
      if (n) added++;
    } else {
      src.apps.push({
        id: appId,
        name: g ? g.name : String(info.title || key).slice(0, 80),
        category: g ? g.category : ((Array.isArray(info['x-apisguru-categories']) ? info['x-apisguru-categories'][0] : '') || ''),
        auth: '',
        licence: licBlock,
        from: `apis.guru ${pv.swaggerUrl}`,
        specs: 1,
        operations: prefixed,
      });
      have.add(appId);
      added++;
    }
  }
  src.apps.sort((a, b) => a.id.localeCompare(b.id));
  fs.writeFileSync(SOURCE, JSON.stringify(src, null, 1) + '\n');
  const declared = src.apps.filter((a) => a.licence && a.licence.declared).length;
  const operations = src.apps.reduce((n, a) => n + a.operations.length, 0);
  console.log(`added ${added}; skipped ${skippedKnown} already listed, ${skippedNoOps} with no operations, ${failed} that could not be read`);
  console.log(`now: apps ${src.apps.length}, operations ${operations}, licences declared ${declared}, none ${src.apps.length - declared}`);
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());

main().catch((e) => { console.log('NOT MEASURED: the import could not run: ' + e.message); process.exit(3); });
