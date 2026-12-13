#!/usr/bin/env node
/* Does the route a person gets name the row the feed published?
 *
 * This is the proof the site never had. On 2026-12-13 a generation served prism/android 1.0.124, wrote
 * the /latest rule for it, deployed, and datum-dl.pages.dev/latest/prism/android still answered v1.0.122
 * - because downloads/_worker.js runs in advanced mode, takes every request before _redirects is
 * consulted, and answers /latest by proxying a different deployment's table. Nothing failed: the rule
 * was correct, the deploy was correct, and the route was somebody else's answer.
 *
 * A comparison made before the deploy cannot see that, because it asks a proxy. This asks the live
 * route and holds it to the feed the same deployment serves:
 *
 *   for every row in <site>/versions.json that names a file, fetch <site>/latest/<product>/<os> and
 *   require the Location to name the same tag and file as the row.
 *
 * Exit: 0 every route names its row. 1 at least one route names a different file (or does not answer
 * with a redirect at all). 3 the feed or the site could not be read - COULD-NOT-MEASURE, never a pass.
 *
 * usage: prove-route-from-feed.mjs [--site https://datum-dl.pages.dev] [--feed URL] [--only prism/android]
 */
const arg = (name, dflt = null) => {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};

const SITE = (arg('site', 'https://datum-dl.pages.dev') || '').replace(/\/+$/, '');
const FEED = arg('feed', SITE + '/versions.json');
const ONLY = arg('only', null);
const TIMEOUT_MS = Number(arg('timeout', '20000')) || 20000;

/* The same shape the generator uses: a tag and a file, however the URL is spelled. A router answers a
   relative /gh path, a feed row an absolute one, and both are the same build. */
function shape(u) {
  const s = String(u || '');
  const m = /\/releases\/download\/([^/]+)\/(.+)$/.exec(s) || /\/gh\/[^/]+\/[^/]+\/([^/]+)\/(.+)$/.exec(s);
  return m ? decodeURIComponent(m[1]) + '/' + m[2].split('/').map(decodeURIComponent).join('/') : s;
}

async function read(url, init) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal, redirect: 'manual' });
    return res;
  } finally {
    clearTimeout(t);
  }
}

let feed;
try {
  const res = await read(FEED + (FEED.includes('?') ? '&' : '?') + 't=' + Date.now());
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  feed = await res.json();
} catch (e) {
  console.error(`COULD-NOT-RUN: the feed at ${FEED} could not be read (${(e && e.message) || e}), so no route was compared. This is not a pass.`);
  process.exit(3);
}
if (!feed || !feed.products) {
  console.error(`COULD-NOT-RUN: ${FEED} answered, and carries no products map, so no route was compared. This is not a pass.`);
  process.exit(3);
}

const rows = [];
for (const [product, body] of Object.entries(feed.products)) {
  for (const [os, row] of Object.entries((body && body.platforms) || {})) {
    if (!row || !row.url || !row.sha256) continue;      // a row that names no file has no route to prove
    if (ONLY && `${product}/${os}` !== ONLY) continue;
    rows.push({ product, os, row });
  }
}
if (!rows.length) {
  console.error(`COULD-NOT-RUN: the feed names no row with a file${ONLY ? ` for ${ONLY}` : ''}, so there was nothing to prove. This is not a pass.`);
  process.exit(3);
}

let bad = 0, agreed = 0, unreadable = 0;
for (const { product, os, row } of rows) {
  const route = `${SITE}/latest/${product}/${os}`;
  let res;
  try {
    res = await read(route, { method: 'HEAD' });
  } catch (e) {
    console.error(`COULD-NOT-RUN: ${route} could not be read (${(e && e.message) || e}), so this row is not a verdict.`);
    unreadable++;
    continue;
  }
  const loc = res.headers.get('location');
  if (![301, 302, 303, 307, 308].includes(res.status) || !loc) {
    console.error(`MISMATCH ${product}/${os}: the feed names ${row.tag}, and ${route} answered ${res.status}${loc ? ' with ' + loc : ' with no Location'} instead of a redirect to it.`);
    bad++;
    continue;
  }
  if (shape(loc) !== shape(row.url)) {
    console.error(`MISMATCH ${product}/${os}: the feed serves ${shape(row.url)}, and the live route answers ${shape(loc)}. The row and the route are published by different answers, and the person gets the route.`);
    bad++;
    continue;
  }
  agreed++;
}

console.log(`routes proved from the feed: ${agreed} agree, ${bad} name a different file, ${unreadable} could not be read (of ${rows.length} row(s) that name a file, feed generated ${feed.generated || 'unknown'})`);
if (unreadable) {
  console.error('COULD-NOT-RUN: at least one route could not be read, so this run does not claim every route agrees.');
  process.exit(unreadable && !bad ? 3 : 1);
}
if (bad) {
  console.error(`FAIL: ${bad} live route(s) do not name the row the feed serves. A deploy that publishes a row and a route which answers something else is the defect this proves, not a lag.`);
  process.exit(1);
}
console.log('every live route names the row the feed serves');
process.exit(0);
