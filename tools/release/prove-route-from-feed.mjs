#!/usr/bin/env node
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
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
 * with a redirect at all). 3 the feed or a route could not be read - COULD-NOT-MEASURE, never a pass.
 *
 * usage: prove-route-from-feed.mjs [--site https://datum-dl.pages.dev] [--feed URL] [--only prism/android]
 *        prove-route-from-feed.mjs --self-test
 */

/* The same shape the generator uses: a tag and a file, however the URL is spelled. A router answers a

   relative /gh path, a feed row an absolute one, and both are the same build. */
export function shape(u) {
  const s = String(u || '');
  const m = /\/releases\/download\/([^/]+)\/(.+)$/.exec(s) || /\/gh\/[^/]+\/[^/]+\/([^/]+)\/(.+)$/.exec(s);
  return m ? decodeURIComponent(m[1]) + '/' + m[2].split('/').map(decodeURIComponent).join('/') : s;
}

const HOP = [301, 302, 303, 307, 308];

/* Which side is older, in words a reader does not have to work out. "Mismatch" is one sentence for two
   different failures and they hurt different people:
     the route is behind the feed  - a person following /latest gets an old build now;
     the feed is behind the route  - a person following the feed downloads an old build until it catches up.
   Same underlying lag, different reader, so the line says which. */
function versionOf(text) {
  const m = /v?(\d+(?:\.\d+)*)/.exec(String(text || ''));
  return m ? m[1] : null;
}
function cmpVersions(a, b) {
  if (!a || !b) return null;
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/* The whole check, with the network passed in so it can be driven from planted input. Returns the
   counts, the exit the CLI would use, and the lines a reader would see - one function, so the self-test
   and the real run cannot drift apart. */
export async function proveRoutes({ site, feed, only = null, fetchImpl = fetch, sink = console, timeoutMs = 20000 }) {
  const lines = [];
  const say = (s) => { lines.push(s); return s; };
  const read = async (url, init) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try { return await fetchImpl(url, { ...init, signal: ctl.signal, redirect: 'manual' }); }
    finally { clearTimeout(t); }
  };

  let body;
  try {
    const res = await read(feed + (feed.includes('?') ? '&' : '?') + 't=' + Date.now());
    if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : 'no answer'}`);
    body = await res.json();
  } catch (e) {
    sink.error(say(`COULD-NOT-RUN: the feed at ${feed} could not be read (${(e && e.message) || e}), so no route was compared. This is not a pass.`));
    return { agreed: 0, bad: 0, unreadable: 0, total: 0, exit: 3, lines };
  }
  if (!body || !body.products) {
    sink.error(say(`COULD-NOT-RUN: ${feed} answered, and carries no products map, so no route was compared. This is not a pass.`));
    return { agreed: 0, bad: 0, unreadable: 0, total: 0, exit: 3, lines };
  }

  const rows = [];
  for (const [product, pb] of Object.entries(body.products)) {
    for (const [os, row] of Object.entries((pb && pb.platforms) || {})) {
      if (!row || !row.url || !row.sha256) continue;      // a row that names no file has no route to prove
      if (only && `${product}/${os}` !== only) continue;
      rows.push({ product, os, row });
    }
  }
  if (!rows.length) {
    sink.error(say(`COULD-NOT-RUN: the feed names no row with a file${only ? ` for ${only}` : ''}, so there was nothing to prove. This is not a pass.`));
    return { agreed: 0, bad: 0, unreadable: 0, total: 0, exit: 3, lines };
  }

  let bad = 0, agreed = 0, unreadable = 0;
  for (const { product, os, row } of rows) {
    const route = `${site}/latest/${product}/${os}`;
    let res;
    try {
      res = await read(route, { method: 'HEAD' });
    } catch (e) {
      sink.error(say(`COULD-NOT-RUN: ${route} could not be read (${(e && e.message) || e}), so this row is not a verdict.`));
      unreadable++;
      continue;
    }
    const loc = res && res.headers ? res.headers.get('location') : null;
    if (!res || !HOP.includes(res.status) || !loc) {
      sink.error(say(`MISMATCH ${product}/${os}: the feed names ${row.tag}, and ${route} answered ${res ? res.status : 'no answer'}${loc ? ' with ' + loc : ' with no Location'} instead of a redirect to it.`));
      bad++;
      continue;
    }
    if (shape(loc) !== shape(row.url)) {
      const feedTag = shape(row.url).split('/')[0];
      const routeTag = shape(loc).split('/')[0];
      const c = cmpVersions(versionOf(routeTag), versionOf(feedTag) || row.version);
      const how = c === -1
        ? `THE ROUTE IS BEHIND THE FEED: the live route answers ${routeTag} and the feed serves ${feedTag}, so anyone following /latest gets the older build now.`
        : c === 1
          ? `THE FEED IS BEHIND THE ROUTE: the feed serves ${feedTag} and the live route already answers ${routeTag}, so anyone following the feed downloads the older build until it catches up.`
          : `THE ROUTE NAMES A DIFFERENT FILE AT THE SAME VERSION: the feed serves ${shape(row.url)} and the live route answers ${shape(loc)}. Neither side is newer, so one of them is wrong.`;
      sink.error(say(`MISMATCH ${product}/${os}: ${how}`));
      bad++;
      continue;
    }
    agreed++;
  }

  say(`routes proved from the feed: ${agreed} agree, ${bad} name a different file, ${unreadable} could not be read (of ${rows.length} row(s) that name a file, feed generated ${body.generated || 'unknown'})`);
  sink.log(lines[lines.length - 1]);
  let exit = 0;
  if (bad) {
    sink.error(say(`FAIL: ${bad} live route(s) do not name the row the feed serves. A deploy that publishes a row and a route which answers something else is the defect this proves, not a lag.`));
    exit = 1;
  } else if (unreadable) {
    sink.error(say('COULD-NOT-RUN: at least one route could not be read, so this run does not claim every route agrees.'));
    exit = 3;
  } else {
    say('every live route names the row the feed serves');
    sink.log(lines[lines.length - 1]);
  }
  return { agreed, bad, unreadable, total: rows.length, exit, lines };
}

/* A check nobody has watched fail is a check nobody can trust. Every refusal above is planted here and
   has to fire, including the two that only differ by one hop of indirection - a route that names an
   older tag, and a route that does not answer a redirect at all. */
async function selfTest() {
  const failures = [];
  const quiet = { sink: { log: () => {}, error: () => {} } };
  const row = { version: '1.0.124', tag: 'prism-android-v1.0.124', url: 'https://site/gh/o/r/prism-android-v1.0.124/PRISM-Android-1.0.124-release.apk', sha256: 'a'.repeat(64) };
  const feed = { generated: 't', products: { prism: { platforms: { android: row } } } };
  const res = (status, location) => ({ ok: status < 400, status, headers: { get: (k) => (k.toLowerCase() === 'location' ? location || null : null) }, json: async () => feed });

  // 1. the route names the row: agree, exit 0
  {
    const out = await proveRoutes({ site: 'https://site', feed: 'https://site/versions.json', ...quiet,
      fetchImpl: async (url) => (url.includes('versions.json') ? res(200) : res(302, row.url)) });
    if (out.exit !== 0 || out.agreed !== 1 || out.bad !== 0) failures.push(`selftest: an agreeing route gave exit ${out.exit}, ${out.agreed} agree, ${out.bad} bad`);
  }
  // 2. the route names an older tag: the mismatch this file exists for
  {
    const older = row.url.replace('v1.0.124/PRISM-Android-1.0.124', 'v1.0.122/PRISM-Android-1.0.122');
    const out = await proveRoutes({ site: 'https://site', feed: 'https://site/versions.json', ...quiet,
      fetchImpl: async (url) => (url.includes('versions.json') ? res(200) : res(302, older)) });
    if (out.exit !== 1 || out.bad !== 1) failures.push(`selftest: a route naming an older tag gave exit ${out.exit}, ${out.bad} bad`);
    if (!out.lines.some((l) => l.includes('prism-android-v1.0.122'))) failures.push('selftest: the older-tag mismatch does not name the tag the route answered');
    if (!out.lines.some((l) => l.includes('THE ROUTE IS BEHIND THE FEED'))) failures.push('selftest: a route naming an older tag is not named as the route being behind');
  }
  // 2b. the route answers a NEWER tag than the feed: the other direction, and it must say so in its own words
  {
    const newer = row.url.replace('v1.0.124/PRISM-Android-1.0.124', 'v1.0.126/PRISM-Android-1.0.126');
    const out = await proveRoutes({ site: 'https://site', feed: 'https://site/versions.json', ...quiet,
      fetchImpl: async (url) => (url.includes('versions.json') ? res(200) : res(302, newer)) });
    if (out.exit !== 1 || out.bad !== 1) failures.push(`selftest: a route naming a newer tag gave exit ${out.exit}, ${out.bad} bad`);
    if (!out.lines.some((l) => l.includes('THE FEED IS BEHIND THE ROUTE'))) failures.push('selftest: a route ahead of the feed is not named as that');
    if (out.lines.some((l) => l.includes('THE ROUTE IS BEHIND THE FEED'))) failures.push('selftest: a route ahead of the feed is reported as the route being behind');
  }
  // 2c. a different file at the same version is neither direction
  {
    const other = row.url.replace('PRISM-Android-1.0.124-release.apk', 'PRISM-Android-1.0.124-other.apk');
    const out = await proveRoutes({ site: 'https://site', feed: 'https://site/versions.json', ...quiet,
      fetchImpl: async (url) => (url.includes('versions.json') ? res(200) : res(302, other)) });
    if (!out.lines.some((l) => l.includes('SAME VERSION'))) failures.push('selftest: a different file at the same version is not named as that');
  }
  // 3. the route answers 200 instead of a redirect: a different refusal, and it must not read as a lag
  {
    const out = await proveRoutes({ site: 'https://site', feed: 'https://site/versions.json', ...quiet,
      fetchImpl: async (url) => (url.includes('versions.json') ? res(200) : res(200, null)) });
    if (out.exit !== 1 || out.bad !== 1) failures.push(`selftest: a route that does not redirect gave exit ${out.exit}, ${out.bad} bad`);
    if (!out.lines.some((l) => l.includes('instead of a redirect'))) failures.push('selftest: a route that does not redirect is not named as that');
  }
  // 4. the feed cannot be read: could-not-run, never a pass
  {
    const out = await proveRoutes({ site: 'https://site', feed: 'https://site/versions.json', ...quiet,
      fetchImpl: async () => { throw new Error('ENOTFOUND'); } });
    if (out.exit !== 3) failures.push(`selftest: an unreadable feed gave exit ${out.exit}, expected 3`);
  }
  // 5. one route cannot be read: could-not-run, not a pass and not a mismatch
  {
    const out = await proveRoutes({ site: 'https://site', feed: 'https://site/versions.json', ...quiet,
      fetchImpl: async (url) => { if (url.includes('versions.json')) return res(200); throw new Error('ETIMEDOUT'); } });
    if (out.exit !== 3 || out.unreadable !== 1 || out.bad !== 0) failures.push(`selftest: an unreadable route gave exit ${out.exit}, ${out.unreadable} unreadable, ${out.bad} bad`);
  }
  // 6. a feed whose rows name no file: nothing to prove is not a pass
  {
    const empty = { generated: 't', products: { prism: { platforms: { android: { state: 'build', version: '1.0.124', tag: 'x' } } } } };
    const out = await proveRoutes({ site: 'https://site', feed: 'https://site/versions.json', ...quiet,
      fetchImpl: async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => empty }) });
    if (out.exit !== 3) failures.push(`selftest: a feed with no row naming a file gave exit ${out.exit}, expected 3`);
  }
  // 7. --only narrows to one row, so a targeted run cannot pass by ignoring the row it was asked about
  {
    const two = { generated: 't', products: { prism: { platforms: { android: row, windows: { ...row, tag: 'prism-desktop-v1.0.123', url: 'https://site/gh/o/r/prism-desktop-v1.0.123/P.exe' } } } } };
    const out = await proveRoutes({ site: 'https://site', feed: 'https://site/versions.json', only: 'prism/android', ...quiet,
      fetchImpl: async (url) => (url.includes('versions.json') ? { ok: true, status: 200, headers: { get: () => null }, json: async () => two } : res(302, row.url)) });
    if (out.total !== 1 || out.agreed !== 1) failures.push(`selftest: --only proved ${out.total} row(s), ${out.agreed} agree, expected 1 and 1`);
  }
  if (failures.length) {
    for (const f of failures) console.error('self-test FAIL: ' + f);
    console.error(`SELF-TEST FAILED: ${failures.length} case(s)`);
    return 1;
  }
  console.log('SELF-TEST PASS: 9 cases - a route that agrees, a route naming an older tag (the route is behind the feed), a route naming a newer tag (the feed is behind the route), a different file at the same version, a route that does not redirect, an unreadable feed, an unreadable route, a feed with nothing to prove, and --only narrowing to one row');
  return 0;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  process.exit(await selfTest());
} else {
  const arg = (name, dflt = null) => {
    const i = process.argv.indexOf('--' + name);
    return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
  };
  const site = (arg('site', 'https://datum-dl.pages.dev') || '').replace(/\/+$/, '');
  const out = await proveRoutes({
    site,
    feed: arg('feed', site + '/versions.json'),
    only: arg('only', null),
    timeoutMs: Number(arg('timeout', '20000')) || 20000
  });
  process.exit(out.exit);
}
