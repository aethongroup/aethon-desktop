#!/usr/bin/env node
/* The download sheet, the feed's row and the release's asset must name one version and one hash.
 *
 * On 2026-12-21 the feed sat at mac 1.0.47 and android 1.0.49 for twenty minutes after both 1.0.53 releases
 * were published and complete, and four lanes waited on it; a person then dispatched runs at a fault that was
 * never in the builds. Every one of those sources knew its own answer and nothing compared them.
 *
 * This compares them, per product and platform, and names the ones that disagree rather than keeping them:
 *   sheet   the link the download page actually carries for that row
 *   feed    the row in the live versions.json (version, tag, file, url, sha256, size)
 *   route   what /version/<product>/<os> answers - the row an installed app reads
 *   release the release the feed names, and the asset in it: the file must exist, the size must match, and
 *           where the release carries a digest (or the feed carries a sha256) they must be the same bytes
 *
 * usage:
 *   node tools/release/dl-three-ways.mjs [--feed URL] [--page URL] [--routes URL] [--repo owner/name]
 *                                        [--only product/os] [--json]
 *   offline, for the cases: --feed-file F --page-file F --releases-file F
 * exit 0 every row agrees; 1 at least one row disagrees, each named; 3 a source could not be read.
 */
import { readFileSync } from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const FEED = arg('feed', 'https://datum-dl.pages.dev/versions.json');
const PAGE = arg('page', 'https://datum-dl.pages.dev/');
const ROUTES = arg('routes', 'https://datum-dl.pages.dev/version');
/* THE VERSION LAYER IS THE WORKER, NOT THE PAGES DOCUMENT. /version on the site is the download layer's
   document - for a retired product it says retired and owns no file - while the Worker's /version answers
   an INSTALLED CLIENT about itself with the retired family's own last build. Those are two readers by
   design (main, 2026-12-23 07:30), so a retired row has to be compared against the Worker. The host is
   never written here: it comes from --worker or DL_WORKER_HOST, and with neither this check says it could
   not compare rather than comparing the wrong host and calling it a disagreement. */
const WORKER = arg('worker', process.env.DL_WORKER_HOST || '');
const REPO = arg('repo', 'aethongroup/aethon-desktop');
const ONLY = arg('only', '');
const FEED_FILE = arg('feed-file', '');
const PAGE_FILE = arg('page-file', '');
const RELEASES_FILE = arg('releases-file', '');
const ROUTES_FILE = arg('routes-file', '');
const JSON_OUT = process.argv.includes('--json');
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';

const get = async (url, as = 'text') => {
  // The edge's own table on 2026-12-22 could not name 79% of the requests it served: a fetch that sets no
  // User-Agent is unattributable by construction. This walk reads /latest, /dl and /gh for every row, so it
  // is one of the largest readers there is, and it says who it is.
  const UA = 'aethon-dl-three-ways/1 (+https://github.com/aethongroup/aethon-desktop)';
  const r = await fetch(url, { headers: { 'user-agent': UA, ...(TOKEN && url.includes('api.github.com') ? { authorization: `Bearer ${TOKEN}` } : {}) } });
  if (!r.ok) throw new Error(`${url} answered HTTP ${r.status}`);
  return as === 'json' ? r.json() : r.text();
};

/* The releases are asked once per tag, not once per row: five platforms of one product often name two tags. */
const releaseCache = new Map();
/* THE REPOSITORY COMES FROM THE ROW'S OWN URL, not from a constant. The first version asked
   aethon-desktop for every tag, and redline's six rows name aethongroup/redline-downloads - whose releases
   exist - so it reported six dead rows that were alive and pointed at a download that works. A check that
   invents the address it tests reports the address, not the row. */
const repoOf = (row) => {
  const m = /github\.com\/([^/]+)\/([^/]+)\/releases\/download\//.exec(row.url || '') ||
            /github\.com\/([^/]+)\/([^/]+)\/releases\/download\//.exec(row.door || '');
  return m ? `${m[1]}/${m[2]}` : REPO;
};
async function releaseFor(tag, repo) {
  const key = `${repo}|${tag}`;
  if (RELEASES_FILE) {
    if (!releaseCache.has(key)) {
      const all = JSON.parse(readFileSync(RELEASES_FILE, 'utf8'));
      /* The fixture may key a release by "owner/repo|tag" when the row's repository matters, or by the tag
         alone when it does not. Both are read, because a case that is about hashes should not have to
         spell a repository it is not testing. */
      releaseCache.set(key, all[key] ?? all[tag] ?? null);
    }
    return releaseCache.get(key);
  }
  if (!releaseCache.has(key)) {
    try { releaseCache.set(key, await get(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, 'json')); }
    catch (e) { releaseCache.set(key, { __error: e.message }); }
  }
  return releaseCache.get(key);
}

const sha = (s) => (s || '').replace(/^sha256:/, '').toLowerCase();

async function main() {
  let feed, page;
  try { feed = FEED_FILE ? JSON.parse(readFileSync(FEED_FILE, 'utf8')) : await get(FEED, 'json'); }
  catch (e) { console.error(`COULD-NOT-RUN: the feed could not be read (${e.message}), so no row was compared.`); process.exit(3); }
  try { page = PAGE_FILE ? readFileSync(PAGE_FILE, 'utf8') : await get(PAGE); }
  catch (e) { console.error(`COULD-NOT-RUN: the download sheet could not be read (${e.message}), so the sheet side of every row is unknown.`); process.exit(3); }

  const rows = [];
  for (const [product, body] of Object.entries(feed.products || {})) {
    for (const [os, row] of Object.entries((body && body.platforms) || {})) {
      if (!row || typeof row !== 'object') continue;
      const key = `${product}/${os}`;
      if (ONLY && key !== ONLY) continue;
      rows.push({ key, product, os, row });
    }
  }
  if (!rows.length) { console.error('COULD-NOT-RUN: the feed carries no product/platform rows, so there was nothing to compare.'); process.exit(3); }

  const problems = [];
  const unreadableRows = []; const agreed = []; const notOffered = [];
  for (const { key, product, os, row } of rows) {
    const says = {};
    const retired = row.state === 'retired' || row.retired === true;
    /* sheet: the page must offer this row. It may do it three ways, and all three are the same row: the asset
       URL, the /gh/ door for a repository that is not public, or the /dl/<product>/<os> rule that resolves to
       the row. A row the sheet does not offer at all is not a disagreement - the sheet offers a subset - but a
       row it DOES offer under another version is, and that is named below. */
    const offered = row.url && page.includes(row.url);
    const viaDoor = row.door && page.includes(row.door);
    const viaRule = page.includes(`/dl/${product}/${os}`);
    says.sheet = offered || viaDoor || viaRule ? 'ok' : 'not offered on the sheet';
    /* route: what an installed app reads. */
    if (ROUTES_FILE || !FEED_FILE) {
      try {
        if (retired && !ROUTES_FILE && !WORKER) {
          throw new Error('a retired row is answered by the Worker, and no worker host was given (--worker or DL_WORKER_HOST)');
        }
        const r = ROUTES_FILE
          ? (JSON.parse(readFileSync(ROUTES_FILE, 'utf8'))[`${product}/${os}`] || {})
          : await get(retired ? `${WORKER.replace(/\/$/, '')}/version/${product}/${os}?cb=${Date.now()}` : `${ROUTES}/${product}/${os}?cb=${Date.now()}`, 'json');
        const diffs = [];
        /* A RETIRED ROW IS COMPARED AS A RETIRED ROW. main's decision, 2026-12-23 07:30: the download layer
           follows a retirement and /dl points at the successor, but /version answers an INSTALLED CLIENT
           about itself - so its version, tag, file and digest are the retired family's own last build, held
           in the version-layer fields version_file and version_sha256, and never the file the download row
           used to carry. Comparing the two shapes field by field is how this check reported six alhayat rows
           as disagreeing on 2026-12-23 05:57 (run 51260904018): the row had no file for the download layer
           and the route was still pre-fix. The three parts of the no-op are asserted here, all three, so a
           route that says retired with no build does not pass as one that answers the no-op. */
        if (retired) {
          if (r.retired !== true) diffs.push(`retired ${JSON.stringify(r.retired ?? null)}`);
          /* THE ANSWER ABOUT A RETIRED PRODUCT NAMES ONLY ITSELF. main's decision, 2026-12-23 15:30, in the
             Worker's own words: the row keeps version_file for the door's 302, but the version answer carries
             no file, no url and no digest. This branch was still grading it by the earlier 07:30 shape, which
             expected file and sha256 in the document, so on 2026-12-29 all six alhayat rows read as
             disagreeing on "file (from version_file) null, sha256 (from version_sha256) null" while the
             route, the sheet and the feed all agreed: a retired product is not offered, and its version
             answer states the version, the tag, the retirement and the successor. Those are the facts
             compared here; a file it does not publish is not one of them. */
          for (const [got, want, name] of [
            [r.version, row.version, 'version'],
            [r.tag, row.tag, 'tag'],
            [r.published, row.published, 'published'],
          ]) {
            if (want != null && (got ?? null) !== want) diffs.push(`${name} ${JSON.stringify(got ?? null)}`);
          }
          /* The Worker names the successor as an object - product, download, version - and a string is
             accepted too, so this does not care which shape the route grows. What is compared is the door
             path, because that is the fact the row carries: the successor's download URL must end at it. */
          if (row.retired_of != null && r.retired_of !== row.retired_of) diffs.push(`retired_of ${JSON.stringify(r.retired_of ?? null)}`);
          if (r.available !== false) diffs.push(`available ${JSON.stringify(r.available ?? null)}`);
          const successor = typeof r.successor === 'string'
            ? r.successor
            : (r.successor && (r.successor.download || r.successor.door)) || null;
          if (row.door && successor && !String(successor).endsWith(row.door)) diffs.push(`successor ${JSON.stringify(successor)} does not end at door ${JSON.stringify(row.door)}`);
          else if (row.door && !successor) diffs.push('successor missing');
        } else {
          for (const f of ['version', 'tag', 'file', 'sha256', 'size']) {
            if ((r[f] ?? null) !== (row[f] ?? null)) diffs.push(`${f} ${JSON.stringify(r[f] ?? null)}`);
          }
        }
        says.route = diffs.length ? diffs.join(', ') : 'ok';
      } catch (e) { says.route = `unreadable (${e.message})`; }
    } else says.route = 'ok (offline)';
    /* release: the asset the feed names, in the release the feed names. */
    const repo = repoOf(row);
    const rel = await releaseFor(row.tag, repo);
    if (!rel) says.release = `no release named ${row.tag} in ${repo}`;
    else if (rel.__error) says.release = `unreadable (${rel.__error})`;
    else {
      /* A retired row owns no file for the download layer, so "no asset undefined" was this check asking a
         retired row to have a download. The version layer's field is what must exist in that release, and it
         must be the retired family's own artifact - a no-op that names a different app is the disaster the
         19 December paragraph exists to prevent. */
      const assetName = retired ? row.version_file : row.file;
      if (retired && !assetName) says.release = 'retired row names no version_file, so no build can be checked';
      else {
      const asset = (rel.assets || []).find((a) => a.name === assetName);
      if (!asset) says.release = `no asset ${assetName} in ${row.tag}`;
      else {
        const diffs = [];
        if (row.size != null && asset.size != null && Number(asset.size) !== Number(row.size)) diffs.push(`size ${asset.size} vs feed ${row.size}`);
        const digest = sha(asset.digest);
        if (digest && row.sha256 && digest !== sha(row.sha256)) diffs.push(`sha256 ${digest.slice(0, 12)}… vs feed ${sha(row.sha256).slice(0, 12)}…`);
        says.release = diffs.length ? diffs.join(', ') : 'ok';
      }
      }
    }
    const bad = Object.entries(says).filter(([, v]) => v !== 'ok' && v !== 'ok (offline)' && v !== 'not offered on the sheet');
    /* A ROW NOTHING COULD READ IS NOT A ROW THAT DISAGREES. Measured 2026-12-29 on run 52465687240: the
       release reads answered 403 (the quota, not the routes) and this script reported 71 disagreements that
       were all "release: unreadable (… answered HTTP 403)". A disagreement is a fact about the fleet; an
       unreadable source is a fact about the reader, and mixing them made a rate limit and a route defect
       wear the same sentence. Unreadable rows are counted apart and the run ends in could-not-measure. */
    if (bad.length) {
      const onlyUnreadable = bad.every(([, v]) => String(v).startsWith('unreadable ('));
      if (onlyUnreadable) unreadableRows.push({ key, says });
      else problems.push({ key, says });
    }
    else if (says.sheet === 'not offered on the sheet') notOffered.push(key);
    else agreed.push(key);
  }

  const summary = {
    checked: rows.length, agreed: agreed.length, not_offered_on_the_sheet: notOffered.length, disagreed: problems.length,
    unreadable: unreadableRows.length,
    unexplained: problems.map((p) => ({ row: p.key, disagrees: p.says })),
    unmeasured: unreadableRows.map((p) => ({ row: p.key, could_not_read: p.says })),
  };
  if (JSON_OUT) { console.log(JSON.stringify(summary, null, 1)); }
  else {
    for (const p of problems) {
      console.log(`DISAGREE ${p.key}`);
      for (const [source, what] of Object.entries(p.says)) if (what !== 'ok' && what !== 'ok (offline)') console.log(`   ${source}: ${what}`);
    }
    for (const p of unreadableRows) {
      console.log(`UNREADABLE ${p.key} (not a disagreement - this row was not measured)`);
      for (const [source, what] of Object.entries(p.says)) if (String(what).startsWith('unreadable (')) console.log(`   ${source}: ${what}`);
    }
    console.log(`\n${summary.checked} row(s) checked: ${summary.agreed} agree across sheet, feed, route and release, ${summary.not_offered_on_the_sheet} not offered on the sheet (feed and release compared), ${summary.disagreed} disagree, ${summary.unreadable} unreadable`);
    if (unreadableRows.length) console.log(`COULD-NOT-RUN: ${unreadableRows.length} row(s) could not be read from at least one source, so they were not graded. That is a fact about the reader, not about the fleet.`);
  }
  process.exit(problems.length ? 1 : (unreadableRows.length ? 3 : 0));
}
main().catch((e) => { console.error(`COULD-NOT-RUN: ${e.message}`); process.exit(3); });
