#!/usr/bin/env node
// Which products have a page version that no desktop leg has built?
//
// WHY. On 2026-12-25 this lane found by accident that CORTEX's page was at 5.162.31 while the newest
// cortex-desktop release was 5.162.26 - a desktop two days and five page versions behind, with nothing in
// the fleet saying so. It was found by reading five pages of releases by hand after a gate run failed on a
// version that did not exist. A question that can only be answered by hand is a question nobody asks, so it
// is a command now.
//
// WHAT IT PRINTS. One row per product: the version its page serves, the newest PUBLISHED release of each
// desktop tag family it declares, and the gap. A draft is not published and does not count - a build nobody
// can download is not a build that shipped.
//
// WHAT IT REFUSES. A page it cannot read, or a release list it cannot read, is COULD-NOT-RUN for that
// product - never a clean row. A table with a hole in it read as a table of passes is the defect this
// repository keeps paying for.
//
//   node tools/release/page-vs-desktop-versions.mjs --map tools/release/page-versions.json
//   node tools/release/page-vs-desktop-versions.mjs --map ... --json
//
// The map is a file, not a guess: product -> page host and the desktop tag prefixes that product publishes
// under. It is the one thing here that has to be kept current, and it is a file so that a wrong host is one
// line to fix rather than a rule buried in code.
//
// Exits 0 when every product's desktop has built its page version, 1 when at least one has not (the gap is
// the finding, and a finding is what this exists to produce), 3 when a product could not be measured at all.
import { readFileSync } from 'node:fs';

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return dflt;
  const v = process.argv[i + 1];
  return v === undefined ? dflt : v;
}
const mapPath = arg('map', '');
const jsonOut = process.argv.includes('--json');
// Both bases exist so the self-test can serve them from a local socket: a check that can only run against
// the live sites is a check nobody runs before trusting it.
const pageBase = arg('page-base', '');
const apiBase = arg('api-base', 'https://api.github.com').replace(/\/+$/, '');
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';

if (!mapPath) { console.log('COULD-NOT-RUN: no --map was given, so there is no product list and nothing was measured'); process.exit(3); }
let map;
try { map = JSON.parse(readFileSync(mapPath, 'utf8')); } catch (e) {
  console.log(`COULD-NOT-RUN: ${mapPath} could not be read (${e.code || e.message}), so nothing was measured`); process.exit(3);
}
const products = Object.entries(map).filter(([k]) => !k.startsWith('_'));
if (!products.length) { console.log(`COULD-NOT-RUN: ${mapPath} names no products, so nothing was measured`); process.exit(3); }

const ver = (s) => {
  const m = /(\d+\.\d+(?:\.\d+)?)/.exec(s || '');
  return m ? m[1].split('.').map(Number) : null;
};
const cmp = (a, b) => {
  const A = ver(a), B = ver(b);
  if (!A || !B) return null;
  for (let i = 0; i < Math.max(A.length, B.length); i += 1) {
    const x = A[i] || 0, y = B[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
};

async function pageVersion(host) {
  const url = pageBase ? `${pageBase}/${host}/version.json` : `https://${host}/version.json`;
  const r = await fetch(url, { headers: { 'user-agent': 'instinct-page-vs-desktop' } });
  if (!r.ok) return { error: `the page answered HTTP ${r.status}` };
  const j = await r.json().catch(() => null);
  if (!j || !j.version) return { error: 'the page served a version.json with no version' };
  return { version: String(j.version) };
}

async function newestPublished(prefix) {
  const out = [];
  for (let page = 1; page <= 5; page += 1) {
    const r = await fetch(`${apiBase}/repos/aethongroup/aethon-desktop/releases?per_page=100&page=${page}`, {
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        accept: 'application/vnd.github+json',
        'user-agent': 'instinct-page-vs-desktop',
      },
    });
    if (!r.ok) return { error: `the release list answered HTTP ${r.status}` };
    const batch = await r.json();
    if (!Array.isArray(batch) || !batch.length) break;
    for (const rel of batch) {
      if (rel.draft) continue;                       // a draft is not a build anybody can download
      if (!rel.tag_name.startsWith(prefix)) continue;
      out.push(rel.tag_name);
    }
    if (batch.length < 100) break;
  }
  let best = '';
  for (const tag of out) if (!best || (cmp(tag, best) || 0) > 0) best = tag;
  return { newest: best, count: out.length };
}

const rows = [];
let couldNotRun = 0;
for (const [product, spec] of products) {
  const host = spec.page_host || '';
  const families = Array.isArray(spec.desktop_tags) ? spec.desktop_tags : [];
  const row = { product, page: '', desktop: {}, gap: '', note: '' };
  if (!host || !families.length) {
    row.gap = 'COULD-NOT-RUN';
    row.note = `the map declares ${host ? 'no desktop tag family' : 'no page host'}, so nothing was measured`;
    couldNotRun += 1;
    rows.push(row);
    continue;
  }
  const p = await pageVersion(host);
  if (p.error) { row.gap = 'COULD-NOT-RUN'; row.note = `${host}: ${p.error}`; couldNotRun += 1; rows.push(row); continue; }
  row.page = p.version;
  let unreadable = 0;
  for (const fam of families) {
    const n = await newestPublished(fam.prefix);
    if (n.error) { row.desktop[fam.name] = 'COULD-NOT-RUN'; row.note = `${fam.prefix}: ${n.error}`; unreadable += 1; continue; }
    row.desktop[fam.name] = n.newest ? n.newest.replace(fam.prefix, '') : 'none published';
  }
  if (unreadable) { row.gap = 'COULD-NOT-RUN'; couldNotRun += 1; rows.push(row); continue; }
  // The gap is per family: a product whose windows leg has built the page version and whose mac leg has not
  // is not a pass, and it is not one number either.
  const behind = Object.entries(row.desktop).filter(([, v]) => v === 'none published' || (cmp(v, row.page) || 0) < 0);
  row.gap = behind.length ? `behind: ${behind.map(([k, v]) => `${k} ${v}`).join(', ')}` : 'current';
  rows.push(row);
}

if (jsonOut) {
  console.log(JSON.stringify({ rows, couldNotRun }, null, 1));
} else {
  const w = (s, n) => String(s).padEnd(n).slice(0, n);
  console.log(`${w('product', 18)}${w('page', 12)}${w('desktop', 34)}gap`);
  for (const r of rows) {
    const d = Object.entries(r.desktop).map(([k, v]) => `${k} ${v}`).join(' ');
    console.log(`${w(r.product, 18)}${w(r.page || '-', 12)}${w(d || '-', 34)}${r.gap}${r.note ? ` (${r.note})` : ''}`);
  }
  const behindCount = rows.filter((r) => r.gap.startsWith('behind')).length;
  console.log(`\n${rows.length} product(s): ${behindCount} behind, ${rows.filter((r) => r.gap === 'current').length} current, ${couldNotRun} could not be measured`);
}

if (couldNotRun) { console.log('COULD-NOT-RUN: at least one product was not measured, so this table is not a clean one'); process.exit(3); }
if (rows.some((r) => r.gap.startsWith('behind'))) process.exit(1);
process.exit(0);
