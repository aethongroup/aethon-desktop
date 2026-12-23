#!/usr/bin/env node
/* Does /latest hand out the build the document names, right now?
 *
 * /latest is resolved at request time from the document (worker.js cachedJson, 60 s by default, bypassed by
 * ?refresh=1), so a release does not need a Worker deploy to be downloadable - but each colo keeps its own
 * copy of the document, and on 2026-12-23 two observers minutes apart saw /latest/lucid/windows name 1.10.121
 * and 1.10.139 while /version named 1.10.139 throughout. A download link that quietly serves the previous
 * build is a defect nobody reports: the file arrives, it is just the wrong one.
 *
 * So this asks, per row the document states as a build: does /latest name that row's tag? It reads the
 * generation stamp the answer carries (x-dl-document-generated) and tells lag from wrong: a colo behind by
 * the row's own lifetime is lag and is reported as such; a tag that is not the document's tag is a FAIL.
 *
 * Usage: node tools/release/latest-freshness.mjs [--host URL] [--product name] [--limit N] [--json]
 * Exit: 0 every /latest names the document's tag, 1 one does not, 3 could not look.
 */
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const HOST = arg('host', 'https://aethon-dl.aethongroup.workers.dev').replace(/\/$/, '');
const PRODUCT = arg('product', '');
const LIMIT = Number(arg('limit', '0'));
const asJson = process.argv.includes('--json');
/* THE REQUEST SAYS WHICH CHECK MADE IT: this one arrived as "node" in the account's request table, a bucket
   every fetch in this repository shares. Named, it is attributable on the next reading. */
const UA = 'latest-freshness/1 (+https://github.com/aethongroup/aethon-desktop)';

let doc;
try {
  const res = await fetch('https://datum-dl.pages.dev/versions.json', { headers: { accept: 'application/json', 'user-agent': UA } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  doc = await res.json();
} catch (e) {
  console.log(`COULD-NOT-RUN: the document could not be read (${e.message}), so nothing was compared`);
  process.exit(3);
}
const docGen = String(doc.generated || '');

const rows = [];
for (const [product, p] of Object.entries(doc.products || {})) {
  if (PRODUCT && product !== PRODUCT) continue;
  for (const [os, row] of Object.entries((p && p.platforms) || {})) {
    if (!row || row.state !== 'build' || !row.tag) continue;
    rows.push({ product, os, tag: row.tag });
  }
}
const list = LIMIT > 0 ? rows.slice(0, LIMIT) : rows;

const tagOf = (loc) => {
  const m = /\/releases\/download\/([^/]+)\//.exec(loc) || /\/gh\/[^/]+\/[^/]+\/([^/]+)\//.exec(loc);
  return m ? decodeURIComponent(m[1]) : '';
};

const results = [];
for (const r of list) {
  const url = `${HOST}/latest/${r.product}/${r.os}?refresh=1`;
  let res;
  try { res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': UA }, redirect: 'manual' }); }
  catch (e) { results.push({ ...r, state: 'could-not-run', why: 'the host did not answer: ' + e.message }); continue; }
  const loc = res.headers.get('location') || '';
  const got = tagOf(loc);
  const gen = res.headers.get('x-dl-document-generated') || '';
  if (!loc) { results.push({ ...r, state: 'could-not-run', why: `HTTP ${res.status} with no location` }); continue; }
  if (got === r.tag) { results.push({ ...r, state: 'ok', got, gen }); continue; }
  results.push({ ...r, state: 'FAIL', got, gen, lag: !!gen && gen !== docGen });
}

const ok = results.filter((x) => x.state === 'ok');
const bad = results.filter((x) => x.state === 'FAIL');
const cnf = results.filter((x) => x.state === 'could-not-run');
if (asJson) console.log(JSON.stringify({ host: HOST, documentGenerated: docGen, asked: results.length, ok: ok.length, failed: bad.length, couldNotRun: cnf.length, results }, null, 2));
else {
  for (const b of bad) console.log(`FAIL ${b.product}/${b.os}: the document names ${b.tag}, and /latest hands out ${b.got || 'nothing'}${b.lag ? ` (its document copy is ${b.gen}, the site publishes ${docGen} - a colo behind)` : ''}`);
  for (const c of cnf) console.log(`could-not-run ${c.product}/${c.os}: ${c.why}`);
  console.log(`latest freshness on ${HOST}: ${results.length} rows asked against document ${docGen}, ${ok.length} current, ${bad.length} wrong, ${cnf.length} could not be asked`);
}
process.exit(bad.length ? 1 : 0);
