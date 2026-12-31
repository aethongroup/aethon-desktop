#!/usr/bin/env node
/* FEED NEWEST - every row in the feed names the newest published release that can serve it.
 *
 * WHAT THIS ASSERTS. For each row in the feed (product/platform), the tag it names must be the newest
 * PUBLISHED release in that row's recorded tag family that actually carries a file for that platform.
 *
 * WHY NOT "the newest release in the family". Measured 2026-12-16: lucid-desktop-v1.10.65 was published
 * at 07:12:35Z carrying LUCID-1.10.65.AppImage, lucid-desktop_1.10.65_amd64.deb and LUCID.Setup.1.10.65.exe
 * and no dmg at all, while lucid-desktop-v1.10.64 carries LUCID-1.10.64-arm64.dmg and -x64.dmg. A rule
 * that only asked "is there a newer tag in the family" redded the two mac rows that were correct where
 * they were, and the only way to satisfy it would be to advertise a mac download that does not exist -
 * the worse failure by far: a page offering something it cannot serve, to a person with no computer to
 * fall back on. Same shape for alhayat-desktop-v2.6.21, ident-v2.2.55 and cortex, none of which carry a
 * dmg. The mac leg is cut separately from the desktop leg, so a family's newest release very often has
 * no mac build, and that is not staleness.
 *
 * WHY DRAFTS ARE NOT PUBLISHED. The job that runs this holds RELEASE_TOKEN, which can see draft releases;
 * the feed generator cannot. A draft is not a release anyone can download, so counting one makes this
 * assertion red about bytes no person can fetch. The draft filter is not a detail - it is the difference
 * between "the page is behind" and "somebody has not clicked publish yet". Do not remove it to make a red
 * go away; if a draft is the reason a row cannot advance, the fix is to publish the release.
 *
 * WHAT IT DOES NOT ASSERT. A row for a platform that no release in the family can serve is skipped, not
 * failed: that is a product decision about which platforms it ships, and it is checked elsewhere (the
 * availability table says so in words on the page).
 *
 * USAGE
 *   node tools/release/feed-newest-assert.mjs
 *   node tools/release/feed-newest-assert.mjs --feed downloads/versions.json --families tools/release/router-families.json
 *   node tools/release/feed-newest-assert.mjs --feed f.json --releases-json r.json --families fam.json   (offline: releases JSON keyed by repository; legacy array = default repository only)
 *   node tools/release/feed-newest-assert.mjs --self-test
 *
 * EXIT: 0 every row is the newest it can be; 1 a row names an older release than one that can serve it;
 *       3 the release list could not be read, so nothing was asserted (could-not-run, never a pass).
 */
import { readFileSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { tagIsInFamily, doubledPrefix } from './tag-family.mjs';
import { repoOf, repoList } from './repo-shape.mjs';
import { readRepoReleases as readReleaseList, readRepoReleasesUntil } from './release-list.mjs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };

/* THE VERDICT LEAVES THIS PROCESS AS A FILE, NOT ONLY AS AN EXIT CODE.
   Exit 3 has nowhere to land in a GitHub job: the step fails, the job concludes failure, and a reader sees
   a red on a question nobody answered. Measured 2026-12-22 on run 51162348321 ("Update feeds stay fresh"):
   the assert said "COULD-NOT-RUN: 3 row(s) could not be judged because their family was not in the release
   list that was read" and the run read as a failed check of the feed. Three outcomes, three words, and the
   caller decides what each one means: pass ships, fail reds, could-not-measure warns and ships nothing.
   The file carries the rows as well as the sentence, so a reader does not have to parse prose to find them. */
const RESULT_FILE = arg('result-file', '');
function writeResult(verdict, sentence, rows = []) {
  if (!RESULT_FILE) return;
  try {
    writeFileSync(RESULT_FILE, JSON.stringify({ verdict, sentence, rows }, null, 1) + '\n');
  } catch (e) {
    console.error(`COULD-NOT-RUN: the result file ${RESULT_FILE} could not be written (${e.message}), so this run's verdict exists only in its exit code`);
  }
}
const REPO = arg('repo', 'aethongroup/aethon-desktop');
const GRACE = Number(arg('grace-seconds', '180'));
const FEED = resolve(arg('feed', fileURLToPath(new URL('../../downloads/versions.json', import.meta.url))));
const FAMILIES = resolve(arg('families', fileURLToPath(new URL('./router-families.json', import.meta.url))));
const RELEASES_JSON = arg('releases-json', '');
/* GH_TOKEN IS WHAT MOST OF THIS REPOSITORY'S STEPS SET. This read GITHUB_TOKEN or RELEASE_TOKEN only, so a step
   that exported GH_TOKEN ran every probe unauthenticated and the calls counted against the IP's limit rather than
   the app's - measured 2026-12-22, when the convergence step in downloads-page.yml (which sets no token at all)
   collected eight 429s in one run while the gate step beside it, which does set GITHUB_TOKEN, read the same rows
   without trouble. A reader that is quietly anonymous is a reader whose limits arrive early and whose refusals look
   like the account's. */
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || process.env.RELEASE_TOKEN || '';

/* One predicate per platform, and each one is "can this file serve that row" rather than "does the name
   look like it". A mac row is served by a dmg that is not the Intel one; a mac-intel row by the Intel
   one. A single universal dmg satisfies both, which is correct: it can serve both. */
const isDmg = (n) => /\.dmg$/i.test(n);
const isIntelDmg = (n) => isDmg(n) && /(x64|intel|x86_64|amd64)/i.test(n);
const SERVES = {
  windows: (n) => /\.(exe|msi)$/i.test(n),
  linux: (n) => /\.appimage$/i.test(n),
  'linux-deb': (n) => /\.deb$/i.test(n),
  mac: (n) => isDmg(n) && !isIntelDmg(n),
  'mac-intel': (n) => isIntelDmg(n),
  android: (n) => /\.apk$/i.test(n),
  web: (n) => /\.zip$/i.test(n)
};

/* NEWEST IS BY PUBLICATION DATE, because that is the rule the generator itself uses and it is the only
   rule that survives the tags this repo actually cuts. Half the families are tagged with a version
   (lucid-desktop-v1.10.65) and half with a content hash (prism-web-v140bd5d, ferry-v29ed374); reading
   "4961798" as a version makes a 2026-12-10 payload release look newer than the 2026-12-15 one the feed
   correctly names, and that is a false red about a row that is right. Two releases published in the same
   second are ordered by tag so the answer is stable rather than list-order. */
const newerThan = (a, b) => {
  const pa = String(a.published || ''); const pb = String(b.published || '');
  if (pa !== pb) return pa > pb;
  return String(a.tag || '') > String(b.tag || '');
};

/* A LATER PUBLISH IS NOT A NEWER BUILD IF ITS VERSION IS LOWER.
 *
 * Measured 2026-12-18: cortex-desktop-v5.87.4 was published first, then cortex-desktop-v5.87.3 at 14:41:00Z - a
 * version going backwards - and this gate refused the two cortex linux rows for naming 5.87.4, the higher version,
 * because 5.87.3 was published later. The rows were right and the red sent its reader to the wrong place.
 *
 * The rule, in one sentence: a row is behind when a release published after it carries a file for that same
 * platform AND a version that is not lower than the row's. A later publish with a lower version is a version
 * regression, which is reported as its own finding rather than as a row that is behind - the two need different
 * people.
 *
 * Only dotted numeric versions are compared. Half the families are tagged with a content hash (prism-web-v140bd5d),
 * and a hash has no ordering: for those the date remains the only rule, which is why this returns null rather than
 * guessing.
 */
export function versionOf(tag) {
  const m = String(tag || '').match(/[vV]?(\d+(?:\.\d+)+)$/);
  if (!m) return null;
  return m[1].split('.').map((n) => Number(n));
}
export function versionIsLower(a, b) {
  const va = versionOf(a), vb = versionOf(b);
  if (!va || !vb) return false;
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    const x = va[i] ?? 0, y = vb[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

/* The whole judgement, as a function of three documents, so a fixture can drive it in both directions
   with no network. Returns { failures, skipped } and never throws on a row it cannot judge. */
export function check(feed, releasesByRepo, families, sources = {}, defaultRepo = REPO, webServes = null) {
  const failures = [];
  const late = [];
  const skipped = [];
  const out = { regressions: [] };
  const unseen = [];
  /* A web row's file is a site tree, not a program, and a zip that cannot serve a site is not a release that
     can serve that row. Kept apart from `failures` because the two send a reader to different places: a
     failure is a feed that has to be regenerated, and this is a pack that has to be repacked. */
  const unservable = [];
  /* Web releases OLDER than the row they would serve. They cannot make any row behind, so they are not defects to
     act on - but their absence from the judgement is still named, so a reader knows they were opened and set aside
     rather than never looked at. */
  const superseded = [];
  const unmeasured = [];
  const unjudged = [];
  /* When the feed itself was generated. A row cannot name a file that did not exist yet, so an asset
     attached after this stamp is a fact about the ORDER of two jobs, not a stale row - and saying
     "stale" about it sends someone to re-pin a table that was right when it was written. Measured
     2026-12-16: the feed generated 09:41:54Z, LUCID 1.10.66's AppImage and .deb attached 09:43:30Z, and
     the linux rows named 1.10.65 correctly at the moment they were computed. */
  const generated = Date.parse(feed.generated || '') || null;
  const byRepo = Array.isArray(releasesByRepo) ? { [defaultRepo]: releasesByRepo } : releasesByRepo;
  for (const [product, body] of Object.entries(feed.products || {})) {
    for (const [platform, row] of Object.entries(body.platforms || {})) {
      /* THE REPOSITORY IS THE ROW'S OWN, NOT THE PRODUCT'S. A product whose packages are split across two
         repositories - MAJLIS, whose Android APK publishes from aethon-desktop while its five desktop rows
         publish from majlis-desktop - has no single list that can judge all of its rows. Asking per product
         here read the desktop list for the Android row, and once the record carried the split shape the
         object reached this comparison and refused the whole tree (run 4745). */
      const repo = repoOf(product, platform, sources, defaultRepo);
      const published = (byRepo[repo] || []).filter((r) => !r.draft && (r.published_at || r.created_at));
      const serves = SERVES[platform];
      // A NULL PREFIX IS NOT A FAMILY. The record writes orbit's windows/linux/linux-deb entries as [null]
      // rather than [] - the router declares no family for them - and a list holding one null has length 1,
      // so a check written as "if there are no prefixes" read it as a declaration and then matched nothing,
      // which is how three true rows became unjudgeable. Emptied here, once, before anything reads it.
      let prefixes = (((families[product] || {})[platform]) || []).filter((p) => typeof p === 'string' && p.trim() !== '');
      if (!serves || !row.tag) { skipped.push(`${product}/${platform}`); continue; }
      /* A PRODUCT THAT DECLARES NO FAMILIES OF ITS OWN, judged by the family its tag names.
         orbit is an alias of orion - the router says so at its own table: "/dl/orbit/<os> keeps answering
         through the orbit->orion alias above; this entry declares no families of its own" - so its rows carry
         orion-desktop-v tags while its entry declares nothing. Judging those rows against nothing made them
         unjudgeable, and on 2026-12-22 that stopped the download page from publishing at all: run 51169224020
         refused with "3 row(s) could not be judged because their family was not in the release list that was
         read: orbit/windows, orbit/linux, orbit/linux-deb", on rows that were true.
         The family a row belongs to is readable from the tag it names. That reading is used ONLY when the
         product declares no families for this platform, and only when exactly one product's families claim
         that tag - so a row that names a foreign family is still a row about its own product, and a tag two
         families could claim is left unjudged rather than guessed. */
      let viaTag = '';
      if (!prefixes.length) {
        const owners = Object.entries(families)
          .filter(([, fams]) => tagIsInFamily(String(row.tag || ''), (fams || {})[platform] || []))
          .map(([name]) => name);
        if (owners.length === 1) { prefixes = families[owners[0]][platform]; viaTag = owners[0]; }
      }
      if (!prefixes.length) { skipped.push(`${product}/${platform}`); continue; }
      if (viaTag) console.log(`note: ${product}/${platform} declares no families of its own; judged through ${viaTag}, the family its tag ${row.tag} belongs to`);
      /* The comparison is by publication date, so a row without one cannot be judged - and guessing from
         the tag alone is how a hash-tagged family gets called stale. Counted, not passed. */
      if (!row.published) { unseen.push(`${product}/${platform} (the row carries no published date)`); continue; }
      /* THE ROUTER'S RULE, NOT A STRING PREFIX. On 2026-12-18 forge-web-vvaacfd55 matched "forge-web-v" by
         string prefix here and redded every page deploy, while the router's familyMatch put it in no family
         at all because "vaacfd55" is neither hex nor a digit - so the row could never move and this gate
         could never pass. One rule for one fact: the family question is answered by the Worker's own
         familyMatch, taken from its source. */
      const inFamily = published.filter((r) => tagIsInFamily(String(r.tag_name || ''), prefixes));
      const candidates = inFamily
        .filter((r) => (r.assets || []).some((a) => serves(a.name)))
        .map((r) => {
          const a = (r.assets || []).find((x) => serves(x.name));
          return { tag: r.tag_name, published: r.published_at || r.created_at, asset: a.name, attached: a.created_at || null };
        });
      /* Two different absences, kept apart. A family that was read and has no file for this platform is a
         product decision and is skipped. A family that was never in the release list at all is a row this
         run could not judge, and saying so is the difference between "nothing to see" and "nobody looked". */
      if (!inFamily.length) { unseen.push(`${product}/${platform}`); continue; }
      if (!candidates.length) { skipped.push(`${product}/${platform}`); continue; }
      /* MEASURED 2026-12-17: forge-web-vvaacfd55 packed public/ as a directory, so its zip held
         public/index.html and public/version.json and nothing at the root. The feed's reader could not state
         the row's version and correctly kept the older release, while this assertion - asking only for a name
         ending .zip - called that row stale on every page run for four hours and five runs. A zip that cannot
         serve a site cannot serve a web row, so it does not count as a release that can, and the note says so
         rather than the row being called behind. */
      let judged = candidates;
      if (platform === 'web' && webServes) {
        judged = candidates.filter((c) => {
          const s = webServes[c.tag];
          if (!s) return true;
          if (s.state === 'does-not-serve') {
            /* MEASURED 2026-12-18, run 50322218734: this line named forge-web-v242b36f - published 2026-12-11, a
               week older than the row's own 2026-12-18 build - as "a packaging defect ... repack and publish the
               same build". Nothing was wrong with it: a superseded release cannot make a row behind, and its
               public/ root was the packing convention of its day. A note that sends its reader to repack a
               seven-day-old release is noise that will never clear, and noise that never clears is how a real
               line gets skipped. Only a release published after the row can withhold an update from it; the
               older ones are counted and named in one line, not raised as a defect. */
            const later = newerThan(c, { tag: row.tag, published: row.published || '' });
            if (later) unservable.push({ row: `${product}/${platform}`, tag: c.tag, file: c.asset, why: s.why });
            else if (!superseded.some((x) => x.tag === c.tag)) superseded.push({ row: `${product}/${platform}`, tag: c.tag, published: c.published, why: s.why });
            return false;
          }
          if (s.state === 'could-not-measure') {
            unmeasured.push({ row: `${product}/${platform}`, tag: c.tag, file: c.asset, why: s.why });
            /* AN UNMEASURED CANDIDATE DOES NOT COUNT AS ABLE TO SERVE. Until 2026-12-22 it was judged "as if it
               can", which meant that under rate limiting a newer release this run could not read made the row
               look CURRENT - the gate got quieter the harder it was pushed, and reported a healthier feed than
               existed. A candidate that could not be read and is newer than the row makes the row unjudged: it
               is not a pass and it is not a failure, it is COULD-NOT-MEASURE, and the run says so. */
            if (newerThan(c, { tag: row.tag, published: row.published || '' })) unjudged.push({ row: `${product}/${platform}`, tag: c.tag, file: c.asset, why: s.why });
          }
          return true;
        });
      }
      if (!judged.length) { skipped.push(`${product}/${platform}`); continue; }
      /* A candidate published later with a lower version is a regression, not a newer build: it is set aside
         here and reported on its own list, so the row is judged only against releases that could legitimately
         replace it. */
      const regressions = judged.filter((c) => newerThan(c, { tag: row.tag, published: row.published || '' })
        && versionIsLower(c.tag, row.tag));
      for (const r of regressions) {
        out.regressions.push({ row: `${product}/${platform}`, names: row.tag, later: r.tag, published: r.published, file: r.asset });
      }
      if (unjudged.some((u) => u.row === `${product}/${platform}`)) continue;
      const eligible = judged.filter((c) => !regressions.includes(c));
      if (!eligible.length) continue;
      const newest = eligible.reduce((best, c) => (newerThan(c, best) ? c : best), eligible[0]);
      if (newerThan(newest, { tag: row.tag, published: row.published || '' })) {
        const entry = {
          row: `${product}/${platform}`, names: row.tag, file: row.file || '',
          newest: newest.tag, newest_file: newest.asset, published: newest.published, attached: newest.attached
        };
        /* A release that landed in the seconds around the feed's own generation is late, not a failure.
           The generator reads the release list and then writes its stamp a moment later, and that list is
           eventually consistent - the same window the release resolver exists for. Measured 2026-12-19:
           orion-android-v0.6.0 published 12:42:46Z, the feed for that event was generated 12:42:50Z and
           named 0.5.9, and this assertion redded the site deploy at 12:50:12Z for a four-second window
           nobody could have closed. The window is a parameter so it can be argued about in one place. */
        const GRACE_MS = GRACE * 1000;
        const attachedAt = Date.parse(newest.attached || '') || null;
        const publishedAt = Date.parse(newest.published || '') || null;
        const newestAt = Math.max(attachedAt || 0, publishedAt || 0) || null;
        if (generated && newestAt && newestAt > generated - GRACE_MS) {
          late.push({ ...entry, generated: feed.generated, within_grace_seconds: GRACE });
        } else failures.push(entry);
      }
    }
  }
  return { failures, late, skipped, unseen, unservable, superseded, unmeasured, unjudged, regressions: out.regressions };
}

/* The paging lives in release-list.mjs, with its own fixture, so every reader that walks releases can
   share one answer to "where does the list end" instead of each carrying its own number. */
async function readRepoReleases(repo, want = []) {
  return readReleaseList(repo, { token: TOKEN });
}

/* THE READ THAT KNOWS WHAT IT IS LOOKING FOR. Every row the feed names carries a tag, so the reader can stop
   as soon as each of those tags has produced a published release instead of walking a list whose length
   nobody controls. The tags the pages did not contain are asked for by their own tag - one request each -
   because a tag lookup cannot be pushed out of view by later releases, and because "the pages did not
   contain it" must never be read as "it does not exist". A tag lookup cannot tell a draft from a removed
   release (both 404), so a missing tag stays one category until somebody needs the difference. */
async function readRepoReleasesBounded(repo, want) {
  if (!want || want.size === 0) return readRepoReleases(repo);
  const { releases, missing, pages } = await readRepoReleasesUntil(repo, { want: [...want], token: TOKEN });
  const looked = [];
  for (const tag of missing) {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`, {
      headers: { accept: 'application/vnd.github+json', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
      signal: AbortSignal.timeout(60000)
    });
    looked.push(tag);
    if (res.status === 404) continue;   // one category: not on the pages, and not answerable by its tag
    if (!res.ok) throw new Error(`the tag ${tag} in ${repo} answered ${res.status}, so what the feed names there was not measured`);
    releases.push(await res.json());
  }
  console.error(`read ${repo}: ${pages} page(s) for ${want.size} named tag(s), ${missing.length} looked up by tag${looked.length ? ` (${looked.join(', ')})` : ''}`);
  return releases;
}

/* CAN THIS ZIP SERVE A WEB ROW. Read from the artifact's own central directory: the row hands out the site
   tree, so what matters is whether the tree is at the zip's root, not what the file is called. */
/* index.html IS THE WHOLE TEST. Measured 2026-12-18 on the two shapes: FORGE's bad pack put every file one
   level down (public/index.html), which is a tree no static host can serve, while LUCID's lucid-v816-web.zip
   and PRISM's prism-v271-web.zip are flat with index.html at the root and carry NO version.json at all -
   their rows take the version from the live app, which is what the generator does when the asset has none.
   Requiring version.json as well marked five correct packs as unable to serve, which is the same mistake as
   the string-prefix family match: a test that asks for something the row does not need. */
const WEB_ROOT = ['index.html'];

function zipRootNames(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const names = [];
  for (let i = 0; i < count; i++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) return null;
    const nlen = buf.readUInt16LE(off + 28);
    const elen = buf.readUInt16LE(off + 30);
    const clen = buf.readUInt16LE(off + 32);
    names.push(buf.toString('utf8', off + 46, off + 46 + nlen));
    off += 46 + nlen + elen + clen;
  }
  return names;
}

/* A 429 IS A STATEMENT ABOUT THE ACCOUNT'S RATE, NOT ABOUT THIS FILE, AND IT IS NEARLY ALWAYS TRANSIENT.
   Measured 2026-12-22: one run of this assertion against the live feed collected eight 429s in a row - every
   prism-web row - because every lane was regenerating at once. A single attempt turns a busy minute into eight
   rows the gate cannot see, so the probe retries with backoff before it gives up, and says how many attempts it
   made when it does. */
const RETRY_DELAYS_MS = [1000, 4000];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function webZipState(assetUrl) {
  try {
    let res;
    for (let attempt = 0; ; attempt++) {
      res = await fetch(assetUrl, {
        headers: { accept: 'application/octet-stream', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
        signal: AbortSignal.timeout(120000)
      });
      if (res.status !== 429 || attempt >= RETRY_DELAYS_MS.length) break;
      await sleep(RETRY_DELAYS_MS[attempt]);
    }
    if (!res.ok) return { state: 'could-not-measure', why: `the zip answered ${res.status}${res.status === 429 ? ` after ${RETRY_DELAYS_MS.length + 1} attempts` : ''}` };
    const names = zipRootNames(Buffer.from(await res.arrayBuffer()));
    if (!names) return { state: 'could-not-measure', why: 'the zip central directory could not be read' };
    const missing = WEB_ROOT.filter((n) => !names.includes(n));
    if (missing.length) return { state: 'does-not-serve', why: `the zip carries no ${missing.join(' and no ')} at its root, so it is not a tree a static host can serve` };
    return { state: 'serves' };
  } catch (e) {
    return { state: 'could-not-measure', why: String((e && e.message) || e) };
  }
}

async function selfTest() {
  let n = 0;
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
  const families = { lucid: { mac: ['lucid-desktop-v'], 'mac-intel': ['lucid-desktop-v'], windows: ['lucid-desktop-v'] } };
  const rel = (tag, published, assets, extra = {}) => ({ tag_name: tag, published_at: published, draft: false, assets: assets.map((name) => ({ name })), ...extra });

  // The 2026-12-16 shape: a newer desktop release with no dmg must not make the mac rows stale.
  const releases = [
    rel('lucid-desktop-v1.10.64', '2026-12-15T23:11:52Z', ['LUCID-1.10.64-arm64.dmg', 'LUCID-1.10.64-x64.dmg', 'LUCID-1.10.64.AppImage']),
    rel('lucid-desktop-v1.10.65', '2026-12-16T07:12:35Z', ['LUCID-1.10.65.AppImage', 'lucid-desktop_1.10.65_amd64.deb', 'LUCID.Setup.1.10.65.exe'])
  ];
  const feedOk = { products: { lucid: { platforms: {
    windows: { tag: 'lucid-desktop-v1.10.65', file: 'LUCID.Setup.1.10.65.exe', published: '2026-12-16T07:12:35Z' },
    mac: { tag: 'lucid-desktop-v1.10.64', file: 'LUCID-1.10.64-arm64.dmg', published: '2026-12-15T23:11:52Z' },
    'mac-intel': { tag: 'lucid-desktop-v1.10.64', file: 'LUCID-1.10.64-x64.dmg', published: '2026-12-15T23:11:52Z' }
  } } } };
  let r = check(feedOk, releases, families);
  ok(r.failures.length === 0, 'a mac row on the newest release that carries a dmg passes while a newer release carries none');

  // The 2026-12-28 shape, and the one this fixture did not model: a RETIRED ROW WITH NO `file` AT ALL.
  //
  // alhayat/mac and alhayat/mac-intel in the served feed carry {state: retired, door: /dl/alhayat-room/mac,
  // tag: alhayat-desktop-v2.6.24} and nothing else - no file name to read an extension from. A rule that
  // filters candidates by the row's extension therefore has nothing to filter on, matches every release,
  // and calls a correct row stale against a newer release that ships no dmg. That is exactly what the
  // deploy ran on 2026-12-28 (site-datum's older copy, "the harness copy was not present"), and it
  // refused a deploy whose rows were right. The row's platform is in the feed itself, so the case below
  // is the data that broke it, not the data the rule was written from.
  const doorFeed = { products: { alhayat: { platforms: {
    mac: { state: 'retired', retired: true, retired_of: 'alhayat-room', door: '/dl/alhayat-room/mac', tag: 'alhayat-desktop-v2.6.24' },
    'mac-intel': { state: 'retired', retired: true, retired_of: 'alhayat-room', door: '/dl/alhayat-room/mac-intel', tag: 'alhayat-desktop-v2.6.24' }
  } } } };
  const doorReleases = [
    rel('alhayat-desktop-v2.6.24', '2026-12-18T19:07:29Z', ['Al-Hayat-2.6.24-arm64.dmg', 'Al-Hayat-2.6.24-x64.dmg', 'Al-Hayat-2.6.24-x64.exe']),
    rel('alhayat-desktop-v2.6.25', '2026-12-22T20:38:20Z', ['Al-Hayat-2.6.25-x64.exe', 'Al-Hayat-2.6.25-x86_64.AppImage'])
  ];
  const doorFamilies = { alhayat: { mac: ['alhayat-desktop-v'], 'mac-intel': ['alhayat-desktop-v'], windows: ['alhayat-desktop-v'] } };
  const rd = check(doorFeed, doorReleases, doorFamilies);
  ok(rd.failures.length === 0, 'a row with no file name is judged by its platform, so a newer release that carries no dmg does not make it stale');

  // A row genuinely behind: 1.10.65 carries a dmg, so the mac row must name it.
  const releasesWithDmg = releases.map((x) => x.tag_name === 'lucid-desktop-v1.10.65'
    ? rel('lucid-desktop-v1.10.65', '2026-12-16T07:12:35Z', ['LUCID-1.10.65.AppImage', 'LUCID-1.10.65-arm64.dmg', 'LUCID-1.10.65-x64.dmg'])
    : x);
  r = check(feedOk, releasesWithDmg, families);
  ok(r.failures.length === 2 && r.failures.every((f) => f.newest === 'lucid-desktop-v1.10.65'),
    'a mac row behind a release that DOES carry a dmg fails, naming the newer tag (' + r.failures.length + ')');
  ok(r.failures.some((f) => f.row === 'lucid/mac' && f.newest_file === 'LUCID-1.10.65-arm64.dmg'),
    'the failure names the file that proves it');

  // A draft is not published: it must not move the answer.
  const withDraft = [...releases, rel('lucid-desktop-v1.10.66', '2026-12-16T09:00:00Z', ['LUCID-1.10.66-arm64.dmg', 'LUCID-1.10.66-x64.dmg'], { draft: true })];
  r = check(feedOk, withDraft, families);
  ok(r.failures.length === 0, 'a DRAFT release carrying a dmg does not make the mac rows stale');

  // The 2026-12-16 order-of-jobs case: the feed predates the file, so the row is due a regeneration and
  // is not called stale. Same releases as the failing case above, with the dmg attached after the stamp.
  const feedStamped = { generated: '2026-12-16T09:41:54.641Z', products: feedOk.products };
  const lateReleases = releasesWithDmg.map((x) => x.tag_name === 'lucid-desktop-v1.10.65'
    ? { ...x, assets: x.assets.map((a) => ({ ...a, created_at: /dmg$/.test(a.name) ? '2026-12-16T09:43:30Z' : '2026-12-16T07:33:38Z' })) }
    : x);
  r = check(feedStamped, lateReleases, families);
  ok(r.failures.length === 0 && r.late.length === 2 && r.late.every((f) => f.row.startsWith('lucid/mac')),
    'a file attached after the feed generation is REGENERATION DUE, not a stale row (' + r.late.length + ')');
  const lateLine = lateSentence(r.late);
  ok(/lucid\/mac/.test(lateLine) && /lucid-desktop-v1\.10\.65/.test(lateLine) && /2026-12-16T09:43:30Z/.test(lateLine),
    'the COULD-NOT-RUN sentence names the row, the release and the time the file attached, not only a count');
  const earlyReleases = releasesWithDmg.map((x) => x.tag_name === 'lucid-desktop-v1.10.65'
    ? { ...x, assets: x.assets.map((a) => ({ ...a, created_at: '2026-12-16T07:33:38Z' })) }
    : x);
  r = check(feedStamped, earlyReleases, families);
  ok(r.late.length === 0 && r.failures.length === 2,
    'the same rows with the file attached BEFORE the generation are still a failure');

  // A platform no release can serve is skipped, not failed.
  const feedWeb = { products: { lucid: { platforms: { web: { tag: 'lucid-desktop-v1.10.64', file: 'lucid.zip', published: '2026-12-15T23:11:52Z' } } } } };
  r = check(feedWeb, releases, { lucid: { web: ['lucid-desktop-v'] } });
  ok(r.failures.length === 0 && r.skipped.length === 1 && r.unseen.length === 0,
    'a row whose family was read and carries no file for it is skipped, and counted');
  r = check({ products: { nur: { platforms: { android: { tag: 'nur-android-v1.0.12', file: 'nur.apk', published: '2026-12-15T16:44:37Z' } } } } }, releases, { nur: { android: ['nur-android-v'] } });
  ok(r.unseen.length === 1 && r.skipped.length === 0, 'a row whose family is not in the release list is NOT judged, and is counted apart');

  // The same version spelled differently is not newer.
  ok(!newerThan({ tag: 'lucid-desktop-v1.10.65', published: '2026-12-16T07:12:35Z' }, { tag: 'lucid-desktop-v1.10.65', published: '2026-12-16T07:12:35Z' }),
    'a row on the newest tag is not reported as behind itself');
  ok(!newerThan({ tag: 'prism-web-v4961798', published: '2026-12-10T08:12:02Z' }, { tag: 'prism-web-v140bd5d', published: '2026-12-15T18:49:17Z' }),
    'a hash-tagged release from five days ago is not "newer" than the one the feed names');
  ok(newerThan({ tag: 'lucid-android-v1.10.65', published: '2026-12-16T07:42:26Z' }, { tag: 'lucid-android-v1.10.64', published: '2026-12-15T22:31:36Z' }),
    'a release published after the row is newer');
  const redline = { products: { redline: { platforms: { windows: { tag: 'v1.0.0', file: 'setup.exe', published: '2026-12-15T00:00:00Z' } } } } };
  const rf = { redline: { windows: ['v'] } };
  const redRepo = 'example/redline-downloads';
  const sources = { redline: { repo: redRepo } };
  const base = rel('v1.0.0', '2026-12-15T00:00:00Z', ['setup.exe']);
  const next = rel('v1.1.0', '2026-12-16T00:00:00Z', ['new.exe']);
  r = check(redline, { [REPO]: [next], [redRepo]: [base] }, rf, sources);
  ok(r.failures.length === 0 && r.unseen.length === 0, 'a same-prefix tag from another repository does not make a REDLINE row stale');
  r = check(redline, { [REPO]: [base], [redRepo]: [base, next] }, rf, sources);
  ok(r.failures.length === 1 && r.failures[0].newest === next.tag_name, 'a newer serving release in the recorded REDLINE repository does make its row stale');
  r = check(redline, { [REPO]: [base] }, rf, sources);
  ok(r.unseen.length === 1 && r.failures.length === 0, 'an unread REDLINE repository leaves the row unjudged even if another repository has its tag');
  /* A PRODUCT WHOSE PACKAGES LIVE IN TWO REPOSITORIES, which is MAJLIS: its Android APK is cut and published by
     aethon-desktop while its five desktop rows publish from majlis-desktop. The gate read one repository per
     product until 2026-12-31, when the record was regenerated carrying the split shape and the object reached
     readRepoReleases as "[object Object]" - the deploy gate refused the whole tree and a green generation
     never published (run 4745, step 16). These cases hold the resolution to the row. */
  const splitFeed = { products: { majlis: { platforms: {
    windows: { tag: 'v1.1.1', file: 'MAJLIS-Setup-1.1.1.exe', published: '2026-12-31T00:00:00Z' },
    android: { tag: 'majlis-android-v1.1.0', file: 'MAJLIS-Android-1.1.0-release.apk', published: '2026-12-31T14:07:31Z' } } } } };
  const splitFamilies = { majlis: { windows: ['v'], android: ['majlis-android-v'] } };
  const splitSources = { majlis: { repo: { default: 'example/majlis-desktop', android: REPO } } };
  const deskList = [rel('v1.1.1', '2026-12-31T00:00:00Z', ['MAJLIS-Setup-1.1.1.exe'])];
  const androidList = [rel('majlis-android-v1.1.0', '2026-12-31T14:07:31Z', ['MAJLIS-Android-1.1.0-release.apk'])];
  r = check(splitFeed, { 'example/majlis-desktop': deskList, [REPO]: androidList }, splitFamilies, splitSources);
  ok(r.failures.length === 0 && r.unseen.length === 0 && r.skipped.length === 0,
    'a product split across two repositories is judged against each row\'s own repository (majlis: desktop rows from majlis-desktop, the APK row from aethon-desktop)');
  r = check(splitFeed, { 'example/majlis-desktop': [...deskList, ...androidList], [REPO]: [] }, splitFamilies, splitSources);
  ok(r.unseen.length === 1 && /majlis\/android/.test(r.unseen[0]) && r.failures.length === 0,
    'and the Android row is unjudged when only the desktop repository was read, rather than passed by the wrong list');
  r = check(splitFeed, { 'example/majlis-desktop': [...deskList, rel('majlis-android-v1.2.0', '2026-12-31T16:00:00Z', ['MAJLIS-Android-1.2.0-release.apk'])], [REPO]: androidList }, splitFamilies, splitSources);
  ok(r.failures.length === 0,
    'a newer APK-family release sitting in the DESKTOP repository does not make the APK row behind - the row is judged against its own repository, which is the case a per-product reading gets wrong');
  /* The three shapes the router's table can carry, asked directly, so a fourth shape fails here rather than in a deploy. */
  const shapes = { stringy: { repo: 'o/one' }, split: { repo: { default: 'o/desk', android: 'o/and' } }, none: {} };
  ok(repoOf('stringy', 'android', shapes, 'o/default') === 'o/one' && repoOf('none', 'android', shapes, 'o/default') === 'o/default',
    'a string repository and an absent one resolve as they always did');
  ok(repoOf('split', 'android', shapes, 'o/default') === 'o/and' && repoOf('split', 'windows', shapes, 'o/default') === 'o/desk',
    'a split repository resolves the platform it names and the default for the platforms it does not');
  ok(JSON.stringify(repoList('split', shapes, 'o/default').slice().sort()) === JSON.stringify(['o/and', 'o/desk']) && repoList('none', shapes, 'o/default')[0] === 'o/default',
    'every repository a split product can be read from is listed once, and a product with none is the default');
  // 2026-12-18: a tag whose id already carries the prefix letter does not belong to the family, and the
  // assertion has to ask the router's question rather than a string prefix - this is the case that redded
  // every page deploy for four hours while the row could not move.
  const dupFeed = { products: { forge: { platforms: { web: { tag: 'forge-web-vf17b3cd', file: 'forge-web-vf17b3cd.zip', published: '2026-12-12T04:19:20Z' } } } } };
  const dupFamilies = { forge: { web: ['forge-web-v'] } };
  const dupReleases = [
    rel('forge-web-vf17b3cd', '2026-12-12T04:19:20Z', ['forge-web-vf17b3cd.zip']),
    rel('forge-web-vvaacfd55', '2026-12-18T01:55:18Z', ['forge-web-vvaacfd55.zip'])
  ];
  r = check(dupFeed, dupReleases, dupFamilies);
  ok(r.failures.length === 0, 'a tag that does not parse into its family is not counted as a newer release in it (forge-web-vvaacfd55)');
  r = check(dupFeed, [dupReleases[0], rel('forge-web-vaacfd55', '2026-12-18T01:55:18Z', ['forge-web-vaacfd55.zip'])], dupFamilies);
  ok(r.failures.length === 1 && r.failures[0].newest === 'forge-web-vaacfd55', 'the same release under a tag that DOES parse is counted, so the rule is not a blanket pass');

  // 2026-12-17: a web row behind a release whose zip cannot serve a site is not a row that is behind.
  const webFeed = { products: { forge: { platforms: { web: { tag: 'forge-web-vf17b3cd', file: 'forge-web-vf17b3cd.zip', published: '2026-12-12T04:19:20Z' } } } } };
  const webFamilies = { forge: { web: ['forge-web-v'] } };
  const webReleases = [
    rel('forge-web-vf17b3cd', '2026-12-12T04:19:20Z', ['forge-web-vf17b3cd.zip']),
    rel('forge-web-vaacfd55', '2026-12-17T18:11:09Z', ['forge-web-vaacfd55.zip'])
  ];
  r = check(webFeed, webReleases, webFamilies);
  ok(r.failures.length === 1 && r.failures[0].row === 'forge/web',
    'with nothing measured, a newer zip still makes the web row stale (the predicate is not loosened by default)');
  r = check(webFeed, webReleases, webFamilies, {}, REPO, { 'forge-web-vaacfd55': { state: 'does-not-serve', why: 'the zip carries no index.html and no version.json at its root' } });
  ok(r.failures.length === 0 && r.unservable.length === 1 && r.unservable[0].tag === 'forge-web-vaacfd55',
    'a newer zip whose tree is one level down does NOT make the web row stale, and the pack is named instead');
  r = check(webFeed, webReleases, webFamilies, {}, REPO, { 'forge-web-vaacfd55': { state: 'serves' } });
  ok(r.failures.length === 1 && r.failures[0].newest === 'forge-web-vaacfd55',
    'a newer zip that DOES carry the site at its root still makes the row stale - the fix cannot be used to hide a real one');
  r = check(webFeed, webReleases, webFamilies, {}, REPO, { 'forge-web-vaacfd55': { state: 'could-not-measure', why: 'the zip answered 403' } });
  /* CHANGED 2026-12-22, and the change is stricter rather than looser. This used to assert the row came out as a
     FAILURE, because an unreadable newer zip was judged "as if it can serve". That made a rate-limited run report
     a row as behind on evidence it did not have. The row is now unjudged: neither a pass nor a failure, and the
     run exits 3 so nothing can quote it as a clean read. */
  ok(r.failures.length === 0 && r.unmeasured.length === 1 && r.unjudged.length === 1 && /403/.test(r.unmeasured[0].why),
    'a zip that could not be read leaves the row unjudged - not a pass, and not a failure on evidence nobody has');
  r = check(webFeed, webReleases, webFamilies, {}, REPO, { 'forge-web-vaacfd55': { state: 'could-not-measure', why: 'the zip answered 429 after 3 attempts' } });
  ok(r.unjudged.length === 1 && /429/.test(r.unjudged[0].why),
    'a throttled zip is named as throttling in the row it left unjudged, so a busy minute is not read as a fault');

  /* THE AGE OF THE UNSERVABLE ZIP, which is the other half of that case. Run 50322218734 (2026-12-18) named
     forge-web-v242b36f - a release from a week earlier, already superseded - as a packaging defect to repack.
     A release older than the row cannot withhold an update from it, so it must not be raised; it must still be
     named, so its absence from the judgement is not silent. */
  const oldWebReleases = [
    rel('forge-web-v242b36f', '2026-12-11T12:52:13Z', ['forge-web-v242b36f.zip']),
    rel('forge-web-vf17b3cd', '2026-12-12T04:19:20Z', ['forge-web-vf17b3cd.zip'])
  ];
  const oldWebFeed = { products: { forge: { platforms: { web: { tag: 'forge-web-vf17b3cd', file: 'forge-web-vf17b3cd.zip', published: '2026-12-12T04:19:20Z' } } } } };
  r = check(oldWebFeed, oldWebReleases, webFamilies, {}, REPO, { 'forge-web-v242b36f': { state: 'does-not-serve', why: 'the zip carries no index.html at its root' } });
  ok(r.failures.length === 0 && r.unservable.length === 0 && r.superseded.length === 1 && r.superseded[0].tag === 'forge-web-v242b36f',
    'a not-servable zip OLDER than the row is set aside as superseded, not raised as a defect');
  {
    const lines = webPackNotes(r.unservable, r.superseded);
    ok(!lines.some((l) => /^NOT A WEB RELEASE/.test(l)), 'and no line tells its reader to repack it');
    ok(lines.some((l) => /^note: 1 web release\(s\) older/.test(l) && /forge-web-v242b36f/.test(l)), 'and it is still named in one line, so it is not silently dropped');
  }
  {
    const lines = webPackNotes([{ row: 'forge/web', tag: 'forge-web-vaacfd55', why: 'the zip carries no index.html at its root' }], []);
    ok(lines.length === 1 && /^NOT A WEB RELEASE forge-web-vaacfd55/.test(lines[0]) && /repack and publish the same build/.test(lines[0]),
      'a not-servable zip NEWER than the row still gets the repack sentence - the fix cannot silence a real one');
  }

  /* The two sides of the rule the 2026-12-18 cortex case forced, plus the regression it was hiding.
     1. A release published later that carries a file for the same platform, with a HIGHER version, makes the row
        behind. This is the side that must still fail.
     2. A release published later that carries a file for the same platform, with a LOWER version, does NOT make
        the row behind: it is a version regression, reported on its own list. This is the cortex 5.87.4-then-5.87.3
        shape, and before this case existed the gate refused two rows that were right.
     3. A release published later that carries no file for the platform does not touch the row - the lucid mac
        case, which already had its own case above and keeps it. */
  {
    const fam = { cortex: { linux: ['cortex-desktop-v'], 'linux-deb': ['cortex-desktop-v'] } };
    const feed = { generated: '2026-12-18T14:43:10Z', products: { cortex: { platforms: {
      linux: { tag: 'cortex-desktop-v5.87.4', file: 'CORTEX-Linux-5.87.4-x86_64.AppImage', published: '2026-12-18T12:00:00Z' },
      'linux-deb': { tag: 'cortex-desktop-v5.87.4', file: 'CORTEX-Linux-5.87.4-amd64.deb', published: '2026-12-18T12:00:00Z' },
    } } } };
    const rel = (tag, published, assets) => ({ tag_name: tag, published_at: published, draft: false, assets: assets.map((name) => ({ name })) });
    // 1. a later publish with a HIGHER version and the platform's file: the row is behind.
    const higher = { [REPO]: [rel('cortex-desktop-v5.87.4', '2026-12-18T12:00:00Z', ['CORTEX-Linux-5.87.4-x86_64.AppImage', 'CORTEX-Linux-5.87.4-amd64.deb']),
                              rel('cortex-desktop-v5.87.5', '2026-12-18T14:00:00Z', ['CORTEX-Linux-5.87.5-x86_64.AppImage', 'CORTEX-Linux-5.87.5-amd64.deb'])] };
    const r1 = check(feed, higher, fam, {}, REPO);
    ok(r1.failures.length === 2, 'a later publish with a higher version and the platform file makes the row behind');
    ok(r1.regressions.length === 0, 'and it is not counted as a regression');
    // 2. a later publish with a LOWER version and the platform's file: the row is right, and the regression is named.
    const lower = { [REPO]: [rel('cortex-desktop-v5.87.4', '2026-12-18T12:00:00Z', ['CORTEX-Linux-5.87.4-x86_64.AppImage', 'CORTEX-Linux-5.87.4-amd64.deb']),
                             rel('cortex-desktop-v5.87.3', '2026-12-18T14:41:00Z', ['CORTEX-Linux-5.87.3-x86_64.AppImage', 'CORTEX-Linux-5.87.3-amd64.deb'])] };
    const r2 = check(feed, lower, fam, {}, REPO);
    ok(r2.failures.length === 0, 'a later publish with a LOWER version does not make the row behind - the cortex case');
    ok(r2.regressions.length === 2, 'and it is reported as a version regression, once per row');
    ok(/5\.87\.3/.test(r2.regressions[0].later) && /5\.87\.4/.test(r2.regressions[0].names), 'the regression names both versions');
    // 3. a hash tag has no order: the date is still the only rule, and no regression is invented.
    const hashFam = { prism: { web: ['prism-web-v'] } };
    const hashFeed = { generated: '2026-12-18T14:43:10Z', products: { prism: { platforms: { web: { tag: 'prism-web-v140bd5d', file: 'prism-v140bd5d-web.zip', published: '2026-12-18T12:00:00Z' } } } } };
    const hashRel = { [REPO]: [rel('prism-web-v140bd5d', '2026-12-18T12:00:00Z', ['prism-v140bd5d-web.zip']), rel('prism-web-v242b36f', '2026-12-18T14:00:00Z', ['prism-v242b36f-web.zip'])] };
    const r3 = check(hashFeed, hashRel, hashFam, {}, REPO, { 'prism-web-v242b36f': { state: 'serves' } });
    ok(r3.regressions.length === 0, 'a hash tag is never called a regression - it has no ordering');
    ok(r3.failures.length === 1, 'and a later hash tag with the platform file still makes the row behind');
  }

  /* THE WHOLE CLI, not just check(). Measured 2026-12-18 on run 50321735686: the gate found 0 rows behind and then
     threw "regressions is not defined" from the print block, so a correct tree was refused by the printer - and the
     self-test could not see it, because every case above calls check() and never the file. This case writes three
     fixture documents and runs this file as the workflow runs it. */
  {
    const dir = mkdtempSync(joinPath(tmpdir(), 'fna-'));
    const feedPath = joinPath(dir, 'feed.json');
    const relPath = joinPath(dir, 'releases.json');
    const famPath = joinPath(dir, 'families.json');
    writeFileSync(feedPath, JSON.stringify({
      generated: '2026-12-18T15:03:23Z',
      products: { cortex: { platforms: {
        linux: { tag: 'cortex-desktop-v5.87.4', file: 'CORTEX-Linux-5.87.4-x86_64.AppImage', published: '2026-12-18T12:00:00Z' },
      } } },
    }));
    writeFileSync(relPath, JSON.stringify({ [REPO]: [
      { tag_name: 'cortex-desktop-v5.87.4', published_at: '2026-12-18T12:00:00Z', draft: false, assets: [{ name: 'CORTEX-Linux-5.87.4-x86_64.AppImage' }] },
      { tag_name: 'cortex-desktop-v5.87.3', published_at: '2026-12-18T14:41:00Z', draft: false, assets: [{ name: 'CORTEX-Linux-5.87.3-x86_64.AppImage' }] },
    ] }));
    writeFileSync(famPath, JSON.stringify({ families: { cortex: { linux: ['cortex-desktop-v'] } } }));
    const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--feed', feedPath, '--releases-json', relPath, '--families', famPath], { encoding: 'utf8' });
    const outText = (run.stdout || '') + (run.stderr || '');
    ok(run.status === 0, 'the whole CLI exits 0 on a feed whose only later release is a version regression (status ' + run.status + ')');
    ok(/0 row\(s\) behind/.test(outText), 'and it says no row is behind');
    ok(/version regression/.test(outText), 'and it names the regression it set aside');
    ok(!/is not defined/.test(outText), 'and nothing in its output is a ReferenceError from the printer');

    /* AN ALIAS WITH NO FAMILIES OF ITS OWN, and a null prefix. orbit's router entry declares nothing - "this
       entry declares no families of its own" - and the record writes [null] for its desktop platforms, which
       has length 1 and reads as a declaration. Together they made three true rows unjudgeable and stopped the
       download page publishing on 2026-12-22 (run 51169224020). The row is judged through the family its tag
       names, the output says which family that was, and a row whose tag no family claims stays unjudged. */
    const dir2 = mkdtempSync(joinPath(tmpdir(), 'fnaalias-'));
    const feed2 = joinPath(dir2, 'feed.json'), rel2 = joinPath(dir2, 'releases.json'), fam2 = joinPath(dir2, 'families.json');
    writeFileSync(feed2, JSON.stringify({ generated: '2026-12-22T17:52:19Z', products: {
      orbit: { platforms: { windows: { tag: 'orion-desktop-v0.6.8', file: 'ORION-Setup-0.6.8.exe', published: '2026-12-22T10:00:00Z' } } },
      ghost: { platforms: { windows: { tag: 'nowhere-desktop-v9.9.9', file: 'x.exe', published: '2026-12-22T10:00:00Z' } } },
    } }));
    writeFileSync(rel2, JSON.stringify({ [REPO]: [
      { tag_name: 'orion-desktop-v0.6.8', published_at: '2026-12-22T10:00:00Z', draft: false, assets: [{ name: 'ORION-Setup-0.6.8.exe' }] },
    ] }));
    writeFileSync(fam2, JSON.stringify({ families: {
      orbit: { windows: [null] },
      orion: { windows: ['orion-desktop-v'] },
      ghost: { windows: [null] },
    } }));
    const run2 = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--feed', feed2, '--releases-json', rel2, '--families', fam2], { encoding: 'utf8' });
    const out2 = (run2.stdout || '') + (run2.stderr || '');
    ok(/orbit\/windows declares no families of its own; judged through orion/.test(out2), 'an alias row is judged through the family its tag names, and the output says which');
    ok(!/orbit\/windows/.test((out2.match(/COULD-NOT-JUDGE:[^\n]*/) || [''])[0]), 'and that row is not reported as one nobody could judge');
    ok(!/ghost\/windows declares no families of its own; judged through/.test(out2), 'a row whose tag no family claims is not judged through one either - it stays skipped, as it was before');
  }

  /* A THROTTLED PROBE, THROUGH THE WHOLE CLI. The check() case above proves the row comes out unjudged; this one
     proves the file a workflow actually runs exits with a code that cannot be quoted as a pass, because the exit
     code is the only thing a workflow reads. The zip is served by a SEPARATE process that answers 429 every time:
     a server in this one cannot answer while spawnSync holds the event loop, which is how the first version of
     this case hung and timed the child out instead of measuring anything. */
  {
    const PORT = 47831;
    const srvProc = spawn(process.execPath, ['-e', `require('http').createServer((q,s)=>{s.writeHead(429,{'content-type':'text/plain'});s.end('too many requests')}).listen(${PORT},'127.0.0.1')`], { stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 500));
    try {
      const dir = mkdtempSync(joinPath(tmpdir(), 'fna429-'));
      const feedPath = joinPath(dir, 'feed.json');
      const relPath = joinPath(dir, 'releases.json');
      const famPath = joinPath(dir, 'families.json');
      writeFileSync(feedPath, JSON.stringify({ generated: '2026-12-22T07:00:00Z', products: { forge: { platforms: {
        web: { tag: 'forge-web-v1111111', file: 'forge-web-v1111111.zip', published: '2026-12-21T10:00:00Z' } } } } }));
      writeFileSync(relPath, JSON.stringify({ [REPO]: [
        { tag_name: 'forge-web-v1111111', published_at: '2026-12-21T10:00:00Z', draft: false, assets: [{ name: 'forge-web-v1111111.zip', url: `http://127.0.0.1:${PORT}/a.zip` }] },
        { tag_name: 'forge-web-v2222222', published_at: '2026-12-22T06:00:00Z', draft: false, assets: [{ name: 'forge-web-v2222222.zip', url: `http://127.0.0.1:${PORT}/b.zip` }] },
      ] }));
      writeFileSync(famPath, JSON.stringify({ families: { forge: { web: ['forge-web-v'] } } }));
      /* The workflow no longer reads the exit code alone: it reads this file, and only a pass ships. So the
         file has to carry the same verdict the exit code carries, and it has to name the rows - a warning
         that says "some rows" sends its reader to the log to find out which. */
      const resPath = joinPath(dir, 'result.json');
      const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--feed', feedPath, '--releases-json', relPath, '--families', famPath, '--result-file', resPath], { encoding: 'utf8', timeout: 120000 });
      const outText = (run.stdout || '') + (run.stderr || '');
      ok(run.status === 3, 'the whole CLI exits 3, not 0, when the only newer zip answered 429 (status ' + run.status + ')');
      ok(/COULD-NOT-MEASURE/.test(outText) && /429/.test(outText), 'and it says so in words that name the throttle rather than the row');
      ok(!/^FAIL /m.test(outText), 'and it prints no FAIL for a row nobody could judge');
      const verdict = JSON.parse(readFileSync(resPath, 'utf8'));
      ok(verdict.verdict === 'could-not-measure', 'and it writes the same verdict to the result file a workflow reads (got ' + verdict.verdict + ')');
      ok((verdict.rows || []).includes('forge/web'), 'and the result file names the row it could not judge (got ' + (verdict.rows || []).join(',') + ')');
    } finally { try { process.kill(srvProc.pid); } catch {} }
  }

  /* A release that landed inside the feed's own generation window is late, not a failure - the generator
     reads the release list a moment before it writes its stamp, and that list is eventually consistent.
     Measured 2026-12-19: orion-android-v0.6.0 published 12:42:46Z, the feed generated 12:42:50Z named
     0.5.9, and the site deploy redded at 12:50:12Z on a four-second window. */
  const graceFeed = { generated: '2026-12-19T12:42:50Z', products: { lucid: { platforms: {
    windows: { tag: 'lucid-desktop-v1.10.64', file: 'LUCID.Setup.1.10.64.exe', published: '2026-12-15T23:11:52Z' } } } } };
  r = check(graceFeed, [
    rel('lucid-desktop-v1.10.64', '2026-12-15T23:11:52Z', ['LUCID.Setup.1.10.64.exe']),
    rel('lucid-desktop-v1.10.65', '2026-12-19T12:42:46Z', ['LUCID.Setup.1.10.65.exe'])
  ], families);
  ok(r.failures.length === 0 && r.late.length === 1 && r.late[0].newest === 'lucid-desktop-v1.10.65',
    'a release published inside the grace window before the feed stamp is late, not a failure');
  r = check(graceFeed, [
    rel('lucid-desktop-v1.10.64', '2026-12-15T23:11:52Z', ['LUCID.Setup.1.10.64.exe']),
    rel('lucid-desktop-v1.10.65', '2026-12-19T12:30:00Z', ['LUCID.Setup.1.10.65.exe'])
  ], families);
  ok(r.failures.length === 1 && r.late.length === 0,
    'a release published well before the feed stamp is still a failure (' + r.failures.length + ')');

  console.log(`\nself-test: ${n} checks passed`);
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) { await selfTest(); process.exit(0); }

function readInput(path, label) {
  if (!existsSync(path)) throw new Error(`the ${label} input does not exist at ${path}`);
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new Error(`the ${label} input at ${path} could not be read as JSON (${e.message})`);
  }
}

/* The line a red reader sees, with its rows in it.
 *
 * Run 49812343109, 2026-12-16: the deploy job asserted a feed generated at 13:52:20Z while alhayat-room's
 * v1.5.18 APK attached at 14:12:07Z, so the row was correct when it was computed and the verdict was
 * COULD-NOT-RUN. The annotation that reached the run said "1 row(s) ... due a regeneration" and named
 * nothing else, and the per-row REGENERATION DUE lines above it lived in the deploy log rather than in the
 * annotation - so the person reading the run had to find the row themselves. A verdict that does not name
 * its row costs whoever reads it the same investigation the verdict was meant to save. */
function lateSentence(late) {
  const rows = late
    .map((f) => `${f.row} names ${f.names} and ${f.newest} carries ${f.newest_file}, attached ${f.attached} after the feed was generated ${f.generated}`)
    .join('; ');
  /* WHO OWES THE REGENERATION, said where the reader is. A publish that attaches a file to a release owes the
     feed a regeneration, and nothing does it by itself: attaching an asset to an existing release fires no
     `release: published` event, so the page workflow is not started by the attach. Measured 2026-12-17: the
     alhayat-room 1.5.25 APK attached at 06:55:11Z against a feed generated 06:35:14Z, and the next page run
     found it and stopped here - which is this gate working, and also the only place anyone learns that the
     publish created the debt. Say it in the verdict rather than leaving it to be rediscovered. */
  return `FEED A GENERATION BEHIND THE FLEET: ${late.length} row(s) name the newest release whose file existed when the feed was generated, and a newer file attached afterwards: ${rows}.`
    + ' A publish that attaches a file to a release owes the feed a regeneration: attaching to an existing release fires no release-published event, so nothing starts the page workflow by itself, and the page workflow has to be dispatched before this row can be asserted.';
}

let feed, record, releases;
try {
  feed = readInput(FEED, 'feed');
  record = readInput(FAMILIES, 'tag-family');
  if (!feed?.products || !Object.values(feed.products).some((p) => Object.keys(p?.platforms || {}).length)) {
    throw new Error(`the feed input at ${FEED} contains no platform rows`);
  }
  if (!record?.families || !Object.keys(record.families).length) throw new Error(`the tag-family input at ${FAMILIES} contains no families`);
  if (RELEASES_JSON) {
    releases = readInput(resolve(RELEASES_JSON), 'releases');
  } else {
    /* THE TAGS THE FEED NAMES, PER REPOSITORY, RESOLVED PER ROW. A row carries the tag it points at and the
       platform it belongs to, and the repository is the one THAT PLATFORM names - one string for most products,
       one per platform for a product like MAJLIS whose Android APK publishes from aethon-desktop while its
       desktop rows publish from majlis-desktop. Reading one repository per product was the shape that refused
       the whole tree on 2026-12-31 once the record carried the split (run 4745, "invalid recorded repository:
       [object Object]"); it would also have compared an Android row with the desktop list if the object had
       been stringified instead of thrown. Every repository a product can be read from is still listed, so a
       product with no rows on one of its platforms is read rather than skipped. */
    const wantByRepo = new Map();
    const addWant = (repo, tag) => {
      if (!wantByRepo.has(repo)) wantByRepo.set(repo, new Set());
      if (tag) wantByRepo.get(repo).add(tag);
    };
    for (const product of Object.keys(feed.products || {})) {
      for (const repo of repoList(product, record.raw, REPO)) addWant(repo);
      for (const [platform, row] of Object.entries((feed.products[product] && feed.products[product].platforms) || {})) {
        addWant(repoOf(product, platform, record.raw, REPO), row && typeof row === 'object' ? row.tag : null);
      }
    }
    releases = Object.fromEntries(await Promise.all([...wantByRepo].map(async ([repo, want]) => [repo, await readRepoReleasesBounded(repo, want)])));
  }
} catch (e) {
  console.error(`COULD-NOT-RUN: ${e.message}. No feed row was compared with a release.`);
  writeResult('could-not-measure', `${e.message}. No feed row was compared with a release.`);
  process.exit(3);
}

/* Only the web rows need the artifact opened, and only for the releases that could serve them: every other
   platform's row hands out a program whose name is the answer. */
const webPrefixes = new Set();
for (const fams of Object.values(record.families)) for (const p of (fams.web || [])) webPrefixes.add(p);
const webServes = {};
for (const list of Object.values(releases)) {
  for (const r of (Array.isArray(list) ? list : [])) {
    const tag = String(r.tag_name || '');
    if (r.draft || r.prerelease || !tagIsInFamily(tag, [...webPrefixes])) continue;
    const z = (r.assets || []).find((a) => /\.zip$/i.test(a.name));
    if (!z || !z.url) continue;
    webServes[tag] = await webZipState(z.url);
  }
}

/* `regressions` is destructured here, and it is destructured because leaving it out is not a cosmetic slip: the
   print block below reads it, and a missing binding is a ReferenceError at run time - measured 2026-12-18 on run
   50321735686, where the gate found 0 rows behind and then threw "regressions is not defined", so a correct tree
   was refused by the printer. A self-test that only drives check() cannot see that; the fixture below runs the
   whole CLI over a feed and asserts it exits 0. */
const { failures, late, skipped, unseen, unservable, superseded, unmeasured, unjudged, regressions } = check(feed, releases, record.families, record.raw, REPO, webServes);
/* The lines about web zips, as a function, because the line a reader acts on is part of the behaviour: run
   50322218734 sent its reader to repack a release from a week earlier. Testable output, not a console.log. */
export function webPackNotes(unservable, superseded) {
  const lines = [];
  for (const u of (unservable || [])) lines.push(`NOT A WEB RELEASE ${u.tag}: ${u.why}, so it cannot serve ${u.row} and the row is not stale behind it. A packaging defect, not a feed that is behind: repack and publish the same build.`);
  if (superseded && superseded.length) {
    lines.push(`note: ${superseded.length} web release(s) older than the row they would serve carry no site at their root, so none of them can make a row behind and none is a defect to act on: ${superseded.map((s) => `${s.tag} (${s.published || 'no date'})`).join(', ')}`);
  }
  return lines;
}
for (const line of webPackNotes(unservable, superseded)) console.log(line);
if (unmeasured.length) {
  /* ONE LINE FOR A RUN OF 429s. Eight identical refusals read as eight separate problems and send a reader
     looking for eight causes; the fact is one - the account was rate-limited for a minute. */
  const throttled = unmeasured.filter((u) => /\b429\b/.test(u.why));
  for (const u of unmeasured) {
    if (throttled.includes(u)) continue;
    console.error(`COULD-NOT-MEASURE ${u.tag}: ${u.why}, so whether it can serve ${u.row} was not measured.`);
  }
  if (throttled.length) {
    console.error(`COULD-NOT-MEASURE ${throttled.length} release(s) answered 429 after retrying (${throttled.map((u) => u.tag).join(', ')}), so the rows that depend on them were not measured. That is the account's rate for this minute, not ${throttled.length} separate faults.`);
  }
}
/* A ROW NOBODY COULD JUDGE IS NOT GREEN. It is not a failure either - nothing was shown to be behind - so it is
   exit 3, the same answer this file gives when a family was never read, and for the same reason: a run that did
   not measure something must not be quoted later as one that found nothing wrong. */
if (unjudged.length) {
  for (const u of unjudged) {
    console.error(`COULD-NOT-MEASURE ${u.row}: ${u.tag} is newer than the release this row names and its zip could not be read (${u.why}), so whether the row is behind was not measured. The row is neither a pass nor a failure.`);
  }
  console.error(`COULD-NOT-RUN: ${unjudged.length} row(s) could not be judged because a newer release could not be read, so this run says nothing about them.`);
  writeResult('could-not-measure', `${unjudged.length} row(s) could not be judged because a newer release could not be read, so this run says nothing about them.`, unjudged.map((u) => u.row));
  process.exit(3);
}
console.log(`feed generated ${feed.generated || 'unknown'}; ${failures.length} row(s) behind, ${late.length} row(s) whose file attached after that generation, ${skipped.length} row(s) skipped, ${unseen.length} row(s) not judged`);
if (late.length) {
  for (const f of late) {
    console.error(`REGENERATION DUE ${f.row}: ${f.newest} carries ${f.newest_file}, attached ${f.attached}, after this feed was generated ${f.generated}. The row named ${f.names} correctly when it was computed; the file did not exist yet. Regenerate the feed, then re-run this.`);
  }
}
if (skipped.length) console.log('  skipped (the family was read and carries no file for that platform): ' + skipped.join(', '));
if (unseen.length) console.error('COULD-NOT-JUDGE: no release in the family of these rows was in the release list that was read: ' + unseen.join(', '));
/* A version that went backwards is printed whether or not anything failed, because it is the reason a red here
   could otherwise send its reader to the wrong row - measured 2026-12-18 on cortex, where 5.87.3 was published
   after 5.87.4 and this gate refused two rows that were right. It is a note, not a failure: the feed is not the
   thing that has to change. */
if (regressions.length) {
  console.log(`  NOTE: ${regressions.length} row(s) have a release published after them with a LOWER version. That is a version regression, not a row that is behind, and the feed is right to keep the higher one:`);
  for (const r of regressions) console.log(`    ${r.row}: names ${r.names}, and ${r.later} was published later (${r.published}) with ${r.file}`);
}
if (failures.length) {
  for (const f of failures) {
    console.error(`FAIL ${f.row}: the feed names ${f.names} (${f.file}), but ${f.newest} carries ${f.newest_file} and is newer (published ${f.published}).`);
  }
  console.error(`FEED NEWEST FAILED: ${failures.length} row(s) name an older release than the newest PUBLISHED release that carries a file for them.`);
  writeResult('fail', `${failures.length} row(s) name an older release than the newest PUBLISHED release that carries a file for them.`, failures.map((f) => f.row));
  process.exit(1);
}
if (unseen.length) {
  console.error(`COULD-NOT-RUN: ${unseen.length} row(s) could not be judged because their family was not in the release list that was read, so this run says nothing about them.`);
  writeResult('could-not-measure', `${unseen.length} row(s) could not be judged because their family was not in the release list that was read, so this run says nothing about them.`, unseen);
  process.exit(3);
}
if (late.length) {
  /* A FILE ATTACHED AFTER THE GENERATION IS NOT A DEFECT, AND TREATING IT AS ONE MADE THIS GATE UNWINNABLE.
     Its job is that the page will not advertise a version nobody can install: every row names a release
     whose file exists, and no row names a version whose asset is missing. A row in `late` satisfies both -
     it names the newest release whose file existed when the feed was computed, and that file is there. What
     it is not is the newest release in the fleet, and on a busy day that is a target that moves by design.
     Measured 2026-12-17: the hub published 1.1.4, 1.1.8, 1.1.9, 1.1.10, 1.1.11 and 1.1.12 inside one
     hour, so every generation had a newer file behind it and this exit 3 fired on six consecutive site
     jobs - a check that cannot pass on a busy day is the same failure as one that cannot fail. The deploy
     still regenerates once when it sees this (site-datum's bounded re-ask), and the row is named in the
     log so a reader knows the feed is a generation behind the fleet, which is the honest state and not an
     error. A row genuinely behind a file that already existed at generation time is `failures` above and
     still stops the deploy. */
  console.log(lateSentence(late));
  console.log(`${late.length} row(s) name the newest release whose file existed when this feed was generated; a newer file attached afterwards. The rows are served, their files exist, and the deploy is not refused for a release that landed while it was running.`);
}
console.log('every row names a release whose file exists, and no row names a version whose asset is missing');
writeResult('pass', 'every row names a release whose file exists, and no row names a version whose asset is missing');
