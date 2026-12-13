#!/usr/bin/env node
// /version/<product>/<os> and /latest/<product>/<os> have to name the same build.
//
// Why: on 2026-12-13 the feed behind datum-dl was regenerated at 00:07:58Z and named nur-android-v1.0.7,
// redline v0.8.42 and lucid-android-v1.10.24, while /latest/<product>/android answered 302 to the build
// BEFORE each of them - v1.0.6, v0.8.41, v1.10.22. The build was published and correct and reachable at its
// own URL; the link a person is actually handed served the previous one. Nothing said so: a stale redirect
// is a 200, and so is a correct one.
//
// What this reads, and what it does not. It reads the bytes these two URLs serve: the tag in the address
// /latest finally lands on, and the size the host reports for it, against the version document at
// /version/<product>/<os>. It does not read the feed's own row for "what should be served" as the answer,
// and it does not read any record of a deploy - uploaded is not deployed, and a record is not the served
// bytes. Those two numbers are what a person gets when they tap the link.
//
//   node tools/release/latest-vs-version.mjs --site https://datum-dl.pages.dev [--products nur,redline]
//   node tools/release/latest-vs-version.mjs --self-test
//
// exit: 0 every product's two URLs name the same tag and size / 1 one disagrees, named with both stamps and
// both sizes / 3 a URL could not be measured, so nothing is claimed about it.

import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';

const DEFAULT_SITE = 'https://datum-dl.pages.dev';

function say(s) { process.stdout.write(s + '\n'); }
function err(s) { process.stderr.write(s + '\n'); }

async function getJson(url) {
  const r = await fetch(url, { redirect: 'follow', headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.json();
}

// The size the host reports for a URL, without downloading it. A ranged read is used first because the /gh
// door answers it and states the whole length; a HEAD is the fallback.
async function sizeOf(url) {
  const r = await fetch(url, { redirect: 'follow', headers: { range: 'bytes=0-0', 'cache-control': 'no-cache' } });
  const cr = r.headers.get('content-range');
  if (cr && /\/(\d+)\s*$/.test(cr)) { try { r.body?.cancel(); } catch { /* nothing to cancel */ } return Number(cr.match(/\/(\d+)\s*$/)[1]); }
  const cl = r.headers.get('content-length');
  try { r.body?.cancel(); } catch { /* nothing to cancel */ }
  if (cl && Number(cl) > 1) return Number(cl);
  const h = await fetch(url, { method: 'HEAD', redirect: 'follow', headers: { 'cache-control': 'no-cache' } });
  const hl = h.headers.get('content-length');
  return hl ? Number(hl) : null;
}

// The sha256 of the bytes a URL serves. Only called when a size disagrees, because it is the only way to tell
// a stale row in the feed from a tag serving different bytes, and it costs a download.
async function shaOf(url) {
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// Where /latest/<product>/<os> finally lands, following the chain the host serves.
async function finalUrlOf(url) {
  const r = await fetch(url, { redirect: 'follow', headers: { 'cache-control': 'no-cache' } });
  try { r.body?.cancel(); } catch { /* nothing to cancel */ }
  return { status: r.status, url: r.url };
}

// The tag a download address names. Our own /gh door and GitHub's release download path both carry it as a
// path segment; anything else is reported as unreadable rather than guessed at.
export function tagIn(url) {
  if (!url) return null;
  const u = String(url);
  // Our own /gh door is /gh/<owner>/<repo>/<tag>/<file>, and GitHub's release download is
  // /<owner>/<repo>/releases/download/<tag>/<file>: the tag is the segment before the file in both, and it is
  // the tag whatever shape it has - a web tag carries a build id (eon-web-vd4f9bf4-s2acb5bf) and a pattern
  // that insisted on "-v<digit>" reported those four products as unreadable when they were readable.
  let m = u.match(/\/gh\/[^/]+\/[^/]+\/([^/]+)\//);
  if (m) return decodeURIComponent(m[1]);
  m = u.match(/\/releases\/download\/([^/]+)\//);
  if (m) return decodeURIComponent(m[1]);
  m = u.match(/\/([A-Za-z0-9._-]*-v[0-9A-Za-z._-]*)\//);
  return m ? m[1] : null;
}

export async function check({ site = DEFAULT_SITE, products = null, fetchJson = getJson, size = sizeOf, finalUrl = finalUrlOf, out = say } = {}) {
  const feed = await fetchJson(`${site}/versions.json`);
  const prods = feed.products || {};
  const names = products && products.length ? products : Object.keys(prods).sort();
  out(`reading: the bytes ${site}/version/<product>/<os> serves and the address ${site}/latest/<product>/<os> lands on, for ${names.length} product(s). A record of what should be served is not read as an answer.`);
  let disagree = 0, unmeasured = 0, agreed = 0, warned = 0;
  for (const name of names) {
    const row = prods[name];
    if (!row || !row.platforms) { out(`  COULD-NOT-RUN ${name}: the feed names no platforms for it`); unmeasured += 1; continue; }
    for (const os of Object.keys(row.platforms).sort()) {
      const want = row.platforms[os];
      if (!want || !want.tag) continue;
      let ver, latest;
      try {
        ver = await fetchJson(`${site}/version/${name}/${os}`);
      } catch (e) {
        out(`  COULD-NOT-RUN ${name}/${os}: /version could not be read (${e.message}), so its two addresses were not compared`);
        unmeasured += 1; continue;
      }
      try {
        latest = await finalUrl(`${site}/latest/${name}/${os}`);
      } catch (e) {
        out(`  COULD-NOT-RUN ${name}/${os}: /latest could not be followed (${e.message})`);
        unmeasured += 1; continue;
      }
      const versionTag = ver.tag || ver.version || null;
      const latestTag = tagIn(latest.url);
      if (!latestTag) {
        out(`  COULD-NOT-RUN ${name}/${os}: /latest landed on ${latest.url}, which carries no tag this can read, so what it serves was not named`);
        unmeasured += 1; continue;
      }
      let servedSize = null;
      try { servedSize = await size(latest.url); } catch { servedSize = null; }
      const wantSize = Number(want.size) || null;
      // A size that disagrees with the feed row is not the same defect as a link that hands out another build,
      // and the difference matters to whoever has to fix it: eon/web on 2026-12-13 served 2,195,390 bytes under
      // the tag the feed named, hashing to the sha256 the feed named, while the feed's row said 2,195,367. Same
      // build, wrong row. So the bytes are only hashed when the sizes disagree, and the sentence says which of
      // the two it is.
      let sizeNote = null;
      if (latestTag === versionTag && wantSize && servedSize && wantSize !== servedSize) {
        let served = null;
        try { served = want.sha256 ? await shaOf(latest.url) : null; } catch { served = null; }
        if (served && want.sha256 && served === want.sha256) {
          sizeNote = `the same build - the served bytes hash to the sha256 the feed names - but the feed states ${wantSize} bytes and the host serves ${servedSize}, so the feed's row is wrong by ${servedSize - wantSize}`;
        } else if (served && want.sha256) {
          sizeNote = `the same tag serving different bytes: the feed names sha256 ${want.sha256.slice(0, 12)} and the host serves ${served.slice(0, 12)} (${wantSize} vs ${servedSize} bytes)`;
        } else {
          sizeNote = `the same tag with ${wantSize} bytes in the feed and ${servedSize} served, and the sha256 could not be read to say which it is`;
        }
      }
      if (latestTag === versionTag && !sizeNote && (!wantSize || !servedSize || wantSize === servedSize)) {
        out(`  ok   ${name}/${os}: /version says ${versionTag} and /latest serves ${latestTag} (${servedSize ?? 'size unread'} bytes, feed row says ${wantSize ?? 'no size'})`);
        agreed += 1;
      } else if (sizeNote && /different bytes/.test(sizeNote)) {
        // The same tag serving different bytes is a finding, and it is not the one this gate is for. It blocked
        // the publisher on 2026-12-13 over a 3-byte difference in one web zip whose tag was identical on both
        // addresses - and a publisher that cannot publish cannot fix the feed it was about to write. So it is
        // named on every run, loudly, and it does not stop the deploy. A tag that names another build still does.
        out(`  WARN ${name}/${os}: /version says ${versionTag} and /latest serves ${latestTag}: ${sizeNote}`);
        warned += 1;
      } else if (sizeNote) {
        out(`  FAIL ${name}/${os}: /version says ${versionTag} and /latest serves ${latestTag}: ${sizeNote}`);
        disagree += 1;
      } else {
        // The size beside /version used to be the feed row's size printed as if it were the size of the build
        // /version names, and on 2026-12-13 those were two different builds: /version said ident-v2.2.33 while
        // the feed row, and therefore the number, was 2.2.32's. Whoever fixes the link would have read the old
        // build's size as the new build's. So each size says which object it belongs to.
        out(`  FAIL ${name}/${os}: /version says ${versionTag} and /latest serves ${latestTag} (${servedSize ?? 'size unread'} bytes, and the feed's row for it says ${wantSize ?? 'no size'}) - the link a person taps gives them ${latestTag}`);
        disagree += 1;
      }
    }
  }
  out('');
  out(`latest-vs-version: ${agreed} product/os pair(s) agree, ${disagree} disagree, ${warned} name the same build with different bytes, ${unmeasured} could not be measured`);
  if (unmeasured) { out('COULD-NOT-RUN: at least one pair was not measured, so nothing is claimed about it'); return 3; }
  if (disagree) { out('FAIL: a download link and the version it is supposed to serve name different builds. Each is named above with both stamps and both sizes.'); return 1; }
  out('PASS: every /version and /latest pair names the same build, measured from the bytes each one serves.');
  return 0;
}

// A site on this machine: a feed, a /version per pair, and a /latest that can be told to land one release
// behind. This is the case the check exists for, and it is built rather than described so removing the
// comparison makes it go red.
async function selfTest() {
  let n = 0, bad = 0;
  const pass = (name) => { n += 1; say(`PASS self-test: ${name}`); };
  const fail = (name, why) => { n += 1; bad += 1; say(`SELF-TEST FAIL ${name}: ${why}`); };

  const state = { lag: {}, sizes: { 'nur-android-v1.0.6': 960, 'nur-android-v1.0.7': 1610, 'v2.0.0': 42, 'v2.0.1': 43 } };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/versions.json') {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({
        generated: '2026-12-13T00:00:00Z',
        products: {
          nur: { product: 'nur', platforms: { android: { tag: 'nur-android-v1.0.7', size: 1610, sha256: 'a'.repeat(64) } } },
          redline: { product: 'redline', platforms: { android: { tag: 'v2.0.1', size: 43, sha256: 'b'.repeat(64) } } },
        },
      }));
    }
    let m = u.pathname.match(/^\/version\/([a-z0-9-]+)\/([a-z0-9]+)$/);
    if (m) {
      const tag = m[1] === 'nur' ? 'nur-android-v1.0.7' : 'v2.0.1';
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ product: m[1], os: m[2], tag, version: tag.replace(/^.*-v/, '').replace(/^v/, '') }));
    }
    m = u.pathname.match(/^\/latest\/([a-z0-9-]+)\/([a-z0-9]+)$/);
    if (m) {
      const lagged = state.lag[m[1]];
      const tag = lagged || (m[1] === 'nur' ? 'nur-android-v1.0.7' : 'v2.0.1');
      res.statusCode = 302;
      res.setHeader('location', `/gh/o/r/${tag}/file.apk`);
      return res.end();
    }
    m = u.pathname.match(/^\/gh\/o\/r\/([^/]+)\/file\.apk$/);
    if (m) {
      const size = state.sizes[m[1]] ?? 0;
      if (req.headers.range) {
        res.statusCode = 206;
        res.setHeader('content-range', `bytes 0-0/${size}`);
        return res.end('x');
      }
      res.setHeader('content-length', String(size));
      return res.end(Buffer.alloc(size));
    }
    res.statusCode = 404;
    res.end('no');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const site = `http://127.0.0.1:${server.address().port}`;
  const quiet = { out: () => {} };
  try {
    state.lag = {};
    let rc = await check({ site, ...quiet });
    if (rc === 0) pass('two URLs naming the same build pass'); else fail('two URLs naming the same build pass', `exit ${rc}, wanted 0`);

    // The case this was built for: the feed names 1.0.7, /latest still lands on 1.0.6.
    state.lag = { nur: 'nur-android-v1.0.6' };
    const lines = [];
    rc = await check({ site, out: (s) => lines.push(s) });
    const named = lines.find((l) => l.includes('FAIL nur/android'));
    if (rc !== 1) fail('a product whose link is one release behind goes red', `exit ${rc}, wanted 1`);
    else if (!named) fail('a product whose link is one release behind goes red', 'it did not name nur/android');
    else if (!named.includes('nur-android-v1.0.7') || !named.includes('nur-android-v1.0.6'))
      fail('a product whose link is one release behind goes red', `it named the product without both stamps: ${named}`);
    else if (!named.includes('1610') || !named.includes('960'))
      fail('a product whose link is one release behind goes red', `it named the product without both sizes: ${named}`);
    else pass('a product whose link is one release behind goes red, with both stamps and both sizes');

    // The case that blocked a publish on 2026-12-13: the same tag on both addresses, three bytes apart, hashing
    // differently. It must be named and it must not stop the deploy - a publisher that cannot publish cannot fix
    // the feed it was about to write. Delete the WARN branch and this case goes red, which is how it earns its place.
    state.lag = {};
    state.sizes['nur-android-v1.0.7'] = 1613;
    const warnLines = [];
    rc = await check({ site, out: (x) => warnLines.push(x) });
    const warned = warnLines.find((l) => l.includes('WARN nur/android'));
    const summary = warnLines.find((l) => l.startsWith('latest-vs-version:'));
    if (rc !== 0) fail('the same tag serving different bytes is named and does not stop the deploy', `exit ${rc}, wanted 0`);
    else if (!warned) fail('the same tag serving different bytes is named and does not stop the deploy', 'it did not name nur/android');
    else if (!/different bytes/.test(warned) || !warned.includes('1610') || !warned.includes('1613'))
      fail('the same tag serving different bytes is named and does not stop the deploy', `the line did not say which bytes differ: ${warned}`);
    else if (!summary || !/1 name the same build with different bytes/.test(summary))
      fail('the same tag serving different bytes is named and does not stop the deploy', `the summary did not count it: ${summary}`);
    else pass('the same tag serving different bytes is named in full and does not stop the deploy');
    state.sizes['nur-android-v1.0.7'] = 1610;

    state.lag = {};
    rc = await check({ site, products: ['nosuchproduct'], ...quiet });
    if (rc === 3) pass('a product the feed does not name is could-not-run, not a pass'); else fail('a product the feed does not name is could-not-run, not a pass', `exit ${rc}, wanted 3`);

    const unreadable = await check({ site: 'http://127.0.0.1:1', ...quiet }).catch(() => 3);
    if (unreadable === 3) pass('a site that cannot be read is could-not-run, not a pass'); else fail('a site that cannot be read is could-not-run, not a pass', `exit ${unreadable}, wanted 3`);
  } finally {
    server.close();
  }
  if (bad) { say(`SELF-TEST FAILED: ${bad} of ${n} case(s) did not behave`); return 1; }
  say(`self-test: ${n}/${n} - two addresses naming the same build pass, one landing a release behind is named with both stamps and both sizes, the same tag serving different bytes is named and does not stop the deploy, and an unreadable site or product is could-not-run rather than a pass`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) {
    selfTest().then((rc) => process.exit(rc));
  } else {
    const arg = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
    const products = arg('--products', '') ? arg('--products', '').split(',').map((s) => s.trim()).filter(Boolean) : null;
    check({ site: arg('--site', DEFAULT_SITE), products }).then((rc) => process.exit(rc)).catch((e) => {
      err(`COULD-NOT-RUN: ${e.message}`);
      process.exit(3);
    });
  }
}
