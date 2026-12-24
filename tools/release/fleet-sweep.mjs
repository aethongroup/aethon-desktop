#!/usr/bin/env node
/* One number for the estate: for every product and platform the document names, what the route serves,
 * what /latest hands out, and the newest published tag in that family.
 *
 * The question it answers is the standing rule's: does every product's live version match its newest
 * tested build on every platform it runs on. Three surfaces answer that question independently today -
 * /version, /latest and the generated document - and on 2026-12-12 they gave three different tags for
 * lucid/web at the same moment, none of them stale. A sweep that reads all three and the releases
 * themselves is the only way to see that as a row rather than as three lanes' separate reports.
 *
 * The family prefixes are the router's own table, parsed out of the Worker rather than copied: a second
 * copy of the families is a second opinion about what a tag belongs to.
 *
 *   node tools/release/fleet-sweep.mjs [--base https://datum-dl.pages.dev] [--token-file FILE]
 * Exit 0 when every row was measured, 3 when the release list or the document could not be read.
 */
import { readFileSync, writeSync } from 'node:fs';
import { ghJson } from './gh-budget.mjs';
import { pathToFileURL } from 'node:url';

/* A REASON PRINTED AND THEN EXITED CAN VANISH. Measured 2026-12-24: this script exited 3 with zero bytes on both
   streams when its output went to a pipe, because stdout to a pipe is asynchronous and process.exit does not wait
   for it - so every could-not-run in this file reported itself to a terminal and to nobody else. In CI, where
   stdout is always a pipe, the reason was simply gone. writeSync is the synchronous write; every exit uses it. */
function die(message) {
  writeSync(1, message.replace(/\n?$/, '\n'));
  process.exit(3);
}

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = arg('base', 'https://datum-dl.pages.dev').replace(/\/+$/, '');
const TOKEN_FILE = arg('token-file', '');
let TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
if (!TOKEN && TOKEN_FILE) { try { TOKEN = readFileSync(TOKEN_FILE, 'utf8').trim(); } catch { TOKEN = ''; } }

/* The router's product table, read from the Worker so the families are not a second copy. --worker
   exists for --self-test: a refusal nobody has watched fire is a refusal that may not work, and the
   only way to watch these fire is to point the sweep at a Worker that lacks the table it needs. */
const WORKER = arg('worker', new URL('./datum-dl-worker/worker.js', import.meta.url).pathname);
const src = readFileSync(WORKER, 'utf8');
const block = src.match(/var PRODUCTS = \{([\s\S]*?)\n\};/);
if (!block) { die('COULD-NOT-RUN: the router\'s PRODUCTS table could not be read out of worker.js, so no family is known and nothing was swept.'); }
const PRODUCTS = {};
for (const line of block[1].split('\n')) {
  const m = line.match(/^\s{2}([a-z0-9-]+):\s*\{(.*)\},?\s*$/);
  if (!m) continue;
  const entry = {};
  for (const part of m[2].split(/,\s*(?=[a-z-]+:)/)) {
    const kv = part.match(/^\s*([a-z-]+):\s*(null|\[[^\]]*\])/);
    if (!kv) continue;
    entry[kv[1]] = kv[2] === 'null' ? null : [...kv[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  }
  PRODUCTS[m[1]] = entry;
}
const familiesFor = (p, os) => {
  const e = PRODUCTS[p];
  if (!e) return null;
  if (os === 'android') return e.android || null;
  if (os === 'web') return e.web || null;
  if (os === 'mac' || os === 'mac-intel') return [...(e.mac || []), ...(e.desk || [])];
  return e.desk || null;
};
const belongs = (tag, prefix) => String(tag).startsWith(prefix);

/* --self-test: the two refusals this sweep can make before it reads anything, watched firing.
   Both exist because a sweep that cannot read the router's own tables would otherwise sweep nothing
   and print a number that looks like the estate. It runs itself against doctored copies of the
   Worker, which is the only way to see the refusal without breaking the real one. */
if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const path = await import('node:path');
  const dir = mkdtempSync(path.join(tmpdir(), 'fleet-sweep-'));
  const cases = [
    ['no PRODUCTS table', 'export const nothing = 1;\n', 'PRODUCTS table could not be read'],
    ['a PRODUCTS table and no scoreAsset', 'var PRODUCTS = {\n  eon: { desk: ["eon-desktop-v"], android: ["eon-android-v"], mac: null, web: null },\n};\n', 'scoreAsset could not be read'],
  ];
  const problems = [];
  for (const [what, body, want] of cases) {
    const file = path.join(dir, what.replace(/[^a-z]+/gi, '-') + '.js');
    writeFileSync(file, body);
    let out = '';
    let code = 0;
    try {
      out = execFileSync(process.execPath, [new URL(import.meta.url).pathname, '--worker', file], { stdio: 'pipe' }).toString();
    } catch (e) {
      code = typeof e.status === 'number' ? e.status : -1;
      out = String((e.stdout || '') + (e.stderr || ''));
    }
    if (code !== 3) problems.push(`${what}: exit ${code}, expected 3 (could not run)`);
    if (!out.includes('COULD-NOT-RUN')) problems.push(`${what}: did not say COULD-NOT-RUN: ${out.slice(0, 120)}`);
    if (!out.includes(want)) problems.push(`${what}: the sentence did not name what was missing (${want})`);
  }
  /* And the table it does read is the router's: a mac row is judged against both the mac and the
     desk families, which is the one place a second copy of this rule would silently disagree. */
  const macFams = familiesFor('lucid', 'mac');
  if (!Array.isArray(macFams) || !macFams.some((f) => f.startsWith('lucid-desktop-'))) {
    problems.push('a mac row is not judged against the desktop family: ' + JSON.stringify(macFams));
  }
  if (familiesFor('not-a-product', 'linux') !== null) problems.push('a product the router does not have was given a family list');
  if (problems.length) {
    for (const p of problems) console.error('SELFTEST FAIL: ' + p);
    process.exit(1);
  }
  console.log('selftest: a Worker with no PRODUCTS table and one with no scoreAsset both exit 3 saying COULD-NOT-RUN and naming what was missing; a mac row is judged against the mac and desk families; a product the router does not have gets no family list');
  process.exit(0);
}


/* The router's own asset scoring, lifted from the Worker rather than rewritten: a second copy of "which
   file fits this platform" would be a second opinion, and the whole point of this sweep is to compare
   opinions. scoreAsset is pure - it reads a name and an os - so the extracted source runs as-is. */
const scoreSrc = src.match(/function scoreAsset\(name, os\) \{[\s\S]*?\n\}/);
if (!scoreSrc) { die('COULD-NOT-RUN: the router\'s scoreAsset could not be read out of worker.js, so no asset fit could be judged and no row was swept.'); }
const scoreAsset = new Function(`${scoreSrc[0]}\nreturn scoreAsset;`)();
const bestAsset = (assets, os) => {
  let best = null, bestScore = 0;
  for (const name of assets || []) {
    const sc = scoreAsset(name, os);
    if (sc > bestScore) { bestScore = sc; best = name; }
  }
  return best;
};

async function getJson(url) {
  const r = await fetch(url, { headers: { 'cache-control': 'no-cache', 'user-agent': 'fleet-sweep' } });
  if (!r.ok) return { error: `HTTP ${r.status}` };
  try { return await r.json(); } catch { return { error: 'not JSON' }; }
}

const doc = await getJson(`${BASE}/versions.json?cb=${Date.now()}`);
if (doc.error) { die(`COULD-NOT-RUN: the document could not be read (${doc.error}), so nothing was swept.`); }

/* The releases themselves, so "newest published tag" is a fact and not a third opinion. */
let releases = [];
try {
  let pagedToEnd = false;
  // pagination-cap-ok: the read ends on a short page, and reaching this ceiling with a full last page is loud - it names the truncated history and refuses to report a total - so a longer list cannot pass as the whole list
  for (let page = 1; page <= 40; page++) {
    const r = await ghJson(`https://api.github.com/repos/aethongroup/aethon-desktop/releases?per_page=100&page=${page}`, { token: TOKEN });
    if (!r.ok) { die(`COULD-NOT-RUN: the release list answered ${r.status}, so the newest published tag is unknown and no row was judged.`); }
    const batch = await r.json();
    releases.push(...batch);
    if (batch.length < 100) { pagedToEnd = true; break; }
  }
  /* A FULL LAST PAGE IS NOT THE END OF THE LIST. This read pages until a page comes back short; the
     ceiling of 40 exists only so a host that always answers a full page cannot spin here forever. Reaching
     it with a full last page means the history is longer than this reader can see, and saying nothing would
     turn the oldest releases into ones that do not exist. */
  if (!pagedToEnd) die('COULD-NOT-RUN: 40 full pages of 100 releases and the list is still not read to the end, so the newest published tag is unknown and no row was judged');
} catch (e) {
  /* A MESSAGE PRINTED AND THEN EXITED CAN VANISH. Measured 2026-12-24: this catch exited 3 with zero bytes on
     both stdout and stderr, because stdout to a pipe is asynchronous and process.exit does not wait for it - the
     silent could-not-run this file exists to prevent, produced by the code that reports it. The write is
     synchronous so the reason always lands before the exit. */
  die(e && e.name === 'BudgetSpent' ? e.message : `COULD-NOT-RUN: the release list could not be read (${e && e.message}), so no row was judged.`);
}
const published = releases.filter((r) => !r.draft && !r.prerelease)
  .sort((a, b) => Date.parse(b.published_at || b.created_at) - Date.parse(a.published_at || a.created_at));

/* The newest published tag in the family that actually carries a file for this platform - the same
   question the router answers, so a route that agrees with it is not behind. A tag with no fitting asset
   is not a newer build for this platform, and calling it one is how a sweep reports thirteen defects
   where there are three. */
/* A BARE v-PREFIX IS NOT A FAMILY. Measured 2026-12-24: redline and majlis publish into their own repositories
   with plain v<version> tags, so their family prefixes here are the bare "v" - and read against this repository
   that matched the umbrella release "Desktop apps v1.8.5" for five rows of each product. Eleven of fourteen
   route-behind rows were that one mistake, which is worse than no table: a table believed once and disbelieved
   after is ignored for a month, and the three genuine rows go with it. A tag belongs to a family only if the
   family's own name is in it; when nothing can be attributed, the row says so instead of naming another
   product's version. */
const BARE_FAMILY = (f) => f === 'v' || f === '';
const UNATTRIBUTABLE = 'the newest release in this family could not be identified';
const newestFor = (p, os) => {
  const fams = familiesFor(p, os);
  if (!fams) return null;
  const named = fams.filter((f) => !BARE_FAMILY(f));
  if (!named.length) return UNATTRIBUTABLE;
  for (const r of published) {
    if (!named.some((f) => belongs(r.tag_name, f))) continue;
    const names = (r.assets || []).map((a) => a.name);
    if (bestAsset(names, os)) return r.tag_name;
  }
  return null;
};

const rows = [];
for (const [product, p] of Object.entries(doc.products || {})) {
  for (const [os, row] of Object.entries((p && p.platforms) || {})) {
    if (!row || typeof row !== 'object') continue;
    if (!row.tag && !row.file) continue;
    const version = await getJson(`${BASE}/version/${product}/${os}`);
    const latestRes = await fetch(`${BASE}/latest/${product}/${os}`, { method: 'HEAD', redirect: 'manual', headers: { 'cache-control': 'no-cache' } });
    const loc = latestRes.headers.get('location') || '';
    const parts = loc.split('?')[0].split('/').filter(Boolean);
    const latestTag = parts.length >= 2 && parts[0] !== 'latest' && parts[0] !== 'dl' ? parts[parts.length - 2] : '';
    const liveTag = version.error ? '' : String(version.tag || '');
    const newest = newestFor(product, os);
    const flags = [];
    if (newest === UNATTRIBUTABLE) flags.push('NEWEST-UNKNOWN');
    else if (newest && liveTag && liveTag !== newest) flags.push('ROUTE-BEHIND');
    if (liveTag && row.tag && row.tag !== liveTag) flags.push('DOC-BEHIND');
    if (liveTag && latestTag && latestTag !== liveTag) flags.push('LATEST-DISAGREES');
    rows.push({ product, os, liveTag, latestTag, newest, docTag: row.tag || '', stale: version.stale === true, savedAt: version.saved_at || '', flags });
  }
}

console.log(`document generated ${doc.generated || 'unknown'} (staleAfter ${doc.staleAfter || 'unknown'}); ${published.length} published release(s) read`);
console.log('product/os'.padEnd(26), 'route'.padEnd(34), 'newest published'.padEnd(34), 'latest'.padEnd(34), 'flags');
for (const r of rows) {
  console.log(
    `${(r.product + '/' + r.os).padEnd(26)} ${(r.liveTag || '-').padEnd(34)} ${(r.newest === UNATTRIBUTABLE ? 'unattributable' : (r.newest || '-')).padEnd(34)} ${(r.latestTag || '-').padEnd(34)} ${r.flags.join(',') || 'ok'}${r.stale ? '  LAST-GOOD since ' + (r.savedAt || '?') : ''}`,
  );
}
const count = (f) => rows.filter((r) => r.flags.includes(f)).length;
const stale = rows.filter((r) => r.stale).length;
console.log(`\n${rows.length} row(s): ${rows.filter((r) => !r.flags.length).length} ok, ${count('ROUTE-BEHIND')} route behind the newest published tag, ${count('NEWEST-UNKNOWN')} whose newest release could not be attributed to its family, ${count('DOC-BEHIND')} document behind the route, ${count('LATEST-DISAGREES')} /latest disagreeing with /version, ${stale} served from the router's own cache`);
