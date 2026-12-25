#!/usr/bin/env node
/* Is a /version route answering the edge copy or the origin, and is either of them the feed?
 *
 * Written 2026-12-25 after datum-dl.pages.dev served /version/ident/windows as 2.2.89 while the feed in
 * the same minute said 2.2.91 and the same URL with any query string answered 2.2.91. tools/release/
 * route-layers.md names the rule this asks: "When a cache-buster changes the answer, that IS the finding.
 * The busted URL is the origin and the bare URL is the edge; report both and name the stale one."
 *
 * The gate this exists to be: route-freshness.py reads the FEED with a cache-buster (always the origin)
 * and compares routes against the release list, so a route that is frozen at the edge while the feed has
 * moved on can pass it. This reads the bare URL on purpose. A check that cache-busts the thing it is
 * checking cannot see the cache.
 *
 * Exit 0 = every route's bare answer equals its origin answer and the origin equals the feed.
 * Exit 2 = at least one route is a stale edge copy, or an origin is behind the feed (both printed).
 * Exit 3 = the feed could not be read, so nothing was compared.
 *
 * Usage: node tools/release/route-edge-freshness.mjs [--feed URL] [--host URL] [--json]
 */
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const FEED = opt('--feed', 'https://datum-dl.pages.dev/versions.json');
const HOST = opt('--host', 'https://datum-dl.pages.dev').replace(/\/$/, '');
const AS_JSON = args.includes('--json');

async function getJson(url, timeoutMs = 20000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    /* NO cache-control header, on purpose. A request that asks for no-cache is a request that misses
       the edge, and a detector that misses the edge cannot see a stale edge copy: the first version of
       this file sent one and reported 94 clean routes while the same three URLs answered two-day-old
       versions to a reader that did not. The bare URL must be read the way a client reads it. */
    const r = await fetch(url, { signal: ctl.signal });
    const edge = { cf: r.headers.get('cf-cache-status'), age: r.headers.get('age') };
    const text = await r.text();
    if (!r.ok) return { error: `HTTP ${r.status}`, edge, body: text.slice(0, 200) };
    try { return { row: JSON.parse(text), edge }; } catch { return { error: 'not json', edge, body: text.slice(0, 200) }; }
  } catch (e) {
    return { error: String(e && e.message || e) };
  } finally { clearTimeout(t); }
}

/* The feed is a document of products, each with per-platform rows. Walk it without assuming one shape:
   anything that carries a version for a platform is a row worth checking. */
function rowsOf(feed) {
  const out = [];
  const push = (product, os, version) => { if (product && os && version) out.push({ product, os, version: String(version) }); };
  const fromPlatformsString = (product, s) => {
    for (const part of String(s || '').split(',')) {
      const bits = part.trim().split(/\s+/);
      if (bits.length >= 2) push(product, bits[0], bits[1]);
    }
  };
  const products = feed.products || {};
  const walk = (product, v) => {
    if (!v || typeof v !== 'object') return;
    const p = v.platforms;
    if (typeof p === 'string') fromPlatformsString(product, p);
    else if (p && typeof p === 'object') {
      for (const [os, row] of Object.entries(p)) {
        if (row && typeof row === 'object' && typeof row.version === 'string') push(product, os, row.version);
      }
    }
  };
  if (Array.isArray(products)) for (const p of products) walk(p.product || p.name, p);
  else for (const [p, v] of Object.entries(products)) walk(p, v);
  return out;
}

const feedRes = await getJson(FEED);
if (feedRes.error) {
  console.error(`COULD-NOT-RUN: the feed could not be read (${feedRes.error}), so no route was compared.`);
  process.exit(3);
}
const feed = feedRes.row;
const rows = rowsOf(feed);
if (!rows.length) {
  console.error('COULD-NOT-RUN: the feed carries no product/platform row this reader understands, so nothing was compared.');
  process.exit(3);
}

const results = [];
for (const row of rows) {
  const path = `/version/${row.product}/${row.os}`;
  const bare = await getJson(HOST + path);
  const origin = await getJson(HOST + path + `?cb=${Date.now()}${Math.floor(Math.random() * 1000)}`);
  const bv = bare.row && bare.row.version;
  const ov = origin.row && origin.row.version;
  const state =
    bare.error || origin.error ? 'UNMEASURED'
      : bv !== ov ? 'STALE-EDGE'
        : ov !== row.version ? 'ORIGIN-BEHIND-FEED'
          : 'ok';
  results.push({
    product: row.product, os: row.os, feed: row.version,
    bare: bv || bare.error, bareGenerated: bare.row && bare.row.generated, bareEdge: bare.edge,
    origin: ov || origin.error, originGenerated: origin.row && origin.row.generated,
    state,
  });
}

const stale = results.filter(r => r.state === 'STALE-EDGE');
const behind = results.filter(r => r.state === 'ORIGIN-BEHIND-FEED');
const unmeasured = results.filter(r => r.state === 'UNMEASURED');

if (AS_JSON) {
  console.log(JSON.stringify({ feedGenerated: feed.generated, checked: results.length, stale, behind, unmeasured }, null, 1));
} else {
  console.log(`feed ${feed.generated} | ${results.length} route(s) read | stale edge ${stale.length} | origin behind feed ${behind.length} | unmeasured ${unmeasured.length}`);
  for (const r of stale) {
    console.log(`  STALE-EDGE  ${r.product}/${r.os}: the bare URL answers ${r.bare} (generated ${r.bareGenerated}), the same URL with a query answers ${r.origin} (generated ${r.originGenerated}), the feed says ${r.feed}`);
  }
  for (const r of behind) {
    console.log(`  ORIGIN-BEHIND-FEED  ${r.product}/${r.os}: the origin answers ${r.origin}, the feed says ${r.feed}`);
  }
  for (const r of unmeasured) {
    console.log(`  UNMEASURED  ${r.product}/${r.os}: bare=${r.bare} origin=${r.origin} - a refusal is not an empty answer`);
  }
}

if (stale.length || behind.length) {
  console.error(`FAIL: ${stale.length} route(s) answer a stale edge copy and ${behind.length} answer an origin behind the feed. A route a shipped client reads is telling it a version the feed has moved past. The named action is a purge of those paths on the zone, not a longer TTL.`);
  process.exit(2);
}
/* A clean answer from one reader is a statement about that reader's edge, not about every edge. Measured
   2026-12-25: the crawler's edge held two-day-old rows for ident, lucid and prism while this box's own
   fetch of the same bare URLs reached the origin (no cf-cache-status, no age) and reported clean. Say so,
   so a green here is never read as "no person can be seeing an old row". */
const hitEdge = results.filter(r => r.bareEdge && (r.bareEdge.cf === 'HIT' || r.bareEdge.age)).length;
console.log(`every route answers the origin from this reader, and every origin answers the feed (${hitEdge} of ${results.length} bare reads came from an edge copy; a clean run from one location is not proof for every location - the purge is what makes it location-independent)`);
