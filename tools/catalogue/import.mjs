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
// usage: import.mjs --from apis-guru [--limit N] [--start N] [--source FILE]
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const arg = (n, d) => { const i = process.argv.indexOf(n); return i === -1 ? d : process.argv[i + 1]; };
const SOURCE = arg('--source', path.join(here, 'source.json'));
const LIMIT = Number(arg('--limit', '25'));
const START = Number(arg('--start', '0'));
const LIST = 'https://api.apis.guru/v2/list.json';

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

async function main() {
  if (arg('--from') !== 'apis-guru') { console.log('FAIL: --from apis-guru is the only source this tool reads'); process.exit(1); }
  const src = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
  const have = new Set(src.apps.map((a) => a.id));
  const list = await getJson(LIST);
  const keys = Object.keys(list).sort().slice(START, START + LIMIT);
  let added = 0, skippedNoOps = 0, skippedKnown = 0, failed = 0;
  for (const key of keys) {
    const appId = slug(key.replace(/\.(com|io|org|net|co|ai|dev|app|gov|edu|us|uk|de|fr|nl|se|ca|au)$/i, ''));
    if (!appId || have.has(appId)) { skippedKnown++; continue; }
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
    src.apps.push({
      id: appId,
      name: String(info.title || key).slice(0, 80),
      category: (Array.isArray(info['x-apisguru-categories']) ? info['x-apisguru-categories'][0] : '') || '',
      auth: '',
      licence: lic.name ? { declared: true, name: String(lic.name).slice(0, 80), url: lic.url || '' } : { declared: false },
      from: `apis.guru ${pv.swaggerUrl}`,
      operations: ops,
    });
    have.add(appId);
    added++;
  }
  src.apps.sort((a, b) => a.id.localeCompare(b.id));
  fs.writeFileSync(SOURCE, JSON.stringify(src, null, 1) + '\n');
  const declared = src.apps.filter((a) => a.licence && a.licence.declared).length;
  const operations = src.apps.reduce((n, a) => n + a.operations.length, 0);
  console.log(`added ${added}; skipped ${skippedKnown} already listed, ${skippedNoOps} with no operations, ${failed} that could not be read`);
  console.log(`now: apps ${src.apps.length}, operations ${operations}, licences declared ${declared}, none ${src.apps.length - declared}`);
}

main().catch((e) => { console.log('NOT MEASURED: the import could not run: ' + e.message); process.exit(3); });
