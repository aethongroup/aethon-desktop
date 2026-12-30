#!/usr/bin/env node
/* The coverage record, derived instead of typed.
 *
 * WHY THIS EXISTS. tools/release/platform-coverage.json is a hand-maintained file that a checker reads,
 * and its own note offered a "declared split" as the way to make a version difference acceptable. That
 * turned lag into design: the file could excuse the very rows it was written to catch, and on 2026-12-30
 * its split entries were emptied by hand for exactly that reason. A record a person types, that a check
 * reads as permission, is a declaration outranking live state.
 *
 * WHAT THIS DOES INSTEAD. It reads two things and writes one:
 *   1. tools/release/platforms.policy.json - the declared platform list per product. Policy only: which
 *      platforms a product ships on. It cannot state a version, a split, or a reason.
 *   2. the live feed (versions.json) - what each platform actually carries.
 * and it writes the coverage record it measured: per product, per declared platform, the version carried,
 * the newest version that product carries on any of its own platforms, whether the row is behind, and how
 * far behind in the feed's own release order when the feed gives us an order to count against.
 *
 * WHAT IT REFUSES TO DO. It never invents a count. "Behind by 61 builds" is only printed when the caller
 * supplies the release history (--releases) that contains the versions in between; otherwise it prints the
 * two versions and the dates and says the count was not measured. It also never accepts a reason: there is
 * no field for one. A product that genuinely does not ship on a platform is expressed by removing that
 * platform from the policy file, which is a fact about the product, not an excuse about a row.
 *
 * usage:
 *   node tools/release/coverage-report.mjs                 # compare, print, exit 1 if any row is behind
 *   node tools/release/coverage-report.mjs --write         # also write tools/release/platform-coverage.derived.json
 *   node tools/release/coverage-report.mjs --feed FILE --policy FILE --releases FILE --now ISO --json
 * exit: 0 every declared row carries the product's newest version; 1 at least one row is behind or absent;
 *       3 the comparison could not be made (feed unreadable, policy unreadable, feed carries no products).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

const FEED = opt('--feed', process.env.FEED_URL || 'https://datum-dl.pages.dev/versions.json');
const POLICY = opt('--policy', path.join(HERE, 'platforms.policy.json'));
const RELEASES = opt('--releases', '');
const NOW = opt('--now', new Date().toISOString());
const WRITE = flag('--write');
const OUT = opt('--out', path.join(HERE, 'platform-coverage.derived.json'));
const AS_JSON = flag('--json');

const die = (msg) => { console.error(`COULD-NOT-RUN: ${msg}`); process.exit(3); };

let policy;
try { policy = JSON.parse(fs.readFileSync(POLICY, 'utf8')); }
catch (e) { die(`the declared platform list at ${POLICY} could not be read (${e.message}), so no product was compared`); }
if (!policy.products || !Object.keys(policy.products).length) die(`${POLICY} declares no products, so there was nothing to compare`);

let feed;
try {
  if (/^https?:/.test(FEED)) {
    const r = await fetch(FEED, { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    feed = await r.json();
  } else {
    feed = JSON.parse(fs.readFileSync(FEED, 'utf8'));
  }
} catch (e) { die(`the feed at ${FEED} could not be read (${e.message}), so no product's platforms were compared`); }
if (!feed.products || !Object.keys(feed.products).length) die(`the feed at ${FEED} carries no products, so there was nothing to compare`);

/* Version order. Numeric per dot-segment, so 1.10.184 is above 1.9.7 and 5.162.26 above 5.162.9. A version
 * that is not all-numeric is compared as a string and flagged, rather than silently sorting to the bottom. */
const numeric = (v) => /^\d+(\.\d+)*$/.test(String(v));
const cmp = (a, b) => {
  if (numeric(a) && numeric(b)) {
    const A = String(a).split('.').map(Number), B = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(A.length, B.length); i++) {
      const d = (A[i] || 0) - (B[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }
  return String(a) > String(b) ? 1 : String(a) < String(b) ? -1 : 0;
};

let releaseOrder = null;
if (RELEASES) {
  try {
    const rel = JSON.parse(fs.readFileSync(RELEASES, 'utf8'));
    const list = Array.isArray(rel) ? rel : rel.releases || [];
    releaseOrder = new Map();
    for (const r of list) {
      const v = (r.version || (r.tag_name || '').match(/(\d+(?:\.\d+)+)/)?.[1] || '').trim();
      if (v) releaseOrder.set(`${r.product || ''}:${v}`, (r.published_at || r.published || ''));
    }
  } catch (e) { die(`the release history at ${RELEASES} could not be read (${e.message}), so no row could be counted in builds`); }
}

const rows = [];
const problems = [];
const products = feed.products;

for (const [name, rule] of Object.entries(policy.products)) {
  if (name.startsWith('_')) continue;
  const p = products[name];
  if (!p) { problems.push({ product: name, platform: '*', state: 'absent-from-feed', detail: 'declared in the policy file and absent from the feed' }); continue; }
  const pl = p.platforms || {};
  const declared = rule.platforms || [];
  /* linux-deb is built from linux, so it is held to linux's number rather than counted as a platform of its
   * own. web deploys on its own cadence and its number is the page's, not the package's. Both rules were
   * found by the checker this replaces, and they are facts about the packages, not exceptions for a row. */
  const comparable = declared.filter((k) => k !== 'web' && k !== 'linux-deb');
  const carried = comparable.filter((k) => pl[k] && pl[k].version);
  const versions = carried.map((k) => pl[k].version);
  const newest = versions.length ? versions.reduce((a, b) => (cmp(b, a) > 0 ? b : a)) : null;

  for (const plat of declared) {
    const cell = pl[plat] || {};
    const v = cell.version || null;
    let state, detail = '';
    if (plat === 'linux-deb') {
      const linux = pl.linux && pl.linux.version;
      if (!v) state = 'absent';
      else if (linux && v !== linux) { state = 'derived-disagrees'; detail = `linux-deb ${v} but linux ${linux}, and the deb is built from linux`; }
      else state = 'in-step';
    } else if (plat === 'web') {
      state = v ? 'own-cadence' : 'absent';
      detail = v ? `the page carries ${v}, which is its own number` : '';
    } else if (!v) {
      state = 'absent';
      detail = 'declared for this product and the feed carries no version for it';
    } else if (newest && cmp(v, newest) < 0) {
      state = 'behind';
      detail = `${v} against ${newest} on this product's own newest platform`;
    } else state = 'in-step';

    let behindBy = null;
    if (state === 'behind' && releaseOrder) {
      const order = [...releaseOrder.entries()]
        .filter(([k]) => k.startsWith(`${name}:`))
        .map(([k, at]) => [k.slice(name.length + 1), at])
        .filter(([rv]) => numeric(rv));
      if (order.length) {
        const between = order.filter(([rv]) => cmp(rv, v) > 0 && cmp(rv, newest) < 0);
        behindBy = between.length;
      }
    }
    rows.push({
      product: name, platform: plat, version: v, newest: plat === 'web' || plat === 'linux-deb' ? null : newest,
      state, behind_by_builds: behindBy,
      published: cell.published || null, detail,
    });
  }
}

const behind = rows.filter((r) => r.state === 'behind' || r.state === 'absent' || r.state === 'derived-disagrees');
const byProduct = {};
for (const r of rows) {
  byProduct[r.product] = byProduct[r.product] || { in_step: true, behind: [] };
  if (r.state === 'behind' || r.state === 'absent' || r.state === 'derived-disagrees') {
    byProduct[r.product].in_step = false;
    byProduct[r.product].behind.push(`${r.platform} ${r.version || 'absent'}${r.newest ? ` (newest ${r.newest})` : ''}`);
  }
}
const inStep = Object.entries(byProduct).filter(([, v]) => v.in_step).map(([k]) => k).sort();

const record = {
  _generated_by: 'tools/release/coverage-report.mjs',
  generated_at: NOW,
  feed: FEED,
  feed_generated: feed.generated || feed.generated_at || null,
  policy: path.basename(POLICY),
  _meaning: 'Derived, never typed. A row is in step when its version equals the newest version its own product carries on any platform it ships. There is no field for a reason: a product that does not ship on a platform says so by not declaring it.',
  counts: { products: Object.keys(byProduct).length, rows: rows.length, behind: behind.length, products_in_step: inStep.length },
  products_in_step: inStep,
  rows,
  problems,
};

if (AS_JSON) console.log(JSON.stringify(record, null, 1));
else {
  for (const r of rows) {
    if (r.state === 'in-step' || r.state === 'own-cadence') continue;
    const n = r.behind_by_builds === null ? '' : ` [${r.behind_by_builds} builds between]`;
    console.log(`${r.product} ${r.platform}: ${r.state.toUpperCase()} - ${r.detail}${n}`);
  }
  for (const p of problems) console.log(`${p.product} ${p.platform}: ${p.state.toUpperCase()} - ${p.detail}`);
  console.log('');
  console.log(`feed generation ${record.feed_generated}; ${record.counts.rows} declared rows across ${record.counts.products} products; ${inStep.length} product(s) in step with themselves: ${inStep.join(', ') || 'none'}; ${behind.length} row(s) behind${problems.length ? `; ${problems.length} product(s) declared and absent from the feed` : ''}.`);
  if (!releaseOrder) console.log('build counts were not measured: no --releases file was supplied, so each row names its two versions and nothing else.');
}

if (WRITE) {
  fs.writeFileSync(OUT, JSON.stringify(record, null, 1) + '\n');
  if (!AS_JSON) console.log(`wrote ${OUT}`);
}
/* A product declared here and missing from the feed is a failure too: it is the case where the record and
 * the measurement disagree about what exists, and a silent pass there is how a product leaves the page. */
process.exit(behind.length || problems.length ? 1 : 0);
