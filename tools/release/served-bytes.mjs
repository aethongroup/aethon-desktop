const { ghJson } = await import('./gh-budget.mjs');
/* THE DOOR IS READ THROUGH ONE PLACE THAT GIVES A TRANSIENT FAILURE A SECOND CHANCE.
   A 504 at the edge is not a verdict about the route: measured 2026-12-24, the same paths answered
   cleanly at 8-way concurrency and one in five was canceled at 40-way. The counters this returns are
   printed at the end, because 'retried then answered' is the number that says whether the door is
   occasionally unlucky or actually sick. */
const { doorFetch, summary } = await import('./door-retry.mjs');
// served-bytes.mjs - what a route actually sends, compared to the asset the release list names.
// A 302 to the right asset with the wrong body behind it passes every check that only reads headers.
// Usage: node served-bytes.mjs [base] [--hash] [--only product]
const BASE = process.argv[2] && process.argv[2].startsWith('http') ? process.argv[2] : 'https://datum-dl.pages.dev';
const HASH = process.argv.includes('--hash');
const ONLY = (() => { const i = process.argv.indexOf('--only'); return i > -1 ? process.argv[i + 1] : null; })();
const { createHash } = await import('node:crypto');
const { default: fs } = await import('node:fs');
// The edge's own table on 2026-12-22 could not name 79% of the requests it served. This reads the feed and
// then every served row, so it names itself: an unattributable request is a request nobody can fix.
const UA = 'aethon-dl-served-bytes/1 (+https://github.com/aethongroup/aethon-desktop)';
const feed = await (await doorFetch(`${BASE}/versions.json`, { cache: 'no-store', headers: { 'user-agent': UA } })).json();
/* The version route is the Worker's, not the static site's. Asking the Pages host for /version/<p>/<os>
   answers the site's 404 page, and because the site's header rules label /version/* as JSON, that page
   arrives as HTML under application/json - which I first reported as a router defect. The router answers
   it correctly and always did: not_available, unknown_product, unknown_os, no_release, all JSON with a
   status a client can branch on. Aim the instrument at the host the app calls. */
/* Required, not defaulted. This check asks a router what a route serves, and a default here means a run
   whose caller forgot the variable quietly measures a live host instead of refusing - the check would
   then pass or fail about an endpoint nobody in that run named. The host lives at the call site, where
   the choice is visible in the file that made it. */
const ROUTER = process.env.DL_ROUTER;
if (!ROUTER) {
  console.log('COULD-NOT-RUN: DL_ROUTER is not set, so there is no router to ask what a route serves. Not defaulted to a live host: a route compared against an endpoint this run did not name is a check that answers a question nobody asked. Set DL_ROUTER to the router host.');
  process.exit(3);
}
/* The reference is the release list, not the feed. A route that agrees with a stale feed is wrong in a
   way no consistency check can see: on 2026-12-11 the feed still named EON 1.12.16 while 1.12.17 had
   been public for half an hour, so route-against-feed passed on a day a person got the wrong bytes. */
const GH = process.env.GITHUB_TOKEN || '';
const REL = [];
{
  /* THE LIST IS AS LONG AS THE REPOSITORY'S HISTORY, AND THE CEILING WAS OURS. This read used to stop at
     twelve pages of a hundred; with 1,991 releases that is twenty pages, so on 2026-12-24 it either passed
     on a truncated list (silently, until b99221011 made the ceiling loud) or refused. Either way it was
     making a claim about a list it had not read. The bound is now the API's own: the first page says how
     many pages there are in its Link header, and this reads exactly those. Nothing here grows with history
     except the number of calls, and a page the API says exists is a page this will read. */
  let lastPage = 0;
  for (let page = 1; page <= 500; page++) {
    /* Through the shared reader, so a spent account budget refuses here instead of spending the call the
       router needs. It refuses rather than falling back: this check compares a route against the release
       list, and the document is exactly the thing it was written to stop trusting. */
    let r;
    if (process.env.SERVED_BYTES_PAGES_DIR) {
      /* THE FIXTURE SEAM, and the only reason this file can be tested at all: a directory of page files and a
         link.txt, so a truncated list can be planted and the reader's refusal can be watched instead of
         argued about. It is read only when the variable is set, and it is named here so nobody has to guess
         what it is for. See tools/release/served-bytes-truncation.test.mjs. */
      const dir = process.env.SERVED_BYTES_PAGES_DIR;
      const f = `${dir}/page-${page}.json`;
      if (!fs.existsSync(f)) {
        console.log(`COULD-NOT-RUN: page ${page} was not there to read, and the list was not read to its end, so no route was compared and nothing is claimed about the bytes being served`);
        process.exit(3);
      }
      const body = fs.readFileSync(f, 'utf8');
      const link = fs.existsSync(`${dir}/link.txt`) ? fs.readFileSync(`${dir}/link.txt`, 'utf8') : '';
      r = { ok: true, headers: { get: (k) => (String(k).toLowerCase() === 'link' ? link : null) }, json: async () => JSON.parse(body) };
    } else {
    try {
      /* allowAnonymous: this check is run by hand without a token as often as it is run in CI, and a
         tokenless read spends the anonymous sixty-an-hour bucket rather than the account's. Saying so here
         is the decision; the guard's job is to make sure nobody spends a bucket by accident. */
      r = await ghJson(`https://api.github.com/repos/aethongroup/aethon-desktop/releases?per_page=100&page=${page}`, { token: GH, allowAnonymous: true });
    } catch (e) {
      if (e && e.name === 'BudgetSpent') { console.log(e.message); process.exit(3); }
      throw e;
    }
    }
    if (!r.ok) {
      console.log(`COULD-NOT-RUN: the release list could not be read (page ${page} answered ${r.status}), so no route was compared and nothing is claimed about the bytes being served`);
      process.exit(3);
    }
    if (page === 1) {
      const link = r.headers.get('link') || '';
      const m = /[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(link);
      lastPage = m ? Number(m[1]) : 0;
    }
    const batch = await r.json();
    REL.push(...batch);
    /* A short page is the end when the host did not say. A full page is never the end on its own. */
    if (batch.length < 100) break;
    if (lastPage && page >= lastPage) break;
    if (page >= 500) {
      console.log('COULD-NOT-RUN: five hundred pages of 100 releases and the list is still not read to the end, so no route was compared and nothing is claimed about the bytes being served');
      process.exit(3);
    }
  }
  console.log(`release list read to the end: ${REL.length} release(s)${lastPage ? ` across ${lastPage} page(s) the API named` : ''}`);
}
const newest = (prefix) => REL.filter((r) => !r.draft && !r.prerelease && String(r.tag_name).startsWith(prefix))
  .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))[0] || null;
const OSFAM = { windows: 'desktop-v', linux: 'desktop-v', 'linux-deb': 'desktop-v', mac: 'desktop-v', 'mac-intel': 'desktop-v', android: 'android-v' };
function releaseAsset(p, os, fallback) {
  const fam = (OSFAM[os] || 'desktop-v');
  /* No fallback to newest('') - an empty prefix matches every release in the repo, which is how the
     first version of this assertion blamed FORGE's installer on STASH and orion-sim. A product with no
     release of that kind simply has nothing to assert. */
  const rel = newest(`${p}-${fam}`);
  if (!rel) return null;
  const want = { windows: /\.exe$/i, linux: /\.AppImage$/i, 'linux-deb': /\.deb$/i, mac: /arm64\.dmg$/i, 'mac-intel': /x64\.dmg$/i, android: /\.apk$/i }[os];
  const a = (rel.assets || []).find((x) => want && want.test(x.name));
  return a ? { tag: rel.tag_name, name: a.name, size: a.size, digest: (a.digest || '').replace('sha256:', '') } : null;
}
const rows = [];
const withheldDefects = [];
for (const [p, v] of Object.entries(feed.products)) {
  if (ONLY && p !== ONLY) continue;
  for (const [os, f] of Object.entries(v.platforms || {})) {
    const url = `${BASE}/dl/${p}/${os}`;
    const t0 = Date.now();
    let head, served = null, sha = null, err = null;
    try {
      if (HASH) {
        head = await doorFetch(url, { redirect: 'follow', cache: 'no-store', headers: { 'user-agent': UA } });
      } else {
        head = await doorFetch(url, { redirect: 'follow', cache: 'no-store', method: 'HEAD', headers: { 'user-agent': UA } });
      }
      served = Number(head.headers.get('content-length'));
      if (!served) {
        const r = await doorFetch(url, { redirect: 'follow', cache: 'no-store', headers: { 'user-agent': UA, range: 'bytes=0-0' } });
        const cr = r.headers.get('content-range');
        served = cr ? Number(cr.split('/')[1]) : Number(r.headers.get('content-length'));
        try { await r.arrayBuffer(); } catch {}
      }
      if (HASH && head.status === 200 && head.body) {
        const h = createHash('sha256');
        for await (const chunk of head.body) h.update(chunk);
        sha = h.digest('hex');
      } else { try { await head.arrayBuffer(); } catch {} }
    } catch (e) { err = e.message; }
    const ref = releaseAsset(p, os, f.tag) || { tag: f.tag, name: f.file, size: f.size, digest: f.sha256 };
    const sizeOk = served === ref.size;
    const shaOk = sha ? sha === ref.digest : null;
    rows.push({ p, os, expected: ref.size, served, sizeOk, shaOk, sha, want: ref.digest, refTag: ref.tag, feedTag: f.tag, ms: Date.now() - t0, err });
  }
}
/* Missing is not the same as wrong. The loop above walks the rows the feed has, so a product whose
   newest release carries an installer and whose row has been withdrawn - withheld, or dropped - has no
   route left to check and the sweep says clean. On 2026-12-11 that blindness covered FORGE desktop
   disappearing from the live download page for half an hour. So every product whose newest release
   carries an asset for a platform must appear as a build row in the feed, or it is named here. */
const missing = [];
for (const [p, v] of Object.entries(feed.products)) {
  for (const os of ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel', 'android']) {
    const ref = releaseAsset(p, os, null);
    if (!ref) continue;
    const row = (v.platforms || {})[os];
    if (!row) {
      const why = (v.unavailable || {})[os] || {};
      missing.push(`${p}/${os}: the newest release ${ref.tag} carries ${ref.name}, and the feed has no build row (${why.code || why.status || 'no reason given'})`);
    }
  }
}
const w = (s, n) => String(s ?? '-').padEnd(n).slice(0, n);
console.log(`${w('product',12)}${w('os',11)}${w('newest release',26)}${w('served bytes',14)}${w('asset bytes',14)}${w('size',7)}${HASH ? w('sha256', 10) : ''}ms`);
let bad = 0;
for (const r of rows) {
  const verdict = r.err ? 'ERROR ' + r.err : r.sizeOk ? (r.shaOk === false ? 'SHA-MISMATCH' : 'ok') : 'SIZE-MISMATCH';
  if (verdict !== 'ok') bad++;
  const relcol = r.refTag === r.feedTag ? r.refTag : `${r.refTag} (feed: ${r.feedTag})`;
  console.log(`${w(r.p,12)}${w(r.os,11)}${w(relcol,26)}${w(verdict,16)}${w(r.served,14)}${w(r.expected,14)}${w(r.sizeOk ? 'ok' : 'DIFF',7)}${HASH ? w(r.shaOk === null ? '-' : (r.shaOk ? 'match' : 'DIFF'), 10) : ''}${r.ms}`);
}
console.log(`\n${rows.length} route(s) read, ${bad} serving bytes that are not the asset the release list names`);
if (withheldDefects.length) {
  console.log(`\nWITHHELD BY A DEFECT: ${withheldDefects.length} route(s) came back withheld, not as a build:`);
  for (const [where, os, un] of withheldDefects) {
    console.log(`  ${where}: code ${un.code || '-'}, kind ${un.kind || '-'}`);
    if (un.worker_tag || un.feed_tag) console.log(`      the router names ${un.worker_tag || '-'} and the release list resolves ${un.feed_tag || '-'}`);
    if (un.reason) console.log(`      its own reason: ${un.reason}`);
  }
}
if (missing.length) {
  console.log(`\nMISSING ROWS: ${missing.length} platform(s) whose newest release carries an installer the feed does not offer:`);
  for (const m of missing) console.log('  ' + m);
}
/* Both numbers, on every run: first-try reads and reads that only answered after a retry. A retry that
   never fires is not evidence the door is healthy, and a retry that fires constantly is evidence it is
   not - which is why the count is printed rather than swallowed. */
console.log('\n' + summary());
process.exit(bad || missing.length || withheldDefects.length ? 1 : 0);
