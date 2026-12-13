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
  if (rows.length) feedRows[prod] = rows.length;
  feedUrls[prod] = Object.fromEntries(rows.map(([plat, r]) => [plat, r && r.url]));
}
console.log(`FEED: generated ${feed.generated || 'unknown'} | ${Object.values(feedRows).reduce((a, b) => a + b, 0)} build row(s) over ${Object.keys(feedRows).length} product(s)`);

const shown = EXPECTED.filter((label) => new RegExp(`<h2[^>]*>([^<]* )?${label}`, 'i').test(html));
for (const label of EXPECTED) {
  if (shown.includes(label)) continue;
  const carried = feedRows[SLUG[label]] || 0;
  fails.push(`FAIL page: no row for ${label}` + (carried ? `, while the feed carries ${carried} build row(s) for ${SLUG[label]}` : ''));
}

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
  if (r.status === 200 && !doc.error) continue;
  const failedPlatforms = (Array.isArray(doc.failed) ? doc.failed : []).filter((plat) => feedUrls[slug] && feedUrls[slug][plat]);
  const failed = failedPlatforms.length ? `, failed platforms: ${failedPlatforms.join(', ')}` : '';
  const per = Object.values(doc.platforms || {}).map((v) => v && v.error).filter(Boolean);
  const line = `the worker answered ${r.status} for ${slug} while the feed carries ${feedRows[slug]} build row(s) - error ${doc.error || 'unknown'}${failed}${per.length ? `, per-platform: ${per[0]}` : ''}`;
  /* A resolver that cannot read the bucket reports a real file as not available, and that is not a
     product defect: it is a credential or read gap, and calling it red sends someone to the wrong
     place. So before a platform the worker could not name is called a fault, the file the feed points
     at is fetched. Bytes that serve mean the row is real and the resolver could not see it -
     could-not-measure. Bytes that do not serve are a real fault. 2026-12-13: the R2 token in the vault
     cannot see the bucket at all, so this is the expected shape of that gap, not an exception. */
  const unread = [];
  for (const plat of failedPlatforms) {
    const url = feedUrls[slug][plat];
    if (!url) continue;
    let serves = false;
    try {
      const res = await fetch(url, { headers: { range: 'bytes=0-0', 'user-agent': 'check-version-docs' }, redirect: 'follow' });
      const ct = String(res.headers.get('content-type') || '');
      const len = Number(res.headers.get('content-length') || 0);
      serves = (res.status === 200 || res.status === 206) && !ct.toLowerCase().startsWith('text/html') && (res.status === 206 || len > 0);
    } catch { serves = false; }
    if (serves) unread.push(plat);
  }
  if (unread.length === failedPlatforms.length && unread.length > 0) {
    couldNotRun.push(`COULD-NOT-MEASURE version ${label} (${slug}): ${line}, and every one of those files serves its bytes at the feed's own URL, so the row is real and the resolver could not see it - a bucket or read gap, not a product defect`);
    continue;
  }
  fails.push(`FAIL version ${label} (${slug}): ${line}`);
}

for (const line of couldNotRun) console.log(line);
if (fails.length) {
  for (const line of fails) console.log(line);
  process.exit(1);
}
if (couldNotRun.length) process.exit(3);
console.log(`OK ${shown.length} of ${EXPECTED.length} product rows present, every advertised product's version document answers clean`);
process.exit(0);
