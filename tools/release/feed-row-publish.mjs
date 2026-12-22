#!/usr/bin/env node
/* A publish writes a CONTRIBUTION and returns. It does not write a row and does not wait for anything.
 *
 *   node tools/release/feed-row-publish.mjs --product lucid --releases <file> [--dry-run]
 *
 * Why a contribution and not a row: a row is not what the release says. Measured 2026-12-21 by building
 * the row here and comparing all seven LUCID platforms against the generator's own rows - 0 identical,
 * 7 differing - because three things in a row are not the publish's to know:
 *   - the url is the door the generator writes, after a pass this path does not have;
 *   - checkOwed, checkedAt and checkedSha256 are facts about a link check that has not run yet;
 *   - the web row's version comes from webRowVersion (asset against the live app), not from the tag.
 * A publish that wrote a row would therefore be a second implementation of a row, which is the drift the
 * row-rules module exists to prevent. So it writes what it knows, and the materializer composes.
 *
 * The rows themselves are resolved here with the generator's own rules, from the release list the caller
 * already has, so the contribution names the same tag and asset the feed would.
 *
 * The token comes from CLOUDFLARE_API_TOKEN and the database from DATUM_FEED_DB: a token on a command
 * line is a token in a process list.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeRowRules, loadRouter, prepareReleases } from './feed-row-rules.mjs';

const arg = (n, d = '') => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes('--' + n);
const product = arg('product');
const releasesFile = arg('releases');
if (!product || !releasesFile) {
  console.error('COULD-NOT-RUN: --product and --releases are both required. Nothing was written.');
  process.exit(3);
}
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || '';
const DB = process.env.DATUM_FEED_DB || '';
const TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';

const R = await loadRouter(new URL('./datum-dl-worker/worker.js', import.meta.url).pathname,
  { readFileSync, writeFileSync, tmpdir, join, pathToFileURL });
const releases = prepareReleases(JSON.parse(readFileSync(releasesFile, 'utf8')));
if (!Array.isArray(releases)) {
  console.error('COULD-NOT-RUN: --releases is not a JSON array. Nothing was written.');
  process.exit(3);
}
const p = R.PRODUCTS[product];
if (!p) {
  console.error(`COULD-NOT-RUN: ${product} is not a product the router knows. Nothing was written.`);
  process.exit(3);
}
const rules = makeRowRules({
  router: R, products: R.PRODUCTS, label: {}, osLabel: {},
  feeds: { [p.repo || 'aethongroup/aethon-desktop']: releases },
  publicBase: 'https://aethon-dl.aethongroup.workers.dev', publicDoor: 'https://datum-dl.pages.dev',
  proxyOf: new Map(), staleHeld: [], readHeld: () => ({ held: {} }), repoDefault: 'aethongroup/aethon-desktop'
});
const rows = [];
for (const os of (R.PLATFORMS || [])) {
  const r = rules.resolveOne(product, os);
  if (!r.ok) { console.log(`  ${product}/${os}: no contribution (${r.why})`); continue; }
  rows.push([product, os, r.tag, r.file, r.sha256 || '', r.version, r.published || '']);
}
console.log(`contributions resolved for ${product}: ${rows.length}`);
for (const r of rows) console.log(`  ${r[0]}/${r[1]} ${r[5]} ${r[2]} ${r[3]}`);
if (flag('dry-run')) { console.log('--dry-run: nothing was written.'); process.exit(0); }
if (!ACCOUNT || !DB || !TOKEN) {
  console.error('COULD-NOT-RUN: CLOUDFLARE_ACCOUNT_ID, DATUM_FEED_DB and CLOUDFLARE_API_TOKEN are all required to write. Nothing was written.');
  process.exit(3);
}
const now = new Date().toISOString();
let written = 0;
for (const r of rows) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/d1/database/${DB}/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sql: 'INSERT OR REPLACE INTO feed_contributions(product,platform,tag,file,sha256,version,published,written_at) VALUES(?,?,?,?,?,?,?,?)',
      params: [...r, now]
    })
  });
  const j = await res.json();
  if (!j.success) { console.error(`FAIL: ${r[0]}/${r[1]} was not written: ${JSON.stringify(j.errors).slice(0, 300)}`); process.exit(1); }
  written++;
}
console.log(`wrote ${written} contribution(s) at ${now}; this publish is done - the materializer composes the row.`);
