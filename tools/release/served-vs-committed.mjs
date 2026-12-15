#!/usr/bin/env node
/* Does the site serve the tree this repository commits?
 *
 * Two surfaces drifted on 2026-12-14 and nothing said so. CORTEX served a deployment of a legacy clone
 * (build 20261214185241, 154 manifest files) while the committed tree derived vd19f94d and listed 268.
 * Al-Mahdy served a working tree that existed in no branch at all, with an id derived from bytes nobody had
 * committed. Both read green, because every check compared the live site to itself.
 *
 * So: for every product that declares a site and a committed web tree, derive the id from the tree, read the
 * id the site publishes, and say whether they are the same bytes. Per product, one line each, and a product
 * that cannot be measured says so out loud instead of being left out of the count.
 *
 * Exit 0 every measured product matches, 1 drift, 3 nothing could be measured.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
/* A child that failed says how it ended as well as what it printed: a build-id.py that exits 2 with nothing
   on either stream used to be reported here as a derivation that returned no id, which reads as a product
   problem rather than a broken call. */
import { whyFailed } from '../ci/child-failure.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const products = JSON.parse(readFileSync(path.join(here, 'products.json'), 'utf8'));

/* A product this check cannot measure is a fact to be recorded, not a third state that reads like a pass.
   The gaps file names each one with where its tree actually lives; a product that is NOT MEASURED and is
   not listed there fails, and a line that is no longer true is reported so it gets removed. */
const gapsPath = path.join(here, 'served-vs-committed.gaps.txt');
const gaps = new Map();
if (existsSync(gapsPath)) {
  for (const line of readFileSync(gapsPath, 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const [name, ...rest] = line.split('\t');
    if (name && rest.length) gaps.set(name.trim(), rest.join('\t').trim());
  }
}
const rows = [];
const derive = (product, dir) => {
  try {
    return { id: execFileSync('python3', [path.join(here, 'build-id.py'), product, '--from-tree', dir], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), why: '' };
  } catch (e) {
    return { id: '', why: whyFailed(e) };
  }
};
const served = async (site) => {
  try {
    const r = await fetch(site.replace(/\/+$/, '') + '/version.json', { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) return { id: '', why: 'HTTP ' + r.status + ' from ' + site + '/version.json' };
    const j = await r.json();
    const id = j.id || j.build || '';
    return id ? { id: String(id), why: '' } : { id: '', why: 'version.json carries no id and no build' };
  } catch (e) {
    return { id: '', why: 'could not read ' + site + '/version.json: ' + e.message };
  }
};

for (const [name, p] of Object.entries(products)) {
  if (name.startsWith('_') || !p || typeof p !== 'object') continue;
  const site = p.site || (p.web && p.web.site) || '';
  const dir = ((p.web && p.web.build && p.web.build.served) || [])[0] || '';
  if (!site && !dir) continue;                       // not a web surface
  if (!site) { rows.push({ name, verdict: 'NOT MEASURED', why: 'no site declared in products.json', derived: '', served: '' }); continue; }
  if (!dir) { rows.push({ name, verdict: 'NOT MEASURED', why: 'no committed web tree declared (web.build.served is empty)', derived: '', served: '' }); continue; }
  const d = derive(name, dir);
  const s = await served(site);
  if (!d.id) rows.push({ name, verdict: 'NOT MEASURED', why: 'derivation: ' + d.why.trim().split('\n').pop().slice(0, 120), derived: '', served: s.id });
  else if (!s.id) rows.push({ name, verdict: 'NOT MEASURED', why: s.why, derived: d.id, served: '' });
  else rows.push({ name, verdict: d.id === s.id ? 'MATCH' : 'DRIFT', why: '', derived: d.id, served: s.id });
}

/* Fold the gaps file in: known gaps stay named, and anything else that cannot be measured is a failure. */
for (const r of rows) {
  if (r.verdict !== 'NOT MEASURED') continue;
  if (gaps.has(r.name)) { r.verdict = 'KNOWN GAP'; r.why = gaps.get(r.name); }
  else r.verdict = 'UNEXPECTED GAP';
}
const stale = [];
for (const name of gaps.keys()) {
  const row = rows.find((r) => r.name === name);
  if (row && row.verdict !== 'KNOWN GAP') stale.push(name);
}
const w = Math.max(...rows.map((r) => r.name.length), 7);
for (const r of rows) {
  console.log(`${r.name.padEnd(w)}  ${r.verdict.padEnd(12)}  committed ${(r.derived || '-').padEnd(9)}  served ${(r.served || '-').padEnd(16)}${r.why ? '  ' + r.why : ''}`);
}
const measured = rows.filter((r) => r.verdict === 'MATCH' || r.verdict === 'DRIFT');
const drift = rows.filter((r) => r.verdict === 'DRIFT');
const known = rows.filter((r) => r.verdict === 'KNOWN GAP');
const unexpected = rows.filter((r) => r.verdict === 'UNEXPECTED GAP');
console.log(`\n${measured.length} measured, ${drift.length} drifted, ${known.length} known gap(s), ${unexpected.length} unexpected gap(s)`);
if (stale.length) console.log('STALE GAP: ' + stale.join(', ') + ' is listed in served-vs-committed.gaps.txt but is measurable now - remove the line');
if (!measured.length) { console.log('NOT RUN: no product could be measured, so this says nothing about any surface'); process.exit(3); }
if (unexpected.length) { console.log('UNEXPECTED GAP: ' + unexpected.map((r) => r.name).join(', ') + ' cannot be measured and the gaps file does not say why - that is a blind spot, not a pass'); process.exit(1); }
if (drift.length) { console.log('DRIFT: ' + drift.map((r) => r.name).join(', ') + ' serve bytes this repository does not commit'); process.exit(1); }
if (stale.length) process.exit(1);
console.log('every measured surface serves the tree this repository commits, and every gap is named with where its tree lives');
