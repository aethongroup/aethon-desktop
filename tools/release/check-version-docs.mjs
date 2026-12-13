/* The page and the version documents must cover the feed, checked once per generation.
 *
 * On 2026-12-13 a generation published a page with nine product rows while its own feed carried ten,
 * and the worker answered /version with 503 {"error":"incomplete"} for forge, eon, cortex, alhayat and
 * almahdy while the bytes served fine. The generator now refuses to publish a page that does not carry
 * every product its feed carries (derive-downloads.mjs), which covers the page. This covers the other
 * half, which the generator cannot see: /version is answered by the worker, a separate deploy.
 *
 * Reads the deployed page and the deployed feed, then asks /version for every product the page
 * advertises with a build row. One page, one feed, one request per product.
 *
 * Usage: node tools/release/check-version-docs.mjs [--base URL] [--worker URL]
 * Exit 0 all clear, 1 a product is missing or its version document is not a clean 200, 3 the source
 * could not be read (a broken run is never a green).
 */
import process from 'node:process';

const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'https://datum-dl.pages.dev');
const WORKER = arg('worker', 'https://aethon-dl.aethongroup.workers.dev');

const EXPECTED = ['IDENT', 'PRISM', 'LUCID', 'EON', 'CORTEX', 'FORGE', 'REDLINE', 'ALMAHDY', 'NUR', 'ALHAYAT'];
const SLUG = {
  IDENT: 'ident', PRISM: 'prism', LUCID: 'lucid', EON: 'eon', CORTEX: 'cortex',
  FORGE: 'forge', REDLINE: 'redline', ALMAHDY: 'almahdy', NUR: 'nur', ALHAYAT: 'alhayat',
};

async function getJson(url, timeoutMs = 25000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'user-agent': 'check-version-docs', 'cache-control': 'no-cache' }, signal: ctl.signal });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    return { status: res.status, text, body };
  } finally {
    clearTimeout(t);
  }
}

const cb = Date.now();
const fails = [];
const couldNotRun = [];

let html = '';
try {
  const res = await fetch(`${BASE}/?cb=${cb}`, { headers: { 'user-agent': 'check-version-docs', 'cache-control': 'no-cache' } });
  html = await res.text();
} catch (e) {
  console.log(`COULD-NOT-RUN: the page could not be read (${e.message})`);
  process.exit(3);
}

let feed = null;
let build = null;
try {
  const r = await getJson(`${BASE}/build.json?cb=${cb}`);
  build = r.body;
  if (!build || !build.generated) throw new Error('build.json carried no generated stamp');
  const f = await getJson(`${BASE}/versions.json?cb=${cb}`);
  feed = f.body;
  if (!feed || !feed.products) throw new Error('versions.json carried no products');
} catch (e) {
  console.log(`COULD-NOT-RUN: the source could not be read (${e.message}), so this run cannot say which generation it judged`);
  process.exit(3);
}

console.log(`SOURCE: build.json commit ${String(build.commit || 'unknown').slice(0, 8)} generated ${build.generated}`);

const feedRows = {};
const feedUrls = {};
for (const [prod, body] of Object.entries(feed.products || {})) {
  const rows = Object.entries((body && body.platforms) || {}).filter(([, r]) => r && r.state === 'build');
  if (rows.length) feedRows[prod] = { count: rows.length, rows: Object.fromEntries(rows) };
  feedUrls[prod] = Object.fromEntries(rows.map(([plat, r]) => [plat, r && r.url]));
}
console.log(`FEED: generated ${feed.generated || 'unknown'} | ${Object.values(feedRows).reduce((a, b) => a + b.count, 0)} build row(s) over ${Object.keys(feedRows).length} product(s)`);

const shown = EXPECTED.filter((label) => new RegExp(`<h2[^>]*>([^<]* )?${label}`, 'i').test(html));
for (const label of EXPECTED) {
  if (shown.includes(label)) continue;
  const carried = (feedRows[SLUG[label]] || {}).count || 0;
  fails.push(`FAIL page: no row for ${label}` + (carried ? `, while the feed carries ${carried} build row(s) for ${SLUG[label]}` : ''));
}

/* The path that matters is the one the updaters use: /version/<product>/<os>, with the OS in the path.
   Measured 2026-12-13 13:38 EET: all 27 product/platform pairs answered 200 on both
   aethon-dl.aethongroup.workers.dev and datum-dl.pages.dev, with the version the feed carried. The
   whole-product document /version/<product> answered 503 {"error":"incomplete"} on both hosts, so an
   assertion on that path would have called a working updater broken. */
const perPlatform = {};
for (const label of EXPECTED) {
  const slug = SLUG[label];
  if (!feedRows[slug]) continue;
  for (const [plat, row] of Object.entries(feedRows[slug].rows)) {
    let r;
    try {
      r = await getJson(`${WORKER}/version/${slug}/${plat}?cb=${cb}`);
    } catch (e) {
      couldNotRun.push(`COULD-NOT-RUN: /version/${slug}/${plat} could not be read (${e.message})`);
      continue;
    }
    const doc = r.body || {};
    const serves = r.status === 200 && !doc.error;
    perPlatform[`${slug}/${plat}`] = { serves, doc };
    if (!serves) {
      fails.push(`FAIL version ${label}/${plat}: the updater's own path answered ${r.status} while the feed carries ${row.tag} - error ${doc.error || 'unknown'}`);
      continue;
    }
    const served = String(doc.version || doc.tag || '');
    const stated = String(row.version || row.tag || '');
    if (served && stated && served !== stated) {
      fails.push(`FAIL version ${label}/${plat}: the updater is told ${served} while the feed carries ${stated}`);
    }
  }
}

/* The aggregate document is printed, and it stops being informational the moment its own claim
   disagrees with what the per-platform paths serve: a document that says a platform failed while that
   platform answers 200 is telling a lie about itself, and the day something depends on it that lie
   becomes an outage. */
for (const label of EXPECTED) {
  const slug = SLUG[label];
  if (!feedRows[slug]) continue;
  let r;
  try {
    r = await getJson(`${WORKER}/version/${slug}?cb=${cb}`);
  } catch (e) {
    couldNotRun.push(`COULD-NOT-RUN: /version/${slug} could not be read (${e.message})`);
    continue;
  }
  const doc = r.body || {};
  const claims = new Set([...(Array.isArray(doc.failed) ? doc.failed : []), ...(Array.isArray(doc.absent) ? doc.absent : [])]);
  for (const [plat, entry] of Object.entries(doc.platforms || {})) {
    if (entry && entry.error) claims.add(plat);
  }
  const wrong = [...claims].filter((plat) => (perPlatform[`${slug}/${plat}`] || {}).serves);
  if (wrong.length) {
    fails.push(`FAIL aggregate /version/${slug} disagrees with its own per-platform answers: it calls ${wrong.join(', ')} unavailable or failed while /version/${slug}/<os> serves each of them`);
  } else if (r.status !== 200) {
    console.log(`INFO whole-product /version/${slug} answers ${r.status} (${doc.error || 'unknown'}); no per-platform answer contradicts it`);
  }
}

for (const line of couldNotRun) console.log(line);
if (fails.length) {
  for (const line of fails) console.log(line);
  process.exit(1);
}
if (couldNotRun.length) process.exit(3);
console.log(`OK ${shown.length} of ${EXPECTED.length} product rows present, every advertised product's version document answers clean`);
process.exit(0);
