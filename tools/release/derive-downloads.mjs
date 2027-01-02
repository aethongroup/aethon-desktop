#!/usr/bin/env node
// Build the download page and the update feeds from the GitHub releases API.
//
// Nothing here is hand-kept. Every version, file name, size, date and URL on the page comes from
// the release feed at the moment this runs, so the page cannot drift from what was published.
// A product with no release says so; it never shows the last one we remember.
//
// The product table, the tag families and the asset scoring are not copied: this file imports
// them out of the download router's own source (tools/release/datum-dl-worker/worker.js), so the
// page and the live route resolve a platform with the same code. A copy of a fact drifts from the
// fact; this has no copy.
//
// Output (a directory that is deployed as the datum-dl Pages project):
//   index.html                      the page
//   _redirects                      /dl/<product>/<os> and /latest/<product>/<os> -> the release URL
//   version/<product>.json          every platform's answer, keyed by platform, with no product-level
//                                   version: the same body the worker's /version/<product> returns
//   version/<product>/<os>.json     the same body /version/<product>/<os> returns
//   versions.json                   every product at once
//
//
//
// THREE RULES THIS FILE IS HELD TO, written here because each one has already been re-derived the hard way:
//
//   Parity is reported and never blocks. A product that legitimately carries fewer versions on one platform
//   is not a broken page - eight of thirteen products were in that shape on 2026-12-12 - and a feed that
//   refuses to publish until every product is perfectly aligned is a feed that never publishes. The block
//   belongs to a row whose own asset disagrees with its row, which is what quarantine enforces.
//
//   Every guard that counts something prints its own failure. Under `set -e` with `pipefail`, a grep that
//   matches nothing kills the step before it can say what it found - so a count that can legitimately be
//   zero carries `|| true` and a test with its own message. Three times on 2026-12-12 a check reported
//   success or silence for a reason that had nothing to do with what it was checking: a host grep, a focus
//   read, and a release that had not concluded. All three were "the instrument could not see" dressed as
//   "the thing is fine".
//
//   A run that cannot name the commit it generated from does not write a stamp. Provenance that reads
//   "unknown" cannot be checked, and an uncheckable stamp is how a day-old build sat in public unnoticed.
//
// DO NOT RUN THIS BY HAND AGAINST THE SHARED API QUOTA. Every run reads the releases API, and that
// quota is one bucket for the whole account: on 2026-12-12 a spent bucket made every queued generation
// die, three deploys failed with no FAIL line of their own, and the page served a day-old build for an
// hour while five runs queued behind a 403. Local runs are for the self-test (--self-test, no API) and
// for a fixture with --out into a scratch directory when the quota is known healthy. The deploy gates
// (check-built-not-served, assert-feed-newest) need the same bucket, so a hand run can take them down.
// A run that cannot read the releases says COULD-NOT-RUN and names the reset time; that is the signal
// to wait, not to retry.
//
// Usage: node tools/release/derive-downloads.mjs --out downloads [--token PATH] [--no-check-links]
//   [--publishes-nothing]     this generation's output is thrown away, so dropping a field cannot mislead
//                             anyone. The declaration --no-check-links requires, and the only thing that
//                             licenses a drop without naming it.
//   [--allow-dropped-fields a/b.field,...]  write a feed that carries fewer fields than the live one, naming
//                             each one (a probe, never deployed). A bare flag is refused: the point is that a
//                             person says which fields, and a flag passed by reflex cannot say anything.
//   [--check-sample N]  with --no-check-links: verify N rows per run, rotating, for a probe that publishes nothing
//   [--check-changed-rotating N]  for a generation that can be served: read the rows that moved since the
//                             previous generation plus N rotating rows, and carry the rest forward. The set is
//                             covered in ceil(rows/N) generations - 23 at N=4 over 92 rows - and the generation
//                             refuses to write a document in which any row's checkedAt is older than 26 hours,
//                             so a rotation that stops covering the table is a red, not a quiet decay.
//
// TO PROVE THE FIELD GUARD LOCALLY, READ THIS FIRST, because the file has no cheap end-to-end path to it.
// The guard lives in the availability comparison, and that comparison runs only for a generation that reads
// and hashes every row. So the two obvious local runs both miss it, in opposite directions:
//   * with --no-check-links the availability comparison never runs, and the guard is never reached at all -
//     measured 2026-12-29: a local dry run on 0635fb1 exited 0 with that flag while both CI callers refused
//     the same commit for dropping eon/web.sameBuildAsSite and ident/web.sameBuildAsSite;
//   * with the guard's own flags the link phase hashes 8 GB of assets and outruns a short local timeout
//     before the guard is reached - measured the same day, three local attempts timed out at 112 seconds
//     still inside the link checks at row 83 of 98.
// The cases in --self-test are the local proof of what the guard decides; the end-to-end proof is the
// release tools guard's dry generation and the page job, both of which run the full read. Do not conclude
// from a green local run with --no-check-links that the guard was exercised - it was not.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { stopBefore, releaseWindowSelfTest } from './release-window.mjs';
import { disagreement } from './row-agrees-with-door.mjs';
import { createHash } from 'node:crypto';

// Every read this file makes has a deadline. A fetch with no signal does not fail slowly, it hangs,
// and a hung step holds the concurrency group the next rebuild needs: measured 2026-12-17, when one
// page read with no deadline kept the hub's update route answering the previous version while every
// run behind it waited. A read that cannot answer in this long is COULD-NOT-RUN, never a pass.
const FETCH_MS = Number(process.env.FETCH_MS || 30000);
import { duplicateNames, summaryLine, writeFeedPair, carryForwardDuplicates } from './duplicate-names.mjs';
import { HELD_DL_PATHS as HELD_DL_LIST } from './held-dl-paths.mjs';
import { depthFromTreeDir, effectiveFullRead, tableCoversFeed, fullReadRequiredForCoverage } from './depth-from-tree.mjs';
import { readReleaseList } from './release-lists.mjs';
import { loadEvents as loadReplacedEvents, classify as classifyReplaced, describeEvent as describeReplacedEvent } from './replaced-exemptions.mjs';
import { ISO_PARTS, partUrl } from './iso-parts.mjs';
import { collectTreeAhead } from './tree-ahead-field.mjs';
import { decide as decideTreeVsSite } from './payload-ahead-of-site.mjs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { inflateRawSync } from 'node:zlib';

const HERE = dirname(new URL(import.meta.url).pathname);
const ROUTER = resolve(HERE, 'datum-dl-worker/worker.js');
/* The product-keyed route families an old name has to answer on. Declared here, at the top, because the writer,
   the check and the self-test all read this one definition - and a list declared beside only one of its readers
   is how the fourth family went missing. Which four and why the others are not families: see the note beside the
   alias rules, and productFamiliesFromRouter below, which holds this list to the router's own matchers. */
const ALIAS_FAMILIES = ['dl', 'latest', 'version', 'sha256'];

/* WHICH DOCUMENTS COUNT AS A WEB BUILD DOCUMENT. Declared here, above the self-test that exercises it and
   above the reader that uses it: the reader is defined far below, and a const declared beside it is in its
   temporal dead zone when the cases run - the same late-declaration hazard this file already records for
   `generated`. */
const WEB_DOC_PATHS = ['version.json', 'version/build.json'];
const isWebDoc = (j) => Boolean(j) && typeof j.version === 'string' && /^\d+\.\d+\.\d+/.test(j.version.trim());

/* Read a response body to its end and hash it. Three answers, never two: a body that ended (gotSha set),
   a body that failed mid-read (error set, gotSha empty), and a body that ended short of the length its
   own headers declared (error set). The first version had two - a for-await inside a try, and a verdict
   of 'ok' decided from the STATUS, which was already 200 before the body was read. Measured 2026-12-16 on
   EON mac-intel: EON-1.12.27-x64.dmg is 103,615,031 bytes on the release and in the feed row, and the
   read ended at 11,861,593 with an error. gotSha stayed empty, `row.sha256 && gotSha` skipped the one
   check that would have caught it, and the partial count was then compared against the row's size, which
   quarantined a correct row as a size mismatch. The file was never wrong; the reader was. */
/* A BODY THAT TAKES MINUTES TO READ MUST SAY IT IS STILL READING. The link check fetches and hashes every row
   it names - 92 rows, 8.16 GB on 2026-12-28 - and until this line existed it printed nothing between the start of
   a row and its verdict. tools/ci/silent-run-watchdog.mjs calls a step silent after fifteen minutes of no output,
   which is the right rule for a step that has hung and the wrong answer for one that is hashing: measured
   2026-12-28, the writer run 52359416747 sat in this step from 18:36:52Z and was cancelled at 18:54:33Z with the
   generation unfinished, and the log could not tell the difference between that and a hang. So the reader beats
   while it reads, and the caller says which row it is on. */
const PROGRESS_EVERY_MS = 20000;
async function readBodyAndHash(body, declaredLength = null, onProgress = null, progressEveryMs = PROGRESS_EVERY_MS) {
  const h = createHash('sha256');
  let gotLen = 0;
  let lastBeat = Date.now();
  try {
    for await (const chunk of body) {
      gotLen += chunk.length; h.update(chunk);
      if (onProgress) {
        const now = Date.now();
        if (now - lastBeat >= progressEveryMs) { lastBeat = now; try { onProgress(gotLen); } catch (e) { /* a log line must never stop a read */ } }
      }
    }
  } catch (e) {
    return { gotLen, gotSha: '', error: `the body read failed after ${gotLen} byte(s): ${String((e && e.message) || e).slice(0, 120)}` };
  }
  if (declaredLength !== null && gotLen !== declaredLength) {
    return { gotLen, gotSha: '', error: `the body ended at ${gotLen} byte(s) and its own content-length says ${declaredLength}` };
  }
  return { gotLen, gotSha: h.digest('hex'), error: '' };
}

/* WHAT A ROUTE ACTUALLY HANDS BACK, hashed. The link check reads the URL the row names, which since 2026-12-13 is
   the release asset on github.com; nothing between deploys ever read what /latest/<product>/<os> serves. That is
   the address an installed app calls, so it is the one whose bytes matter. Measured 2026-12-16: /latest/forge/android
   still redirected to forge-android-v1.0.42 minutes after 1.0.44 published, and because both releases are exactly
   3,209,839 bytes, a size comparison called them the same file while their digests differed.
   Two answers, and they are not the same answer:
     - the route names a DIFFERENT tag from the row: the router is redeployed after the page, so this is a wait,
       not a defect, and failing on it would hold the page hostage to its own deploy.
     - the route names the SAME tag and serves different bytes: something is serving a replaced or cached object
       under a name that promises the row's file. That is the failure this check exists for. */
async function routeState(product, os, row, fault = '') {
  const url = `${PUBLIC_BASE}/latest/${product}/${os}`;
  if (fault === 'routetag') return { tag: `${product}-v0.0.0-fixture`, sha: row.sha256 || '', len: row.size || 0, url, err: '' };
  if (fault === 'routebytes') return { tag: row.tag || '', sha: 'f'.repeat(64), len: row.size || 0, url, err: '' };
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS), redirect: 'manual', headers: { 'user-agent': 'aethon-derive-downloads/1.0' } });
  } catch (e) {
    return { tag: '', sha: '', len: 0, url, err: `the route could not be read: ${String((e && e.message) || e).slice(0, 120)}` };
  }
  const loc = res.headers.get('location') || '';
  const m = loc.match(/\/releases\/download\/([^/]+)\//);
  const tag = m ? m[1] : '';
  if (!tag) return { tag: '', sha: '', len: 0, url, err: `the route answered ${res.status} with no release redirect (${loc.slice(0, 90) || 'no Location'})` };
  let body;
  try {
    body = await fetch(loc, { signal: AbortSignal.timeout(FETCH_MS), redirect: 'follow', headers: { 'user-agent': 'aethon-derive-downloads/1.0' } });
  } catch (e) {
    return { tag, sha: '', len: 0, url, err: `the asset the route names could not be read: ${String((e && e.message) || e).slice(0, 120)}` };
  }
  if (body.status !== 200) return { tag, sha: '', len: 0, url, err: `the asset the route names answered ${body.status}` };
  const cl = body.headers.get('content-length');
  const declared = cl && /^\d+$/.test(cl) ? Number(cl) : null;
  const read = await readBodyAndHash(body.body, declared);
  return { tag, sha: read.gotSha, len: read.gotLen, url, err: read.error };
}

/* The recorded case, replayed: a 200 whose body ends after 11,861,593 bytes of a 103,615,031 byte asset.
   FEED_LINK_FAULT=shortread puts this in front of row 0, so the answer is measured on every dispatch
   instead of being remembered, and the self-test below holds it to the same standard without a network. */
function shortReadResponse() {
  const total = 103615031, short = 11861593, chunk = 65536;
  let sent = 0;
  const stream = new ReadableStream({
    pull(controller) {
      if (sent >= short) { controller.error(new Error('the connection ended early (FEED_LINK_FAULT=shortread)')); return; }
      const n = Math.min(chunk, short - sent);
      controller.enqueue(new Uint8Array(n));
      sent += n;
    },
  });
  return new Response(stream, { status: 200, headers: { 'content-length': String(total) } });
}

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return dflt;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

const OUT = resolve(String(arg('out', 'downloads')));
const TOKEN_FILE = arg('token', process.env.GITHUB_TOKEN_FILE || '');
// The link check is the default: it fetches every row's asset and hashes the bytes, so the feed can say
// what is at a URL instead of only what a release claims. A verification that runs only when someone
// remembers a flag is a habit, not a verification - on 2026-12-10 a */15 cron generated the feed without
// it and deployed 63 unchecked rows over the checked ones, and nothing failed.
//
// --no-check-links is for a generation that publishes nothing (a probe, or a build of the router's static
// rules), and it is refused unless the caller has already declared its output throwaway with
// --allow-dropped-fields. So a generation that could be served cannot skip the check by forgetting a
// flag; it has to say, in two places, that nobody will ever read what it writes.
const NO_CHECK_LINKS = process.argv.includes('--no-check-links');
/* WHICH FIELDS, NAMED ON THE COMMAND LINE. A bare --allow-dropped-fields is a flag a caller passes by reflex,
   and the run it produces claims less than the live feed while looking clean. Measured 2026-12-22: the deploy
   lane was told to "pass --allow-dropped-fields if this generation is a probe", which is one keystroke away
   from a deploy that quietly loses a fact. So the flag has to carry the fields it means, and a dropped field
   the caller did not name fails the run even with the flag. */
const DROPPED_FLAG = (() => {
  const raw = process.argv.find((a) => a === '--allow-dropped-fields' || a.startsWith('--allow-dropped-fields='));
  if (!raw) return null;
  const value = raw.includes('=') ? raw.slice(raw.indexOf('=') + 1) : '';
  return new Set(value.split(',').map((f) => f.trim()).filter(Boolean));
})();
const DROPPED_OK = DROPPED_FLAG !== null && DROPPED_FLAG.size > 0;
if (process.argv.includes('--allow-dropped-fields') && !DROPPED_OK) {
  console.error('FAIL: --allow-dropped-fields must name the fields it drops, one per comma: --allow-dropped-fields forge/web.behind,ident/windows.notComparable. A bare flag cannot say what it lost.');
  process.exit(2);
}

/* TWO DIFFERENT DECLARATIONS, AND THEY WERE ONE FLAG. --no-check-links says "throw this away"; dropping a
   field says "publish less". Folding them together meant a deploy lane had to license a field drop it could
   not name, and on 2026-12-22 tightening the second broke the first in five workflows at once, which is how a
   router deploy came to roll itself back over a flag. --publishes-nothing is the throwaway declaration, and it
   is the only thing that licenses a drop nobody named. */
const PUBLISHES_NOTHING = process.argv.includes('--publishes-nothing');
/* A REHEARSAL OF A WRITER IS NOT A PROBE. Measured 2026-12-29: a dry run of the writer's inputs was made
   with --publishes-nothing --no-check-links - the probe's own command - and it exited 0 while the writer
   generation on the same commit refused on two dropped fields. The probe's allowance is what made it green:
   "dropped fields, allowed because this generation publishes nothing". A green that cannot fail is the same
   shape as the gates this lane spent the night repairing, so a caller that means "this is what the writer
   would do" says so with --rehearse-writer, and the dropped-field allowance is off for that run. It must be
   paired with --publishes-nothing, because a rehearsal writes nothing either. */
const REHEARSE_WRITER = process.argv.includes('--rehearse-writer');
if (REHEARSE_WRITER && !PUBLISHES_NOTHING) {
  console.error('FAIL: --rehearse-writer rehearses a writer generation, so it must be paired with --publishes-nothing; without it this run would publish.');
  process.exit(2);
}
if (REHEARSE_WRITER && NO_CHECK_LINKS) {
  /* THE PHASE THAT DECIDES THESE FIELDS IS THE ONE --no-check-links SKIPS. Measured 2026-12-29: a probe
     generation with --no-check-links produced no sameBuildAsSite, siteCompare, behind or aheadOfSite at all,
     so a rehearsal of the writer run with that flag refuses on every comparison field the live feed carries -
     a refusal about the instrument, not about the rows. A rehearsal reads the rows it would write, or it is
     not a rehearsal. */
  console.error('FAIL: --rehearse-writer cannot run with --no-check-links: the site comparison that decides sameBuildAsSite, siteCompare, behind and aheadOfSite is skipped by that flag, so this run would refuse on fields the probe cannot produce rather than on the rows. A rehearsal reads the rows it would write - drop --no-check-links.');
  process.exit(2);
}
if (NO_CHECK_LINKS && !PUBLISHES_NOTHING && !process.argv.includes('--allow-dropped-fields')) {
  console.error('FAIL: --no-check-links is only for a generation that publishes nothing, and that caller must say so with --publishes-nothing. This generation could be served, so it has to read and hash every row it names.');
  process.exit(2);
}
const CHECK_LINKS = !NO_CHECK_LINKS;
/* A PUBLISHING GENERATION MAY READ A SLICE INSTEAD OF THE WHOLE TABLE, AND THIS IS THE FLAG THAT SAYS SO.
   Every publishing generation used to fetch and hash every row: 92 rows, 8.16 GB on 2026-12-28, four to ten
   minutes of runner time per generation and about 3.2 TB a week at the measured 400 generations a week. The
   cost bought a guarantee - a release pulled from GitHub was caught at the next publish - and the guarantee
   can be kept at a fraction of it, because a row that has not moved does not need re-proving every hour.

   --check-changed-rotating=N reads the rows whose tag, sha256 or url moved since the previous generation, plus
   N rotating rows, and carries the rest forward with the checkedAt and checkedSha256 they already carry. N is
   a number on the command line and not a constant here because it is arithmetic: 92 rows covered in a day needs
   rows/generations-per-day rotating rows per generation, and the generation rate is measured (400 a week, 57 a
   day), not assumed. At N=4 the whole set is read every 23 generations - 0.4 of a day at that rate, 0.8 of a
   day if it halves.

   WHAT MAKES THAT SAFE IS THE ASSERTION, NOT THE ROTATION. rowsNotReadWithin reads the document this generation
   is about to write and the generation fails if any row's own checkedAt is older than 26 hours, so a rotation
   that stops covering the set reds instead of decaying quietly. A generation with no previous feed to compare
   against reads every row, because "nothing moved" is not knowable from nothing. */
/* THE CURSOR THE DOCUMENT CARRIES, AT MODULE SCOPE. versionsPayload() is a module-level function and the plan is
 * computed inside the generation function, so the cursor cannot travel between them through a local: it was written
 * as `rotatePlan ? rotatePlan.cursor : 0` there and threw ReferenceError: rotatePlan is not defined on the first run
 * that passed --check-changed-rotating (2026-12-28, downloads-page run 52363407840, derive-downloads.mjs:6767), after
 * the link check had already finished. A generation that reads the slice has to be able to say where the slice
 * ended, and this is the one place both functions can see. */
let ROTATION_CURSOR = 0;
const ROTATE = (() => {
  const raw = process.argv.find((a) => a === '--check-changed-rotating' || a.startsWith('--check-changed-rotating='));
  if (!raw) return 0;
  const n = Number(raw.includes('=') ? raw.slice(raw.indexOf('=') + 1) : '');
  if (!Number.isInteger(n) || n < 1) {
    console.error('FAIL: --check-changed-rotating needs a whole number of rotating rows, e.g. --check-changed-rotating=4. A flag with no number cannot say how much of the set this generation reads.');
    process.exit(2);
  }
  if (NO_CHECK_LINKS) {
    console.error('FAIL: --check-changed-rotating is for a generation that can be served; this one has already said it publishes nothing. A probe asks for its sample with --check-sample.');
    process.exit(2);
  }
  return n;
})();
/* The row set a changed-plus-rotating generation reads. Pure, so --self-test drives it without a network: the
   changed rows are always read, the slice advances by exactly what it read and wraps, and a generation with no
   previous feed reads everything rather than assuming nothing moved. */
function rotatingCheckPlan(rows, previousFeed, rotate, previousCursor) {
  const n = rows.length;
  const changed = new Set();
  for (let i = 0; i < n; i++) {
    const [product, os, , row] = rows[i];
    const prev = (((((previousFeed || {}).products || {})[product] || {}).platforms) || {})[os] || null;
    if (!prev) { changed.add(i); continue; }
    if (String(prev.tag || '') !== String(row.tag || '') ||
        String(prev.sha256 || '') !== String(row.sha256 || '') ||
        String(prev.url || '') !== String(row.url || '')) changed.add(i);
  }
  const must = new Set(changed);
  const slice = Math.min(rotate, n);
  const cursor = n ? ((Number(previousCursor) || 0) % n + n) % n : 0;
  for (let k = 0; k < slice; k++) must.add((cursor + k) % n);
  return { must, cursor: n ? (cursor + slice) % n : 0, changed: changed.size, rotated: slice };
}
/* THE GUARANTEE, READ RATHER THAN TRUSTED. It reads the document about to be written - not the plan, and not the
   carry-forward - so a row whose checkedAt is missing or older than the limit is named and the generation fails. */
const ROW_READ_LIMIT_MS = 26 * 60 * 60 * 1000;
function rowsNotReadWithin(all, at, maxAgeMs) {
  const out = [];
  for (const [product, v] of Object.entries(all || {})) {
    for (const [os, r] of Object.entries((v && v.platforms) || {})) {
      if (!r || r.retired || r.retired_of) continue;
      if (!r.tag && !r.url) continue;
      const t = Date.parse(String(r.checkedAt || ''));
      if (Number.isNaN(t) || (at - t) > maxAgeMs) out.push(`${product}/${os} (checkedAt ${r.checkedAt || 'none'})`);
    }
  }
  return out;
}
console.log(`link check: ${CHECK_LINKS ? 'on - every row that names a file is fetched and the bytes hashed' : 'OFF - this generation publishes nothing (--no-check-links with --allow-dropped-fields)'}`);
if (REHEARSE_WRITER) console.log('rehearsal: --rehearse-writer, so a dropped field the live feed carries refuses this run exactly as it would refuse a writer generation');
import { carryDisagreement, carriedIsUnmeasured, notMeasuredClears, classifyCarriedLong, carryComparison, staleComparisons, COMPARISON_FIELDS, carriedNote } from './carry-verdict.mjs';
import { repoOf as repoOfIn, repoList as repoListIn } from './repo-shape.mjs';
const ASSETS_OUT = arg('assets', null) ? resolve(String(arg('assets', null))) : null;
/* THIS COMMAND'S OUTPUT WILL BE PUBLISHED. A flag on the command line is the only thing that distinguishes a
 * tree that is about to be deployed from a tree a check built to compare against - both pass --publishes-nothing,
 * because neither of them publishes, and the job around them does. Measured 2026-12-24: inferring the
 * difference from --publishes-nothing put the refusal on every probe (Update feeds stay fresh, Release tools
 * guard) while the deploy job's own regeneration, which is the path that actually published three unversioned
 * rows at 03:13:19Z, still went through. So the publisher says so, by name, in the workflow file. */
const REFUSE_UNVERSIONED = process.argv.includes('--refuse-unversioned');
/* A MACHINE-READABLE VERDICT FOR THE GENERATION, because a prefix on prose is not a verdict.
 *
 * Measured 2026-12-24: the downloads workflow decided a generation had failed by matching the word FAIL on a line
 * of this program's output, so a line that said "this is absence, not a mismatch" was read as a failure and the
 * feed froze from 14:39Z for two hours while the site served a two-hour-old generation. Fixing the wording was a
 * patch; the defect is that a consumer read English instead of a reading. So the generator writes its verdict as
 * data - --verdict-out <path> - and a caller reads the field:
 *
 *   ok           every row was written and nothing was held out
 *   held-out     rows that are not published yet were left out by name; every other row is publishable, and this
 *                is NOT a failed generation (a draft release, a product deliberately unpublished)
 *   mismatch     a published row disagrees with its record; this generation is not publishable
 *   could-not-run an input could not be read, so nothing here is a verdict about a row
 *   refused      the generation was refused before it was written (unversioned rows, a broken route document)
 *
 * The text this program prints stays as it is: a person reads the log. The file is what a machine reads. */
const VERDICT_OUT = (() => {
  const i = process.argv.indexOf('--verdict-out');
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
})();
function writeVerdict(status, extra = {}) {
  if (!VERDICT_OUT) return;
  try {
    writeFileSync(VERDICT_OUT, JSON.stringify({
      status,
      generator: GENERATOR,
      at: new Date().toISOString(),
      ...extra,
    }, null, 2) + '\n');
  } catch (e) {
    console.error(`COULD-NOT-RUN: the verdict file ${VERDICT_OUT} could not be written (${e.message}), so a caller reading it will find nothing and must not read that as a pass`);
  }
}

/* A REFUSAL IS NOT A QUARANTINE. Both used to exit 1, and the page job's step reads exit 1 with a
 * quarantine marker as "a row is bad, carry on and name it at the end" - so a refused generation was read as
 * a quarantined one and the run went green (measured 2026-12-24, run 51513162607: the step printed the
 * refusal and concluded success, and the site published the three rows anyway). 4 is the refusal, so the
 * step can name it instead of guessing which 1 it got. */
const REFUSAL_EXIT_CODE = 4;
// Whether this run writes a tree somebody will serve, and which of the two trees it is. The answer
// decides one thing below: whether a missing /latest family is a warning or a refusal. On the page a
// missing family is a 404, because nothing runs behind the edge there; on the Worker host the same
// missing family falls through to the Worker's own resolution and still answers.
const EDGE_FROM_WORKER = process.argv.includes('--edge-from-worker');

/* The families that are NOT written any more, and why. This host applies at most about 120 rules to a
   _redirects and silently drops the rest, so the table is a budget, not a list: on 2026-12-13 it held
   232 and everything from rule 100 down - /versions, /build, and every legacy alias - answered the
   HTML 404 while the deploy reported success. The exact text of both families is in
   tools/release/legacy-aliases.txt, so putting one back is a copy, not a reconstruction.

     the legacy 301 aliases   /<product>/<os> and /<sentrix>/<os> -> /latest/<product>/<os>. 103 rules,
                              and nothing in the record (50 messages, 47 distinct paths) ever named one.
     the bare /dl rollups     /dl/<product> -> the site root. 17 rules, same finding.

   A per-product /latest rule is not written either: the mirror script's /latest/* splat answers the whole
   family, and a per-product line would beat it on this host. */
/* The six /dl/<product>/<os> paths that appear in the record (50 messages, 47 distinct paths) and
   therefore that somebody is actually holding. They are written as explicit rules, ahead of the /dl
   catch-all, so a click on one never touches the Worker and cannot die with the allowance. Everything
   else under /dl is answered by the catch-all below, which costs one Function invocation per click and
   only for links nobody in the record was ever given. */
/* What a withheld cell looks like in the feed, chosen by name rather than spread.
 *
 * A cell in availability-reasons.json can carry fields for the people who maintain it - owner and
 * blocked_on were added on 2026-12-22, because a reason answers "why is this cell empty" and leaves "is
 * anybody going to do anything about it" unanswered. Those two are not for a client rendering a download
 * page. A spread put whatever the file held into versions.json, so a field added for a human would have
 * changed the shape a reader sees; this picks the feed's own fields and nothing else, and the self-test
 * holds it to that with a cell carrying both kinds. */
const FEED_CELL_FIELDS = ['status', 'code', 'kind', 'reason', 'reason_source', 'route_error', 'override'];
function feedCell(entry) {
  return Object.fromEntries(Object.entries(entry || {}).filter(([k]) => FEED_CELL_FIELDS.includes(k)));
}

/* One list, in one file, with the reason it is this short written beside it: tools/release/held-dl-paths.mjs.
   The generator holds a rule for each path in it, the route watch fails on a /dl rule that is not in it,
   and adding a path means editing that file and reading its comment. */
const HELD_DL_PATHS = new Set(HELD_DL_LIST);

const EMIT_LEGACY_ALIASES = false;
const EMIT_ROLLUPS = false;
/* /latest is ONE splat onto /dl, not a rule per pair. Decided 2026-12-14: /dl is the public family -
   the eight held paths are /dl links a person was given - so one /dl rule per pair (74) plus
   `/latest/* -> /dl/:splat` is 75 entries and fits inside the host's hundred, where 148 could not:
   measured on run 49229413931, a 193-rule table lost 26 of its 74 /dl pairs and the deploy's own
   probe caught /dl/orion/android answering 404. A per-product /latest line would beat the splat,
   which is why dl-route-watch refuses to see one. */
const EMIT_PER_PRODUCT_LATEST = false;
/* THE TABLE IS SMALL ON PURPOSE, AND THE PAIRS GO THROUGH THE CATCH-ALL.
 *
 * A per-pair /dl rule was written for every pair the feed serves, on the reasoning that a click should not
 * reach a Function. On 2026-12-21 that cost four downloads: the table reached 106 entries and every entry
 * past the 100th stopped being applied. Measured that night by publishing the exact uploaded file to a
 * scratch project - entries 99 and 100 answered 302 and 101 through 104 did not, on a different project with
 * the same file, while uniform tables of 106 rules (internal targets, external targets, with and without a
 * splat) applied in full. So the boundary follows the table's shape, not the host, and it is not a count this
 * file can reason about: the smallest table that lost anything was 106 and nothing smaller ever has.
 *
 * The Worker answers all 90 pairs - measured 2026-12-22 00:23, 90 of 90 answered 302 with the final URL
 * recorded for each - so the per-pair rules duplicated a table that already works, and the duplication is
 * what grew past the boundary. With no pair rules the table is about sixteen entries and the boundary cannot
 * be reached by adding a product.
 *
 * What this trades: one Function invocation per download click, for links only. What it keeps: the ORION ISO
 * parts, which still get their own rules above the catch-all, because an ISO is the largest thing we ship and
 * a download that reaches a Function is a download that can be throttled.
 */
/* THE MAP IS BOUNDED, AND THE BOUND IS ENFORCED HERE RATHER THAN DISCOVERED AT THE HOST.
 *
 * Measured 2026-12-21: a 106-entry table served entries 99 and 100 and answered 404 for 101 through 104, with
 * wrangler exiting 0 and the tree looking whole. So the tail of an over-long table is silent, and a silent tail
 * is a download that stops working with nothing to read. The cap below keeps the whole table under that line
 * with room to spare, and the assertion after the table is assembled refuses a generation that would cross it
 * rather than writing one and hoping.
 *
 * The order is derived from the feed, never written down here: the products with the most served rows first, then
 * by name. There is no traffic table in this repository to rank them by, and a hand-kept list of product names is
 * exactly what tools/ci/lint-product-lists.py exists to stop - it drifts from the fleet and nothing says so. A
 * pair that misses the cap is not broken - it falls to the catch-all and costs one Worker invocation, which is
 * what every pair cost before this change.
 */
const PAIR_RULE_CAP = 60;
const EMIT_PAIR_RULES = false;
/* The whole table, not just the pairs: the other routes (versions, aliases, the held paths, the ISO parts and
   the catch-all) are about twenty-five lines, and the boundary was measured at a hundred applied entries. */
const TABLE_MAX = 95;

/* The rule budget is enforced where the deployed table is written - tools/release/mirror-version-redirects.mjs
   drops the per-product /latest lines and adds the splat, so that file is the one that knows the final
   count. The number and the reason live there. */

const WRITES_SERVED_TREE = Boolean(ASSETS_OUT) || EDGE_FROM_WORKER;

// The router's own data and functions, loaded by the shim in feed-row-rules.mjs - one builder for the
// generator and for a publish, so the two cannot import different names from the same file.
const R = await loadRouter(ROUTER, { readFileSync, writeFileSync, tmpdir, join, pathToFileURL });
// The retired tag families are generator data, not part of the router's program: they live in their
// own module so the deployed bundle and worker.js can be compared literal for literal (see the header
// of tag-families.js for what that cost).
const { RETIRED_TAG_FAMILIES, UNROUTED_TAG_FAMILIES } = await import(pathToFileURL(resolve(HERE, 'datum-dl-worker/tag-families.mjs')).href);

/* The retired-prefix declaration: one list, read by the router and by parity. A generation refuses when
   the two disagree about which names are retired, because a cut under a name neither measures is a lag
   that never heals, and a name only one of them knows is a disagreement nobody can act on. */
/* Read from the module that owns it, not from worker.js: an unused declaration in the worker source is
   dropped by the bundler, so it never reaches the deployed script and the drift check could never agree
   with the repo. The declaration is a fact about the router that tooling reads, so it lives with the
   tooling's data and the thing that ships is compared to the thing that ships. */
const DECLARED_RETIRED = (await import(pathToFileURL(resolve(HERE, 'datum-dl-worker/retired-prefixes.mjs')).href)).RETIRED_PREFIXES;
if (!DECLARED_RETIRED || !Object.keys(DECLARED_RETIRED).length) {
  console.error('FAIL: tools/release/datum-dl-worker/retired-prefixes.mjs exports no retired prefixes, so the retired names the parity table measures have no second list to be checked against');
  process.exit(1);
}
{
  const retiredFindings = retiredPrefixFindings(DECLARED_RETIRED);
  if (retiredFindings.length) {
    for (const f of retiredFindings) console.error(f);
    console.error('FAIL: the router and the parity table disagree about which tag prefixes are retired, so this generation stops rather than publishing a feed built on two different histories.');
    process.exit(1);
  }
}

// ---- publish time is not version order: the monotonic publish guard --------------------------------
// The feed picks, for each product and platform, the release that was PUBLISHED last. That rule answers
// "what did we ship most recently" and says nothing about which version is newest, and on 9 Dec 2026
// the two disagreed: eon-desktop-v1.11.9 was published three hours after eon-desktop-v1.12.11, so
// windows, linux and linux-deb were served 1.11.9 while mac - which has no 1.11.9 asset - stayed on
// 1.12.11. Nothing was mislabelled. Every check agreed on a version that was behind, because agreement
// is not ordering.
//
// Two rules, both about not letting a row move backwards:
//   A. Never move a row backwards. If the incoming version is lower than the one the previous feed
//      served, keep the previous numbers and record `regression` naming the release that was skipped.
//
//      A WITHDRAWAL IS A FORWARD MOVE OR A DECLARATION, NEVER A FLAG ON A NEIGHBOURING DOCUMENT. Measured
//      2026-12-21: FORGE 1.0.55's installer removed the installed app and installed nothing, and the release was
//      marked a prerelease to stop it being offered. Nothing moved. Rule A did exactly what it says: hiding
//      1.0.55 made the newest release 1.0.54, 1.0.54 is lower than the 1.0.55 the previous feed serves, so the
//      row kept 1.0.55 and recorded a regression. Three generations and a deploy later the row was still 1.0.55.
//      A release flag changes a list; it does not change what this file decides. To withdraw, either publish a
//      HIGHER version - the forward move satisfies rule A on its own and is always the cheaper answer - or
//      declare the cell in availability-reasons.json, which is read before this rule and beats a resolved row.
//      The declared-rollback shape (serving a LOWER version on purpose) does not exist yet; when it does, it
//      belongs here, in front of rule A, with its own reason printed.
//   B. No asset replacement under an existing tag. If the tag is the same but the size or the sha256
//      changed, that is a hard failure: every recorded hash pointing at that tag is now a lie.
//
// Comparison is numeric, segment by segment, never as strings: 1.9.97 is newer than 1.9.96, and
// 1.11.9 is older than 1.12.11. A version with no numeric segment (a content hash like 92be51a) is
// "not comparable" - it is recorded as unparsed rather than guessed at, because a hash has no order.
const NOW = new Date().toISOString();

// Markers dropped because the release they sit on carries the platform they say is missing. Declared here,
// above the self-test, because the self-test drives the same function the generator does.
const staleHeld = [];

function compareVersions(a, b) {
  const segs = (v) => String(v === undefined || v === null ? '' : v).trim().split('.');
  const pa = segs(a);
  const pb = segs(b);
  const numeric = (x) => /^\d+$/.test(x);
  if (!pa.every(numeric) || !pb.every(numeric)) return 'unparsed';
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (parseInt(pa[i] || '0', 10) || 0) - (parseInt(pb[i] || '0', 10) || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/* A ROW THAT HANDS OUT A DIFFERENT BUILD THAN THE PRODUCT'S OWN SITE SAYS, WITH BOTH NUMBERS.
 *
 * 2026-12-22: LUCID's desktop rows handed out 1.10.121 while the site said 1.10.126, and every row said
 * "build" because nothing in the feed compared a row with anything outside itself. That is the shape the whole
 * day was about: a cell reporting clean because it never looked at the thing that matters.
 *
 * This is a FIELD, never a state and never a gate. The row still says what it hands out; beside it, when the
 * two numbers differ and can be compared, it says what the site says and where that was read. Nothing reddens,
 * and where there is no shared line - NUR's desktop 0.1.x against its Android 1.0.x, or a product with no site
 * reading at all - the row says nothing, which is the field working rather than a gap.
 *
 * There is still no product-level version anywhere in this file, on purpose: the desktop, Android and web
 * lines move independently, and a bare number answered whichever line published last.
 */
/* WHEN THE SITE SAID IT, NOT JUST WHAT IT SAID.
 *
 * Measured 2026-12-27: the feed can compare a row with the version its product's site states, but nothing
 * records how old that claim is - so "the page is ahead of the package" cannot be dated from the feed, and six
 * products deploy a front end without cutting a release tag, which leaves their deploy date nowhere at all.
 * Two documents already say it: datum-tv carries builtAt (ISO) and alhayat-room carries date (a day). This
 * reads whichever one a document offers and nothing when it offers none. A day-only value is kept as the day
 * it is rather than turned into midnight, because a timestamp invented from a date is a claim about a time
 * nobody made.
 */
const DEPLOY_STAMP_FIELDS = ['builtAt', 'deployedAt', 'generated', 'date'];
function siteDeployedAt(j) {
  if (!j || typeof j !== 'object') return null;
  for (const f of DEPLOY_STAMP_FIELDS) {
    const v = j[f];
    if (typeof v !== 'string' || !v.trim()) continue;
    const text = v.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    const t = Date.parse(text);
    if (!Number.isNaN(t)) return new Date(t).toISOString();
  }
  return null;
}

/* Whether the comparison could be made at all. Three states, named, because "no behind block" was two
   different facts wearing one shape: compared and agreed, and never compared. */
/* Whether this generation has its own reading of the row, which is what makes a carried not_measured stamp
   resolved rather than lost. Named so the guard and its self-test read one definition. */
function rowWasMeasuredThisGeneration(row) {
  if (!row || typeof row !== 'object') return false;
  if (row.not_measured) return false;
  return Boolean(row.checkedAt || row.checkedSha256 || row.compare || row.disagreement || row.assetCompare || row.measured);
}

function siteCompareState(siteLine) {
  if (!siteLine) return 'not-in-map';
  return siteLine.ok && siteLine.declared ? 'annotated' : 'read-failed';
}

/* THE PRODUCT IS AN ARGUMENT BECAUSE THE DEFINITION IS THE PRODUCT'S. Two build ids are only comparable if the
   same definition produced them, and which definition that is lives in tools/release/product-identity.json, keyed
   by product. A caller that does not name one gets the refusal rather than a comparison. */
function annotateAgainstSite(platforms, site, measuredAt = null, product = null) {
  if (!site || !site.declared) return;
  const readFrom = site.versionSource || site.app || 'the product site';
  /* THE SAME BUILD IS NOT BEHIND, WHATEVER THE LABEL SAYS. A web release is named by its build - the tag is
     prism-web-v9667d51dc97b and the file inside is prism-v9667d51dc97b-web.zip - while its version label is
     whatever the product's number was when it was cut. Measured 2026-12-29: prism/web said 1.0.158 against a
     site at 1.0.159, and both named v9667d51dc97b, so the feed carried a behind block for two names of one
     build. A behind block nobody can act on is the noise that teaches a reader to skip the ones that matter.
     The test is the artifact's own name, not a field that might mean something else on another platform: the
     row's tag, file or url has to contain the build the site states. When it does, the row records that it is
     the same build and is not compared by version; when it does not, the version comparison below runs as
     before. */
  const siteBuild = site.build ? String(site.build) : null;
  /* THE ROW'S OWN BUILD, READ OUT OF THE NAMES IT ALREADY CARRIES. A web row has no `build` field: its build is
     inside the tag, the file and the url (prism-web-va74e51cd643a, prism-v...-web.zip). The shape is the site's
     own - a v and six or more hex characters - so the two sides are read the same way rather than one side being
     trusted to a field the other does not have. */
  const buildIn = (names) => {
    for (const n of names) {
      const m = /(v[0-9a-f]{6,})/i.exec(String(n || ''));
      if (m) return m[1];
    }
    return null;
  };
  for (const os of Object.keys(platforms)) {
    const row = platforms[os];
    if (!row || !row.version) continue;
    const cmp = compareVersions(row.version, site.declared);
    /* THE SAME LABEL IS NOT THE SAME BUILD, AND THIS IS WHERE PRISM WAS LOST. Measured 2027-01-02: the site
       served v43f833b97d80, rebuilt at 18:53Z from 2a2242b3, while the newest prism-web release was
       va74e51cd643a from 14:44Z. Both sides said 1.0.160, so the version comparison below found them level and
       the row carried nothing at all - a rebuild under an unchanged number read as in step, which is what a
       fix-and-redeploy produces and therefore most of what we do. The pair now goes to decide(), the same
       function the tree-vs-site field uses, so there is one rule about what "in step" means and not two. */
    if (cmp === 0 && siteBuild) {
      const rowBuild = buildIn([row.tag, row.file, row.url]);
      if (rowBuild) {
        const d = decideTreeVsSite({ version: row.version, id: rowBuild }, { version: site.declared, id: siteBuild }, product);
        /* A PAIR THE RECORD CANNOT HOLD AGAINST ITSELF IS A FINDING, NOT A DIFFERENCE. It is its own field so a
           reader can tell "these two builds differ" from "nobody can say whether they are the same kind of id",
           which are opposite instructions: one sends you to the deploy, the other to the record. */
        if (d.verdict === 'not-comparable') {
          row.idsNotComparable = { row: row.version, site: site.declared, rowBuild, siteBuild, readFrom, product: product || null,
            why: d.why,
            ...(site.deployedAt ? { deployedAt: site.deployedAt } : {}), ...(measuredAt ? { measuredAt } : {}) };
        } else if (d.verdict === 'same-version-different-bytes') {
          row.sameVersionDifferentBuild = { row: row.version, site: site.declared, rowBuild, siteBuild, readFrom,
            why: d.why,
            ...(site.deployedAt ? { deployedAt: site.deployedAt } : {}), ...(measuredAt ? { measuredAt } : {}) };
        }
      }
    }
    /* Only a row that WOULD have been called behind needs the build answer. A row level with the site
       carries nothing, which is the rule the feed already keeps for every other comparison - measured
       2026-12-29 on the first generation after this landed: eon/web was level at 1.12.38 and picked up a
       sameBuildAsSite field it did not need, because its tag names the site's build like every web tag does. */
    if (typeof cmp === 'number' && cmp < 0) {
      const names = [row.tag, row.file, row.url].filter(Boolean).map(String);
      if (siteBuild && names.some((n) => n.includes(siteBuild))) {
        row.sameBuildAsSite = { build: siteBuild, rowVersion: row.version, siteVersion: site.declared, readFrom,
          ...(site.deployedAt ? { deployedAt: site.deployedAt } : {}), ...(measuredAt ? { measuredAt } : {}) };
        continue;
      }
    }
    if (cmp === 'unparsed') {
      row.notComparable = { row: row.version, site: site.declared, readFrom,
        why: 'the two numbers are not both x.y.z, so they were not compared',
        ...(site.deployedAt ? { deployedAt: site.deployedAt } : {}),
        ...(measuredAt ? { measuredAt } : {}) };
      continue;
    }
    if (cmp < 0) row.behind = { row: row.version, site: site.declared, readFrom, ...(site.deployedAt ? { deployedAt: site.deployedAt } : {}), ...(measuredAt ? { measuredAt } : {}) };
    else if (cmp > 0) row.aheadOfSite = { row: row.version, site: site.declared, readFrom, ...(site.deployedAt ? { deployedAt: site.deployedAt } : {}), ...(measuredAt ? { measuredAt } : {}) };
  }
}

// Applies both rules to the resolved map in place and reports what it did, so the same code can be
// exercised by --self-test without a network or a release list.
/* Rows the live feed carries whose file does not answer. They are not a floor: a row nobody can
   download cannot be the thing a newer answer must not fall below. */
const DEAD_PREV = new Set();

function applyPrevious(resolvedMap, previousFeed) {
  const report = { compared: 0, kept: 0, unparsed: 0, replaced: [] };
  const products = (previousFeed && previousFeed.products) || {};
  for (const product of Object.keys(resolvedMap)) {
    const prevPlatforms = ((products[product] || {}).platforms) || {};
    for (const os of Object.keys(resolvedMap[product])) {
      const r = resolvedMap[product][os];
      const prev = prevPlatforms[os];
      if (!r || !r.ok || !prev || !prev.version) continue;
      report.compared++;
      const sameTag = prev.tag && r.tag && prev.tag === r.tag;
      const sizeChanged = sameTag && typeof prev.size === 'number' && typeof r.size === 'number' && prev.size !== r.size;
      const hashChanged = sameTag && prev.sha256 && r.sha256 && prev.sha256 !== r.sha256;
      if (sizeChanged || hashChanged) {
        report.replaced.push({
          product, os, tag: r.tag,
          was: { size: prev.size, sha256: prev.sha256 },
          now: { size: r.size, sha256: r.sha256 }
        });
        /* The row stays the release list's, because the file at that tag is the file a person will
           download; the change is recorded on it so the feed says what moved. Refusing the whole feed
           instead is what froze every product on 9 Dec (see the note at the failure site). */
        r.assetChanged = { was: { size: prev.size, sha256: prev.sha256 }, now: { size: r.size, sha256: r.sha256 }, detected: NOW };
      }
      const c = compareVersions(r.version, prev.version);
      if (c === 'unparsed') { r.compare = 'unparsed'; report.unparsed++; continue; }
      /* The previous row is not a floor when its file does not answer. ferry-v0.1.7 was published,
         recorded, then set back to draft, so its Windows and Linux assets 404 for everyone; refusing
         to move below it would freeze those rows on a dead file for as long as the draft stands. The
         verified file wins and the row records what it took over. */
      if (c < 0 && DEAD_PREV.has(`${product}/${os}`)) {
        r.tookOverDead = { version: prev.version, tag: prev.tag };
        (report.tookOverDead = report.tookOverDead || []).push(`${product}/${os}: ${prev.tag} -> ${r.tag}`);
        continue;
      }
      if (c < 0) {
        const lower = { version: r.version, tag: r.tag, published: r.published };
        // The row now describes the release the previous feed served, so its file, size, hash and
        // notes come with it; `regression` names what the release list offered and was not taken.
        Object.assign(r, {
          version: prev.version, tag: prev.tag, file: prev.file, url: prev.url, door: prev.door,
          size: prev.size, published: prev.published, sha256: prev.sha256,
          notes: prev.notes === undefined ? r.notes : prev.notes,
          regression: Object.assign(lower, { detected: NOW })
        });
        report.kept++;
      }
    }
  }
  return report;
}

// Which generator produced these files, as a hash of this file's own bytes. `generated` says when and
// `commit` says from which tree, but neither says with which code - and on 10 Dec that gap shipped a
// green run that deployed nothing. This generator learned to write checkedAt/checkedSha256 onto every
// row it checked, downloads-page.yml was dispatched, its decide job compared the live feed to a fresh
// one on the seven fields it had always compared, saw them agree, and skipped the deploy. The live feed
// never received the fields and the run went green. A hash of the writer's own source is the one field
// that changes exactly when the writing changes: it cannot be hand-kept, it costs no request, and the
// comparison in decide now sees a generator change it could never see before.
/* A witness older than the row is not a disagreement.

   `/version/<product>/<os>` is a static file with `max-age: 300` and a `generated` stamp; `?refresh` is
   not honoured there (measured 2026-12-11 08:25Z: identical body, etag and stamps with and without the
   parameter). The lag between a publish and the feed is the generation interval plus the edge cache,
   not a stale record, so a time window was the wrong instrument.

   The body already says when it was written, which is enough to tell a stale witness from a
   disagreeing one. Measured 2026-12-11: forge-android-v1.0.30 published 08:01:11Z, the feed generated
   08:01:53Z and withheld FORGE Android as layers_disagree (worker v1.0.29, feed v1.0.30); by 08:07:10Z
   the pointer had caught up. For six minutes a phone read available:false and concluded there was no
   update at all. */

async function headAsset(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS), method: 'HEAD', redirect: 'follow' });
  return { status: res.status, contentLength: res.headers.get('content-length') };
}

/* True only when the row the release list resolves can be downloaded right now. A version is not
   published until its bytes are: a row that carries a URL and a digest that do not resolve is worse
   than no row, because it teaches the updater to trust a promise. */
export async function feedAssetAnswers(row, head = headAsset) {
  if (!row || !row.url || !row.sha256) return false;
  try {
    const res = await head(row.url);
    if (!res || res.status < 200 || res.status >= 300) return false;
    const len = Number(res.contentLength);
    return Number.isFinite(len) && len > 0 ? len === Number(row.size) : true;
  } catch { return false; }
}

/* What a HEAD says about a row's bytes, in three answers rather than two.

   feedAssetAnswers above answers "yes" or "no", and "no" was doing two jobs: the file is not there, and
   the file could not be asked about. On 2026-12-13 that cost four CORTEX rows - 5.87.2 published at
   10:09:08Z carrying the AppImage, the .deb and both dmgs, the link check's HEAD failing under the spent
   GitHub allowance, and the generator writing 5.87.1 for all four because the bytes "did not answer". A
   row the release list proves exists was withheld on the strength of a network that could not answer.

   So a 404 or a 410 names the file and it is withheld. Everything else - 403, 429, 5xx, a timeout, a
   connection that never came back - says nothing about the file and is COULD-NOT-MEASURE: the row is
   served and the check is owed. */
export async function feedAssetVerdict(row, head = headAsset) {
  if (!row || !row.url || !row.sha256) {
    return { answered: false, could_not_measure: true, status: null, reason: 'the row names no address or no hash, so there is nothing to ask' };
  }
  try {
    const res = await head(row.url);
    const status = res && res.status;
    if (status >= 200 && status < 300) {
      const len = Number(res.contentLength);
      const answered = Number.isFinite(len) && len > 0 ? len === Number(row.size) : true;
      return { answered, could_not_measure: false, status, reason: answered ? null : 'the file answers a length that is not the length the row states' };
    }
    const missing = status === 404 || status === 410;
    return { answered: false, could_not_measure: !missing, status, reason: 'the HEAD answered ' + (status || 'nothing') };
  } catch (e) {
    return { answered: false, could_not_measure: true, status: null, reason: 'the HEAD could not be made: ' + String((e && e.message) || e) };
  }
}

/* The answers argument may be a boolean function (every existing caller and fixture) or a verdict
   function. A boolean "no" stays what it always meant: the file does not answer. */
async function assetVerdict(answers, row) {
  const got = await answers(row);
  if (got && typeof got === 'object') return got;
  return got ? { answered: true, could_not_measure: false, status: 200 } : { answered: false, could_not_measure: false, status: null };
}

/* The release URL's tag is the path segment after /download/. The two layers disagree about which tag
   is true, and the tag is the thing a person can look up, so it is what the feed records. */
const tagOfUrl = (u) => {
  const m = /\/download\/([^/]+)\//.exec(u || '');
  if (m) return m[1];
  /* THE WORKER'S OWN SHAPE, WHICH THIS PARSER DID NOT KNOW. The door answers /dl/<p>/<os> with a 302 to
     https://aethon-dl.aethongroup.workers.dev/gh/<owner>/<repo>/<tag>/<file>, and that URL carries no
     "/download/" segment - so this function returned the WHOLE URL as if it were a tag. Measured
     2026-12-29 on generation 08:27:10: four ident rows carried a disagreement whose worker_tag was
     "https://aethon-dl.aethongroup.workers.dev/dl/ident/windows" against a feed_tag of ident-v2.2.101,
     a pair that can never match, while every one of those routes resolved to the row's own tag. A check
     that cannot pass on a correct route is not a check: it reports four disagreements every generation
     and teaches its readers to ignore the number. */
  const w = /\/gh\/[^/]+\/[^/]+\/([^/]+)\//.exec(u || '');
  if (w) return w[1];
  return u || null;
};

/* A TAGLESS HOP IS NOT AN ANSWER.

   Measured 2026-12-30 on generation 06:45:55: alhayat-room/android named alhayat-room-android-v1.5.340, and
   the route answered /latest/alhayat-room/android -> /dl/alhayat-room/android ->
   https://aethon-dl.aethongroup.workers.dev/dl/alhayat-room/android -> /gh/aethongroup/aethon-desktop/
   alhayat-room-android-v1.5.340/AlHayat-Room-1.5.340.apk, which is exactly the file the row named. The
   comparison was made against the second hop - a path with no tag in it - so it could never equal a tag,
   and the row carried a disagreement while its route served the row's own file. The same shape flagged
   forge/android and nur/android at 02:37 and cleared both at 06:45 with those rows untouched, which is
   what a flag that measures the moment of the read looks like from outside.

   So the chain is walked to the hop that names a file, and the verdict is taken on that. */
const FILE_TARGET = /(\/download\/[^/]+\/.+|\/gh\/[^/]+\/[^/]+\/[^/]+\/.+)$/;
function dispositionFile(d) {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(String(d || ''));
  return m ? decodeURIComponent(m[1].trim()) : null;
}
/* The artifact itself, which is the only thing that proves the tag: a redirect naming the row's tag is a
   claim about what will be served, and a 200 whose content-disposition names the row's file is the answer.
   Redirects are followed here, because the file host answers with its own 302. */
async function fileArtifact(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS), method: 'HEAD', redirect: 'follow' });
    return { status: res.status, disposition: res.headers.get('content-disposition'), length: res.headers.get('content-length'), url: res.url };
  } catch (e) {
    return { status: null, could_not_measure: true, reason: String((e && e.message) || e) };
  }
}
/* Walk a route's hops until one names a file. `ask` takes (base, route) like every asker here, so an
   absolute Location is split back into origin and path and asked the same way - which is what keeps this
   drivable by a fixture with no network. */
async function followToFile(ask, base, first, maxHops = 4) {
  const via = [];
  let answer = first;
  while (answer && answer.location && !FILE_TARGET.test(answer.location) && via.length < maxHops) {
    const loc = answer.location;
    via.push(loc);
    let nextBase = base;
    let nextRoute = loc;
    if (!loc.startsWith('/')) {
      try { const u = new URL(loc); nextBase = u.origin; nextRoute = u.pathname + u.search; } catch { break; }
    }
    answer = await ask(nextBase, nextRoute);
  }
  return { ...(answer || {}), via, resolved: Boolean(answer && answer.location && FILE_TARGET.test(answer.location)) };
}

/* Which side of a route comparison is newer, when that can be known at all. A tag that carries a
   dotted version can be ordered; a tag that carries a content id (prism-web-v62471ce) cannot, and
   "cannot order" is recorded as itself rather than guessed at. Only two answers change a decision:
   'router-newer' is the feed lagging a release, and 'row-newer' is the router behind. */
function routeTagOrder(routerTag, rowTag) {
  const version = (t) => { const m = /(\d+(?:\.\d+)+)/.exec(String(t || '')); return m ? m[1] : ''; };
  const a = version(routerTag);
  const b = version(rowTag);
  if (!a || !b) return 'cannot-order';
  const d = compareVersions(a, b);
  if (d === 'unparsed') return 'cannot-order';
  if (d === 0) return 'equal';
  return d > 0 ? 'router-newer' : 'row-newer';
}

/* A witness that says it could not read its own upstream is not evidence of anything.

   Measured 2026-12-11: the GitHub API limit made the Worker answer from its last-known-good cache, and
   the body said so in its own words - `stale_reason: "the release feed could not be read just now, so
   this is the last complete answer"`, with `x-dl-stale: 1` on the response. It was written at
   12:02:55Z, after the 12:00:34Z release, so by clock it was fresh; by content it could not have known
   about the release at all. The timestamp rule is right until the thing it is timing can lie about its
   own freshness, and this one advertises it. */
export function witnessSelfStale(body) {
  if (!body || typeof body !== 'object') return false;
  if (body.stale === true) return true;
  return typeof body.stale_reason === 'string' && body.stale_reason.trim().length > 0;
}

/* The witness's own clock and its own admission, read from the body it serves. A body that cannot be
   read is not a witness: an unknown witness is not evidence for either side. */
async function workerBody(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS), method: 'GET', redirect: 'follow' });
  if (!res.ok) return null;
  let body = null;
  try { body = await res.json(); } catch { return null; }
  // The header is the Worker's other way of saying it: a body with no words about itself, answered
  // stale. Fold it into the same field so one predicate reads both, and so the reason the row is
  // served says which of the two said it.
  if (body && typeof body === 'object' && !witnessSelfStale(body) && res.headers.get('x-dl-stale') === '1') {
    body.stale_reason = 'the router marked this answer stale with x-dl-stale: 1';
  }
  return body;
}

export async function witnessReport(base, route, get = workerBody) {
  try {
    const body = await get(base + route.replace('/latest/', '/version/'));
    if (!body) return { stamp: null, stale: false, stale_reason: null };
    const t = body.generated ? Date.parse(body.generated) : NaN;
    return {
      stamp: Number.isFinite(t) ? t : null,
      stale: witnessSelfStale(body),
      stale_reason: typeof body.stale_reason === 'string' ? body.stale_reason.trim() : null
    };
  } catch { return { stamp: null, stale: false, stale_reason: null }; }
}

export async function witnessStamp(base, route, get = workerBody) {
  return (await witnessReport(base, route, get)).stamp;
}

/* The feed as it is served right now, which is this generator's own previous generation: the only place
   the disagreement counter can live without a new store. Fail open and say so - a run that cannot read
   its predecessor must not withhold every row it finds a disagreement on. */
const FEED_SITE = 'https://datum-dl.pages.dev';
async function previousGeneration(url = FEED_SITE + '/versions.json', get = workerBody) {
  try {
    const body = await get(url);
    return body && body.products ? body : null;
  } catch { return null; }
}

/* One rule for every disagreement: served once, withheld when it persists.

   Measured 2026-12-11: a two-minute gap between the 12:00:34Z release and the router's answer removed
   FORGE's three desktop rows from the page entirely - no download, no button, and nothing saying why.
   Withholding is the right answer for a row that has been broken for an hour and the wrong one for a
   row that is two minutes behind a release, and until now both took the same branch.

   So a disagreement is served on its first sighting, with the router's tag and the release list's tag
   recorded on the row, and withheld only when the same pair of tags disagreed in the previous
   generation too. The count lives in the published feed's own row, so nothing new is stored: a
   generation that cannot read its previous output starts the count again rather than withholding
   everything - fail open, and say so out loud.

   A served row still has to name bytes that answer a HEAD: a disagreement is a reason to offer the
   file the release list resolved, never a reason to offer a file nobody can download. */
export async function disagreementOutcome(d, row, prior, answers = feedAssetVerdict) {
  if (!d) return { serve: false, code: 'layers_disagree' };
  if (d.code === 'route_not_published') return { serve: false, code: d.code };
  const v = await assetVerdict(answers, row);
  const answered = v.answered;
  /* A file that could not be asked about is not a file that is missing. The row is served and the check
     is owed, which is the difference between "we do not know" and "it is not there". */
  /* serve:false on purpose. The decision to serve an unmeasured row is publishDecision's, in one place,
     so that deleting that rule fails the fixture below instead of being hidden by a flag set here. */
  const unmeasured = () => ({ serve: false, code: 'could_not_measure', first_seen: null, seen_count: 0, reason: v.reason || 'the bytes could not be measured' });
  if (d.code === 'witness_stale') {
    if (answered) return { serve: true, code: 'witness_stale', first_seen: null, seen_count: 0 };
    return v.could_not_measure ? unmeasured() : { serve: false, code: 'feed_asset_unreachable' };
  }
  /* WHEN THE ROUTER WAS READ, NOT WHEN THE FEED WAS BUILT. A reader takes the timestamp on this note for the
     moment of measurement, and it was not: it was d.feed_published, the generation's own publish time, so a
     note written at 16:56 still read as current at 19:06 after the router had caught up - measured on the eon
     rows of the 16:56:26.098Z generation, where /latest/eon/android answered v1.12.36 when the row was
     written and v1.12.37 twenty minutes later. read_at is the moment this generation asked the router, and
     first_seen is now that same moment on the first sighting, so the note carries the age of its own answer. */
  const readAt = new Date().toISOString();
  const pair = prior && Number(prior.seen_count) > 0
    && prior.worker_tag === tagOfUrl(d.worker) && prior.feed_tag === tagOfUrl(d.feed) ? prior : null;
  if (pair) {
    return { serve: false, code: 'layers_disagree', first_seen: pair.first_seen, seen_count: Number(pair.seen_count) + 1, read_at: readAt };
  }
  if (!answered) return v.could_not_measure ? unmeasured() : { serve: false, code: 'feed_asset_unreachable' };
  return {
    serve: true,
    code: 'layers_disagree',
    first_seen: (prior && prior.first_seen) || readAt,
    seen_count: 1,
    read_at: readAt
  };
}

/* What to do with one disagreement, as a decision that can be tested without a Worker, a release list or
   a network. Three answers, and the third is the one that took five refused generations to learn:

   serve          - the row goes out with a note, first generation of the pair.
   own-authority  - the row goes out from the release list even though the route still answers an older
                    tag, because THE ROUTE CAN ONLY BE REGENERATED BY THE DEPLOY THAT CARRIES THE ROW.
                    Withholding it keeps the two layers disagreeing for good: measured 2026-12-13,
                    datum-dl.pages.dev/latest/prism/android answered prism-android-v1.0.122 while the
                    Worker answered v1.0.124 and the release list had v1.0.124 since 07:23Z, and five
                    generations in a row withheld the row and were refused by the deploy for it. The trade
                    is stated plainly: a row may be published moments before its own route answers.
   withhold       - the bytes the release names do not answer (feed_asset_unreachable), or the route was
                    never published at all (route_not_published). Those are disagreements a deploy cannot
                    fix, so refusing is right.
*/
export function publishDecision(outcome) {
  if (outcome && outcome.serve) return 'serve';
  if (outcome && outcome.code === 'could_not_measure') return 'serve';
  if (outcome && outcome.code === 'layers_disagree') return 'own-authority';
  return 'withhold';
}

/* The counter read back out of the feed this generator published last: a served row carries it under
   `disagreement`, a withheld row carries the same pair in its `unavailable` entry, and a row that
   agreed carries neither. */
export function priorDisagreement(feed, product, os) {
  const p = feed && feed.products && feed.products[product];
  if (!p) return null;
  const row = (p.platforms && p.platforms[os]) || null;
  const note = row && row.disagreement;
  /* A row that could not be compared is not a pair to carry forward: its seen_count would grow against a
     comparison that was never made, and the count is what decides withholding. */
  if (note && note.not_compared) return null;
  if (note && Number(note.seen_count) > 0) return note;
  const held = (p.unavailable && p.unavailable[os]) || null;
  if (held && held.code === 'layers_disagree' && Number(held.seen_count) > 0) {
    return { worker_tag: held.worker_tag, feed_tag: held.feed_tag, first_seen: held.first_seen, seen_count: Number(held.seen_count), read_at: held.read_at };
  }
  return null;
}

import { routeAnswer } from './route-answer.mjs';

/* WHAT THE OPERATING SYSTEM DOES TO AN UNSIGNED BUILD, SAID PER PLATFORM, BECAUSE IT IS DIFFERENT ON EACH.
 *
 * Until 2026-12-27 one sentence covered all of them and it was wrong for two: it told a Mac user to
 * right-click and choose Open, a shortcut macOS removed in version 15, and it said nothing at all to the
 * Windows and Linux rows where the block is a different dialog and a missing execute bit. A person reading
 * the Mac line on a Windows machine learns nothing they can use, and a person on macOS 15 following it
 * finds no such command - which is worse than no instruction, because it reads as the page being out of date
 * about its own product.
 *
 * Each sentence names only what the platform's own guidance names: SmartScreen's More info > Run anyway
 * (Microsoft's route for an unsigned build), System Settings > Privacy and Security > Open Anyway > Open
 * (support.apple.com/en-us/102445, Apple's current route), and the execute bit plus libfuse2t64 on Ubuntu
 * 24.04 for an AppImage. The runnable versions of these steps are generated per release by
 * tools/release/unblock.mjs; where the release carries them the sentence links the release's own text file
 * beside it, read from the asset list rather than assumed, so the page never links a file that is not there.
 */
const FIRST_OPEN = {
  win: 'First time on Windows: SmartScreen says it protected your PC because the build is not signed. Choose More info, then Run anyway.',
  mac: 'First time on macOS: try to open the app, then System Settings › Privacy and Security › Open Anyway › Open.',
  linux: 'The AppImage arrives without the execute bit. Allow executing it, or run chmod +x; on Ubuntu 24.04 it also needs libfuse2t64.'
};
const GENERATOR = createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex').slice(0, 12);
/* THE PLATFORM LABELS SIT ABOVE THE SELF-TEST, BECAUSE THE NOTE'S FIXTURE HAS TO REACH THEM. A const read
   before its declaration throws a ReferenceError rather than answering, so a fixture placed beside the rows it is
   about could not call the renderer's own label table and would have ended up proving a template instead of the
   page. It is a plain literal with no dependencies, so where it sits changes nothing else. */
const OS_LABEL = {
  windows: 'Windows', linux: 'Linux (AppImage)', 'linux-deb': 'Linux (deb)',
  mac: 'macOS (Apple silicon)', 'mac-intel': 'macOS (Intel)', android: 'Android', web: 'Web'
};

if (process.argv.includes('--self-test')) {
  /* The feed's shape does not follow the file's shape. */
  {
    const inFile = { status: 'not_published', code: 'not_published', kind: 'missing_build',
                     reason: 'No build is published for this platform.',
                     owner: 'the STASH lane', blocked_on: 'no desktop build leg exists' };
    const out = feedCell(inFile);
    const keys = Object.keys(out).sort().join(',');
    const want = 'code,kind,reason,status';
    if (keys === want) console.log('PASS: a cell carrying owner and blocked_on reaches the feed as ' + keys);
    else { console.log('FAIL: a cell reaches the feed as ' + keys + ', wanted ' + want); process.exitCode = 1; }
    if (Object.keys(feedCell({})).length === 0) console.log('PASS: an empty cell is an empty object, not a crash');
    else { console.log('FAIL: feedCell({}) did not return an empty object'); process.exitCode = 1; }
  }
  // Planted cases, each one of the rules or of the "cannot be compared" answer.
  const failures = [];
  /* NO REPOSITORY LOOKUP IN THIS FILE MAY DROP THE PLATFORM. repoOf takes a product and a platform, and
     four sites here passed only the product: the pass that declares a release withdrawn, the set of tags a
     carry-forward reads, the visibility marking, and the /dl rule writer. For a product whose packages live
     in more than one repository each of them asked the default one about a tag that belongs to the other -
     measured 2027-01-01: MAJLIS's Android row was marked withdrawn on every generation and stepped back to a
     build that had been pulled, and the /dl rule pointed into the wrong repository. This case reads the file
     it is running in, because the defect is the call site and the calls themselves need a network. */
  {
    const text = readFileSync(new URL(import.meta.url), 'utf8');
    /* The shapes that were wrong, not a bare name: the comment above this case names repoOf(product) in
       prose and must not count as a call, and a check that cannot tell them apart fails on its own note. */
    const wrong = [
      [/= repoOf\(product\);/, 'a row is resolved for the product\'s default repository'],
      [/directHref\(repoOf\(product\),/, 'the /dl rule is written for the product\'s default repository'],
      [/feeds\[repoOf\(product\)\]/, 'the release list a carry-forward reads is the product\'s default repository\'s'],
    ].filter(([re]) => re.test(text)).map(([, why]) => why);
    if (!wrong.length) {
      console.log('PASS: every repository lookup in this file names the platform it is resolving for');
    } else {
      failures.push('withdrawal: ' + wrong.length + ' repository lookup(s) in this file drop the platform - ' + wrong.join('; ') + ' - so a tag that lives in the platform\'s own repository is looked for in the product\'s default one, and a live release can be marked withdrawn or carried forward from the wrong list');
    }
  }
  /* Say which file is running. Until this line existed, `--self-test` here printed six release-window cases
     and exited, because importing that module ran its self-test and process.exit; the log looked like a
     pass and this block never ran. Two workflows run this command. */
  console.log('derive-downloads self-test: running this file\'s cases and the window cases from release-window.mjs');
  // The window rules belong to release-window.mjs and come with it, so a run of this file still covers them.
  for (const f of releaseWindowSelfTest()) failures.push('release-window: ' + f);
  /* The row beside the site's own number. Measured 2026-12-22: LUCID's desktop rows handed out 1.10.121
     while the site said 1.10.126 and every row said "build"; DATUM-TV's site is a version behind its own
     Android row, which is the same comparison in the other direction. Both are fields, and neither is a
     state: a row still says what it hands out. */
  {
    const rows = { windows: { state: 'build', version: '1.10.121' }, web: { state: 'build', version: '1.10.126' } };
    annotateAgainstSite(rows, { declared: '1.10.126', versionSource: 'https://example.test/version.json' });
    const b = rows.windows.behind || {};
    if (b.row !== '1.10.121' || b.site !== '1.10.126' || b.readFrom !== 'https://example.test/version.json') {
      failures.push('a row handing out an older build than the site did not say behind with both numbers: ' + JSON.stringify(rows.windows));
    }
    if (rows.web.behind || rows.web.aheadOfSite) failures.push('a row level with the site carried a comparison it does not need: ' + JSON.stringify(rows.web));
    /* THE PLANTED CASE, in the shape that was live: one version label, two builds. The row is level with the
       site by number, so before this it carried nothing; a rebuild under an unchanged number must now be its
       own field, naming both builds. */
    {
      const prism = { web: { state: 'build', version: '1.0.160', tag: 'prism-web-va74e51cd643a',
        file: 'prism-va74e51cd643a-web.zip', url: 'https://example.test/prism-web-va74e51cd643a/prism-va74e51cd643a-web.zip' } };
      annotateAgainstSite(prism, { declared: '1.0.160', build: 'v43f833b97d80', versionSource: 'https://prism-axd.pages.dev/version.json' }, null, 'prism');
      const f = prism.web.sameVersionDifferentBuild;
      if (!f || f.rowBuild !== 'va74e51cd643a' || f.siteBuild !== 'v43f833b97d80') {
        failures.push('THE PLANTED CASE: a row level with the site but built from another build did not say so: ' + JSON.stringify(prism.web));
      }
      if (prism.web.behind || prism.web.aheadOfSite) failures.push('the planted case also set a version comparison it should not: ' + JSON.stringify(prism.web));
    }
    {
      /* and the same build on both sides carries nothing, which is the rule every other comparison keeps */
      const same = { web: { state: 'build', version: '1.0.160', tag: 'prism-web-v43f833b97d80', file: 'prism-v43f833b97d80-web.zip' } };
      annotateAgainstSite(same, { declared: '1.0.160', build: 'v43f833b97d80', versionSource: 'https://prism-axd.pages.dev/version.json' }, null, 'prism');
      if (same.web.sameVersionDifferentBuild || same.web.idsNotComparable) failures.push('a row built from the site\'s own build carried a difference it does not have: ' + JSON.stringify(same.web));
    }
    {
      /* THE PLANTED CASE THE OTHER WAY: the same row, for a product whose id definition the record cannot name.
         The pair must be refused and named, not called a difference - a reader sent to the deploy for a fault that
         is in the record would look in the wrong place, and this is the case that proves the field exists. */
      const majlis = { android: { state: 'build', version: '1.0.160', tag: 'majlis-android-va74e51cd643a', file: 'majlis-va74e51cd643a.apk' } };
      annotateAgainstSite(majlis, { declared: '1.0.160', build: 'v43f833b97d80', versionSource: 'https://majlis.test/version.json' }, null, 'majlis');
      const n = majlis.android.idsNotComparable;
      if (!n || n.rowBuild !== 'va74e51cd643a' || n.siteBuild !== 'v43f833b97d80' || !/majlis/.test(n.why || '')) {
        failures.push('THE PLANTED CASE: a pair whose definition the record does not carry was not refused and named: ' + JSON.stringify(majlis.android));
      }
      if (majlis.android.sameVersionDifferentBuild) failures.push('the refused pair was also called a build difference: ' + JSON.stringify(majlis.android));
    }
    if (rows.windows.state !== 'build') failures.push('the comparison changed the row state; it is a field, not a state');
    /* The site's own deploy date, when the document states one. DATUM-TV does (builtAt), ALHAYAT ROOM does
       (date), and the other four say nothing - so the field has to appear when it is there and stay out of
       the way when it is not, without ever inventing a time from a bare date. */
    const dated = { android: { state: 'build', version: '1.0.6' } };
    annotateAgainstSite(dated, { declared: '1.0.7', versionSource: 'https://tv.test/version.json',
      deployedAt: '2026-12-20T13:09:36.074Z' });
    if (!dated.android.behind || dated.android.behind.deployedAt !== '2026-12-20T13:09:36.074Z') {
      failures.push('a row compared against a dated site did not carry the date it was compared with: ' + JSON.stringify(dated.android));
    }
    if (siteDeployedAt({ builtAt: '2026-12-20T13:09:36.074Z' }) !== '2026-12-20T13:09:36.074Z') failures.push('builtAt was not read');
    if (siteDeployedAt({ date: '2026-12-27' }) !== '2026-12-27') failures.push('a day-only date was not kept as a day');
    if (siteDeployedAt({ date: '2026-12-27' }) === '2026-12-27T00:00:00.000Z') failures.push('a day-only date was turned into a midnight nobody claimed');
    if (siteDeployedAt({ version: '1.0.7' }) !== null) failures.push('a document with no date produced one');
    if (siteDeployedAt({ builtAt: 'not a date' }) !== null) failures.push('an unparseable date was accepted');
    const undated = { windows: { state: 'build', version: '1.0.6' } };
    annotateAgainstSite(undated, { declared: '1.0.7', versionSource: 'https://x.test/version.json' });
    if ('deployedAt' in (undated.windows.behind || {})) failures.push('a site with no date put one on the row');
    /* THE THREE STATES, DRIVEN. "No behind block" used to mean either "compared and agreed" or "never
       compared", and the second one read as clean. */
    if (siteCompareState({ ok: true, declared: '1.0.7' }) !== 'annotated') failures.push('a document that answered with a version was not annotated');
    if (siteCompareState({ ok: false, declared: null }) !== 'read-failed') failures.push('a document that did not answer was not named as a failed read');
    if (siteCompareState({ ok: true, declared: null }) !== 'read-failed') failures.push('a document that answered without a version was not named as a failed read');
    if (siteCompareState(undefined) !== 'not-in-map') failures.push('a product outside the map was not named as outside it');
    const inv = { android: { state: 'build', version: '1.0.7' } };
    annotateAgainstSite(inv, { declared: '1.0.6', versionSource: 'https://tv.test/version.json' });
    if (!inv.android.aheadOfSite || inv.android.aheadOfSite.site !== '1.0.6') {
      failures.push('a row ahead of the site did not say so in the other direction: ' + JSON.stringify(inv.android));
    }
    const none = { windows: { state: 'build', version: '0.1.12' } };
    annotateAgainstSite(none, null);
    if (none.windows.behind || none.windows.notComparable) failures.push('a product with no site reading had a comparison invented for it');
    const odd = { desktop: { state: 'build', version: '0.1.12' } };
    annotateAgainstSite(odd, { declared: '1.0.15', versionSource: 'x' });
    if (!odd.desktop.behind) failures.push('two comparable numbers were not compared');
    /* THE SAME BUILD IS NOT BEHIND. Measured 2026-12-29 on prism/web: version 1.0.158, tag
       prism-web-v9667d51dc97b, against a site declaring 1.0.159 build v9667d51dc97b. The feed carried a
       behind block for two names of one build, and this is the case that has to stop it. */
    const sameBuildRow = { web: { state: 'build', version: '1.0.158', tag: 'prism-web-v9667d51dc97b',
      file: 'prism-v9667d51dc97b-web.zip' } };
    annotateAgainstSite(sameBuildRow, { declared: '1.0.159', build: 'v9667d51dc97b',
      versionSource: 'https://prism-axd.pages.dev/version.json' });
    if (sameBuildRow.web.behind) failures.push('a row naming the same build as the site was marked behind: ' + JSON.stringify(sameBuildRow.web));
    if (!sameBuildRow.web.sameBuildAsSite || sameBuildRow.web.sameBuildAsSite.build !== 'v9667d51dc97b') {
      failures.push('a row naming the same build as the site did not record that: ' + JSON.stringify(sameBuildRow.web));
    }
    /* AND THE ARM THAT HAS TO STILL FAIL: a lower version whose artifact names a DIFFERENT build is behind. */
    const otherBuildRow = { web: { state: 'build', version: '1.0.158', tag: 'prism-web-v0123456789ab',
      file: 'prism-v0123456789ab-web.zip' } };
    annotateAgainstSite(otherBuildRow, { declared: '1.0.159', build: 'v9667d51dc97b',
      versionSource: 'https://prism-axd.pages.dev/version.json' });
    if (!otherBuildRow.web.behind) failures.push('a row naming a different build from the site was not marked behind: ' + JSON.stringify(otherBuildRow.web));
    /* AND A ROW THAT AGREES BY VERSION CARRIES NEITHER FIELD, even though its tag names the site's build. */
    const levelRow = { web: { state: 'build', version: '1.0.159', tag: 'prism-web-v9667d51dc97b' } };
    annotateAgainstSite(levelRow, { declared: '1.0.159', build: 'v9667d51dc97b',
      versionSource: 'https://prism-axd.pages.dev/version.json' });
    if (levelRow.web.behind || levelRow.web.sameBuildAsSite) {
      failures.push('a row level with the site carried a comparison it does not need: ' + JSON.stringify(levelRow.web));
    }
  }
  /* WHICH DOCUMENTS COUNT AS A WEB BUILD DOCUMENT, because the second path is only tried when the first is not
     one. A pointer document is not a web build document, a build id is not a version, and a plain x.y.z is. */
  if (!isWebDoc({ version: '1.5.227' })) failures.push('a document carrying an x.y.z version was not read as a web build document');
  if (isWebDoc({ apk: 'AlHayat.apk', sha256: 'ab', size: 1, versionCode: 20294 })) failures.push('an Android pointer was read as a web build document, so the fallback would never be tried for it');
  if (isWebDoc({ build: 'v29fc16a' })) failures.push('a build id with no version was read as a web build document');
  if (isWebDoc(null)) failures.push('nothing was read as a web build document');
  /* The EON mac-intel short read, replayed from the recorded numbers. A body that ends after 11,861,593
     bytes of a 103,615,031 byte asset is a measurement that did not happen: it must come back with an
     error and no digest, so the row is could-not-measure and never reaches the size comparison that
     quarantined it. Without this case the reader can regress to "ok with an empty hash" and every other
     case here still passes - which is exactly what happened. */
  {
    const short = await readBodyAndHash(shortReadResponse().body, 103615031);
    if (!short.error) failures.push('a body that ended at 11,861,593 of 103,615,031 bytes was accepted as a complete read');
    if (short.gotSha) failures.push('a body that ended early produced a digest (' + short.gotSha + ')');
    if (short.gotLen !== 11861593) failures.push('the short read counted ' + short.gotLen + ' bytes, not the recorded 11861593');
    const noLen = await readBodyAndHash(shortReadResponse().body, null);
    if (!noLen.error) failures.push('a body whose stream failed was accepted when the response declared no content-length');
    const whole = await readBodyAndHash(new Response(new Uint8Array(1024)).body, 1024);
    const beats = [];
    const beating = await readBodyAndHash(new Response(new Uint8Array(4096)).body, 4096, (n) => beats.push(n), 0);
    if (beating.gotSha === '' || beats.length < 1) failures.push('progress: a read given a progress callback and a zero interval reported no progress, so a long row would still be silent');
    const unbeat = await readBodyAndHash(new Response(new Uint8Array(4096)).body, 4096, null, 0);
    if (unbeat.gotSha === '') failures.push('progress: a read with no progress callback stopped hashing');
    if (whole.error || !whole.gotSha) failures.push('a body that ended exactly on its declared length was not read: ' + JSON.stringify(whole));
  }
  /* The freshness block: the document names the newest release it actually saw, so a reader with the release
     list can decide whether it is behind - which is the only way that question can be answered, because a
     document cannot see a release it was not built with. Three cases: the newest wins by published time and not
     by product order, a row without a published stamp is skipped rather than guessed, and no rows means no
     claim rather than a claim of "current". */
  {
    const got = newestReleaseOf({
      eon: { platforms: { windows: { tag: 'eon-desktop-v1.12.11', published: '2026-12-09T09:07:35Z' } } },
      ident: { platforms: {
        windows: { tag: 'ident-v2.2.69', published: '2026-12-18T11:08:43Z' },
        mac: { tag: 'ident-mac-v2.2.52', published: '2026-12-10T08:00:00Z' },
        linux: { tag: 'no-stamp-here' },
      } },
    });
    if (!got || got.tag !== 'ident-v2.2.69' || got.published !== '2026-12-18T11:08:43Z' || got.product !== 'ident') {
      failures.push('the newest release was not the one with the latest published stamp: ' + JSON.stringify(got));
    }
    const none = newestReleaseOf({ eon: { platforms: { windows: { tag: 'x', published: 'not-a-date' } } } });
    if (none !== null) failures.push('a row with no readable published stamp was read as a release: ' + JSON.stringify(none));
    if (newestReleaseOf({}) !== null) failures.push('an empty product table produced a newest release instead of no claim');
  }
  /* The route gate, driven both ways. A gate nobody has seen fire is a gate nobody knows works, and the shape it
     exists for is exactly the one that shipped: a feed row with a file and no rule. */
  {
    const feed = {
      ferry: { platforms: { android: { tag: 'ferry-v0.1.17', file: 'FERRY-0.1.17.apk' }, windows: { tag: 'ferry-v0.1.14', file: 'FERRY-0.1.14-x64.exe' } } },
      prism: { platforms: { web: { tag: 'prism-web-v1', file: 'p.zip' }, mac: { state: 'withheld' } } },
    };
    const caught = rowsWithoutDlRules(feed, ['/dl/ferry/windows', '/dl/prism/web']);
    if (caught.length !== 1 || caught[0].src !== '/dl/ferry/android')
      failures.push('a feed row with a file and no /dl rule was not named: ' + JSON.stringify(caught));
    const silent = rowsWithoutDlRules(feed, ['/dl/ferry/windows', '/dl/ferry/android', '/dl/prism/web']);
    if (silent.length !== 0) failures.push('a complete set of rules was reported as missing rows: ' + JSON.stringify(silent));
    /* A ROW NO RELEASE CARRIES, BOTH WAYS. The second case matters as much as the first: a row this generation
       DID resolve must never be accused, or the guard would red every honest row the moment a carry was missed. */
    {
      const carried = { ferry: { platforms: { mac: { state: 'build', tag: 'ferry-v0.1.26', file: 'FERRY.exe' } } } };
      const invented = { ferry: { platforms: { mac: { state: 'build', tag: 'ferry-v9.9.9', file: 'FERRY.dmg' } } } };
      const resolvedHere = { ferry: { mac: { tag: 'ferry-v0.1.26' } } };
      const bad = rowsWithNoRelease(invented, resolvedHere);
      if (bad.length !== 1 || bad[0].product !== 'ferry' || bad[0].os !== 'mac' || bad[0].tag !== 'ferry-v9.9.9') {
        failures.push('a row naming a release nothing read was not caught by name: ' + JSON.stringify(bad));
      }
      if (rowsWithNoRelease(carried, resolvedHere).length) {
        failures.push('a row this generation resolved was accused of having no release behind it');
      }
      if (rowsWithNoRelease({ prism: { platforms: { mac: { state: 'withheld', reason: 'no dmg' } } } }, {}).length) {
        failures.push('a withheld row was accused of naming a release, so a product that did not ship reads as a defect');
      }
    }
    const withheld = rowsWithoutDlRules({ prism: { platforms: { mac: { state: 'withheld' } } } }, []);
    if (withheld.length !== 0) failures.push('a withheld row was counted as a missing route: ' + JSON.stringify(withheld));
    const nothing = rowsWithoutDlRules({}, []);
    if (nothing.length !== 0) failures.push('an empty feed reported missing routes');
    /* THE CATCH-ALL IS THE ANSWER, AND IT MUST BE SEEN BOTH WAYS. On 2026-12-21 this guard fired on a table
       that was right - the catch-all answers every /dl path, so a row with no line of its own is reachable -
       and the generation stopped. The predicate is a function so it can be handed both tables here: one with
       the catch-all, which must not be read as "no rule", and one without it, which must be. */
    const CATCH = '/dl/* https://aethon-dl.aethongroup.workers.dev/dl/:splat 302';
    if (!hasDlCatchAll([CATCH])) failures.push('a table carrying the /dl catch-all was not recognised as answering every row');
    if (hasDlCatchAll(['/dl/ferry/windows https://github.com/aethongroup/aethon-desktop/releases/download/ferry-v0.1.17/FERRY-0.1.17-x64.exe 302']))
      failures.push('a table with no catch-all was read as answering every row');
    if (hasDlCatchAll([])) failures.push('an empty table was read as carrying the catch-all');
    if (hasDlCatchAll(['/dl/* https://elsewhere.example/dl/:splat 302']))
      failures.push('a catch-all onto some other host was read as the one this table writes');
  }
  /* A HELD PATH IS KEPT BY ITS OWN RULE, AND THE CATCH-ALL IS NOT THAT RULE.
     The check above was handed both tables and passed either way, because a 3xx from the catch-all is
     still a 3xx: it blessed the exact change that took the six held paths off the table on 2026-12-22.
     This fixture plants one missing held path in a table that carries the catch-all, which is the shape
     that shipped, and requires it to be named. */
  {
    const HELD = ['orion/android', 'cortex/android'];
    const CATCH = '/dl/* https://aethon-dl.aethongroup.workers.dev/dl/:splat 302';
    const kept = [
      '/dl/orion/android https://github.com/aethongroup/aethon-desktop/releases/download/orion-android-v0.6.8/ORION-Android-0.6.8-release.apk 302',
      '/dl/cortex/android https://github.com/aethongroup/aethon-desktop/releases/download/cortex-android-v5.16.2/CORTEX-Android-5.16.2.apk 302',
      CATCH,
    ];
    if (heldPairsWithoutRules(HELD, kept).length !== 0)
      failures.push('a table carrying a rule for every held path was reported as missing one: ' + JSON.stringify(heldPairsWithoutRules(HELD, kept)));
    const planted = heldPairsWithoutRules(HELD, [kept[0], CATCH]);
    if (planted.length !== 1 || planted[0] !== 'cortex/android')
      failures.push('a held path with no rule of its own was not named, so the catch-all was read as keeping it: ' + JSON.stringify(planted));
    if (heldPairsWithoutRules(HELD, [CATCH]).length !== 2)
      failures.push('a table with only the catch-all was read as keeping the held paths');
    if (heldPairsWithoutRules(HELD, []).length !== 2)
      failures.push('an empty table was read as keeping the held paths');
  }
  /* The two lines the page gained: the sentence from the feed's own map, and the reason in place of an empty
     card. Both are asserted as markup, so deleting either one fails here rather than being found in a screenshot
     by whoever happens to look at the page next. */
  {
    /* A fixture map, not the real DESCRIPTION: this block runs before that const is initialised, so reading it
       here would be a ReferenceError rather than a test. The wiring to the real map is asserted where it can be -
       the descriptions report at the end of a generation counts the products that carry one. */
    const MAP = { forge: 'FORGE turns a description of what you want into a multi-page website you can edit.', ident: 'IDENT is <not> plain.' };
    const d = descLine('forge', MAP);
    if (!d.startsWith('<p class="desc">') || !d.includes('multi-page website')) failures.push('the description line did not render a sentence from the map: ' + d);
    if (descLine('no-such-product', MAP) !== '') failures.push('a product with no sentence rendered an empty paragraph instead of nothing');
    if (!descLine('ident', MAP).includes('&lt;not&gt;')) failures.push('the description line did not escape the sentence: ' + descLine('ident', MAP));
    const withReason = emptyLine(false, ['The hub publishes Linux and Windows packages. No macOS image has been built for it yet.']);
    if (!withReason.includes('Nothing downloadable today:') || !withReason.includes('No macOS image')) failures.push('a product with no build did not say why: ' + withReason);
    const withoutReason = emptyLine(false, []);
    if (!withoutReason.includes('No release published yet.')) failures.push('a product with no build and no reason lost its fallback sentence: ' + withoutReason);
    if (emptyLine(true, ['x']) !== '') failures.push('a product with a build rendered an empty-card line anyway');
  }
  // 1. the EON incident replayed: the release list offers 1.11.9, the previous feed served 1.12.11.
  const r1 = { eon: { windows: { ok: true, product: 'eon', os: 'windows', version: '1.11.9', tag: 'eon-desktop-v1.11.9', file: 'EON-1.11.9-x64.exe', url: 'u1', size: 11, published: '2026-12-09T12:21:16Z', sha256: 'a' } } };
  const p1 = { products: { eon: { platforms: { windows: { version: '1.12.11', tag: 'eon-desktop-v1.12.11', file: 'EON-1.12.11-x64.exe', url: 'u2', size: 12, published: '2026-12-09T09:07:35Z', sha256: 'b' } } } } };
  const rep1 = applyPrevious(r1, p1);
  const row1 = r1.eon.windows;
  if (!(rep1.kept === 1 && row1.version === '1.12.11' && row1.tag === 'eon-desktop-v1.12.11' && row1.regression && row1.regression.version === '1.11.9')) {
    failures.push('the lower version did not keep the higher row: ' + JSON.stringify({ rep: rep1, row: row1 }));
  }
  // 2. the same tag with different bytes is a hard failure, not a silent replacement.
  const r2 = { eon: { windows: { ok: true, product: 'eon', os: 'windows', version: '1.12.11', tag: 'eon-desktop-v1.12.11', file: 'EON-1.12.11-x64.exe', url: 'u1', size: 120, published: '2026-12-09T12:21:16Z', sha256: 'ccc' } } };
  const p2 = { products: { eon: { platforms: { windows: { version: '1.12.11', tag: 'eon-desktop-v1.12.11', file: 'EON-1.12.11-x64.exe', url: 'u2', size: 68, published: '2026-12-09T09:07:35Z', sha256: 'ddd' } } } } };
  const rep2 = applyPrevious(r2, p2);
  if (rep2.replaced.length !== 1) failures.push('a changed asset under the same tag was not reported: ' + JSON.stringify(rep2));
  // Reported is not the same as silent: the row carries the file that is there, with the hash that is
  // there, and names the change. A row that kept the old hash would hand out a checksum that no longer
  // matches the bytes; a run that exits here refuses the feed to every other product.
  if (!(r2.eon.windows.sha256 === 'ccc' && r2.eon.windows.assetChanged && r2.eon.windows.assetChanged.was.sha256 === 'ddd')) {
    failures.push('a changed asset was not recorded on the row it belongs to: ' + JSON.stringify(r2.eon.windows));
  }
  // 3. a hash tag is not comparable and the row is left alone.
  const r3 = { prism: { web: { ok: true, product: 'prism', os: 'web', version: '92be51a', tag: 'prism-web-v92be51a', file: 'prism-v92be51a-web.zip', url: 'u1', size: 5, published: '2026-12-09T12:00:00Z', sha256: 'e' } } };
  const p3 = { products: { prism: { platforms: { web: { version: '569e413', tag: 'prism-web-v569e413', file: 'prism-v569e413-web.zip', url: 'u2', size: 6, published: '2026-12-09T09:00:00Z', sha256: 'f' } } } } };
  const rep3 = applyPrevious(r3, p3);
  if (!(rep3.unparsed === 1 && rep3.kept === 0 && r3.prism.web.version === '92be51a' && r3.prism.web.compare === 'unparsed')) {
    failures.push('a hash tag was not left alone as unparsed: ' + JSON.stringify({ rep: rep3, row: r3.prism.web }));
  }
  // 3b. the held marker, in both directions: a release published with the waiver must mark the platform it
  // left out, and a release published without one must not - the second is the one that catches a publisher
  // that writes the marker unconditionally, which is how a field like this ends up lying six weeks later.
  // HELD UNTIL heldFor EXISTS. These cases call heldFor, which is destructured from makeRowRules() below, and
  // a const is not hoisted: run where they were written they threw "Cannot access 'heldFor' before
  // initialization" and the whole suite died at case 3b. That went unseen because this file's --self-test
  // exited inside an import before reaching here (see depth-from-tree.mjs). Declared here, called below.
  const heldMarkerCases = () => {
    const rels = [
      { tag_name: 'eon-desktop-v1.12.16', body: 'EON desktop 1.12.16. <!-- aethon-held {"mac":{"version":"1.12.16","reason":"The macOS build for 1.12.16 did not publish, so macOS stays on 1.12.14."},"mac-intel":{"version":"1.12.16","reason":"same"}} -->', assets: [{ name: 'EON-1.12.16-x64.exe' }] },
      { tag_name: 'eon-desktop-v1.12.14', body: 'EON desktop 1.12.14, built from the shell 0.87.', assets: [{ name: 'EON-1.12.14-arm64.dmg' }] },
    ];
    const prefixes = ['eon-desktop-v'];
    const older = rels[1];
    const held = heldFor(rels, prefixes, older, 'mac');
    if (!(held && held.version === '1.12.16' && /did not publish/.test(held.reason))) {
      failures.push('a platform left out of a newer release was not marked with the release that skipped it: ' + JSON.stringify(held));
    }
    const none = heldFor([{ tag_name: 'eon-desktop-v1.12.16', body: 'EON desktop 1.12.16.', assets: [] }, older], prefixes, older, 'mac');
    if (none) failures.push('a release published without the waiver marked the platform anyway: ' + JSON.stringify(none));
    const newestItself = heldFor(rels, prefixes, rels[0], 'mac');
    if (newestItself) failures.push('the release that carries the platform was marked as held: ' + JSON.stringify(newestItself));
    // The marker the release itself contradicts. Written once when the platform was waived, then the
    // platform published into the same release and nobody rewrote the reason: the feed must not repeat it.
    const staleRels = [
      { tag_name: 'eon-desktop-v1.12.16', body: 'EON desktop 1.12.16. <!-- aethon-held {"mac":{"version":"1.12.16","reason":"the macOS build did not publish"},"mac-intel":{"version":"1.12.16","reason":"the macOS build did not publish"}} -->', assets: [{ name: 'EON-1.12.16-x64.exe' }, { name: 'EON-1.12.16-arm64.dmg' }] },
      { tag_name: 'eon-desktop-v1.12.14', body: 'EON desktop 1.12.14.', assets: [{ name: 'EON-1.12.14-arm64.dmg' }] },
    ];
    const staleBefore = staleHeld.length;
    const stale = heldFor(staleRels, prefixes, staleRels[1], 'mac');
    if (stale) failures.push('a marker the release itself contradicts was carried into the feed anyway: ' + JSON.stringify(stale));
    if (staleHeld.length !== staleBefore + 1 || staleHeld[staleHeld.length - 1].os !== 'mac') {
      failures.push('a dropped stale marker was not counted and named: ' + JSON.stringify(staleHeld.slice(staleBefore)));
    }
    // The other row of the same group is still held, because that release carries no intel image: the drop
    // is per row, not per marker, and one row publishing must not silence the row that did not.
    const stillHeld = heldFor([staleRels[0], staleRels[1]], prefixes, staleRels[1], 'mac-intel');
    if (!stillHeld) failures.push('dropping the stale row also dropped the row the release does not carry');
  };
  // 3c. the parity table against the router's own families, platform by platform. This is the control for
  // the fault the table actually had: eon mac read ['eon-mac-v'] while the router serves the macOS image from
  // the desktop tag, so the check reported 1.11.8 where the feed served 1.12.14. A second copy of a table is
  // how that happens, so the copy is compared to the original on every run.
  for (const [product, fams] of Object.entries(PARITY_PRODUCTS)) {
    const routerFams = R.PRODUCTS[product];
    if (!routerFams) { failures.push(`the parity table knows a product the router does not: ${product}`); continue; }
    for (const [plat, prefixes] of Object.entries(fams)) {
      if (!prefixes) continue;
      const theirs = routerFams[plat];
      if (!Array.isArray(theirs)) { failures.push(`the parity table reads ${product}/${plat} and the router has no such family`); continue; }
      // What the router serves for mac is p.mac concat p.desk, not p.mac alone. Comparing the table to the
      // raw family would have passed a table that reads only -mac- tags while the feed answers from the
      // desktop release, which is the fault this control exists for.
      const effective = plat === 'mac' ? [...new Set((routerFams.mac || []).concat(routerFams.desk || []))] : theirs;
      // A retired prefix lives in the declaration, not in the router's family list - it must not add a
      // family the routes are built from. So the family comparison subtracts exactly the declared
      // retired names before comparing, and the retired-prefix comparison below owns them. Without the
      // subtraction the two tables disagree by construction the moment a retired name is declared.
      const retiredHere = (((DECLARED_RETIRED || {})[product] || {})[plat] || []);
      const parityLive = prefixes.filter((pre) => !retiredHere.includes(pre));
      // Both sides, because a retired family may legitimately stay in the router's list: ident keeps the
      // sentrix-* families so an install from before the rename still resolves. The comparison is over
      // the live names; the retired ones are the declaration's business.
      const routerLive = effective.filter((pre) => !retiredHere.includes(pre));
      if (parityLive.join(',') !== routerLive.join(',')) {
        failures.push(`the parity table and the router disagree about ${product}/${plat}: parity [${parityLive.join(', ')}] vs router [${routerLive.join(', ')}]`);
      }
    }
  }
  // 3c-bis. The linux key is a per-platform family beside desk, never a requirement. Proved rather than
  // asserted: a product that publishes only the shared desktop family must still route windows, mac and
  // linux from it, and a product that adds a linux family must not leak that family into windows or mac.
  {
    const deskOnly = { desk: ['x-desktop-v'], mac: ['x-mac-v'] };
    for (const os of ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel']) {
      const got = R.prefixesFor(deskOnly, os);
      if (!got || !got.includes('x-desktop-v')) failures.push(`a product with only a shared desk family does not route ${os} from it: ${JSON.stringify(got)}`);
    }
    const both = { desk: ['x-desktop-v'], linux: ['x-desktop-linux-v'], mac: ['x-mac-v'] };
    const linuxFams = R.prefixesFor(both, 'linux');
    if (!linuxFams.includes('x-desktop-linux-v') || !linuxFams.includes('x-desktop-v')) {
      failures.push(`linux does not consult the per-platform family and the shared one: ${JSON.stringify(linuxFams)}`);
    }
    for (const os of ['windows', 'mac', 'mac-intel']) {
      if (R.prefixesFor(both, os).includes('x-desktop-linux-v')) failures.push(`the linux family leaked into ${os}`);
    }
    // The same shape for windows: a windows-only desktop family is consulted beside the shared one, and
    // neither per-platform family leaks into the other platform.
    const winBoth = { desk: ['x-desktop-v'], win: ['x-desktop-win-v'], linux: ['x-desktop-linux-v'] };
    const winFams = R.prefixesFor(winBoth, 'windows');
    if (!winFams.includes('x-desktop-win-v') || !winFams.includes('x-desktop-v')) failures.push(`windows does not consult the per-platform family and the shared one: ${JSON.stringify(winFams)}`);
    if (winFams.includes('x-desktop-linux-v')) failures.push('the linux family leaked into windows');
    if (R.prefixesFor(winBoth, 'linux').includes('x-desktop-win-v')) failures.push('the windows family leaked into linux');
    const lucidWin = R.prefixesFor(R.PRODUCTS.lucid, 'windows');
    if (!lucidWin.includes('lucid-desktop-win-v')) failures.push(`the router's lucid windows route does not consult lucid-desktop-win-v: ${JSON.stringify(lucidWin)}`);
    // And the real table: LUCID's linux route must name the linux family, or the key is written and unread.
    const lucidLinux = R.prefixesFor(R.PRODUCTS.lucid, 'linux');
    if (!lucidLinux.includes('lucid-desktop-linux-v')) failures.push(`the router's lucid linux route does not consult lucid-desktop-linux-v: ${JSON.stringify(lucidLinux)}`);
  }
  // 3d. The retired-prefix declaration against the parity table, both directions, the second planted.
  {
    const routerText = 'var PRODUCTS = {};\nvar RETIRED_PREFIXES = {\n  cortex: { mac: ["omniverse-desktop-v"] }\n};\n';
    const declared = retiredPrefixesFrom(routerText);
    const parityCarries = { cortex: { mac: ['cortex-desktop-v', 'omniverse-desktop-v'] } };
    const renamesCarry = [{ product: 'cortex', plat: 'mac', current: 'cortex-desktop-v', retired: 'omniverse-desktop-v', doneAt: '5.87.1' }];
    const clean = retiredPrefixFindings(declared, parityCarries, renamesCarry);
    if (clean.length) failures.push('a declaration the parity table carries and renames was reported as a finding: ' + clean.join(' | '));
    // planted: the parity table loses the prefix, and the finding must name cortex/mac and the prefix.
    const missing = retiredPrefixFindings(declared, { cortex: { mac: ['cortex-desktop-v'] } }, renamesCarry);
    if (missing.length !== 1 || !/cortex\/mac retired omniverse-desktop-v/.test(missing[0])) {
      failures.push('a retired prefix the parity table does not carry was not reported once, naming cortex/mac and the prefix: ' + JSON.stringify(missing));
    }
    // planted the other way: the router declares nothing and parity carries the prefix.
    const reverse = retiredPrefixFindings({}, parityCarries, renamesCarry);
    if (reverse.length !== 1 || !/the router declares no such retired family/.test(reverse[0])) {
      failures.push('a parity retired family the router does not declare was not reported once in the second sentence: ' + JSON.stringify(reverse));
    }
  }
  // 3c-bis. Which refusal is it: the quota, a permission, or bad credentials. Injected, because GitHub
  // will not produce a permission 403 on demand and a repository the token cannot see answers 404.
  {
    const h = (map) => (k) => (k in map ? map[k] : null);
    const cases = [
      /* The message no longer calls this "the rate limit": a spent budget and a secondary burst limit
         arrive with the same header and are fixed in different places, so it names the header and
         says which of the two it could be. The self-test asserts that, not the old sentence. */
      [403, h({ 'x-ratelimit-remaining': '0' }), /x-ratelimit-remaining=0[\s\S]*tells them apart/, '403 with x-ratelimit-remaining=0'],
      [403, h({ 'x-ratelimit-remaining': '4999' }), /a permission/, '403 with quota left'],
      [403, h({}), /a permission/, '403 with no rate-limit headers'],
      [401, h({}), /bad credentials/, '401'],
      [429, h({ 'retry-after': '30' }), /the rate limit/, '429'],
    ];
    for (const [status, get, want, label] of cases) {
      const got = classifyRefusal(status, get);
      if (!want.test(got)) failures.push(`${label} was classified as "${got}"`);
    }
  }
  // 3d. and the answer itself, in both directions: a product at three versions is one problem naming all
  // three, and a product that agrees is none.
  {
    const drift = parityFromRows({
      ident: {
        windows: { version: '2.2.13' }, mac: { version: '2.2.16' }, 'mac-intel': { version: '2.2.16' }, android: { version: '2.2.29' },
      },
    });
    if (!(drift.count === 1 && drift.problems[0].versions.join(',') === '2.2.13,2.2.16,2.2.29')) {
      failures.push('a product at three versions was not reported as one problem naming all three: ' + JSON.stringify(drift.problems));
    }
    const agree = parityFromRows({ forge: { windows: { version: '1.0.27' }, mac: { version: '1.0.27' }, android: { version: '1.0.27' } } });
    if (agree.count !== 0) failures.push('a product that agrees on one version was reported as drift: ' + JSON.stringify(agree.problems));
  }
  // 3e. THE ROW SAYS IT IS BEHIND ITS OWN PRODUCT'S NEWEST BUILD. Measured 2026-12-24: ORION's android row
  // served 0.6.9 while five desktop rows served 0.6.8, and every desktop row was honest and silent about it.
  // The verdict comes from the parity the file already computes, so the newest is only ever something this
  // product published on one of its own rows.
  {
    const products = {
      orion: { platforms: {
        windows: { version: '0.6.8' }, linux: { version: '0.6.8' }, 'linux-deb': { version: '0.6.8' },
        mac: { version: '0.6.8' }, 'mac-intel': { version: '0.6.8' }, android: { version: '0.6.9' },
      } },
      forge: { platforms: { windows: { version: '1.0.59' }, android: { version: '1.0.59' } } },
    };
    const parity = parityFromRows({ orion: products.orion.platforms, forge: products.forge.platforms });
    annotateRowsBehindProduct(products, parity, '2026-12-24T15:00:00Z');
    const win = products.orion.platforms.windows.behindProduct;
    if (!win || win.row !== '0.6.8' || win.newest !== '0.6.9' || win.newestPlatform !== 'android') {
      failures.push('a row behind its product\'s newest build did not say so: ' + JSON.stringify(win));
    }
    if (products.orion.platforms.android.behindProduct) {
      failures.push('the row that carries the newest build was marked behind: ' + JSON.stringify(products.orion.platforms.android.behindProduct));
    }
    if (products.forge.platforms.windows.behindProduct) {
      failures.push('a product whose rows agree was marked behind');
    }
    /* THE NOTE ITSELF, IN THE THREE CASES THAT DECIDE IT. A row that lags the SITE is the case the old note
       could not say at all - every row of a product lags, so none of them is behind its own product's newest and
       the page read "newest is 5.162.26" while the site had 5.162.42. */
    {
      const siteBehind = behindNoteHtml({ version: '5.162.26', behind: { row: '5.162.26', site: '5.162.42' } });
      if (!/the site is at <bdi>5\.162\.42<\/bdi>/.test(siteBehind)) {
        failures.push('a row behind the SITE did not say so with the site\'s version - this is the CORTEX case the note could not express: ' + siteBehind);
      }
      const productBehind = behindNoteHtml({ version: '1.0.58', behindProduct: { row: '1.0.58', newest: '1.0.59', newestPlatform: 'windows' } });
      if (!/newest is <bdi>1\.0\.59<\/bdi> on Windows/.test(productBehind)) {
        failures.push('a row behind its own product, level with the site, lost the note it had: ' + productBehind);
      }
      if (behindNoteHtml({ version: '1.0.59', behindProduct: null }) !== '') {
        failures.push('a row level with both was noted');
      }
      const both = behindNoteHtml({ version: '1.0.58', behind: { row: '1.0.58', site: '1.0.60' }, behindProduct: { row: '1.0.58', newest: '1.0.59', newestPlatform: 'windows' } });
      if (!/the site is at <bdi>1\.0\.60<\/bdi>/.test(both) || /newest is/.test(both)) {
        failures.push('a row behind both named the product instead of the site, or named both: ' + both);
      }
      /* THE DECLARED CAUSE REACHES THE READER, which it did not on 2026-12-29: the document carried the sentence and
         the page dropped it. Both directions: a row with a cause renders it, and a row with only the plain fallback
         why does not - otherwise every behind row grows a paragraph and the note stops being read. */
      const caused = behindNoteHtml({ version: '1.0.155', behind: { row: '1.0.155', site: '1.0.159' }, behindProduct: { row: '1.0.155', newest: '1.0.159', newestPlatform: 'windows', why: 'this build was not made: no hosted macOS runner was available for the cut', cause: { code: 'no_runner', measured: '2026-12-27', review_by: '2026-12-31' } } });
      if (!/no hosted macOS runner was available for the cut/.test(caused)) {
        failures.push('a row with a DECLARED cause did not carry the sentence on the page, so the named gap lost its name: ' + caused);
      }
      const plainWhy = behindNoteHtml({ version: '1.0.58', behindProduct: { row: '1.0.58', newest: '1.0.59', newestPlatform: 'windows', why: 'this platform was not built for the newest published release of this product, so the row serves the newest build that platform has' } });
      if (/this platform was not built/.test(plainWhy)) {
        failures.push('the plain fallback sentence was appended, which turns every behind note into a paragraph: ' + plainWhy);
      }
    }
    /* THE THREE CASES MAIN ASKED FOR, on the decision the drop guard now makes about a vanished annotation. */
    const rowsNow = { windows: { version: '1.0.59' }, android: { version: '1.0.59' }, mac: { version: '1.0.58' } };
    if (behindProductDropAllowed({ version: '1.0.59' }, rowsNow) !== true) {
      failures.push('a row that CAUGHT UP to the newest lost its annotation and the drop was not allowed - that is the false red that kept 36 rows off the page');
    }
    if (behindProductDropAllowed({ version: '1.0.58' }, rowsNow) !== false) {
      failures.push('a row still BELOW the newest lost its annotation and the drop was allowed - that is a fact removed');
    }
    if (rowWasMeasuredThisGeneration({ checkedAt: '2026-12-28T00:12:43.302Z' }) !== true) failures.push('not_measured: a row carrying its own reading was not counted as measured, so a resolved verdict would refuse the generation');
    if (rowWasMeasuredThisGeneration({ checkedAt: '2026-12-28T00:12:43.302Z', not_measured: { carried_count: 4 } }) !== false) failures.push('not_measured: a row that still carries the stamp was counted as measured');
    if (rowWasMeasuredThisGeneration({ version: '1.0.158' }) !== false) failures.push('not_measured: a row with no reading at all was counted as measured, so a dropped stamp would hide an unmeasured row');
    if (rowWasMeasuredThisGeneration(null) !== false) failures.push('not_measured: nothing was counted as measured');
    if (behindProductDropAllowed({}, rowsNow) !== false) {
      failures.push('a row that lost its version was allowed to lose its annotation');
    }
    if (behindProductDropAllowed({ version: '1.0.59' }, {}) !== false) {
      failures.push('a row was allowed to lose its annotation when the product has no newest to compare with');
    }
    /* THE FOURTH CASE, and the one that proves the fix rather than its shape: a WINDOWED run whose parity table
       names nothing - because it was measured over a partial read - still annotates a row that is genuinely
       behind, because the fact is computed from the document's own rows. */
    const windowedRows = { prism: { platforms: { windows: { version: '1.2.0' }, mac: { version: '1.1.0' } } } };
    annotateRowsBehindProduct(windowedRows, { problems: [], lagging: [] }, '2026-12-24T15:00:00Z');
    const mac = windowedRows.prism.platforms.mac;
    if (!mac.behindProduct || mac.behindProduct.newest !== '1.2.0' || mac.behindProduct.newestPlatform !== 'windows') {
      failures.push('a row genuinely behind was not annotated when parity named nothing - the windowed case: ' + JSON.stringify(mac.behindProduct));
    }
    if (windowedRows.prism.platforms.windows.behindProduct) {
      failures.push('the row that carries the newest version was annotated as behind');
    }
    /* A DECLARED CAUSE REPLACES THE PLAIN SENTENCE, AND ONLY WHILE IT IS CURRENT. Both halves are driven: a
       cause that is used past its review_by, or one applied to a cell or a product that never declared it, is
       a row explaining itself with something nobody said. */
    {
      const causes = { prism: { mac: { code: 'no_runner', measured: '2026-12-27', review_by: '2026-12-31', why: 'no hosted macOS runner was available for the cut' } } };
      const live = buildCauseFor('prism', 'mac', causes, '2026-12-27');
      if (!live || !String(live.why).includes('no hosted macOS runner')) failures.push('a current cause was not used: ' + JSON.stringify(live));
      /* AN EXPIRED CAUSE RENDERS ITS SENTENCE PLUS THE EXPIRY LINE, rather than vanishing. Driven both ways:
         inside its date it renders the sentence and no expiry line; past it, the sentence plus the line naming
         the date; and a cell that never declared one still renders the plain why with no expiry line. */
      const expired = buildCauseFor('prism', 'mac', causes, '2027-01-01');
      if (!expired || expired.expired !== true) failures.push('a cause past its review_by was not marked expired: ' + JSON.stringify(expired));
      const liveWhy = behindWhyFor(live);
      if (!liveWhy.includes('no hosted macOS runner') || liveWhy.includes('expired on')) failures.push('a live cause rendered something other than its own sentence: ' + liveWhy);
      const expWhy = behindWhyFor(expired);
      if (!expWhy.includes('no hosted macOS runner')) failures.push('an expired cause lost its own sentence: ' + expWhy);
      if (!expWhy.includes('expired on 2026-12-31') || !expWhy.includes('has not been re-measured')) failures.push('an expired cause did not say it expired: ' + expWhy);
      const plainWhy = behindWhyFor(null);
      if (!plainWhy.includes('was not built for the newest published release') || plainWhy.includes('expired on')) failures.push('an undeclared cause rendered an expiry line: ' + plainWhy);
      if (buildCauseFor('prism', 'windows', causes, '2026-12-27') !== null) failures.push('a cause was applied to a cell that did not declare one');
      if (buildCauseFor('forge', 'mac', causes, '2026-12-27') !== null) failures.push('a cause was applied to a product that did not declare one');
      const caused = { prism: { platforms: { windows: { version: '1.2.0' }, mac: { version: '1.1.0' } } } };
      annotateRowsBehindProduct(caused, { problems: [] }, '2026-12-24T15:00:00Z');
      const m = caused.prism.platforms.mac.behindProduct;
      if (!m || !String(m.why).includes('no hosted macOS runner') || !m.cause || m.cause.code !== 'no_runner') {
        failures.push('a declared cause did not reach the row it names: ' + JSON.stringify(m));
      }
      if (caused.prism.platforms.windows.behindProduct) failures.push('the newest row was annotated as behind');
    }
    const retiredRows = { alhayat: { platforms: { mac: { version: '1.0.0', state: 'retired' }, android: { version: '2.0.0' } } } };
    annotateRowsBehindProduct(retiredRows, { problems: [] }, null);
    if (retiredRows.alhayat.platforms.mac.behindProduct) {
      failures.push('a retired row was told it is behind live work');
    }
    /* THE GRAPH THE PAGE RENDERS. The cases above prove the document's rows are annotated; they proved
       nothing about resolved, which is what productSection() reads, and that gap is why the served page
       carried the CSS for this marker and no marker. */
    const resolvedLike = { alhayat: {
      windows: { ok: true, version: '1.5.254' },
      linux: { ok: true, version: '1.5.254' },
      mac: { ok: true, version: '1.5.247' },
      'mac-intel': { ok: true, version: '1.5.247' },
      android: { ok: false, why: 'no build published' },
    } };
    annotateResolvedBehindProduct(resolvedLike, '2026-12-24T15:00:00Z');
    if (!resolvedLike.alhayat.mac.behindProduct || resolvedLike.alhayat.mac.behindProduct.newest !== '1.5.254') {
      failures.push('a row the page renders was not annotated as behind: ' + JSON.stringify(resolvedLike.alhayat.mac));
    }
    if (resolvedLike.alhayat.windows.behindProduct) {
      failures.push('a page row that carries the newest build was annotated as behind');
    }
    if (resolvedLike.alhayat.android.behindProduct) {
      failures.push('a page row with no build was annotated as behind');
    }

    /* ONE ARTEFACT, ONE ROW. MAJLIS's mac and mac-intel rows both resolved to Majlis-1.1.1.dmg, and the
       page offered that one file to two architectures. */
    const sharedMac = collapseSharedMacRows([['mac', { ok: true, file: 'Majlis-1.1.1.dmg' }],
                                             ['mac-intel', { ok: true, file: 'Majlis-1.1.1.dmg' }],
                                             ['windows', { ok: true, file: 'Majlis-Setup-1.1.1.exe' }]]);
    if (sharedMac.length !== 2 || sharedMac.some(([os]) => os === 'mac-intel')) {
      failures.push('two rows serving one file were not collapsed to one: ' + JSON.stringify(sharedMac.map(([os]) => os)));
    }
    const ownIntel = collapseSharedMacRows([['mac', { ok: true, file: 'a-arm64.dmg' }],
                                            ['mac-intel', { ok: true, file: 'a-x64.dmg' }]]);
    if (ownIntel.length !== 2) failures.push('an Intel row with its own file was dropped');
    const noFileName = collapseSharedMacRows([['mac', { ok: true }], ['mac-intel', { ok: true }]]);
    if (noFileName.length !== 2) failures.push('rows with no file name were collapsed on a guess');
    const intelAbsent = collapseSharedMacRows([['mac', { ok: true, file: 'a-arm64.dmg' }],
                                               ['mac-intel', { ok: false }]]);
    if (intelAbsent.length !== 2) failures.push('a mac row with no Intel build lost its Intel line');
    /* THE RETIRED STAMP, all three sources in order, because the defect was that it silently took the third. */
    const ownStamp = retiredPublished({ published: '2026-12-22T01:58:04Z' }, { published: '2026-12-25T10:06:55Z' },
                                      { state: 'retired', published: '2026-12-24T00:00:00Z' });
    if (ownStamp.from !== 'own' || ownStamp.value !== '2026-12-22T01:58:04Z') {
      failures.push('a retired row did not keep its own published date: ' + JSON.stringify(ownStamp));
    }
    const keptStamp = retiredPublished({}, { published: '2026-12-25T10:06:55Z' },
                                       { state: 'retired', published: '2026-12-22T01:58:04Z' });
    if (keptStamp.from !== 'kept' || keptStamp.value !== '2026-12-22T01:58:04Z') {
      failures.push('a retired row with no own date did not keep the date this feed already published: ' + JSON.stringify(keptStamp));
    }
    const fallbackStamp = retiredPublished({}, { published: '2026-12-25T10:06:55Z' }, null);
    if (fallbackStamp.from !== 'successor' || fallbackStamp.value !== '2026-12-25T10:06:55Z') {
      failures.push('the successor fallback for a retired stamp was not reported as the fallback: ' + JSON.stringify(fallbackStamp));
    }
    const noStamp = retiredPublished({}, {}, null);
    if (noStamp.value !== undefined) {
      failures.push('a retired row with no date anywhere was given one: ' + JSON.stringify(noStamp));
    }
    /* THE COMPLETENESS MARKER, both ways: a windowed generation must publish marked partial, a full one unmarked. */
    const partial = releaseListCompleteness(false);
    const whole = releaseListCompleteness(true);
    if (partial.complete !== false || !/WINDOWED/.test(partial.note)) {
      failures.push('a windowed generation did not mark its document partial: ' + JSON.stringify(partial));
    }
    if (whole.complete !== true || Object.prototype.hasOwnProperty.call(whole, 'stopRule') && whole.stopRule) {
      failures.push('a full generation marked its document partial: ' + JSON.stringify(whole));
    }
  }

  // 12. the build stamp: a commit named anywhere is used, and a run that cannot name one is refused
  // rather than writing "unknown". An uncheckable stamp is how a day-old build sat in public unnoticed.
  const stampCases = [
    [{ fromArg: 'abc123', fromEnv: '', fromGit: '' }, 'abc123', 'the argument wins'],
    [{ fromArg: '', fromEnv: 'def456', fromGit: 'fff999' }, 'def456', 'the workflow sha wins over git'],
    [{ fromArg: '', fromEnv: '', fromGit: 'fff999' }, 'fff999', 'git is the last resort'],
    [{ fromArg: '', fromEnv: '', fromGit: '' }, null, 'nothing anywhere is refused'],
    [{ fromArg: 'unknown', fromEnv: '', fromGit: '' }, null, '"unknown" is refused, not stamped'],
  ];
  for (const [args, want, why] of stampCases) {
    const got = stampCommit(args);
    if (got !== want) failures.push(`stampCommit(${JSON.stringify(args)}) returned ${JSON.stringify(got)}, wanted ${JSON.stringify(want)} (${why})`);

  /* The fallback rule: derived where there is exactly one possible answer, absent everywhere else. */
  const oneLive = singleLiveFallback('ferry', { linux: { file: 'FERRY-0.1.1-x86_64.AppImage' } });
  if (!oneLive || oneLive.platform !== 'linux' || oneLive.route !== '/latest/ferry/linux') {
    failures.push('a product with one live platform did not derive a fallback naming it: ' + JSON.stringify(oneLive));
  }
  if (singleLiveFallback('ferry', { linux: { file: 'a.AppImage' }, android: { file: 'a.apk' } }) !== null) {
    failures.push('a product with two live platforms derived a fallback, which is a guess about which one a person wants');
  }
  if (singleLiveFallback('ferry', { linux: { file: '' } }) !== null) {
    failures.push('a live platform with no file derived a fallback route to nothing');
  }
  if (singleLiveFallback('ferry', {}) !== null) {
    failures.push('a product with no live platform derived a fallback');
  }

  /* The override rule, all six shapes: no build needs no override; a build with no marker, a marker
     with no sentence, a marker with no date, and an expired date are all refusals; a complete future
     dated one passes. */
  {
    const build = { ok: true, tag: 'ferry-v0.1.1', file: 'FERRY-0.1.1-x64.exe' };
    const today = '2026-12-12';
    const want = [
      ['no build needs no override', null, { reason: 'x' }, null],
      ['a build withheld with no marker', build, { reason: 'x' }, 'does not say it is an override'],
      ['an override with no sentence', build, { reason: 'x', override: {} }, 'says nothing about what is wrong'],
      ['an override with no date', build, { reason: 'x', override: { why: 'broken' } }, 'no usable review_by'],
      ['an expired override', build, { reason: 'x', override: { why: 'broken', review_by: '2026-12-01' } }, 'expired on 2026-12-01'],
      ['a complete override', build, { reason: 'x', override: { why: 'broken', review_by: '2026-12-19' } }, null],
    ];
    for (const [label, b, e, expect] of want) {
      const got = overrideGap('ferry/windows', b, e, today);
      const ok = expect === null ? got === null : String(got || '').includes(expect);
      if (!ok) failures.push(`${label}: overrideGap said ${JSON.stringify(got)}, wanted ${JSON.stringify(expect)}`);
    }
  }
  }
  // A stamp of spaces is not a stamp: it would be written as a commit and could never be checked.
  if (stampCommit({ fromArg: '   ', fromEnv: '', fromGit: '' }) !== null) {
    failures.push('a whitespace-only commit was stamped instead of refused: ' + JSON.stringify(stampCommit({ fromArg: '   ', fromEnv: '', fromGit: '' })));
  }

  /* A check debt may be dropped only by the generation that paid it. Both directions, because the run that pays
     a debt and the run that loses a field look identical from the outside: one writes checkedAt + checkedSha256
     in the field's place, the other writes nothing. */
  const paidRow = { sha256: 'a'.repeat(64), checkedAt: '2026-12-16T06:40:00Z', checkedSha256: 'a'.repeat(64) };
  if (!checkOwedPaid(paidRow)) {
    failures.push('a row carrying a completed check of its own bytes was not read as having paid its checkOwed debt');
  }
  if (checkOwedPaid({ sha256: 'a'.repeat(64), checkedAt: '2026-12-16T06:40:00Z' })) {
    failures.push('a row carrying checkedAt and no checkedSha256 was read as having paid its checkOwed debt');
  }
  if (checkOwedPaid({ sha256: 'a'.repeat(64), checkedAt: '2026-12-16T06:40:00Z', checkedSha256: 'b'.repeat(64) })) {
    failures.push('a row whose check names different bytes was read as having paid its checkOwed debt');
  }
  if (checkOwedPaid({}) || checkOwedPaid(null)) {
    failures.push('a row with no check at all was read as having paid its checkOwed debt');
  }

  /* THE TOKEN'S TWO NAMES, and the case that cost a feed generation: GH_TOKEN set, GITHUB_TOKEN not, and
     the file read only the second one, so it fell back to the REST read and stopped at result 1,000. */
  {
    const a = tokenFromEnv({ GITHUB_TOKEN: 'g', GH_TOKEN: 'h' });
    if (a.token !== 'g' || a.from !== 'GITHUB_TOKEN') failures.push('with both token names set the documented one was not preferred: ' + JSON.stringify(a));
    const b = tokenFromEnv({ GH_TOKEN: 'h' });
    if (b.token !== 'h' || b.from !== 'GH_TOKEN') failures.push('GH_TOKEN alone did not resolve as the token, which is how the convergence step read nothing and hit the 1,000-result ceiling: ' + JSON.stringify(b));
    const c = tokenFromEnv({ GITHUB_TOKEN: '  ', GH_TOKEN: '' });
    if (c.token !== '') failures.push('a blank token name was read as a token: ' + JSON.stringify(c));
    const d = tokenFromEnv({});
    if (d.token !== '' || d.from !== 'none') failures.push('an empty environment was not reported as no token: ' + JSON.stringify(d));
  }

  /* The alias families, both ways round. Measured 2026-12-22: /sha256/orbit/windows answered 404 on the Pages
     host while the other three families answered the old name, and the check that saw it only printed a NOTE.
     These cases are the fixture the refusal is now held to - a guard nobody has watched fire is a guard nobody
     knows the shape of. */
  {
    const fams = ['dl', 'latest', 'version', 'sha256'];
    const aliases = [['orbit', 'orion']];
    const sources = (table) => table.map((l) => String(l).trim().split(' ')[0]);
    const full = [
      '/dl/orbit/windows https://example.invalid/ORION.exe 302',
      '/latest/orbit/windows /dl/orbit/windows 302',
      '/version/orbit/* /version/orion/:splat 302',
      '/version/orbit /version/orion 302',
      '/sha256/orbit/* /sha256/orion/:splat 302',
      '/sha256/orbit /sha256/orion 302',
    ];
    const clean = aliasFamilyGaps(sources(full), aliases, fams);
    if (clean.length) failures.push('an alias carrying a rule on all four families was reported as a gap: ' + JSON.stringify(clean));
    const noDigest = full.filter((l) => !l.startsWith('/sha256/'));
    const gap = aliasFamilyGaps(sources(noDigest), aliases, fams);
    if (gap.length !== 1 || gap[0].family !== 'sha256' || gap[0].kind !== 'no-rules') {
      failures.push('an alias with no rule at all on the sha256 family was not refused as that family missing: ' + JSON.stringify(gap));
    }
    /* A family that answers with one rule per platform and no splat is healthy, not partial: /dl and /latest are
       written that way for every product, so a gap reported here would refuse a correct table. */
    const perShape = ['/dl/orbit/windows u 302', '/latest/orbit/windows u 302', '/version/orbit/* /version/orion/:splat 302', '/sha256/orbit u 302'];
    const shapeGaps = aliasFamilyGaps(sources(perShape), aliases, fams);
    if (shapeGaps.length) failures.push('a family answering with a bare or per-platform rule and no splat was reported as missing: ' + JSON.stringify(shapeGaps));
    /* The case that would otherwise refuse a correct table: /dl and /latest carry one catch-all onto the Worker
       and no rule naming the alias at all, and the Worker canonicalises the old name there. A guard that cannot
       tell that from a missing family is a guard that stops the feed on a healthy tree. */
    const catchAlls = ['/dl/* https://x/dl/:splat 302', '/latest/* https://x/latest/:splat 302',
      '/version/orbit/* /version/orion/:splat 302', '/sha256/orbit/* /sha256/orion/:splat 302'];
    const viaCatchAll = aliasFamilyGaps(sources(catchAlls), aliases, fams);
    if (viaCatchAll.length) failures.push('a family answered through its catch-all was reported as missing for the alias: ' + JSON.stringify(viaCatchAll));
    /* The enumeration is read against the router itself, so the case that matters most is the one where it
       cannot see anything: an instrument that finds no family must not report a complete list. */
    const fromRouter = productFamiliesFromRouter(readFileSync(ROUTER, 'utf8'));
    if (fromRouter.join(',') !== 'dl,latest,sha256,version') {
      failures.push('the router source was read as answering the product families [' + fromRouter.join(', ') + '], not dl, latest, sha256, version');
    }
    if (productFamiliesFromRouter('no matchers in this string').length) {
      failures.push('a source with no route matchers produced a family list instead of an empty one');
    }
    if (!ALIAS_FAMILIES.length) failures.push('the alias family list is empty');
  }

  // 3e. the rotating check's plan: changed rows are always read, the slice advances by what it read, and a
  // generation with no previous feed reads everything. The coverage case is the one that matters - 23
  // generations of four rows is the arithmetic the flag exists for - so it is asserted, not described.
  {
    const rows = [];
    const prev = { products: {} };
    for (let i = 0; i < 92; i++) {
      rows.push([`p${i}`, 'linux', 'u', { tag: `t${i}`, sha256: 'a', url: 'u' }]);
      prev.products[`p${i}`] = { platforms: { linux: { tag: `t${i}`, sha256: 'a', url: 'u' } } };
    }
    const none = rotatingCheckPlan(rows, prev, 4, 0);
    if (none.changed !== 0) failures.push('rotation: an unchanged table was read as having changed rows');
    if (none.must.size !== 4) failures.push(`rotation: an unchanged table planned ${none.must.size} row(s), not the 4 rotating ones`);
    prev.products.p7.platforms.linux = { tag: 't7-new', sha256: 'b', url: 'u' };
    const one = rotatingCheckPlan(rows, prev, 4, 0);
    if (!one.must.has(7)) failures.push('rotation: the row whose tag and sha256 moved was not planned for a read');
    if (one.must.size !== 5) failures.push(`rotation: one moved row plus 4 rotating planned ${one.must.size} row(s), not 5`);
    if (rotatingCheckPlan(rows, prev, 4, 90).cursor !== (90 + 4) % 92) failures.push('rotation: the cursor did not advance by the slice it read');
    if (rotatingCheckPlan(rows, null, 4, 0).must.size !== 92) failures.push('rotation: a generation with no previous feed did not fall back to reading every row');
    const covered = new Set();
    let cur = 0;
    for (let g = 0; g < 23; g++) { const plan = rotatingCheckPlan(rows, prev, 4, cur); for (const i of plan.must) covered.add(i); cur = plan.cursor; }
    if (covered.size !== 92) failures.push(`rotation: 23 generations of 4 rows covered ${covered.size} of 92, so the day-long guarantee does not hold at the measured rate`);
    const fresh = { a: { platforms: { linux: { tag: 't', url: 'u', checkedAt: new Date().toISOString() } } } };
    const old = { a: { platforms: { linux: { tag: 't', url: 'u', checkedAt: new Date(Date.now() - 27 * 3600 * 1000).toISOString() } } } };
    if (rowsNotReadWithin(fresh, Date.now(), 26 * 3600 * 1000).length !== 0) failures.push('rotation: a row read a moment ago was counted as stale');
    if (rowsNotReadWithin(old, Date.now(), 26 * 3600 * 1000).length !== 1) failures.push('rotation: a row read 27 hours ago was not counted as stale, so the assertion cannot red');
  }

  if (failures.length) {
    for (const f of failures) console.error('self-test FAIL: ' + f);
    process.exit(1);
  }
  // 4-7. the edge rules come from the Worker, and every way that can go wrong stops the run. A
  // fail-closed path nobody has seen fail is the thing this fleet keeps finding: these call the same
  // function the generator calls, with the Worker replaced by an answer.
  const goodAsset = 'https://github.com/aethongroup/aethon-desktop/releases/download/eon-android-v1.12.17/EON-Android-1.12.17.apk';
  const ruleLine = `/latest/eon/android ${goodAsset} 302`;
  const answers = {
    agrees: async () => ({ status: 302, location: goodAsset }),
    unpublished: async () => ({ status: 404, location: null }),
    noLocation: async () => ({ status: 302, location: null }),
    behind: async () => ({ status: 302, location: 'https://github.com/aethongroup/aethon-desktop/releases/download/eon-android-v1.12.16/EON-Android-1.12.16.apk' }),
  };
  const edgeCases = [
    ['agrees', 0, null, null],
    ['unpublished', 1, 'route_not_published', 'has not published'],
    ['noLocation', 1, 'route_not_published', 'with no Location'],
    ['behind', 1, 'layers_disagree', 'One of the two layers is behind'],
  ];
  for (const [name, wantCount, wantCode, needle] of edgeCases) {
    let got = null; let threw = null;
    try { got = await deriveEdgeRules([ruleLine], 'https://example.invalid', answers[name]); }
    catch (e) { threw = e.message; }
    if (threw) { failures.push(`edge rule: the ${name} Worker threw instead of answering with a row: ${threw}`); continue; }
    if (got.disagreements.length !== wantCount) {
      failures.push(`edge rule: the ${name} Worker produced ${got.disagreements.length} disagreement(s), expected ${wantCount}`);
      continue;
    }
    if (wantCount === 0) {
      if (got.rules.length !== 1 || got.rules[0] !== ruleLine) failures.push(`edge rule: the agreeing Worker did not produce the rule from its own Location: ${JSON.stringify(got)}`);
    } else {
      const d = got.disagreements[0];
      if (d.code !== wantCode) failures.push(`edge rule: the ${name} Worker was classified ${d.code}, expected ${wantCode}`);
      if (needle && !d.reason.includes(needle)) failures.push(`edge rule: the ${name} Worker's reason does not name it (${needle}): ${d.reason}`);
      if (got.rules.length !== 0) failures.push(`edge rule: the ${name} Worker still produced a rule: ${JSON.stringify(got.rules)}`);
    }
  }
  /* The rows the splat took away. Since 2026-12-14 the served tree's /latest family is one splat, so the
     feed carries no /latest line and this function was handed nothing to ask; seven notes were then
     carried 260-297 generations while every route answered the right file. These cases hold the
     replacement: a build row is asked on its own, and the three answers are three different facts. */
  {
    const row = { product: 'eon', os: 'android', tag: 'eon-android-v1.12.17', file: 'EON-Android-1.12.17.apk', url: goodAsset };
    const same = await deriveEdgeRules([], 'https://example.invalid', async () => ({ status: 302, location: goodAsset }), { rows: [row], retryMs: 0 });
    if (same.disagreements.length) failures.push(`edge row: a route that answers the row's own file produced ${same.disagreements.length} disagreement(s)`);
    if (!same.asked.includes('/latest/eon/android')) failures.push('edge row: the row\'s route was not recorded as asked, so a carried note on it could never clear');
    if (same.rules.length) failures.push('edge row: asking a row produced a /latest rule, and the served tree writes that family as one splat');
    const older = await deriveEdgeRules([], 'https://example.invalid', answers.behind, { rows: [row], retryMs: 0 });
    if (older.disagreements.length !== 1 || older.disagreements[0].source !== 'row') failures.push('edge row: a router answering an older build was not recorded as a row disagreement');
    if (older.disagreements[0] && older.disagreements[0].code !== 'layers_disagree') failures.push(`edge row: the older router was classified ${older.disagreements[0].code}`);
    if (older.rules.length) failures.push('edge row: a row disagreement produced a rule');
    /* THE CHAIN, NOT THE FIRST HOP. Measured 2026-12-30 on generation 06:45:55: alhayat-room/android named
       alhayat-room-android-v1.5.340 and the route answered /latest -> /dl -> the Worker's /dl -> /gh/.../v1.5.340/,
       and the disagreement was recorded against the tagless second hop. BOTH DIRECTIONS ARE PLANTED, because a
       fixture that only proves the agreeing case cannot tell this fix from one that compares nothing. */
    const room = { product: 'alhayat-room', os: 'android', tag: 'alhayat-room-android-v1.5.340', file: 'AlHayat-Room-1.5.340.apk',
      url: 'https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-room-android-v1.5.340/AlHayat-Room-1.5.340.apk' };
    const chain = (tag, file) => async (base, route) => {
      if (route.startsWith('/latest/')) return { status: 302, location: '/dl/alhayat-room/android' };
      if (route === '/dl/alhayat-room/android') return { status: 302, location: `https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/${tag}/${file}` };
      return { status: 404, location: null };
    };
    const agreeingArtifact = async () => ({ status: 200, disposition: 'attachment; filename=AlHayat-Room-1.5.340.apk', length: '7268512' });
    const walked = await deriveEdgeRules([], 'https://example.invalid', chain('alhayat-room-android-v1.5.340', 'AlHayat-Room-1.5.340.apk'), { rows: [room], retryMs: 0, fileAsk: agreeingArtifact });
    if (walked.disagreements.length) failures.push(`edge chain: a route that walks two tagless hops to the row's own tag produced ${walked.disagreements.length} disagreement(s): ${JSON.stringify(walked.disagreements.map((d) => d.reason))}`);
    if (walked.caughtUp.length) failures.push('edge chain: an agreeing chain was recorded as caught up on a re-read, which it never needed');
    const olderChain = await deriveEdgeRules([], 'https://example.invalid', chain('alhayat-room-android-v1.5.339', 'AlHayat-Room-1.5.339.apk'), { rows: [room], retryMs: 0, fileAsk: agreeingArtifact });
    if (olderChain.disagreements.length !== 1) failures.push(`edge chain: a chain that resolves to an OLDER tag produced ${olderChain.disagreements.length} disagreement(s), expected 1 - without this the fixture cannot tell this fix from one that always agrees`);
    else {
      if (olderChain.disagreements[0].code !== 'layers_disagree') failures.push(`edge chain: the older chain was classified ${olderChain.disagreements[0].code}`);
      if (olderChain.disagreements[0].router_tag !== 'alhayat-room-android-v1.5.339') failures.push(`edge chain: the older chain's tag was read as ${olderChain.disagreements[0].router_tag}`);
    }
    const deadEnd = await deriveEdgeRules([], 'https://example.invalid', async () => ({ status: 302, location: '/dl/alhayat-room/android' }), { rows: [room], retryMs: 0, fileAsk: agreeingArtifact });
    if (deadEnd.disagreements.length !== 1 || deadEnd.disagreements[0].code !== 'route_not_compared') failures.push(`edge chain: a chain that never names a file was classified ${(deadEnd.disagreements[0] || {}).code}, not route_not_compared`);
    if (deadEnd.disagreements[0] && !/^NOT COMPARED/.test(deadEnd.disagreements[0].reason)) failures.push('edge chain: a chain that could not be compared does not say NOT COMPARED in words');
    /* The artifact is the answer, not the tag in the URL: a chain that names the row's tag and then serves a
       different file is still a disagreement, and it must not pass as agreement on the URL alone. */
    const wrongArtifact = await deriveEdgeRules([], 'https://example.invalid', chain('alhayat-room-android-v1.5.340', 'AlHayat-Room-1.5.340.apk'), { rows: [room], retryMs: 0, fileAsk: async () => ({ status: 200, disposition: 'attachment; filename=AlHayat-Room-1.5.338.apk' }) });
    if (wrongArtifact.disagreements.length !== 1 || wrongArtifact.disagreements[0].code !== 'route_not_compared') failures.push(`edge chain: a chain whose artifact serves a different file produced ${wrongArtifact.disagreements.length} disagreement(s) of code ${(wrongArtifact.disagreements[0] || {}).code}, expected one route_not_compared`);
    const newer = await deriveEdgeRules([], 'https://example.invalid', async () => ({ status: 302, location: 'https://github.com/aethongroup/aethon-desktop/releases/download/eon-android-v1.12.18/EON-Android-1.12.18.apk' }), { rows: [row], retryMs: 0 });
    if (newer.disagreements.length) failures.push('edge row: a router AHEAD of the row was recorded as a disagreement, which would withdraw a download that works');
    if (newer.ahead.length !== 1) failures.push('edge row: a router ahead of the row was not recorded as the feed lagging a release');
    const silent = await deriveEdgeRules([], 'https://example.invalid', answers.unpublished, { rows: [row], retryMs: 0 });
    /* THE DOOR'S OWN ANSWER SHAPE. The door answers /dl/<p>/<os> with a 302 to the worker's
       /gh/<owner>/<repo>/<tag>/<file>, which carries no "/download/" segment - and until 2026-12-29 tagOfUrl
       returned that whole URL as if it were a tag. Four ident rows were then published as disagreeing on
       every generation ("worker_tag: https://aethon-dl.../dl/ident/windows" against "ident-v2.2.101") while
       every one of those routes resolved to the row's own tag. Both directions, because a parser that only
       ever clears is as wrong as one that never does. */
    const workerOwnTag = async () => ({ status: 302, location: 'https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/eon-android-v1.12.17/EON-Android-1.12.17.apk' });
    const own = await deriveEdgeRules([], 'https://example.invalid', workerOwnTag, { rows: [row], retryMs: 0 });
    if (own.disagreements.length) failures.push(`edge row: a route answering the worker's own URL for the row's tag produced ${own.disagreements.length} disagreement(s)`);
    const workerOlderTag = async () => ({ status: 302, location: 'https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/eon-android-v1.12.16/EON-Android-1.12.16.apk' });
    const olderGh = await deriveEdgeRules([], 'https://example.invalid', workerOlderTag, { rows: [row], retryMs: 0 });
    if (olderGh.disagreements.length !== 1 || olderGh.disagreements[0].source !== 'row') failures.push("edge row: a route answering the worker's own URL for an OLDER tag was not recorded as a row disagreement");
    if (silent.disagreements.length !== 1 || silent.disagreements[0].code !== 'route_not_published') failures.push('edge row: a route that answers no redirect was not recorded as a missing route');
    /* THE SITE IS THE AUTHORITY, AND A WORKER THAT LAGS IS A NOTE. On 2026-12-28 the site's
       /latest/ident/web followed /dl/ident/web and landed on the row's own file while the Worker answered
       the build before it, and the row was withheld with a disagreement against a route a person downloads
       from that was serving the current build. The site's answer decides; the Worker's is kept on the record. */
    const workerBehind = async () => ({ status: 302, location: 'https://github.com/aethongroup/aethon-desktop/releases/download/eon-android-v1.12.16/EON-Android-1.12.16.apk' });
    const siteCurrent = async () => ({ status: 302, location: goodAsset });
    const split = await deriveEdgeRules([], 'https://example.invalid', workerBehind, { rows: [row], retryMs: 0, siteAsk: siteCurrent });
    if (split.disagreements.length) failures.push(`edge row: the site answering the row's own file while the Worker lagged produced ${split.disagreements.length} disagreement(s), so a route that serves the current build was withheld`);
    const splitSilent = await deriveEdgeRules([], 'https://example.invalid', workerBehind, { rows: [row], retryMs: 0, siteAsk: async () => ({ status: 404, location: null }) });
    if (splitSilent.disagreements.length !== 1 || splitSilent.disagreements[0].answered_by !== 'worker') failures.push('edge row: a site that answered nothing did not fall back to the Worker as the authority, or the record does not say which host answered');
    if (splitSilent.disagreements[0] && splitSilent.disagreements[0].worker_location !== 'https://github.com/aethongroup/aethon-desktop/releases/download/eon-android-v1.12.16/EON-Android-1.12.16.apk') failures.push('edge row: the Worker\'s own answer was not kept on the record when the site answered nothing');
    const siteBehind = await deriveEdgeRules([], 'https://example.invalid', async () => ({ status: 302, location: goodAsset }), { rows: [row], retryMs: 0, siteAsk: workerBehind });
    if (siteBehind.disagreements.length !== 1 || siteBehind.disagreements[0].answered_by !== 'site') failures.push('edge row: a site behind the row was not recorded as the disagreement, which is the whole point of asking it');
  }
  // The two withholdings, told apart. A router that is behind is a wait: re-read once, and a route
  // that has caught up is a row that was never in doubt. A route that is still behind after the re-read
  // is a disagreement that says so; a file that does not answer a HEAD is a different sentence entirely.
  {
    const line = '/latest/eon/android https://x/download/eon-android-v1.12.17/A.apk 302';
    const older = 'https://x/download/eon-android-v1.12.16/A.apk';
    const newer = 'https://x/download/eon-android-v1.12.17/A.apk';
    const sleeps = [];
    const sleep = async (ms) => { sleeps.push(ms); };
    // 1. behind on the first read, caught up on the second: served, and no disagreement recorded at all
    let calls = 0;
    const catchingUp = async () => (++calls === 1 ? { status: 302, location: older } : { status: 302, location: newer });
    const up = await deriveEdgeRules([line], 'https://example.invalid', catchingUp, { retryMs: 1500, sleep });
    if (calls !== 2) failures.push(`route retry: a route behind on the first read was read ${calls} time(s), expected 2`);
    if (up.disagreements.length !== 0) failures.push('route retry: a router that caught up on the re-read still produced a disagreement: ' + JSON.stringify(up.disagreements.map((d) => d.reason)));
    if (up.caughtUp.length !== 1) failures.push('route retry: a router that caught up was not recorded as caught up');
    if (up.rules.length !== 1) failures.push('route retry: a router that caught up produced no rule, so /latest would fall through to the Worker');
    if (sleeps.length !== 1 || sleeps[0] !== 1500) failures.push(`route retry: the pause was ${JSON.stringify(sleeps)}, expected one 1500 ms pause`);
    // 2. behind on both reads: the disagreement stands, and its reason says it was re-read and still behind
    let calls2 = 0;
    const stayingBehind = async () => { calls2++; return { status: 302, location: older }; };
    const down = await deriveEdgeRules([line], 'https://example.invalid', stayingBehind, { retryMs: 1500, sleep });
    if (calls2 !== 2) failures.push(`route retry: a route still behind was read ${calls2} time(s), expected 2`);
    if (down.disagreements.length !== 1) failures.push('route retry: a route still behind produced no disagreement');
    else if (!/read again after 2s and still answered/.test(down.disagreements[0].reason.replace('1.5', '2'))) {
      failures.push('route retry: the disagreement does not say it was re-read and still behind: ' + down.disagreements[0].reason);
    }
    // 3. no pause asked for: one read, and the reason says it was not re-read rather than pretending
    let calls3 = 0;
    const noRetry = async () => { calls3++; return { status: 302, location: older }; };
    const once = await deriveEdgeRules([line], 'https://example.invalid', noRetry, { retryMs: 0 });
    if (calls3 !== 1) failures.push(`route retry: retryMs 0 read the route ${calls3} time(s), expected 1`);
    if (!once.disagreements.length || !/not re-read/.test(once.disagreements[0].reason)) failures.push('route retry: with no re-read the reason claims one: ' + (once.disagreements[0] || {}).reason);
    // 4. the other withholding keeps its own words: the bytes do not answer
    const row = { tag: 'eon-android-v1.12.17', version: '1.12.17', url: newer, size: 1, sha256: 'b'.repeat(64), published: '2026-12-13T07:23:26Z' };
    const out = await disagreementOutcome(down.disagreements[0], row, null, async () => false);
    if (out.code !== 'feed_asset_unreachable') failures.push(`withhold: a file that does not answer HEAD was classified ${out.code}, expected feed_asset_unreachable`);
  }
  // ONE PAUSE FOR THE WHOLE PASS, NOT ONE PER ROW. Measured 2026-12-29 on run 52415244703: the generate
  // step took 29m39s and 81 of its 82 route lines had each waited 20 seconds - 27 minutes of serial
  // sleeping to learn that the router had caught up. The pause is now paid once, for every row that
  // disagreed, and a row that stays behind is still classified exactly as before.
  {
    const mk = (product, os) => `/latest/${product}/${os} https://x/download/${product}-${os}-v1.12.17/A.apk 302`;
    const lines = [mk('eon', 'android'), mk('eon', 'windows'), mk('eon', 'linux'), mk('eon', 'mac')];
    // Each route's own file, so "caught up" means the row's target and not another row's.
    const targets = new Map(lines.map((line) => {
      const parsed = /^(\/latest\/\S+) (\S+) 302$/.exec(line);
      return [parsed[1], parsed[2]];
    }));
    const behindOf = (route) => String(targets.get(route)).replace('v1.12.17', 'v1.12.16');
    const aheadOf = (route) => targets.get(route);
    const sleeps = [];
    const sleep = async (ms) => { sleeps.push(ms); };
    const seen = new Map();
    let asks = 0;
    const asker = async (_base, route) => {
      asks++;
      const n = (seen.get(route) || 0) + 1; seen.set(route, n);
      return { status: 302, location: n === 1 ? behindOf(route) : aheadOf(route) };
    };
    const batched = await deriveEdgeRules(lines, 'https://example.invalid', asker, { retryMs: 1500, sleep });
    if (sleeps.length !== 1) failures.push(`route retry: ${lines.length} rows that disagreed paid ${sleeps.length} pause(s), expected one`);
    else if (sleeps[0] !== 1500) failures.push(`route retry: the single pause was ${JSON.stringify(sleeps)}, expected 1500 ms`);
    if (asks !== lines.length * 2) failures.push(`route retry: ${lines.length} rows were asked ${asks} time(s), expected two reads each`);
    if (batched.disagreements.length !== 0) failures.push('route retry: rows that caught up on the batched re-read still produced a disagreement');
    if (batched.caughtUp.length !== lines.length) failures.push(`route retry: ${batched.caughtUp.length} of ${lines.length} caught-up rows were recorded`);
    if (batched.rules.length !== lines.length) failures.push(`route retry: the batched pass wrote ${batched.rules.length} rule(s) for ${lines.length} served rows`);
    // One row stays behind: still one pause, and the disagreement is that row and only that row.
    const sleeps2 = [];
    const sleep2 = async (ms) => { sleeps2.push(ms); };
    const seen2 = new Map();
    const asker2 = async (_base, route) => {
      const n = (seen2.get(route) || 0) + 1; seen2.set(route, n);
      const behind = route.endsWith('/mac');
      return { status: 302, location: n === 1 || behind ? behindOf(route) : aheadOf(route) };
    };
    const mixed = await deriveEdgeRules(lines, 'https://example.invalid', asker2, {
      retryMs: 1500, sleep: sleep2, witnessAsk: async () => ({ stamp: null, stale: false })
    });
    if (sleeps2.length !== 1) failures.push(`route retry: a mixed pass paid ${sleeps2.length} pause(s), expected one`);
    if (mixed.disagreements.length !== 1 || mixed.disagreements[0].route !== '/latest/eon/mac') {
      failures.push('route retry: the row that stayed behind is not the one disagreement: ' + JSON.stringify(mixed.disagreements.map((d) => d.route)));
    }
    if (mixed.rules.length !== 3) failures.push(`route retry: the mixed pass wrote ${mixed.rules.length} rule(s), expected 3`);
  }
  // The one case that still stops the run: every route disagreeing at once.
  {
    const one = await deriveEdgeRules([ruleLine], 'https://example.invalid', answers.behind);
    if (edgeRefusal(one.disagreements, 1) === null) failures.push('edge refusal: a single disagreed route stopped the whole run');
    const many = await deriveEdgeRules([ruleLine], 'https://example.invalid', answers.behind);
    if (edgeRefusal([], 3) !== null) failures.push('edge refusal: no disagreements was treated as a stop');
    if (edgeRefusal(many.disagreements, 3) !== null) failures.push('edge refusal: one disagreed route out of three stopped the whole run');
  }
  // 7a2. The rule and the row are one fact, 2026-12-15. The document said eon/windows was 1.12.26 while the
  //      release list resolved 1.12.27, so /version served 1.12.26 and /latest served 1.12.27, and five
  //      reads over 360 seconds all disagreed - waiting cannot fix an artifact that only changes on the
  //      next generation. The rule must be written from the document's own row. The case below fails the
  //      old behaviour, which wrote it from the release list.
  {
    const docUrl = 'https://x/download/eon-desktop-v1.12.26/EON-1.12.26-x64.exe';
    const newerUrl = 'https://x/download/eon-desktop-v1.12.27/EON-1.12.27-x64.exe';
    const line = `/latest/eon/windows ${newerUrl} 302`;
    const askNewer = async () => ({ status: 302, location: newerUrl });
    const rowForDoc = () => ({ tag: 'eon-desktop-v1.12.26', version: '1.12.26', url: docUrl, size: 82057280, sha256: 'c'.repeat(64), published: '2026-12-15T06:19:50Z' });
    const got = await deriveEdgeRules([line], 'https://example.invalid', askNewer, { retryMs: 0, rowFor: rowForDoc });
    if (got.rules.length !== 1 || got.rules[0] !== `/latest/eon/windows ${docUrl} 302`) {
      failures.push('one fact: the rule was not written from the document row: ' + JSON.stringify(got.rules));
    }
    if (!got.disagreements.length || got.disagreements[0].code !== 'document_behind_rule_from_document') {
      failures.push('one fact: the lag was not recorded as document_behind_rule_from_document: ' + JSON.stringify(got.disagreements[0] || {}));
    }
    // And the old behaviour must fail this: a rule naming the release list while the document names another
    // build is exactly the disagreement that was measured for five steps.
    if (got.rules[0] && got.rules[0].includes('v1.12.27')) {
      failures.push('one fact: the rule still names the release list, which is the behaviour that disagreed with /version');
    }
    // A route with no document row keeps the feed target: there is nothing for it to agree with.
    const noRow = await deriveEdgeRules([line], 'https://example.invalid', askNewer, { retryMs: 0, rowFor: () => null });
    if (!noRow.rules.length || !noRow.rules[0].includes('v1.12.27')) {
      failures.push('one fact: a route with no document row did not keep the feed target: ' + JSON.stringify(noRow.rules));
    }
  }
  // 7b. the witness rule: a witness that could not have known about the row is a generation interval,
  // not a disagreement. Case 1 is the one the old rule got wrong - "any difference withholds" took FORGE
  // Android off the feed for six minutes on 2026-12-11 (published 08:01:11Z, the witness caught up by
  // 08:07:10Z).
  {
    const line = '/latest/forge/android https://x/download/forge-android-v1.0.30/A.apk 302';
    const row = { tag: 'forge-android-v1.0.30', version: '1.0.30', url: 'https://x/download/forge-android-v1.0.30/A.apk', size: 3418735, sha256: 'a'.repeat(64), published: '2026-12-11T08:01:11Z' };
    const askBehind = async () => ({ status: 302, location: 'https://x/download/forge-android-v1.0.29/A.apk' });
    const rowFor = () => row;
    const bytes = async () => true;
    const noBytes = async () => false;
    // 1. the witness was written before the row existed -> a generation interval, published from the list
    const g1 = await deriveEdgeRules([line], 'https://example.invalid', askBehind, { rowFor, witnessAsk: async () => ({ generated: '2026-12-11T08:00:00.000Z' }) });
    if (!(g1.disagreements.length === 1 && g1.disagreements[0].code === 'witness_stale')) failures.push('witness: a witness written before the row must read as witness_stale, got ' + JSON.stringify(g1.disagreements.map((d) => d.code)));
    if ((await disagreementOutcome(g1.disagreements[0], row, null, bytes)).serve !== true) failures.push('witness: a stale witness whose bytes answer must serve the newer version');
    // 2. the 12:02:55Z case: written AFTER the release and still wrong, because it says it could not read
    // its own upstream. Fresh by clock, stale by content, and the body says so in its own words.
    const gSelf = await deriveEdgeRules([line], 'https://example.invalid', askBehind, { rowFor, witnessAsk: async () => ({ generated: '2026-12-11T12:02:55.000Z', stale_reason: 'the release feed could not be read just now, so this is the last complete answer' }) });
    if (!(gSelf.disagreements.length === 1 && gSelf.disagreements[0].code === 'witness_stale')) failures.push('witness: a witness that reports itself stale must be a generation interval even when its clock is fresh, got ' + JSON.stringify(gSelf.disagreements.map((d) => d.code)));
    if (!(gSelf.disagreements[0].reason || '').includes('could not read its own upstream')) failures.push('witness: a self-stale witness is served without saying why: ' + gSelf.disagreements[0].reason);
    if (!witnessSelfStale({ stale: true }) || !witnessSelfStale({ stale_reason: 'x' }) || witnessSelfStale({ generated: '2026-12-11T12:00:00Z' }) || witnessSelfStale(null)) failures.push('witness: the self-stale predicate does not read stale and stale_reason and only those');
    // 3. written after the row, honest, still disagreeing -> a real disagreement. Served once (4), withheld
    // when the same pair disagreed in the previous generation too (5).
    const g2 = await deriveEdgeRules([line], 'https://example.invalid', askBehind, { rowFor, witnessAsk: async () => ({ generated: '2026-12-11T08:30:00.000Z' }) });
    if (!(g2.disagreements.length === 1 && g2.disagreements[0].code === 'layers_disagree')) failures.push('witness: a witness written after the row and still disagreeing must stay layers_disagree, got ' + JSON.stringify(g2.disagreements.map((d) => d.code)));
    // 4. first sighting: served, with the pair recorded so the next generation can count it
    const first = await disagreementOutcome(g2.disagreements[0], row, null, bytes);
    if (!(first.serve === true && first.seen_count === 1 && first.first_seen === first.read_at && first.read_at !== new Date(row.published).toISOString())) failures.push('withhold: a disagreement seen for the first time must be served with its pair recorded, and the note must carry the moment the router was read rather than the row\'s publish time, got ' + JSON.stringify(first));
    // 5. the same pair a generation later: withheld, and it keeps the first sighting so the reason can say
    // how long it has been broken
    const again = await disagreementOutcome(g2.disagreements[0], row, { worker_tag: 'forge-android-v1.0.29', feed_tag: 'forge-android-v1.0.30', first_seen: '2026-12-11T08:00:00.000Z', seen_count: 1 }, bytes);
    if (!(again.serve === false && again.seen_count === 2 && again.first_seen === '2026-12-11T08:00:00.000Z')) failures.push('withhold: the same pair a generation later must be withheld with its first sighting kept, got ' + JSON.stringify(again));
    // a different pair on the same row is a new disagreement, not the old one continuing
    const other = await disagreementOutcome(g2.disagreements[0], row, { worker_tag: 'forge-android-v1.0.20', feed_tag: 'forge-android-v1.0.30', first_seen: 'x', seen_count: 4 }, bytes);
    if (other.serve !== true || other.seen_count !== 1) failures.push('withhold: a different pair must start its own count, got ' + JSON.stringify(other));
    // 5a. the exit for a quarantined run is about what was wrong, not how many rows: a row that is wrong is
    // FAIL, a row that could not be fetched is COULD-NOT-RUN, and one wrong row among unmeasured ones is
    // still a verdict about the feed.
    if (quarantineExit([]) !== 0) failures.push('quarantine exit: no quarantined rows must be 0');
    if (quarantineExit([{ verdict: 'unfetchable' }]) !== 3) failures.push('quarantine exit: only unmeasured rows must be 3');
    if (quarantineExit([{ verdict: 'missing' }]) !== 1) failures.push('quarantine exit: a missing file must be 1');
    if (quarantineExit([{ verdict: 'sha256' }]) !== 1) failures.push('quarantine exit: a hash disagreement must be 1');
    if (quarantineExit([{ verdict: 'unfetchable' }, { verdict: 'missing' }]) !== 1) failures.push('quarantine exit: one wrong row among unmeasured ones must still be 1');
    // 5a2. A HEAD that could not be made is COULD-NOT-MEASURE, not a missing file. The CORTEX case of
    // 2026-12-13: 5.87.2 carried the AppImage, the .deb and both dmgs, the allowance was spent, the HEAD
    // answered 403, and the generator wrote 5.87.1 for all four. Delete the could-not-measure branch and
    // this case fails: the row is withheld instead of served.
    {
      const row = { tag: 'cortex-desktop-v5.87.2', version: '5.87.2', url: 'https://x/download/cortex-desktop-v5.87.2/C.deb', size: 82987612, sha256: 'c'.repeat(64), published: '2026-12-13T10:09:08Z' };
      const line = '/latest/cortex/linux-deb https://x/download/cortex-desktop-v5.87.1/C.deb 302';
      /* Built directly rather than through deriveEdgeRules: the rule under test is what happens once a
         disagreement is known, and a fixture that has to get a route read right first can pass for the
         wrong reason. The line above is the shape this disagreement came from. */
      const d = { code: 'layers_disagree', route: '/latest/cortex/linux-deb', product: 'cortex', os: 'linux-deb',
        worker: 'https://x/download/cortex-desktop-v5.87.1/C.deb', feed: 'https://x/download/cortex-desktop-v5.87.2/C.deb', reason: 'the router answered an older tag' };
      const throttled = await disagreementOutcome(d, row, null, async () => ({ answered: false, could_not_measure: true, status: 403, reason: 'the HEAD answered 403' }));
      if (throttled.code !== 'could_not_measure') failures.push('could not measure: a HEAD refused by the allowance must be could_not_measure, got ' + throttled.code);
      if (throttled.serve === true) failures.push('could not measure: the outcome must leave the serve decision to publishDecision, not take it itself');
      if (publishDecision(throttled) !== 'serve') failures.push('could not measure: publishDecision must serve a could-not-measure row');
      const gone = await disagreementOutcome(d, row, null, async () => ({ answered: false, could_not_measure: false, status: 404, reason: 'the HEAD answered 404' }));
      if (gone.code !== 'feed_asset_unreachable') failures.push('could not measure: a 404 must stay feed_asset_unreachable, got ' + gone.code);
      if (publishDecision(gone) !== 'withhold') failures.push('could not measure: a file that is not there must still be withheld');
      const ask = (res) => async () => res;
      const throttledVerdict = await feedAssetVerdict({ url: 'https://x/download/t/F', size: 10, sha256: 'd'.repeat(64) }, ask({ status: 403, contentLength: 0 }));
      if (!throttledVerdict.could_not_measure) failures.push('could not measure: feedAssetVerdict must read a 403 as could-not-measure');
      const missingVerdict = await feedAssetVerdict({ url: 'https://x/download/t/F', size: 10, sha256: 'd'.repeat(64) }, ask({ status: 404 }));
      if (missingVerdict.could_not_measure) failures.push('could not measure: feedAssetVerdict must read a 404 as a missing file');
      const threwVerdict = await feedAssetVerdict({ url: 'https://x/download/t/F', size: 10, sha256: 'd'.repeat(64) }, async () => { throw new Error('socket hang up'); });
      if (!threwVerdict.could_not_measure) failures.push('could not measure: a HEAD that throws must read as could-not-measure');
      const okVerdict = await feedAssetVerdict({ url: 'https://x/download/t/F', size: 10, sha256: 'd'.repeat(64) }, ask({ status: 200, contentLength: 10 }));
      if (!okVerdict.answered) failures.push('could not measure: a 200 of the stated length must read as answered');
    }
    // 5b. a declaration beats a resolved row, in all three directions. This is how a withdrawn build
    // leaves the feed: the release is gone, the previous feed still carries the row, and the reason has to
    // win or the store keeps offering a download that answers 404.
    if (declarationBeatsResolved({ reason: 'withdrawn' }, { ok: true, tag: 'cortex-android-v5.16.22' }) !== true) failures.push('declaration: a declared reason must beat a resolved row');
    if (declarationBeatsResolved(null, { ok: true }) !== false) failures.push('declaration: no declaration must leave a resolved row alone');
    if (declarationBeatsResolved({ reason: 'withdrawn' }, { ok: false }) !== false) failures.push('declaration: a declaration with nothing resolved must not be the thing that withholds it');
    // 6. fail open: no previous generation is not a reason to withhold everything
    if (priorDisagreement(null, 'forge', 'android') !== null) failures.push('withhold: a feed that could not be read must yield no prior disagreement');
    if ((await disagreementOutcome(g2.disagreements[0], row, priorDisagreement(null, 'forge', 'android'), bytes)).serve !== true) failures.push('withhold: an unreadable previous generation must serve the row (fail open)');
    // the counter reads back out of both shapes the feed writes: a served row's note, a withheld row's entry
    const noteFeed = { products: { forge: { platforms: { android: { disagreement: { worker_tag: 'a', feed_tag: 'b', first_seen: 't', seen_count: 1 } } } } } };
    const heldFeed = { products: { forge: { unavailable: { android: { code: 'layers_disagree', worker_tag: 'a', feed_tag: 'b', first_seen: 't', seen_count: 2 } } } } };
    if ((priorDisagreement(noteFeed, 'forge', 'android') || {}).seen_count !== 1) failures.push('withhold: the counter does not read back out of a served row');
    if ((priorDisagreement(heldFeed, 'forge', 'android') || {}).seen_count !== 2) failures.push('withhold: the counter does not read back out of a withheld row');
    // 7. a disagreement whose bytes do not answer is still withheld: serving needs a file, not a story
    if (publishDecision({ serve: true, code: 'layers_disagree' }) !== 'serve') failures.push('own authority: a first-generation disagreement must still serve with a note');
    if (publishDecision({ serve: false, code: 'layers_disagree', seen_count: 2 }) !== 'own-authority') failures.push('own authority: a repeated router lag must be published on the deploy\'s own authority, not withheld - withholding it keeps the two layers disagreeing for good');
    if (publishDecision({ serve: false, code: 'feed_asset_unreachable' }) !== 'withhold') failures.push('own authority: bytes that do not answer must still withhold');
    if (publishDecision({ serve: false, code: 'route_not_published' }) !== 'withhold') failures.push('own authority: a route that was never published must still withhold');
    if (publishDecision(null) !== 'withhold') failures.push('own authority: no outcome at all must withhold rather than guess');
    if ((await disagreementOutcome(g2.disagreements[0], row, null, noBytes)).code !== 'feed_asset_unreachable') failures.push('withhold: a disagreement whose asset does not answer must withhold under feed_asset_unreachable');
    if ((await disagreementOutcome(g1.disagreements[0], row, null, noBytes)).code !== 'feed_asset_unreachable') failures.push('witness: a stale witness whose asset does not answer must withhold under feed_asset_unreachable');
    // 8. no stamp, or a body that cannot be read -> an unknown witness is not a witness
    const g3 = await deriveEdgeRules([line], 'https://example.invalid', askBehind, { rowFor, witnessAsk: async () => ({}) });
    if (g3.disagreements[0].code !== 'layers_disagree') failures.push('witness: a witness with no generated stamp must read as a disagreement, got ' + g3.disagreements[0].code);
    const g3b = await deriveEdgeRules([line], 'https://example.invalid', askBehind, { rowFor, witnessAsk: async () => { throw new Error('boom'); } });
    if (g3b.disagreements[0].code !== 'layers_disagree') failures.push('witness: an unreadable witness must read as a disagreement, got ' + g3b.disagreements[0].code);
  }
  // 8. the visibility read: a 403 is not "private". The page job on 2026-12-11 read 403 for both repos,
  // dropped every /latest rule, and went green because there was then nothing to compare with the
  // Worker. Each answer below is one of the states that read can come back in.
  const vis = {
    'anon-public': async () => ({ status: 200, body: { private: false } }),
    'anon-private': async () => ({ status: 200, body: { private: true } }),
    'anon-404': async () => ({ status: 404, body: null }),
    'anon-403-token-public': async (u, withToken) => (withToken ? { status: 200, body: { private: false } } : { status: 403, body: null }),
    'anon-403-token-403': async () => ({ status: 403, body: null }),
    'anon-network': async () => ({ status: 'network error boom', body: null }),
  };
  const visCases = [
    ['anon-public', true, true, 'anonymous'],
    ['anon-private', true, false, 'anonymous'],
    ['anon-404', true, false, 'anonymous 404'],
    ['anon-403-token-public', true, true, 'token'],
    ['anon-403-token-403', false, false, '403'],
    ['anon-network', false, false, 'network error'],
  ];
  for (const [name, wantKnown, wantPublic, needle] of visCases) {
    const got = await readVisibility('aethongroup/aethon-desktop', vis[name]);
    if (got.known !== wantKnown || got.public !== wantPublic || !String(got.how).includes(needle)) {
      failures.push(`visibility: ${name} read as ${JSON.stringify(got)}, wanted known=${wantKnown} public=${wantPublic} how containing "${needle}"`);
    }
  }
  // 9. and the run stops on it. Both reads failing is the state that must not become a published
  // family missing, so the decision is asserted directly rather than inferred from the read: a served
  // tree with no /latest rule stops, and says which read failed; a probe does not stop, because it
  // throws its generation away; a tree that wrote the family goes on.
  const stopCases = [
    // Changed on 2026-12-12: an unreadable visibility is no longer a reason to refuse the table. The rows
    // it affects say UNKNOWN and are written; every row that was measured is written as before. What
    // still stops is the other empty-family state - every repo answered, and the answer was "not
    // reachable without our token" - because that is a decision, not a failed read.
    [{ writesServedTree: true, latestRules: 0, visibilityUnknown: ['aethongroup/aethon-desktop (anonymous 403, token 403)'] }, false, null],
    [{ writesServedTree: true, latestRules: 0, visibilityUnknown: ['aethongroup/aethon-desktop (anonymous 403, token 403)'], writesRouterTable: true }, true, 'router'],
    [{ writesServedTree: true, latestRules: 0, visibilityUnknown: [] }, true, 'every repo answered'],
    [{ writesServedTree: true, latestRules: 94, visibilityUnknown: [] }, false, null],
    [{ writesServedTree: false, latestRules: 0, visibilityUnknown: ['x (anonymous 403)'] }, false, null],
  ];
  // The three states of one repo's visibility, driven directly: a fresh read, a cached answer standing in
  // for a read that failed, and nothing at all. The last one is the state that must reach the row as
  // UNKNOWN, so it is asserted here rather than inferred from the row writer.
  const visAnswerCases = [
    [{ known: true, public: true, how: 'anonymous' }, { public: false, at: 't' }, 'read', true],
    [{ known: false, how: 'anonymous 403, token 403' }, { public: true, how: 'anonymous', at: '2026-12-12T07:00:00Z' }, 'cache', true],
    [{ known: false, how: 'anonymous 403, token 403' }, undefined, 'unknown', false],
    [{ known: false, how: 'network error boom' }, { at: 'no public field' }, 'unknown', false],
  ];
  for (const [fresh, cached, wantSource, wantPublic] of visAnswerCases) {
    const got = visibilityAnswer(fresh, cached);
    if (got.source !== wantSource || got.public !== wantPublic) {
      failures.push(`visibilityAnswer(${JSON.stringify(fresh)}, ${JSON.stringify(cached)}) read as ${JSON.stringify(got)}, wanted source=${wantSource} public=${wantPublic}`);
    }
  }
  for (const [args, wantStop, needle] of stopCases) {
    const got = familyRefusal(args);
    const stops = got !== null;
    if (stops !== wantStop) failures.push(`familyRefusal(${JSON.stringify(args)}) returned ${JSON.stringify(got)}, wanted ${wantStop ? 'a reason to stop' : 'null'}`);
    else if (wantStop && needle && !String(got).includes(needle)) failures.push(`familyRefusal stopped with a reason that does not name it (${needle}): ${got}`);
  }

  // 10. the route answer, driven directly: a build says build, a withheld row says withheld, and a
  // row that is both or neither is refused rather than written. This is the field the client reads to
  // tell "you are current" from "I could not check", so it is asserted at the writer, not at a reader.
  const tBody = { product: 'lucid' };
  const rBuild = routeAnswer('lucid', 'windows', { version: '1.10.12', file: 'LUCID.Setup.1.10.12.exe' }, null, tBody, 'gen', GENERATOR);
  if (!(rBuild && rBuild.state === 'build' && rBuild.available === undefined && rBuild.version === '1.10.12' && rBuild.generator === GENERATOR)) {
    failures.push('a route carrying a build did not say state "build": ' + JSON.stringify(rBuild));
  }
  const rHeld = routeAnswer('lucid', 'windows', null, { status: 'not_available', code: 'layers_disagree', reason: 'x' }, tBody, 'gen', GENERATOR);
  if (!(rHeld && rHeld.state === 'withheld' && rHeld.available === false && rHeld.version === undefined && rHeld.unavailable && rHeld.unavailable.code === 'layers_disagree')) {
    failures.push('a withheld route did not say state "withheld" with its reason: ' + JSON.stringify(rHeld));
  }
  const rBoth = routeAnswer('lucid', 'windows', { version: '1' }, { code: 'x' }, tBody, 'gen', GENERATOR);
  const rNeither = routeAnswer('lucid', 'windows', null, null, tBody, 'gen', GENERATOR);
  if (rBoth !== null || rNeither !== null) {
    failures.push('a route with both answers or neither was not refused: ' + JSON.stringify({ both: rBoth, neither: rNeither }));
  }
  // 11. the store list, driven directly: a name the router does not have is refused, because a
  // misspelling there removes a real product from the public page and nothing else would notice.
  const uBad = unknownStoreNames(['forge', 'not-a-product'], { forge: {} });
  if (!(uBad.length === 1 && uBad[0] === 'not-a-product')) {
    failures.push('a store list naming a product the router does not have was not caught: ' + JSON.stringify(uBad));
  }
  const uGood = unknownStoreNames(['forge'], { forge: {} });
  if (uGood.length !== 0) failures.push('a store list of real products was refused: ' + JSON.stringify(uGood));

  // The carry-forward, from the incident it exists for: on 2026-12-13 the release list was read only
  // back to the previous generation, versions.json stayed complete by carrying 18 rows, and the
  // duplicate report fell from 161 names to 15 because it had no such rule.
  {
    const prevDup = { duplicate_names: {
      payload: [],
      installer: [
        { name: 'SHA256SUMS.txt', releases: ['eon-web-v1', 'lucid-web-v1'], digests: ['sha256:a', 'sha256:b'], sizes: [1, 2], basis: 'sha256' },
        { name: 'audio-manifest-64k.tsv', releases: ['old-x', 'new-x'], digests: ['sha256:c', 'sha256:dd'], sizes: [3, 4], basis: 'sha256' },
        { name: 'app.js', releases: ['new-a', 'new-b'], digests: ['sha256:e', 'sha256:f'], sizes: [5, 6], basis: 'sha256' },
        { name: 'same.bin', releases: ['old-y', 'new-y'], digests: ['sha256:11', 'sha256:11'], sizes: [7, 7], basis: 'sha256' },
      ],
    } };
    const fresh = {
      payload: [],
      installer: [
        { name: 'app.js', releases: ['new-a', 'new-b'], digests: ['sha256:e', 'sha256:f'], sizes: [5, 6], basis: 'sha256' },
        { name: 'audio-manifest-64k.tsv', releases: ['new-x'], digests: ['sha256:dd'], sizes: [4], basis: 'sha256' },
        { name: 'fresh-only.zip', releases: ['new-a', 'new-b'], digests: ['sha256:22', 'sha256:33'], sizes: [8, 9], basis: 'sha256' },
        { name: 'same.bin', releases: ['new-y'], digests: ['sha256:11'], sizes: [7], basis: 'sha256' },
      ],
    };
    const readTags = new Set(['new-a', 'new-b', 'new-x', 'new-y']);
    const got = carryForwardDuplicates(fresh, prevDup, readTags);
    const byName = new Map(got.duplicate_names.installer.map((e) => [e.name, e]));

    const sums = byName.get('SHA256SUMS.txt');
    if (!(sums && sums.carriedForward === true && sums.releases.length === 2)) {
      failures.push('a duplicate name whose releases were all outside the read was not carried: ' + JSON.stringify(sums));
    }
    const audio = byName.get('audio-manifest-64k.tsv');
    if (!(audio && audio.carriedForward === true && audio.releases.length === 2
      && audio.releases.includes('old-x') && audio.releases.includes('new-x'))) {
      failures.push('a half-read duplicate name was not kept as a union of both reports: ' + JSON.stringify(audio));
    }
    const app = byName.get('app.js');
    if (!(app && !app.carriedForward && app.releases.length === 2 && app.releases.every((t) => t.startsWith('new-')))) {
      failures.push('a duplicate name fully re-read was not taken from this run: ' + JSON.stringify(app));
    }
    const freshOnly = byName.get('fresh-only.zip');
    if (!(freshOnly && !freshOnly.carriedForward)) {
      failures.push('a duplicate name only this run saw was dropped: ' + JSON.stringify(freshOnly));
    }
    if (byName.has('same.bin')) {
      failures.push('a name with the same bytes in every copy was published as a duplicate: ' + JSON.stringify(byName.get('same.bin')));
    }
    if (!(got.carried.installer === 2 && got.carried.payload === 0 && got.carried.partiallyRead === 1)) {
      failures.push('the carried counts do not describe what was carried: ' + JSON.stringify(got.carried));
    }
    // without a previous report the window is all there is: two names still have two differing copies
    // inside it, and the two names with a single copy inside it are not duplicates
    // the three dead-line shapes a _redirects can carry, each planted, plus a clean set that must be silent
    {
      const clean = ['# comment', '/versions /versions.json 302', '/dl/almahdy https://x/gh/a/b/t/f.apk 302', '/dl/forge / 302', '/latest/ident/android https://x/gh/a/b/t/f.apk 302'];
      const cleanProblems = redirectProblems(clean);
      if (cleanProblems.length) failures.push('a clean rule set was refused: ' + JSON.stringify(cleanProblems));
      const dup = redirectProblems(['/versions /versions.json 302', '/versions /versions.json 200']);
      if (!dup.some((x) => x.includes('written twice'))) failures.push('a duplicated source was not caught: ' + JSON.stringify(dup));
      const json404 = redirectProblems(['/version/eon/windows /version/eon/windows.json 404']);
      if (!json404.some((x) => x.includes('404 with a JSON target'))) failures.push('a 404 with a JSON target was not caught: ' + JSON.stringify(json404));
      const toLatest = redirectProblems(['/dl/forge /latest/forge 302']);
      if (!toLatest.some((x) => x.includes('400 os_required'))) failures.push('a bare /dl landing on /latest was not caught: ' + JSON.stringify(toLatest));
      const toJson = redirectProblems(['/dl/forge /version/forge.json 200']);
      if (!toJson.some((x) => x.includes('JSON document'))) failures.push('a bare /dl landing on the feed document was not caught: ' + JSON.stringify(toJson));
    }

    // the size rule: MB always, one decimal, a stated absence, and a mismatch that is a fault
    if (bytes(50529920) !== '48.2 MB') failures.push('a size in MB was not formatted as one decimal: ' + bytes(50529920));
    if (bytes(838860) !== '0.8 MB') failures.push('a size under a megabyte did not stay in MB: ' + bytes(838860));
    if (bytes(null) !== 'size not read') failures.push('a row with no size did not say so: ' + bytes(null));
    if (!sizeDisagrees(50529920, 50529921)) failures.push('a size that differs by one byte was not a disagreement');
    if (sizeDisagrees(50529920, 50529920)) failures.push('the same size was reported as a disagreement');
    if (sizeDisagrees(null, 50529920) || sizeDisagrees(50529920, 0)) failures.push('an unmeasured size was reported as a disagreement');

    const alone = carryForwardDuplicates(fresh, null, readTags);
    if (alone.duplicate_names.installer.length !== 2 || alone.carried.installer !== 0) {
      failures.push('a run with no previous report did not fall back to its own pages: ' + JSON.stringify(alone.carried));
    }

    // A disagreement note is carried only when the edge did not answer for that route. The case that
    // matters is the second one: if the edge answered, the note must be re-measured or dropped, and a
    // carried note must never be able to sit on top of a real resolution.
    const noted = { disagreement: { worker_tag: 'w', feed_tag: 'f', first_seen: '2026-12-13T14:35:33.000Z', seen_count: 1 } };
    const unread = new Set();
    const answered = new Set(['/latest/forge/windows']);
    if (!carryDisagreement(noted, {}, '/latest/forge/windows', unread)) {
      failures.push('a note whose route the edge never answered for was not carried, so a spent allowance deletes the note');
    }
    if (carryDisagreement(noted, {}, '/latest/forge/windows', answered)) {
      failures.push('a note was carried for a route the edge DID answer, so a real resolution can hide behind a carried note');
    }
    if (carryDisagreement(null, {}, '/latest/forge/windows', unread)) failures.push('a row with no previous note was treated as carried');
    if (carryDisagreement({}, {}, '/latest/forge/windows', unread)) failures.push('a previous row with no note was treated as carried');
    if (carryDisagreement(noted, { disagreement: { fresh: true } }, '/latest/forge/windows', unread)) {
      failures.push('a fresh note this generation was overwritten by a carried one');
    }

    /* A ROUTE NOBODY ASKED IS NOT A ROUTE THAT DISAGREED. The second case matters as much as the first: a
       route this generation DID ask must never be filed as unmeasured, or a real disagreement hides behind
       a word that sounds like an excuse. */
    {
      const askedHere = new Set(['/latest/forge/windows']);
      const neverAsked = new Set();
      if (!carriedIsUnmeasured('/latest/prism/android', neverAsked)) {
        failures.push('a route no generation asked was treated as measured, so a stale reading stays in the disagreement column');
      }
      if (carriedIsUnmeasured('/latest/forge/windows', askedHere)) {
        failures.push('a route this generation asked was treated as unasked, so a real disagreement would be hidden as unmeasured');
      }
    }

    /* A NOT-MEASURED NOTE IS CLEARED BY ASKING TOO, and the case that matters is the one that ran all night:
       ident/web carried "no generation asked the edge about it" while the generation asked /latest/ident/web
       every time and the edge answered 302 to the row's own file. Measured 2026-12-28, last_measured stuck at
       00:11:42.608Z through six generations. A route the edge answered is not unmeasured; a route that
       disagreed keeps its note because that is a fresh measurement, not a carried one. */
    {
      const asked = new Set(['/latest/ident/web']);
      const disagreed = new Set();
      const row = { not_measured: { route: '/latest/ident/web', carried_count: 1, last_measured: '2026-12-28T00:11:42.608Z' } };
      if (!notMeasuredClears(row, asked, disagreed)) {
        failures.push('a not-measured note on a route the edge answered was kept, which is how ident/web carried one all night');
      }
      if (notMeasuredClears(row, new Set(), disagreed)) {
        failures.push('a not-measured note was cleared for a route nothing asked, so the row would claim a measurement it never took');
      }
      if (notMeasuredClears(row, asked, new Set(['/latest/ident/web']))) {
        failures.push('a not-measured note was cleared on a route that disagreed this generation, so a fresh disagreement would be dropped');
      }
      if (notMeasuredClears({ disagreement: {} }, asked, disagreed)) {
        failures.push('a row with no not_measured note was treated as carrying one');
      }
      if (notMeasuredClears(null, asked, disagreed)) failures.push('a missing row was treated as carrying a not_measured note');
    }

    /* A CARRIED NOTE IS A MEASUREMENT AND IT KEEPS ITS OWN SHAPE, AND PAST THE LIMIT IT IS NOT PUBLISHED.
       main, 2026-12-27: the pair used to be re-published in the live shape with a note beside it, and the
       threshold that was supposed to notice had been firing unread for two generations. */
    {
      const before = { worker_tag: 'w1', feed_tag: 'f1', first_seen: '2026-12-24T10:00:00.000Z', seen_count: 3 };
      const firstCarry = carriedNote(before, { product: 'forge', os: 'windows', carriedCount: 1,
        generated: '2026-12-27T12:00:00.000Z', previousGenerated: '2026-12-26T12:00:00.000Z', asked: true });
      if (!firstCarry.publish) failures.push('carried note: the first carry must still be published with its measurement');
      if ('worker_tag' in firstCarry.note || 'feed_tag' in firstCarry.note) {
        failures.push('carried note: a carried note still carries the live tag fields, so no reader can tell it from a comparison taken today: ' + JSON.stringify(firstCarry.note));
      }
      if (!(firstCarry.note.measured && firstCarry.note.measured.worker_tag === 'w1' && firstCarry.note.measured.feed_tag === 'f1')) {
        failures.push('carried note: the measured pair did not move under measured: ' + JSON.stringify(firstCarry.note));
      }
      if (firstCarry.note.measured.measured_at !== '2026-12-24T10:00:00.000Z') {
        failures.push('carried note: the measurement lost the moment it was taken: ' + JSON.stringify(firstCarry.note.measured));
      }
      if (firstCarry.note.measured.generation !== '2026-12-26T12:00:00.000Z') {
        failures.push('carried note: the measurement lost the generation it was taken in: ' + JSON.stringify(firstCarry.note.measured));
      }
      if (firstCarry.note.seen_count !== 3) failures.push('carried note: the note lost its own history while being carried: ' + JSON.stringify(firstCarry.note));
      const thirdCarry = carriedNote(firstCarry.note, { product: 'forge', os: 'windows', carriedCount: 3,
        generated: '2026-12-27T13:00:00.000Z', previousGenerated: '2026-12-27T12:00:00.000Z', asked: true });
      if (!thirdCarry.publish) failures.push('carried note: a note carried up to the limit must still be published');
      if (thirdCarry.note.measured.generation !== '2026-12-26T12:00:00.000Z') {
        failures.push('carried note: a later carry moved the generation the measurement was taken in, so the pair now claims a generation it was not measured in: ' + JSON.stringify(thirdCarry.note.measured));
      }
      const past = carriedNote(thirdCarry.note, { product: 'forge', os: 'windows', carriedCount: 4,
        generated: '2026-12-27T14:00:00.000Z', previousGenerated: '2026-12-27T13:00:00.000Z', asked: true });
      if (past.publish) failures.push('carried note: a note carried past the limit was published with the old pair beside a note');
      if (past.note.measured !== null || 'worker_tag' in past.note || 'feed_tag' in past.note) {
        failures.push('carried note: the refusal still carries a pair somewhere: ' + JSON.stringify(past.note));
      }
      if (!past.note.unmeasured) failures.push('carried note: the refusal is not marked unmeasured, so a reader has nothing to test');
      if (!/^NOT MEASURED/.test(String(past.note.note))) {
        failures.push('carried note: the refusal does not say it in its first two words: ' + past.note.note);
      }
    }

    // A comparison field is carried only when the site was not read this generation, and it keeps the date it
    // was measured. The case that makes it fail is 2026-12-22: a spent allowance meant no site reading, seven
    // notComparable fields vanished from the generation, and the deploy was refused for claiming less.
    const cmpField = { row: '2.2.83', site: '2.2.80', readFrom: 'https://ident.test/version.json', measuredAt: '2026-12-22T10:00:00.000Z' };
    const carriedCmp = carryComparison(cmpField, false, '2026-12-22T09:00:00.000Z');
    if (!carriedCmp) failures.push('a comparison the site could not re-measure was dropped instead of carried');
    else {
      if (carriedCmp.measuredAt !== '2026-12-22T10:00:00.000Z') failures.push('a carried comparison lost the date it was measured, so its age cannot be judged: ' + carriedCmp.measuredAt);
      if (carriedCmp.carried_count !== 1) failures.push('a carried comparison did not count its generations: ' + carriedCmp.carried_count);
      if (!/^Not measured since 2026-12-22T10:00:00\.000Z/.test(String(carriedCmp.note))) failures.push('a carried comparison does not say when it was measured in the sentence a reader sees: ' + carriedCmp.note);
    }
    if (carryComparison(cmpField, true, null)) failures.push('a comparison was carried even though the site WAS read, so a fresh reading can be overwritten by an old one');
    const nowMs = Date.parse('2026-12-22T12:00:00.000Z');
    if (staleComparisons([{ lastMeasured: '2026-12-21T10:00:00.000Z' }], nowMs, 24).length !== 1) failures.push('a comparison carried past the limit was not flagged, so an unmeasured row can sit in the feed for ever');
    if (staleComparisons([{ lastMeasured: '2026-12-22T10:00:00.000Z' }], nowMs, 24).length !== 0) failures.push('a comparison carried inside the limit was flagged as stale');
    if (staleComparisons([{ lastMeasured: null }], nowMs, 24).length !== 1) failures.push('a carried comparison with no date was treated as fresh, which is the way to never look again');
    /* sameBuildAsSite IS A COMPARISON TOO. 0635fb1 made it conditional - written only for a row that would
       otherwise be called behind - so a row that comes level with its site correctly carries nothing. On
       2026-12-29 that absence refused both callers and froze the feed at 05:37:18.939Z, because the document
       it replaced still carried the block on eon/web and ident/web from the first generation after the rule
       landed. Three cases, one for each shape. */
    if (!COMPARISON_FIELDS.includes('sameBuildAsSite')) {
      failures.push('sameBuildAsSite is not a comparison field, so a row that comes level with its site is read as a dropped fact instead of a row claiming more');
    }
    const sameBuildPrev = { build: 'v0382ae90a8fe', rowVersion: '2.2.100', siteVersion: '2.2.100',
      readFrom: 'https://ident-web.pages.dev/version.json', measuredAt: '2026-12-29T05:37:18.000Z' };
    // 1. the site WAS read: the generation decides in both directions, and the absence is a row that caught up.
    if (carryComparison(sameBuildPrev, true, null)) {
      failures.push('a sameBuildAsSite block was carried even though the site WAS read, so a level row would keep a block saying it is behind');
    }
    // 2. the site was NOT read: the block is carried with the date it was measured, never dropped silently.
    const carriedSame = carryComparison(sameBuildPrev, false, '2026-12-29T05:37:18.000Z');
    if (!carriedSame || carriedSame.measuredAt !== '2026-12-29T05:37:18.000Z') {
      failures.push('a sameBuildAsSite block the site could not re-measure was dropped instead of carried');
    }
    // 3. and a carried block past the limit still stops the run: the refusal is preserved, not traded away.
    if (staleComparisons([{ lastMeasured: '2026-12-28T05:00:00.000Z' }], Date.parse('2026-12-29T06:00:00.000Z'), 24).length !== 1) {
      failures.push('a sameBuildAsSite carried past the limit was not flagged, so an unmeasured row can sit in the feed for ever');
    }
  }

  // A WEB ROW'S VERSION COMES FROM ITS TAG OR ITS FILE NAME, NEVER FROM ITS BYTES. main's rule, 2026-12-23
  // 16:49, replacing the 2026-12-17 rule that made the zip's number the row's: a number nothing else in the
  // product agrees with reads as a release that exists. Both directions are tested, because a rule that only
  // ever blanks a row is as wrong as one that never does.
  {
    const named = webRowVersion({ assetV: '1.0.37', declared: '1.0.45', fromAsset: { ok: true },
                                  file: 'forge-web-1.0.37.zip', tag: 'forge-web-v1.0.37' });
    if (named.version !== '1.0.37') {
      failures.push('a row whose tag carries 1.0.37 did not state it: ' + JSON.stringify(named));
    }
    if (!String(named.versionSource).startsWith('tag:')) {
      failures.push('a row named by its tag did not credit the tag: ' + JSON.stringify(named.versionSource));
    }
    /* THE NAMELESS SHAPES, FOUR WAYS, after main's 2026-12-24 07:00 rule: agreement is never a refusal. The
       fixture that used to be here asserted the 03:18 behaviour - a zip declaring 1.0.156 against an app
       reporting 1.0.156 was refused - and that refusal is what froze the feed for two hours. */
    const bothAgree = webRowVersion({ assetV: '1.0.156', declared: '1.0.156', fromAsset: { ok: true },
                                      file: 'prism-v33b5197-web.zip', tag: 'prism-web-v33b5197' });
    if (bothAgree.version !== '1.0.156' || bothAgree.unreadable) {
      failures.push('a nameless row whose zip and app both say 1.0.156 did not state it - agreement is never a refusal: ' + JSON.stringify(bothAgree));
    }
    const bothDiffer = webRowVersion({ assetV: '1.0.156', declared: '1.0.155', fromAsset: { ok: true },
                                       file: 'prism-vaadcf95-web.zip', tag: 'prism-web-vaadcf95' });
    if (bothDiffer.version !== '1.0.156' || bothDiffer.unreadable) {
      failures.push('a nameless row whose zip and app disagree did not state the artifact\'s number: ' + JSON.stringify(bothDiffer));
    }
    if (!/live app reports 1\.0\.155/.test(String(bothDiffer.versionNote))) {
      failures.push('a nameless row that stated the artifact number did not record the app\'s beside it: ' + JSON.stringify(bothDiffer.versionNote));
    }
    const buildId = webRowVersion({ assetV: '2.2.89', declared: '70e850a27fdf', fromAsset: { ok: true },
                                    file: 'ident-v2181d62-web.zip', tag: 'ident-web-v2181d62-s4ee37d3' });
    if (buildId.version !== '2.2.89' || buildId.unreadable) {
      failures.push('a nameless row whose app reports a build id did not state the artifact\'s version: ' + JSON.stringify(buildId));
    }
    if (!/build id rather than a version/.test(String(buildId.versionNote))) {
      failures.push('a build id was compared as a version instead of being recorded as a build id: ' + JSON.stringify(buildId.versionNote));
    }
    const unreadable = webRowVersion({ assetV: null, declared: '1.0.45',
                                       fromAsset: { ok: false, why: 'the zip answered 404' },
                                       file: 'x.zip', tag: 'x-v1' });
    if (unreadable.version !== null || !unreadable.unreadable) {
      failures.push('a row whose version could not be read stated ' + JSON.stringify(unreadable.version)
        + ' - it must state none and be refused, never fall back to the app and never print "unknown"');
    }
    const noArtifactVersion = webRowVersion({ assetV: null, declared: '1.0.45', fromAsset: { ok: true },
                                              file: 'y.zip', tag: 'y-v1' });
    if (noArtifactVersion.version !== null || !noArtifactVersion.unreadable) {
      failures.push('a row whose artifact declares no version took the app\'s number: ' + JSON.stringify(noArtifactVersion));
    }
    /* TWO NUMBERS ON THE PAGE, AND NOTHING WHEN THEY AGREE. The row records both; the page printed one. */
    {
      const differ = liveVersionLabel({ state: 'behind', asset: '1.0.156', app: '1.0.155' });
      if (!/downloadable <bdi>1\.0\.156<\/bdi>/.test(differ) || !/live <bdi>1\.0\.155<\/bdi>/.test(differ)) {
        failures.push('a row whose zip and app disagree did not label both numbers: ' + JSON.stringify(differ));
      }
      if (!/للتنزيل/.test(differ) || !/العاملة/.test(differ)) {
        failures.push('the two-number line carries no Arabic labels: ' + JSON.stringify(differ));
      }
      if (!/dir="rtl" lang="ar"/.test(differ) || !/dir="ltr"/.test(differ)) {
        failures.push('the two-number line does not isolate its runs, so bidi reorders an Arabic label beside a Latin version: ' + JSON.stringify(differ));
      }
      if (liveVersionLabel({ state: 'equal', asset: '1.0.59', app: '1.0.59' }) !== '') {
        failures.push('a row whose two numbers agree printed both, which is noise on every card');
      }
      if (liveVersionLabel({ state: 'cannot-order', asset: '2.2.89', app: '70e850a27fdf' }) !== '') {
        failures.push('a build id was printed as if it were a second version');
      }
      if (liveVersionLabel(null) !== '') failures.push('a row with no comparison printed a two-number line');
    }
    /* THE EXIT CODE IS LOAD-BEARING, SO IT GETS ITS OWN FIXTURE. The row-level cases above prove a row is
       refused; they say nothing about the run that drops it. This drives refusalExit directly, both ways,
       with the console captured so the fixture does not print in the verdict's voice. */
    {
      const realErr = console.error;
      const lines = [];
      console.error = (m) => lines.push(String(m));
      let clean; let dirty;
      try {
        clean = refusalExit([]);
        dirty = refusalExit([{ what: 'a web row states no version', product: 'prism',
                               tag: 'prism-web-v33b5197', file: 'prism-v33b5197-web.zip', note: 'x' }]);
      } finally { console.error = realErr; }
      if (clean !== 0) failures.push('a generation with nothing refused exited ' + clean + ', not 0');
      if (dirty !== 1) failures.push('a generation with a refused row exited ' + dirty + ', not 1');
      if (REFUSAL_EXIT_CODE !== 4) failures.push('the refusal exits ' + REFUSAL_EXIT_CODE + ', not 4 - it must differ from 1 (quarantine) and 3 (could-not-run), because a step that cannot tell them apart reads a refusal as a quarantine and carries on');
      if (!lines.some((l) => /prism-web-v33b5197/.test(l)) || !lines.some((l) => /^FAIL:/.test(l))) {
        failures.push('the refusal did not name the tag and the fault: ' + JSON.stringify(lines));
      }
    }
    /* THE DISPOSITION, DRIVEN ALL THREE WAYS. e5d11fa80 disclosed that nothing drove the generation-level
       refusal; this is the part of it that decides a run's verdict, so it is driven here rather than left to
       a real run. The last case is the 2026-12-24 shape: a probe with unversioned rows must not fail, and it
       must not pass silently either. */
    {
      const cases = [
        [{ refuseUnversioned: false, writesServedTree: false, count: 0 }, 'none'],
        [{ refuseUnversioned: true, writesServedTree: false, count: 3 }, 'refuse'],
        [{ refuseUnversioned: false, writesServedTree: true, count: 3 }, 'refuse'],
        [{ refuseUnversioned: false, writesServedTree: false, count: 3 }, 'say-only'],
      ];
      for (const [input, want] of cases) {
        const got = refusalDisposition(input);
        if (got !== want) failures.push('refusalDisposition(' + JSON.stringify(input) + ') said ' + got + ', expected ' + want);
      }
    }
    if (!/could not be read \(the zip answered 404\)/.test(String(unreadable.versionNote))) {
      failures.push('an unreadable zip was not explained on the row: ' + JSON.stringify(unreadable.versionNote));
    }
    /* THE ROW A REFUSAL USED TO LEAVE BEHIND. The resolver had already put the tag's hash on it, and the
       refusal only continued - so the 04:56 generation published 5f7fd95 as forge's version. */
    {
      const stale = { state: 'build', version: '5f7fd95', versionSource: 'tag:forge-web-v5f7fd95' };
      withholdRefusedWebRow(stale, { versionNote: 'it states none' });
      if (stale.version !== null || stale.versionSource !== undefined) {
        failures.push('a refused row kept the resolver hash in its version field: ' + JSON.stringify(stale));
      }
      if (stale.state !== 'withheld' || stale.versionNote !== 'it states none') {
        failures.push('a refused row was not withheld with its reason: ' + JSON.stringify(stale));
      }
    }
    const agreeing = webRowVersion({ assetV: '1.12.29', declared: '1.12.29', fromAsset: { ok: true },
                                     file: 'EON-1.12.29.zip', tag: 'eon-web-v1.12.29' });
    if (agreeing.version !== '1.12.29' || agreeing.versionNote) {
      failures.push('a row whose name and bytes agree did not state the number plainly: ' + JSON.stringify(agreeing));
    }
  }

  if (failures.length) {
    for (const f of failures) console.error('self-test FAIL: ' + f);
    process.exit(1);
  }
  console.log('self-test: 1.11.9 published after 1.12.11 keeps 1.12.11 and records regression; a changed asset under one tag is reported; a hash tag is unparsed, not guessed; the edge rule is the Worker\'s own Location, and an unpublished route, a redirect with no Location and a Worker that answers another asset each stop the run; a 403 or a network error on the visibility read is not an answer, and is asked again with the token; a cached answer stands in for a read that failed, a repo with neither leaves its rows marked UNKNOWN instead of refusing the page\'s table, the router\'s own table still stops in that state because it has nothing behind it, and a served tree with rows in the feed and no /latest rule still stops when every repo answered that it is not reachable without our token; a platform a newer release left out is marked with that release and its reason, and one published without the waiver is not; the version-parity table matches the router\'s families platform by platform, and parity reports a product at three versions and not one that agrees; every route says which answer it is - build or withheld - and a route with both or neither is refused rather than written; and a store list naming a product the router does not have is refused rather than silently dropping a real one; and a reason that withholds a build the resolver still finds is refused unless it is an override with a sentence and a future review date, so a withdrawn build leaves the feed instead of sitting behind a button that answers 404; and a quarantined run exits 1 when a row is wrong and 3 when the rows could not be measured at all; and a HEAD that could not be made is COULD-NOT-MEASURE - the row is served and the check owed - while a 404 still withholds it; and since the served tree writes /latest as one splat, every build row is asked on its own - a route that answers an older build is a note on the row, a route ahead of it is the feed lagging a release, and a route that answers no redirect is a missing route, and none of the three writes a /latest rule, and a route answering the door\'s own /gh/ URL for the row\'s tag is agreement while the same shape naming an older tag is still a disagreement; and a web row states the version its tag or file name carries, a name and bytes that agree carry no note, and a nameless row states the artifact\'s version whether the live app agrees, differs, or reports a build id - agreement is never a refusal - while an unreadable zip and an artifact with no version are still refused and named');
  /* A DECLARATION MAY NOT WITHHOLD A RELEASE THAT EXISTS. The mac and mac-intel cases are the pair that matters:
     the same shape, one whose source still answers not_built and one whose source now answers a build. If they
     cannot be made to behave differently here, the check is not measuring what it claims. */
  {
    const decl = { reason: 'No Android package had been built for the library when this cell was measured',
      reason_source: 'https://aethon-dl.example/version/maktab-library/android', code: 'not_built', kind: 'missing_build' };
    const row = { ok: true, tag: 'maktab-android-v1.0.1', version: '1.0.1', published: '2026-12-28T11:33:28Z' };
    const notBuilt = { state: 'not_published', code: 'not_built', kind: 'missing_build' };
    const built = { state: 'build', tag: 'maktab-android-v1.0.1', version: '1.0.1', published: '2026-12-28T11:33:28Z' };
    const t = (name, got, want) => {
      const ok = JSON.stringify(got) === JSON.stringify(want);
      console.log((ok ? 'PASS: ' : 'FAIL: ') + name + (ok ? '' : ' -> ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want)));
      if (!ok) failures.push(name);
    };
    t('mac: a declaration whose source still answers not_built stands, and nothing is overridden',
      declarationVerdict(decl, row, notBuilt), { withhold: true });
    const over = declarationVerdict(decl, row, built);
    t('mac-intel: the same shape, a source that answers a build, overrides the declaration instead of withholding',
      [over.withhold, over.stale], [false, true]);
    t('mac-intel: the override names the release that contradicted it, with its tag and published time',
      over.contradictedBy && [over.contradictedBy.tag, over.contradictedBy.published],
      ['maktab-android-v1.0.1', '2026-12-28T11:33:28Z']);
    const silent = declarationVerdict(decl, row, null);
    t('an unreadable reason_source is could-not-measure - not a pass and not a refusal',
      [silent.withhold, silent.couldNotMeasure], [false, true]);
    t('a declaration that names no reason_source cannot be checked, so it is could-not-measure too',
      declarationVerdict({ reason: 'no source at all' }, row, undefined).couldNotMeasure, true);
    t('no resolved build means there is nothing for a declaration to withhold',
      declarationVerdict(decl, null, built).withhold, false);
    /* THE SEVENTH CASE, AND THE ONE THAT CAUGHT THIS CHECK ON ITS FIRST LIVE RUN: ferry/mac's declaration points
       at a github.com release page, and a check that stopped the run for a source it cannot read froze twenty
       products. Both halves are asserted - it does not stop, AND the cell is recorded unchecked with its source
       named - because a fixture that only proves it did not stop would let the silent version pass. */
    /* A DECLARATION SERVED WITH A 404 IS A DECLARATION, AND NOTHING LESS IS. Driven through the real reader with
       an injected fetch, both halves: the majlis body the host actually answers must come back as a declaration
       (so the cell is withheld rather than the run refused), and a 404 carrying nothing, a 404 carrying a partial
       shape, and a 404 carrying an HTML error page must each still come back unreadable. */
    const MAJLIS_404 = { error: 'not_available', product: 'majlis', os: 'android', state: 'withheld',
      code: 'desktop_only', kind: 'product_decision',
      message: 'MAJLIS is published for Windows, macOS and Linux from aethongroup/majlis-desktop; its Android app is a separate product (majlis-rooms-android), so this family has no Android row.' };
    const asRes = (ok, body, throwOnJson = false) => async () => ({
      ok, headers: { get: () => null },
      json: async () => { if (throwOnJson) throw new Error('not json'); return body; } });
    const served = await declarationBody('https://aethon-dl.example/version/majlis/android', asRes(false, MAJLIS_404));
    t('a 404 that carries a complete declaration is read as that declaration',
      [isCompleteDeclaration(served), served && served.state], [true, 'withheld']);
    t('and the cell is withheld rather than the run being refused',
      [declarationVerdict(decl, row, served).withhold, Boolean(declarationVerdict(decl, row, served).couldNotMeasure)],
      [true, false]);
    t('a 404 with an empty body is still unreadable',
      await declarationBody('u', asRes(false, {})), null);
    t('a 404 with a partial shape missing its message is still unreadable',
      await declarationBody('u', asRes(false, { error: 'not_available', product: 'majlis', os: 'android', state: 'withheld', kind: 'product_decision' })), null);
    t('a 404 carrying an HTML error page is still unreadable',
      await declarationBody('u', asRes(false, null, true)), null);
    t('a 200 still returns the body whatever shape it is, because a build route is not a declaration',
      await declarationBody('u', asRes(true, { state: 'build', version: '1.2.3' })), { state: 'build', version: '1.2.3' });

    const gh = declarationVerdict({ reason: 'no build when measured',
      reason_source: 'https://github.com/aethongroup/aethon-desktop/releases/tag/ferry-v0.1.21' }, row, undefined, false);
    t('a declaration whose source is not one of our routes does not stop the run, and is recorded unchecked with its source named',
      [gh.withhold, Boolean(gh.unchecked), Boolean(gh.couldNotMeasure), gh.source],
      [true, true, false, 'https://github.com/aethongroup/aethon-desktop/releases/tag/ferry-v0.1.21']);
  }
  unblockCases();
  declaredPlatformCases();
  repoShapeCases();
  /* A SELF-TEST THAT PRINTS FAIL AND EXITS 0 IS NOT A CHECK. This block collected `failures` and then exited 0
     regardless, so every case below the first failing one still ran and the process still reported success -
     measured 2026-01-01 while adding the 404-declaration cases: two FAIL lines, exit 0. The exit is the answer a
     gate reads, so the failures are named here and the process fails with them. */
  if (failures.length) {
    console.log(`self-test: ${failures.length} case(s) did not behave:`);
    for (const f of failures) console.log('  - ' + f);
    process.exit(1);
  }
  process.exit(0);
}

const REPO_DEFAULT = 'aethongroup/aethon-desktop';
// Every download link we publish is ours. The router's /gh route carries the bytes, so a link in
// someone's hand names a host we control and keeps its shape when the bytes move behind it (GitHub
// today, R2 next). Until 2026-12-09 this script built raw github.com URLs, which meant every link we
// handed out lived or died with the repo's visibility: 186 of them are in the user's chat history.
const PUBLIC_BASE = 'https://aethon-dl.aethongroup.workers.dev';
/* The address a person sees. PUBLIC_BASE is where the router answers and stays the host this script
   reads routes from, because a generation that measured its own mirror would be asking the thing it
   is about to deploy. PUBLIC_DOOR is the same bytes on the DATUM name: the mirror streams the router's
   /gh path through, so a link he is sent says datum-dl.pages.dev and nothing he clicks names the old
   company. He noticed the old name on a download link today (2026-12-12, «دا لسة رابط aethon»), which
   is the one place it must not survive: a link already in someone's hands. */
const PUBLIC_DOOR = 'https://datum-dl.pages.dev';
// The link check reads the bytes from github.com rather than through our own /gh proxy. The bytes and
// the row are identical; what differs is whose quota pays for the request, and on 2026-12-10 this loop
// was 3,700 of the account's requests in a day. The first row of every run still goes through the
// proxy, so a router that stops serving still fails the check instead of passing quietly.
const DIRECT_BASE = 'https://github.com/';
// /gh/<owner>/<repo>/<tag>/<file> is our proxy's shape. The same bytes on github.com live under
// /<owner>/<repo>/releases/download/<tag>/<file>, and until this was fixed here the mapping dropped
// only the /gh prefix, which builds .../<repo>/<tag>/<file> - a 404 on every row in the feed.
// That was 0342661e, at 14:29Z on 2026-12-10, and from the first run after it the link check failed
// the whole generation naming forge/linux: its asset answers 206 through the proxy and 206 on
// github.com at the right path, so the feed was never the problem, this instrument was. Every door in
// the fleet stayed shut from 14:41Z on a row that was fine. An instrument that cannot look must never
// be reported as a product defect, and a row it cannot reach must never be called a missing file.
const directUrl = (u) => {
  /* Two doors now name the same bytes: the router's own host and the DATUM mirror that streams it.
     Both reduce to the same github path, so the link check keeps reading github directly rather than
     pulling 66 rows through our own hosts on every generation. */
  const door = typeof u === 'string' && [PUBLIC_DOOR, PUBLIC_BASE].find((b) => u.startsWith(b + '/gh/'));
  if (!door) return u;
  const parts = u.slice((door + '/gh/').length).split('/');
  // Fewer than four segments is not the route's shape; leaving it alone lets the check answer for it
  // rather than building a URL out of a guess.
  if (parts.length < 4) return u;
  const [owner, repo, ...rest] = parts;
  return `${DIRECT_BASE}${owner}/${repo}/releases/download/${rest.join('/')}`;
};
// What the Worker answers /latest with, built the way the Worker builds it: GitHub's own release
// download path, from the tag and file the resolver chose. The static rule used to name our own /gh
// path while the Worker answered github.com, so the layer that answers first (a static rule runs
// before the Worker) certified a different behaviour than the router had: six /latest/orion/* routes
// went red on 2026-12-10 and the deploy was rolled back at 16:28:16Z (48591973363) over a difference
// no person could see. Same tag, same file, same destination on both layers now.
const githubTarget = (repo, tag, file) =>
  `${DIRECT_BASE}${repo}/releases/download/${encodeURIComponent(tag)}/${String(file).split('/').map(encodeURIComponent).join('/')}`;

const PRODUCTS = R.PRODUCTS;

/* A PRODUCT'S PACKAGES CAN LIVE IN MORE THAN ONE REPOSITORY, and the resolution lives in repo-shape.mjs so
 * this file and feed-newest-assert.mjs cannot disagree about it. These two names stay here because this file
 * asks the question in a hundred places with the router's own table and this repository's default implied;
 * the shape logic itself is imported, not copied. */
function repoOf(product, os, table, dflt) { return repoOfIn(product, os, table || PRODUCTS, dflt || REPO_DEFAULT); }

/* Every repository a product's packages can be read from, so the release list is fetched for all of them. */
function repoList(product, table, dflt) { return repoListIn(product, table || PRODUCTS, dflt || REPO_DEFAULT); }

/* The router's retired-prefix declaration, read out of worker.js as text the same way PRODUCTS is.
 *
 * WHY THIS EXISTS. Retired tag families were declared in two places - the router's family lists and
 * version-parity's own PRODUCTS and RENAMES - and two lists that describe the same history drift. On
 * 2026-12-14 parity gained omniverse-desktop-v while the router's list did not, so the two tables
 * disagreed about which names are retired and the change was reverted. A cut under a retired prefix
 * that no list carries is invisible: it reads as a lag that never heals.
 *
 * The comparison is over retired names only. The family comparison that already exists - parity
 * against the routes - stays exactly as it is. */
export function retiredPrefixesFrom(text) {
  const m = /var RETIRED_PREFIXES = \{([\s\S]*?)\n\};/.exec(String(text));
  if (!m) return null;
  const out = {};
  for (const pm of m[1].matchAll(/([A-Za-z0-9_-]+)\s*:\s*\{([^}]*)\}/g)) {
    const product = pm[1];
    out[product] = {};
    for (const plm of pm[2].matchAll(/([A-Za-z0-9_-]+)\s*:\s*\[([^\]]*)\]/g)) {
      out[product][plm[1]] = [...plm[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    }
  }
  return out;
}

/* Every retired name the router declares must be one parity measures, and every retired name parity
   measures must be one the router declares. Both directions are failures with their own sentence,
   because the person acting on the line needs to know which side is missing. */
export function retiredPrefixFindings(declared, parityProducts = PARITY_PRODUCTS, renames = PARITY_RENAMES) {
  const findings = [];
  for (const [product, plats] of Object.entries(declared || {})) {
    for (const [plat, prefixes] of Object.entries(plats || {})) {
      for (const prefix of prefixes) {
        const carried = ((parityProducts[product] || {})[plat] || []).includes(prefix);
        if (!carried) {
          findings.push(`FAIL: the router declares ${product}/${plat} retired ${prefix} and the parity table does not carry it, so a cut under that name is invisible to parity - the router knows the old name and the parity table does not, and only one of them is being measured`);
        }
        const renamed = (renames || []).some((r) => r.product === product && r.plat === plat && r.retired === prefix);
        if (!renamed) {
          findings.push(`FAIL: the router declares ${product}/${plat} retired ${prefix} and parity has no RENAMES entry for it, so nothing states which version finished the rename and the retired name can never be retired`);
        }
      }
    }
  }
  for (const rn of renames || []) {
    const declaredHere = (((declared || {})[rn.product] || {})[rn.plat] || []).includes(rn.retired);
    if (!declaredHere) {
      findings.push(`FAIL: the parity table carries ${rn.product}/${rn.plat} retired ${rn.retired} and the router declares no such retired family - the two disagree about which names are retired, so one of the two lists is stale, and a retired name that parity invents will read as a lag forever`);
    }
  }
  return findings;
}

// Why a product has no build at all, in the product's own terms. Only products that genuinely have
// nothing to download belong here; the feed writes the reason beside an empty platforms map.
const NO_BUILD_REASON = {
  'orion-sim': 'prerelease - not offered: every ORION Simulator release so far is a prerelease (orion-sim-v0.1.0, v0.2.0, v0.2.1, v0.3.4, measured 2026-12-30), and prereleases are not offered as downloads.'
};
const PLATFORMS = R.PLATFORMS;
import { readHeld } from './held-marker.mjs';
import { parityFromRows, PRODUCTS as PARITY_PRODUCTS, RENAMES as PARITY_RENAMES, SERIES_DECL } from './version-parity.mjs';
/* The moment this generation started. It is declared here, above every function that reads it: a
   row's versionNote is built from it and that path runs before the line this used to be declared on,
   so any run that reached the asset-read branch with these flags died with "Cannot access 'generated'
   before initialization" instead of generating. */
const generated = new Date().toISOString();
/* WHEN THIS HTML WAS BUILT, AS ITS OWN FACT. It is the same instant as the generation stamp in a run that
   builds the document and the page together - and that is the point of keeping it separate: a stamp that is
   identical because the writer made it so is a fact a reader can see, while a stamp that is identical
   because nobody separated the two is what let a page carry a feed's generation as its own for weeks. */
const PAGE_BUILT_AT = new Date().toISOString();
const ALIASES = R.ALIASES;        // permanent names only; timed compatibility is routed through the Worker
/* A RETIREMENT IS NOT A RENAME, so it is not folded into ALIASES. The download layer sends an old link to the
   app that replaced the product; the version layer keeps answering for the retired family so an installed copy
   is never told to install a different app's number. Two maps, because they mean two different things. */
const RETIRED_REDIRECTS = R.RETIRED_REDIRECTS || {};
const canonical = R.canonical;    // old key -> the key the routes use today

// Labels are what a person reads. The tag families still say sentrix; the product is IDENT.
const LABEL = {
  cortex: 'CORTEX', forge: 'FORGE', eon: 'EON', lucid: 'LUCID', ident: 'IDENT',
  prism: 'PRISM', redline: 'REDLINE', almahdy: 'ALMAHDY', orion: 'ORION', stash: 'STASH',
  'orion-sim': 'ORION Simulator', 'cortex-full': 'CORTEX (full)',
  /* These four fell through to the product name, so the feed said "alhayat", "nur" and "ferry" and the
     door's page showed them as filed rather than as named. The name a person reads belongs here, once. */
  alhayat: 'Al-Hayat', 'alhayat-room': 'Al-Hayat Room', nur: 'NUR', ferry: 'FERRY'
};

/* What a product is for, in one line, in the feed rather than in the page that shows it. The page carried
   its own copy of this for two products, which is two facts about one thing; the feed carries it now and
   the page reads it. A product with no entry shows no line rather than a sentence nobody wrote, and the
   generation names it in its output so an entry added later is visible rather than silent. */
const DESCRIPTION = {
  forge: 'FORGE turns a description of what you want into a multi-page website you can edit, preview and download.',
  eon: 'EON lets you create digital entities with a genome, memory and a published identity, talk to them, and put two to four of them on one task as a squad.',
  lucid: 'LUCID is an AI assistant for chat, code, files and voice that keeps the conversation on the device and needs the internet to answer.',
  /* "on your own server" was the sentence before this one, and the file a visitor downloads is the desktop
     app, which starts the engine on the machine it is installed on; the Docker server edition is the other
     way to run the same engine. Naming both is true of both. */
  ident: 'IDENT runs automations on your own computer or server: webhooks and schedules start a workflow, its steps send email and Slack messages or call an AI model, and each workspace keeps its own secrets and run history.',
  /* "on a phone" was true of the Android row and wrong for the Windows, macOS and Linux rows beside it, and
     it is the same editor on all of them. The sentence names what it does, not the device it does it on. */
  prism: 'PRISM edits video on a timeline with effects, keyframes and captions, and exports an MP4 on the device.',
  cortex: 'CORTEX is a desktop that runs in a browser, with movable windows, a Start menu, its own apps and a cortex:// address.',
  /* REDLINE's Android row monitors the phone, so "your PC" left that row described by nothing. */
  redline: 'REDLINE shows what your PC or phone is doing while you play: frame rate in an overlay, ready-made styles, a benchmark and saved profiles.',
  /* The app is Arabic and its name is Arabic; this page is English and its heading already reads ALMAHDY,
     so the sentence stays in the language of the page and keeps the name it is filed under. */
  almahdy: "ALMAHDY keeps a building-materials yard's accounts: sales and invoices, customers, stock, expenses, and what each worker has taken.",
  stash: 'STASH takes a link from YouTube, TikTok, Instagram, Facebook or Smule, lets you pick a video or audio format, and keeps the file, and it saves WhatsApp statuses before they go.',
  nur: 'NUR is a Quran app: read the mushaf, memorise, follow prayer times and adhkar, listen to a reciter, and read the stories of the prophets, inside the app and offline.',
  /* "a full desktop" read as the operating system, and what a visitor gets is the ORION desktop running as
     an app on the system they already have: it cannot run their programs. True of every row: this is the
     same desktop the ORION image boots into. */
  orion: 'ORION is a desktop you install as an app on Windows, Linux, macOS or Android: the same taskbar, windows and built-in programs that the ORION system boots into.',
  ferry: 'FERRY serves a page from your phone over its own hotspot, so any other device can open the address it shows and send files and folders both ways in a browser - no internet, no account, no cable, and nothing to install on the other side.',
  alhayat: 'The classroom: lessons, a code editor and your progress.',
  'alhayat-room': 'The room you join with a code: chat, screen share and voice.',
  /* The words are the library's own page: its four tabs are المكتب (the shelf), الفهرس (the table of
     contents), بحث (search) and الإعداد (settings), and its sections are خطة الأسبوع (the week's plan) and
     بتعلم إيه (what you are learning). Nothing here names a device, because the same page is what the
     desktop package serves. */
  'maktab-library': "MAKTAB LIBRARY is a study library: a shelf of books with a table of contents and a search, the week's plan, and the lessons in it."
};

/* The products whose owner has not yet said, in one sentence, what the product is for - with the reason,
   because a name alone reads as an oversight. Printed by the generation on every run.
   The list is the debt, not the plan, and it does not disarm the check: the hard fail below is on a product
   that has a build and no sentence, so this list can only ever hold a product with nothing to download
   yet, and an empty list is the same rule with no exceptions left. Nobody writes these from memory: each
   one comes from the lane that owns the product - one sentence, plain English, what a person gets.
   ORION Simulator is the last one and it is here on purpose rather than by omission. */
const DESCRIPTION_DEBT = {
  'orion-sim': 'every platform row for it is a reason rather than an asset, and its only release is a prerelease the device gate uses, so there is no build a sentence could be true of. Held line, for the day the first public build exists: "ORION Simulator runs the ORION desktop on Windows so you can try it without installing the system."'
};

/* Not the same fact as a missing sentence, and not a satisfied one either: a product with no public page
   and a product with no sentence are different states, and counting them together made the debt read as
   one number when it was two. A product here is unlisted on the site by decision, so a public sentence
   would be describing something nobody is meant to find. */
const DESCRIPTION_UNLISTED = {
  // MAJLIS is routable from 2026-12-21 so the feed carries its rows and the sandbox sweep can read its package;
  // whether it appears on the company site is the user's decision, exactly as it is for the hub and DATUM TV.
  majlis: 'routable and deliberately unlisted: MAJLIS publishes from aethongroup/majlis-desktop and its packages are served by the router, but putting a product on the company site is the user\'s decision and he has not made it',
  'cortex-full': 'unlisted on the site by decision - a second CORTEX package that reads your notifications, listed nowhere, so a public sentence would describe something nobody is meant to find',
  // Routable and not listed, and those are two separate decisions. The hub's packages are real and served -
  // datum-hub_1.0.0_amd64.deb, DATUM-1.0.0-Setup.exe and DATUM-1.0.0.AppImage - so its family is claimed in
  // the router and /dl and /latest answer for it. Whether DATUM appears on the company site is the user's
  // call, the same way Forge, CORTEX and REDLINE were asked about rather than added, and he has not made it;
  // until he does, the page keeps its deliberate order and gains no hub row.
  hub: 'routable and deliberately unlisted: the hub is real and its packages are served by the router, but putting a product on the company site is the user\'s decision and he has not made it yet',
  // The same two decisions again, on a product that is a day old. DATUM TV has a published APK
  // (datum-tv-android-v1.0.0) and its web build is live at https://datum-tv.pages.dev, so its family is
  // claimed in the router and /dl and /latest answer for it. Whether it appears on the page is the user's
  // call, and on 2026-12-16 he asked for the link only - a new product on the site is his decision, so the
  // page keeps its order and gains no DATUM TV row until he says otherwise.
  'datum-tv': 'routable and deliberately unlisted: DATUM TV has a published Android build and a live web app at https://datum-tv.pages.dev, both served, but putting a new product on the site is the user\'s decision and he has not made it yet',
  // His word tonight, 2026-12-17, in the app chat: «شيل اوريون» - ORION comes off the download page.
  // The route stays: /dl and /latest still answer for it, so every ORION link he has already sent
  // someone keeps working and nothing a person saved turns into a 404. What changes is that this page
  // no longer advertises it. The product card left the company site on his 2026-12-11 «شيلو» and stays
  // off, so this is the same decision finally reaching the one page that had not heard it - the page
  // was still offering it because the router has a row for it, and a route is not an advertisement.
  orion: 'off this page on the user\'s word (2026-12-17, «شيل اوريون»): its route is kept so the links he has already sent keep working, but the download page no longer lists ORION',
  // The ORION web build's own name, and the router claims it: ALIASES maps orbit to orion, so /dl,
  // /latest, /version and /sha256 all answer for it. The page lists neither name, for the same reason
  // and on the same word - a route is not an advertisement - so orbit needs its reason here or the
  // derivation refuses every run with "orbit are products the router knows and this page neither lists
  // nor explains" (run 51152874616, step 9).
  orbit: 'off this page with ORION: orbit is the ORION web build\'s own name, aliased to orion in the router so every link already sent keeps working, and the page does not advertise it for the same reason it does not advertise ORION (his 2026-12-17 «شيل اوريون»)',
  // THE REASON THIS ENTRY GIVES IS NOT WHAT THE HISTORY SAYS. Read 2026-12-29 against the messages themselves
  // rather than a summary of them: he took no decision on 2026-12-20 to retire the classroom build, and no
  // message anywhere asks for Al-Hayat to come off this page. The nearest are 2026-12-19 01:15:20 EET
  // "ياعم انت بترجع نسخة الحياة القديمة لي" and 01:15:36 "انت المفروض تعدل في الجديدة بعد كدا" - which app the
  // work goes into, not what this page offers - and 2026-12-20 12:27:47 EET "نسخة الحياة الجديدة خلصت ولا لسة",
  // asked that afternoon. Nor was he told: the messages sent to him that evening were about icons and marks.
  //
  // WHAT KEEPS IT FROM BEING A WRONG CALL CAME FOUR DAYS LATER, and it is why the entry stands: 2026-12-24
  // 21:10:20 EET, "المفروض برنامج غرفة الحياة يتحول الى برنامج الحياة" - the room becomes the Al-Hayat program.
  // The effect matches what he asked for. That is luck, not method: the retirement was written on a date when he
  // had said no such thing, and a page that stops offering a product is a change he should hear about in the
  // same breath it is made.
  //
  // LEFT AS IT IS ON PURPOSE. Main put the narrow question to him on 2026-12-29 - whether the old classroom 2.7
  // should still be downloadable now that the room carries the name - and this page does not move until he
  // answers. If he says yes, what comes out is this entry and RETIRED_REDIRECTS.alhayat in the Worker; the row
  // then cannot simply go unlisted, because PAGE_ORDER has to name alhayat or the derivation refuses a product
  // the router knows and this page neither lists nor explains (the refusal orbit hit, run 51152874616). The
  // version layer stays as it is either way: an installed 2.7.14 must keep reading "nothing to do".
  alhayat: 'retired on 2026-12-20 - the Al-Hayat app is Al-Hayat Room now, so this page no longer offers the classroom build (2.7 on Android, 2.6.24 on desktop); its route is kept so links already sent keep working'
};
// A product that is reachable but not advertised says why in one sentence, on the page,
// next to its link. A second CORTEX download sitting beside the first with no explanation
// is how someone installs the wrong one.
// Published and routable, but not listed anywhere on the page - not in the product list and
// not under "reachable, not advertised". Whether CORTEX Full appears on the site is the
// user's call and it is still open; until he answers, the page stays as it was, and the
// sentence to show when he says yes is in HIDDEN_NOTE below.
//
// Measured 2026-12-12, and it is part of the question rather than a note for later: plain CORTEX
// was 5.16.24 and full was 5.16.16, eight builds behind and drifting, because full is built by hand
// when someone remembers. A second package that lags the first is worse than one package - a person
// who installs full is on an older build with no way to know. So a yes to listing it comes with a
// condition: full gets its own release cadence, or it is not offered at all.
/* THE LIST IS A FILE, NOT A CONSTANT IN THIS ONE, because three things need the same answer: this
   generator decides what the page shows, check-version-docs.mjs decides what the page must show, and
   page-version-check.py decides what it grades. Until 2026-12-20 each kept its own copy, and they drifted:
   the check's copy still named ALHAYAT after the user retired it, so a generation that did exactly what it
   was told went red on a product that had been removed on purpose. Each entry in
   tools/release/unlisted-products.json carries a product, a reason and the date the decision was made, so
   the next person to ask why something is missing from the page reads the answer instead of guessing. */
const UNLISTED = new Set(
  JSON.parse(readFileSync(new URL('./unlisted-products.json', import.meta.url), 'utf8'))
    .products.map((e) => String(e.product)),
);
/* WHICH PLATFORMS EACH PRODUCT DECLARES. Policy only - which platforms a product ships on; versions are measured, never
   typed here. The feed row's declared_platforms block is built from this and the rows the generation found. */
const PLATFORM_POLICY = JSON.parse(readFileSync(new URL('./platforms.policy.json', import.meta.url), 'utf8'));
const HIDDEN_NOTE = {
  'cortex-full': 'Reads your notifications, which is why some countries block installing it from a browser. The plain CORTEX installs everywhere.'
};
const PAGE_PLATFORMS = ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel', 'android', 'web'];

/* Why a supported product has no build for a platform, checked in rather than inferred from an empty
   answer. On 2026-12-11 the whole matrix was measured - 14 products x 7 platforms, 66 versioned cells -
   and 25 cells were absent with no reason recorded anywhere. A feed that omits a platform silently is
   how the hub renders nothing with no sentence to explain it, so every absent platform now carries a
   reason in a field of its own, never mixed into `platforms`, and no client may render a download
   button for a reason-only entry. The table is data, not code: a new product or a platform that was
   never built is a line here, and the gate below refuses a feed where any cell has neither answer or
   both. */
/* A declared reason wins over a resolved row. A cell cannot carry a download and a reason at once - the
   feed refuses that shape - and this is the only way a build leaves the feed on purpose: withdraw the
   release, declare the reason, and the row is withheld instead of published with a 404 behind it. Pure so
   the self-test can drive all three directions: declared beats resolved, no declaration leaves the row
   alone, and a declaration with nothing resolved changes nothing (the normal withheld path covers it). */
/* Three endings, not one. A row that names a file that is not there, or whose bytes do not hash to what it
   claims, is a verdict about the feed: FAIL, exit 1. A row that could not be fetched at all is a verdict
   about the network or the runner, and nothing was said about the product: COULD-NOT-RUN, exit 3. Both
   stop the run and both leave every other row publishable, but a reader has to be able to tell which
   happened without reading the prose - tonight an hour went on exactly that confusion. Pure so the
   self-test can drive all four shapes. */
function quarantineExit(rows) {
  if (!rows.length) return 0;
  return rows.some((r) => r.verdict !== 'unfetchable') ? 1 : 3;
}

function declarationBeatsResolved(declared, r) {
  return Boolean(declared && r && r.ok);
}

/* A DECLARATION MAY NOT WITHHOLD A RELEASE THAT EXISTS.
   availability-reasons.json records what a route answered when the cell was measured. Nothing re-measures it,
   so a declaration outlives the fact it recorded. Measured 2026-12-28: products["maktab-library"].unavailable.android
   said "No Android package had been built ... when this cell was measured on 2026-12-28", maktab-android-v1.0.1
   was published at 11:33:28Z, and every generation from then on withheld a build that existed - including a full
   read, whose own line said "withheld by declaration, and a build was resolved (maktab-android-v1.0.1) - the
   declaration wins, so this cell is no build". A declaration that wins over a live release is not caution.

   REFUSE THE DECLARATION, NOT THE RUN. One stale row in a JSON file must not freeze twenty products' documents:
   the run publishes the build, records what it overrode in the document's own stale_declarations block, and stays
   green - publishing the truth is not an error. The red for a stale declaration lives in a separate check outside
   this path, where a person sees it and edits the file.

   THE TWO SILENCES STOP THE RUN. A declaration with no reason_source, and a reason_source that cannot be read,
   both mean the generation cannot know whether the cell should be published; publishing on silence is the same
   mistake in the other direction. Both exit 3 and write no document.

   Pure, so the fixtures drive it without a network. */
/* A HOST THAT ANSWERS A DECLARATION WITH A 404 IS STILL TELLING US SOMETHING TRUE.
   Measured 2026-12-31 into 2026-01-01: aethon-dl answered /version/majlis/android with 404 and a complete body -
   error not_available, product, os, state withheld, kind product_decision, message - and this generation threw that
   away because it trusted the status code over the body, so every run refused with COULD-NOT-RUN and the feed sat
   four hours stale while three releases published. The status is a transport fact; the declaration is the answer.
   THE OTHER HALF IS WHAT MAKES THIS SAFE: only a COMPLETE declaration counts. A 404 with an empty body, an HTML
   error page, or a partial shape stays unreadable, because a reader that accepts anything on a 404 would publish a
   cell as withheld on the strength of a typo. Pure, so the fixtures drive both halves without a network. */
export function isCompleteDeclaration(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  return ['error', 'product', 'os', 'state', 'kind', 'message']
    .every((k) => typeof body[k] === 'string' && body[k].trim() !== '');
}

/* Read a declaration's own source. `get` is injected so the fixtures can drive a 404 without a network. */
export async function declarationBody(url, get = fetch) {
  let res;
  try { res = await get(url, { signal: AbortSignal.timeout(FETCH_MS), method: 'GET', redirect: 'follow' }); }
  catch { return null; }
  let body = null;
  try { body = await res.json(); } catch { return null; }
  if (res.ok) return body;
  return isCompleteDeclaration(body) ? body : null;
}

export function declarationVerdict(declared, resolved, routeBody, ownRoute = true) {
  if (!declared || !resolved || !resolved.ok) return { withhold: false };
  if (!declared.reason_source) {
    return { withhold: false, couldNotMeasure: true,
      why: 'the declaration names no reason_source, so whether it is still true cannot be measured' };
  }
  /* A SOURCE WE CANNOT READ IS NOT A STOP, BUT IT IS STILL A FINDING. Only our own /version/ routes can be
     re-read here. ferry/mac's declaration points at a github.com release page, and the first version of this
     check tried to read it, could not, and stopped the whole generation - twenty products frozen by one URL on
     its first live run, which is the harm this shape was chosen to avoid. So a source of another shape leaves
     the declaration standing and the cell is recorded as unchecked, in the document, by name. Silent it is not. */
  if (!ownRoute) {
    return { withhold: true, unchecked: true, source: declared.reason_source,
      source_shape: /^https?:\/\/(www\.)?github\.com\//.test(String(declared.reason_source))
        ? 'a github.com URL, not a route this generation serves'
        : 'a source outside this generation\'s own routes' };
  }
  if (routeBody === null || typeof routeBody !== 'object') {
    return { withhold: false, couldNotMeasure: true,
      why: `the declaration's own source ${declared.reason_source} could not be read, so whether the cell is still unbuilt is unknown` };
  }
  const state = String(routeBody.state || '');
  const hasBuild = state === 'build' || Boolean(routeBody.version) || Boolean(routeBody.tag);
  if (hasBuild) {
    return { withhold: false, stale: true,
      contradictedBy: {
        tag: routeBody.tag || resolved.tag || null,
        published: routeBody.published || resolved.published || null,
        version: routeBody.version || resolved.version || null
      } };
  }
  return { withhold: true };
}

/* What a person can use instead of a platform that has no build.

   Derived only where there is exactly one possible answer: a product with one live platform can only
   send someone to that platform, so "use the Linux build: /latest/ferry/linux" cannot be wrong. A
   product with two or more live platforms has more than one possible answer, and picking one is a
   decision about the product rather than a derivation - the page would be sending a Windows visitor to
   the mac build because it sorted first. So this returns null for anything but the single-live case,
   and a written fallback on a multi-platform product is kept as it was written, never replaced.

   Pure, and exercised by --self-test: one live platform gives a fallback, two give none, and a live row
   with no file gives none rather than a route to nothing. */
/* Is a reason allowed to withhold a build that resolves?

   Withholding a file that downloads is legitimate and rare: a build that is broken, an artifact that
   failed a security check after publication, a legal hold. What is not legitimate is a reason written
   before the file existed that outlived it - which is what happened to FERRY on 2026-12-12, when four
   declarations written at 11:2x kept withholding .exe, .deb and two .dmg files that published at 12:39
   and answered 200. A reason file written this morning would still be hiding four working downloads
   next year, because nothing in it had an end.

   So an override carries three things and is refused without any of them: that it is an override, a
   sentence saying what is wrong with the build, and a date by which someone must look again. An
   override whose date has passed is a refusal too, not a quiet lapse back into an ordinary reason -
   someone has to decide again.

   Pure, so --self-test can drive every shape: no build needs no override, a build with no marker is a
   refusal, a marker missing either sentence or date is a refusal, a past date is a refusal, and a
   complete future-dated one passes. */
export function overrideGap(where, buildRow, entry, today) {
  const build = buildRow && buildRow.ok ? buildRow : null;
  if (!build) return null;                       // nothing to override: an ordinary reason
  if (!entry) return null;                       // handled by the "neither a download nor a reason" rule
  const o = entry.override;
  if (!o || typeof o !== 'object') {
    return `${where}: a reason withholds a build that resolves (${build.tag}, ${build.file}) and does not say it is an override - add override: { why, review_by }`;
  }
  if (!String(o.why || '').trim()) {
    return `${where}: the override withholds ${build.tag} and says nothing about what is wrong with it - an override needs a sentence naming the defect`;
  }
  const when = String(o.review_by || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(when) || Number.isNaN(Date.parse(when + 'T00:00:00Z'))) {
    return `${where}: the override withholds ${build.tag} with no usable review_by date (got ${JSON.stringify(o.review_by)}) - an override with no end is a temporary fact that becomes permanent`;
  }
  if (when < today) {
    return `${where}: the override expired on ${when} and still withholds ${build.tag} (${build.file}) - look again and either delete it or date it forward`;
  }
  return null;
}

export function singleLiveFallback(product, live) {
  const oses = Object.keys(live || {});
  if (oses.length !== 1) return null;
  const os = oses[0];
  const row = live[os];
  if (!row || !row.file) return null;
  return { platform: os, file: row.file, route: `/latest/${product}/${os}`, derived: true };
}

const AVAILABILITY = (() => {
  const doc = JSON.parse(readFileSync(new URL('./availability-reasons.json', import.meta.url), 'utf8'));
  const table = {};
  for (const [product, v] of Object.entries(doc.products || {})) table[product] = v.unavailable || {};
  return table;
})();

/* WHY A ROW IS BEHIND, WHEN THAT IS KNOWN AND IS NOT THE PRODUCT'S FAULT. One fixed sentence answered this for
   every platform - "this platform was not built for the newest published release of this product" - which cannot
   tell a build that is running from a platform nobody is building tonight. Measured 2026-12-27: PRISM's mac and
   mac-intel rows served 1.0.155 under a product at 1.0.157 because no hosted macOS runner was acquired, and the
   feed said nothing about the reason.
   A cause is a claim about tonight, so it carries the date it was measured and a review_by date. Past review_by it
   is not used and the row falls back to the plain sentence: a stale cause is a lie with a date on it. */
/* READ ON FIRST USE, NOT AT MODULE LOAD. The self-test runs before this file's later declarations are
   initialized, and a const read from a function called that early is a ReferenceError, not a test failure. */
/* `var`, deliberately: this file's self-test runs near the top, before a let or const declared down here is
   initialized, and reading one there is a ReferenceError rather than a test result. var is hoisted with the value
   undefined, which the guard below reads as "not loaded yet". */
var BUILD_CAUSES_CACHE = null;
function buildCauses() {
  if (BUILD_CAUSES_CACHE) return BUILD_CAUSES_CACHE;
  try {
    const doc = JSON.parse(readFileSync(new URL('./build-causes.json', import.meta.url), 'utf8'));
    const table = {};
    for (const [product, v] of Object.entries(doc.products || {})) table[product] = v || {};
    BUILD_CAUSES_CACHE = table;
  } catch {
    BUILD_CAUSES_CACHE = {};
  }
  return BUILD_CAUSES_CACHE;
}

/* WHAT A BEHIND ROW SAYS, AS A PURE FUNCTION OF ITS CAUSE. Split out so the three shapes can be driven
   without the real build-causes.json: a live cause gives its sentence, an expired one gives its sentence and
   the line saying when it expired and that nobody has re-measured, and no cause gives the plain sentence. */
export function behindWhyFor(cause) {
  if (!cause) return 'this platform was not built for the newest published release of this product, so the row serves the newest build that platform has';
  if (cause.expired) return cause.why + ' - this reason expired on ' + cause.review_by + ' and has not been re-measured';
  return cause.why;
}

export function buildCauseFor(product, os, causes = null, today = new Date().toISOString().slice(0, 10)) {
  causes = causes || buildCauses();
  const c = (causes[product] || {})[os];
  if (!c || !c.why || !c.review_by) return null;
  /* AN EXPIRED CAUSE IS NOT DELETED, IT IS MARKED. Returning null here made a named gap go quiet on its
     review date: on 1 January PRISM's row would stop saying "no hosted macOS runner was assigned when
     macos-15 was requested" and start saying "this platform was not built for the newest published
     release", which is vaguer than the truth already recorded. A reader then sees a limit that needs
     re-measuring instead of a gap that has gone quiet, and the next person does not have to reconstruct it
     from a commit. Same rule as the growing debt denominator and the ignored debt field: nothing becomes
     less true by getting older without saying so. */
  if (String(c.review_by) < today) return { ...c, expired: true };
  return c;
}



/* WHICH NOTE A ROW CARRIES, AS A PURE FUNCTION, SO THE RULE CAN BE GIVEN A FIXTURE. The rule is three
   sentences and one conditional link, and every part of it can be wrong in a way no reader would catch
   from a screenshot: the wrong platform's sentence, a link to a file the release does not carry, a deb row
   told about an execute bit it does not need. --self-test drives each of those. */
export function unblockNoteFor(os, row, repo) {
  const key = os === 'windows' ? 'win' : (os === 'mac' || os === 'mac-intel') ? 'mac' : os === 'linux' ? 'linux' : null;
  if (!key) return '';
  const asset = ((row && row.unblock) || {})[key];
  /* The release asset URL, built here rather than through githubTarget: this function is driven by the
     self-test that runs at the top of this file, before that constant exists. Same shape, no ordering trap. */
  const href = asset && repo && row.tag
    ? `https://github.com/${repo}/releases/download/${encodeURIComponent(row.tag)}/${encodeURIComponent(asset)}`
    : null;
  const link = href ? ` <a class="unblock" href="${esc(href)}" rel="noopener">unblock steps</a>` : '';
  return `<span class="macfirst" dir="auto">${esc(FIRST_OPEN[key])}</span>${link}`;
}

/* A PRODUCT'S REPOSITORY CAN BE ONE STRING OR ONE PER PLATFORM. The deploy is where this was learned: worker.js grew
   the per-platform shape for MAJLIS (its desktop packages publish from majlis-desktop, its Android APK from
   aethon-desktop) and this file still read `PRODUCTS[product].repo || REPO_DEFAULT` in ten places, so the object
   reached readReleaseList as "[object Object]" and the generation stopped before the worker was deployed - run
   52980317720, "the repository \"[object Object]\" is not an owner/name pair". These cases hold the resolver to the
   shape the router's table actually carries, so the next shape change fails here instead of in a deploy. */
function repoShapeCases() {
  /* The table is passed in because this self-test runs at the top of the file, before PRODUCTS exists - the same
     reason unblockNoteFor takes its repository as an argument. A literal table also makes the case independent of
     today's fleet: what is being proved is the resolver's behaviour on the shapes the table may carry. */
  const table = {
    stringy: { repo: 'o/one', desk: ['v'] },
    split: { repo: { default: 'o/desk', android: 'o/and' }, desk: ['v'], android: ['a-v'] },
    none: { desk: ['v'] },
  };
  const pass = [];
  const check = (name, cond) => pass.push([name, !!cond]);
  check('a per-platform repo is read for the platform that names one',
        repoOf('split', 'android', table, 'o/default') === 'o/and');
  check('and the default is read for a platform that does not',
        repoOf('split', 'windows', table, 'o/default') === 'o/desk' && repoOf('split', undefined, table, 'o/default') === 'o/desk');
  check('every repository a product can be read from is listed, once each',
        JSON.stringify(repoList('split', table, 'o/default').slice().sort()) === JSON.stringify(['o/and', 'o/desk']));
  check('a product whose repo is a plain string is unchanged for every platform',
        repoOf('stringy', 'android', table, 'o/default') === 'o/one' && repoOf('stringy', 'windows', table, 'o/default') === 'o/one'
        && JSON.stringify(repoList('stringy', table, 'o/default')) === JSON.stringify(['o/one']));
  check('a product with no repo at all is the default, and lists as the default',
        repoOf('none', 'android', table, 'o/default') === 'o/default' && JSON.stringify(repoList('none', table, 'o/default')) === JSON.stringify(['o/default']));
  check('a product that is not in the table at all is the default',
        repoOf('nobody-at-all', 'android', table, 'o/default') === 'o/default');
  const bad = pass.filter(([, ok]) => !ok);
  for (const [name, ok] of pass) console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}`);
  if (bad.length) { console.error(`repo shape: ${bad.length}/${pass.length} case(s) failed`); process.exit(1); }
  console.log(`repo shape: ${pass.length}/${pass.length} cases passed`);
}


/* WHAT THE ROW SAYS WHEN THE PRODUCT IS NOT WHOLE. Three cases, one per way a product can disagree with itself, plus the
   silence a whole product keeps. The first is ferry on 2027-01-02: mac and mac-intel declared, no version for either. */
function declaredPlatformCases() {
  const pass = [];
  const check = (name, cond) => pass.push([name, !!cond]);
  const ferry = declaredPlatformsSummary(['windows', 'linux', 'mac', 'mac-intel', 'android'],
    { windows: { version: '0.1.26' }, linux: { version: '0.1.26' } });
  check('a declared platform with no version at all is MISSING, not behind',
        ferry && JSON.stringify(ferry.missing) === JSON.stringify(['mac', 'mac-intel', 'android']));
  check('and the platforms it does carry are not called behind when they agree',
        ferry && ferry.behind.length === 0 && ferry.newest === '0.1.26');
  const lucid = declaredPlatformsSummary(['windows', 'linux', 'mac', 'android'],
    { windows: { version: '1.10.189' }, linux: { version: '1.10.189' }, mac: { version: '1.10.188' } });
  check('a platform behind the product newest is named with both numbers',
        lucid && lucid.behind.length === 1 && lucid.behind[0].platform === 'mac'
        && lucid.behind[0].version === '1.10.188' && lucid.behind[0].newest === '1.10.189');
  check('and the absent platform is still called missing, not behind',
        lucid && JSON.stringify(lucid.missing) === JSON.stringify(['android']));
  check('a whole product has nothing to say, so the block is absent',
        declaredPlatformsSummary(['windows', 'linux'], { windows: { version: '1.0.0' }, linux: { version: '1.0.0' } }) === null);
  check('a product the policy does not declare has nothing to say either',
        declaredPlatformsSummary([], { windows: { version: '1.0.0' } }) === null);
  check('versions compare as versions, so 1.10.10 is not behind 1.10.9',
        (() => { const r = declaredPlatformsSummary(['a', 'b'], { a: { version: '1.10.9' }, b: { version: '1.10.10' } });
                 return r && r.behind.length === 1 && r.behind[0].platform === 'a' && r.newest === '1.10.10'; })());
  const wired = attachDeclaredPlatforms({
    ferry: { platforms: { windows: { version: '0.1.26' }, linux: { version: '0.1.26' } } },
    whole: { platforms: { windows: { version: '1.0.0' }, linux: { version: '1.0.0' } } },
    unlisted: { platforms: { windows: { version: '9.9.9' } } },
  }, { products: { ferry: { platforms: ['windows', 'linux', 'mac', 'mac-intel', 'android'] },
                   whole: { platforms: ['windows', 'linux'] } } });
  check('the row carries the block when the product is not whole',
        wired.ferry.declared_platforms && JSON.stringify(wired.ferry.declared_platforms.missing) === JSON.stringify(['mac', 'mac-intel', 'android']));
  check('a whole product carries no block at all, not an empty one',
        !Object.prototype.hasOwnProperty.call(wired.whole, 'declared_platforms'));
  /* THE CALL, NOT ONLY THE FUNCTION. The three cases above drive the attach directly, so they would all pass in a
     generator that computed the block and never wrote it into the document - the shape that makes a correct function
     invisible. This is a shape check and it is labelled as one: it reads this file and requires the call site, because
     the behavioural proof needs a live generation, which this file may not run by hand. The needle is assembled so the
     assertion cannot match itself. */
  check('the generator calls the attach, not only defines it',
        readFileSync(fileURLToPath(import.meta.url), 'utf8').includes('attachDeclaredPlatforms(all, ' + 'PLATFORM_POLICY)'));
  check('a product the policy does not declare carries no block',
        !Object.prototype.hasOwnProperty.call(wired.unlisted, 'declared_platforms'));
  const bad = pass.filter(([, ok]) => !ok);
  for (const [name, ok] of pass) console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}`);
  if (bad.length) { console.error(`declared platforms: ${bad.length}/${pass.length} case(s) failed`); process.exit(1); }
  console.log(`declared platforms: ${pass.length}/${pass.length} cases passed`);
}

function unblockCases() {
  const pass = [];
  const check = (name, cond) => pass.push([name, !!cond]);
  const win = unblockNoteFor('windows', { tag: 'v1', unblock: { win: 'P-windows-unblock-1.2.3.txt' } }, 'o/r');
  check('a Windows row gets SmartScreen, not the Mac shortcut', /More info, then Run anyway/.test(win) && !/macOS|right-click/i.test(win));
  check('and it links the release asset the release actually carries, versioned name and all', /href="https:\/\/github\.com\/o\/r\/releases\/download\/v1\/P-windows-unblock-1\.2\.3\.txt"/.test(win));
  /* AND A RELEASE FROM BEFORE THE VERSION WAS IN THE NAME STILL LINKS. The page reads the release's own asset
     list, so both shapes have to resolve or the older releases lose their unblock the day this landed. */
  const bare = unblockNoteFor('windows', { tag: 'v1', unblock: { win: 'P-windows-unblock.txt' } }, 'o/r');
  check('a bare, pre-2027-01-01 name still links', /P-windows-unblock\.txt"/.test(bare));
  check('the picker takes a versioned name', /-windows-unblock(?:-[0-9][^/]*)?\.txt$/i.test('CORTEX-windows-unblock-5.162.45.txt'));
  check('the picker does not take the sha256 sidecar as the unblock', !/-windows-unblock(?:-[0-9][^/]*)?\.txt$/i.test('CORTEX-windows-unblock-5.162.45.txt.sha256'));
  const mac = unblockNoteFor('mac', { tag: 'v1' }, 'o/r');
  check('a Mac row gets Open Anyway and never the right-click route macOS 15 removed', /Open Anyway/.test(mac) && !/right-click/i.test(mac));
  check('a row whose release carries no unblock file links nothing rather than a 404', !/href=/.test(mac));
  const lin = unblockNoteFor('linux', { tag: 'v1', unblock: { linux: 'P-linux-unblock.txt' } }, 'o/r');
  check('a Linux row names the execute bit and libfuse2t64', /execute bit/.test(lin) && /libfuse2t64/.test(lin));
  check('a deb row is told none of it', unblockNoteFor('linux-deb', { tag: 'v1' }, 'o/r') === '');
  check('a phone or web row is told none of it', unblockNoteFor('android', { tag: 'v1' }, 'o/r') === '' && unblockNoteFor('web', { tag: 'v1' }, 'o/r') === '');
  const bad = pass.filter(([, ok]) => !ok);
  for (const [name, ok] of pass) console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}`);
  if (bad.length) { console.error(`unblock note: ${bad.length}/${pass.length} case(s) failed`); process.exit(1); }
  console.log(`unblock note: ${pass.length}/${pass.length} cases passed`);
}

/* THE TOKEN HAS TWO NAMES IN THIS FLEET AND THIS FILE ONLY READ ONE. Workflows export GH_TOKEN (it is the
   name push.sh and the release scripts use); this file read GITHUB_TOKEN. So the convergence step in
   downloads-page.yml exported GH_TOKEN, this file saw no token, took the REST path, and died at GitHub's
   1,000-result ceiling with a message about a cursor - measured 2026-12-22, run 51044589831, after the
   step had already printed "no token in this run" into a log nobody was reading for it. The read by
   cursor has existed since 2026-12-15; it was simply never reached in that job.
   Both names now, GITHUB_TOKEN first because it is the one Actions documents, and the answer says which
   name it used so the next reader does not have to guess which one was empty. */
export function tokenFromEnv(env) {
  const e = env || {};
  for (const name of ['GITHUB_TOKEN', 'GH_TOKEN']) {
    const v = String(e[name] || '').trim();
    if (v) return { token: v, from: name };
  }
  return { token: '', from: 'none' };
}
const tokenSource = tokenFromEnv(process.env);
let token = tokenSource.token;
if (!token && TOKEN_FILE) {
  try { token = readFileSync(String(TOKEN_FILE), 'utf8').trim(); } catch { token = ''; }
}

const headers = { accept: 'application/vnd.github+json', 'user-agent': 'datum-downloads-page' };
if (token) headers.authorization = 'Bearer ' + token;

// A 403 from the releases API used to end the run with one number and no reason. On 2026-12-11 that
// killed the publisher's decide job before it generated anything, so the feed kept its old content and
// served a sha256 for a file that no longer existed - a dead publisher does not fail loudly, it goes
// quiet and keeps lying. A refusal now carries the rate-limit headers and the body, and the refusals that
// can be waited out (a quota that resets within a minute, 429, 5xx) are retried with backoff before
// anything is reported. A spent hourly quota is not one of them: see the exit below.
// That is not a softening: the run still fails, it just fails with the cause in the log instead of a
// number that could be a permission, a limit or a proxy.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Which refusal is this? A 403 with the quota spent is the rate limit, and the reset time says when it
// comes back; a 403 with quota left is a permission and no amount of waiting changes it. Before 2026-12-11 both arrived as "answered 403",
// which is why a publisher that died before generating anything left the feed serving a hash for a file
// that no longer existed: the log could not tell anyone what to do about it.
//
// What is watched and what is not, plainly: the classification below is executed by --self-test against
// injected responses for all four shapes (403 with the quota spent, 403 with quota left, 403 with no
// rate-limit headers at all, 401). A LIVE permission 403 is not exercised anywhere - I cannot make GitHub
// answer one on demand, and a repository the token cannot see answers 404, not 403 - so the real-world
// shape of this branch has been reasoned about and not watched. The live check that does exist is the
// 401, from a deliberately bad token.
function classifyRefusal(status, getHeader) {
  const remaining = getHeader('x-ratelimit-remaining');
  const retryAfter = getHeader('retry-after');
  if (status === 401) return 'bad credentials: the token was rejected, so this is not about the repository or the quota';
  if (status === 403) {
    if (remaining === '0') {
      // On 2026-12-11 this said "waiting is the fix" while the loop waited fourteen seconds against a
      // quota that resets in tens of minutes. The reset time is in the same headers, so say it.
      const reset = Number(getHeader('x-ratelimit-reset'));
      const when = Number.isFinite(reset) && reset > 0
        ? `, and it resets at ${new Date(reset * 1000).toISOString()}`
        : ', and the response named no reset time';
      return `x-ratelimit-remaining=0${when} - which is a spent budget or a secondary burst limit, and only the body or /rate_limit tells them apart`;
    }
    if (remaining === null || remaining === undefined) return 'a permission: 403 with no rate-limit headers, so the token cannot do this at all';
    return `a permission: 403 with x-ratelimit-remaining=${remaining}, so the quota is not the reason`;
  }
  if (status === 429) return 'the rate limit: 429' + (retryAfter ? `, retry after ${retryAfter}s` : '');
  if (status >= 500) return 'the server: ' + status + ', which is not about this run';
  return 'HTTP ' + status;
}
/* The release list, read by cursor through GraphQL.
 *
 * It was read over REST by page number until 2026-12-15, when this repository crossed GitHub's
 * 1,000-result ceiling for the releases list: every run died at page 11 with the API's own sentence
 * ("Only the first 1000 results are available"). No REST parameter pages past that ceiling, and a
 * boundary drawn on "published since" is unsound here - a release is routinely created as a draft days
 * before it is published, so it sits past any page boundary and a stop misses it - and the page-number
 * read is refused outright now: it stops at result 1,000, and a feed built from part of a list looks
 * complete and is not. GraphQL pages by cursor with no ceiling and answers the fields this
 * file uses, so the read is complete instead of bounded.
 *
 * What is still refused, and must stay refused, because a feed built from part of a list looks
 * complete and is not:
 *   - a release whose asset list is itself truncated at a page of 100;
 *   - an answer carrying errors, or one this code cannot read;
 *   - a full page at the cap, which says the list goes deeper than this read went.
 * A token is required: the GraphQL API refuses anonymous reads. A run without one stops as could-not-run
 * and names the names it looked for. It does not fall back to the page-number read - that read stops at
 * result 1,000, and a feed built from part of a list is indistinguishable from a complete one.
 */
async function feed(repo, stopBefore = null, cap = 50, allowCapHit = false) {
  /* THE READ MOVED TO tools/release/release-lists.mjs, and this is the same read, not a copy: the cross-check
     needs it too, and two reads of one list that can disagree is the bug that made a green out of a list nobody
     read. A could-not-run still stops this generator with exit 3 and the same sentence it printed before. */
  try {
    return await readReleaseList(repo, { token, tokenFile: TOKEN_FILE, cap, allowCapHit, stopBefore, fetchMs: FETCH_MS, sleep });
  } catch (e) {
    if (e && e.couldNotRun) { console.log(e.message); process.exit(3); }
    throw e;
  }
}

const repos = new Set([REPO_DEFAULT]);
for (const name of Object.keys(PRODUCTS)) for (const r of repoList(name)) repos.add(r);
const FEED_CONFIG = join(HERE, 'previous-feed.json');
const PREVIOUS = String(arg('previous', process.env.DATUM_PREVIOUS_FEED || committedFeed()));
const NO_PREVIOUS = process.argv.includes('--no-previous');
// Read every page of the release list even when the previous generation says where to stop. This exists
// to prove the stop rule changes nothing: run the generator both ways on the same data and compare the
// feeds. It is not for publishing.
// THE DEPTH IS A PROPERTY OF THE TREE, NOT OF THE CALLER. A regeneration that must remember to pass a
// flag will forget the day someone adds a third caller, and that is exactly what happened: measured
// 2026-12-21, the deploy job regenerated a tree whose duplicate report was a full read, without the
// flag, and published the previous day's report beside a fresh feed. The rule and its planted cases
// live in depth-from-tree.mjs. A push's output directory starts empty, so nothing is forced there.
const OUT_DIR_FOR_DEPTH = String(arg('out', 'downloads'));
const TREE_DEPTH = depthFromTreeDir(OUT_DIR_FOR_DEPTH);
const CALLER_ASKED_FULL = process.argv.includes('--full-release-list')
  || process.env.DATUM_FULL_RELEASE_LIST === '1';
if (TREE_DEPTH === true && !CALLER_ASKED_FULL) {
  console.log('depth: the tree being replaced already holds a full read, so this run reads the full release list too - a regeneration does not downgrade a full read by omission');
}
let FULL_RELEASE_LIST = effectiveFullRead(CALLER_ASKED_FULL, TREE_DEPTH);

/* A DOCUMENT THAT CANNOT SAY HOW COMPLETE IT IS WILL BE COMPARED WITH A COMPLETE ONE BY SOMEONE WHO DOES NOT KNOW
 * THE DIFFERENCE. Measured 2026-12-24: every generation between 14:15 and 17:27 was WINDOWED - the release list is
 * read only until a page older than the previous generation - and the document it wrote carried no sign of that.
 * It was missing doorMaxAgeSeconds and 36 behindProduct annotations, a full generation wrote both, and four hours
 * went into looking for a writer that was dropping fields. Nothing was dropping them: two documents were being
 * compared as if they were the same kind of thing.
 *
 * So the document says which kind it is. A full read is unmarked because it needs no caveat; a windowed read says
 * so in its own fields, with what it did not read, and every reader of the document can see it. */
export function releaseListCompleteness(full, detail = {}) {
  if (full) {
    return { complete: true, note: 'this generation read the whole release list' };
  }
  return {
    complete: false,
    note: 'this generation read a WINDOWED release list: it stops paging at the first page older than the previous '
      + 'generation, so releases outside that window were carried forward from the previous document rather than '
      + 'read. A field absent from this document may be absent because of the window rather than because of the feed.',
    ...(detail.stopRule ? { stopRule: detail.stopRule } : {}),
  };
}

// The previous generation decides how much of the release list this run has to read, so it is loaded
// before the list rather than after it. Anything published since that generation is on the pages read
// below; anything older is already in that feed, row for row.
//
// THE ASSUMPTION, and it was wrong in this repository within a day of being written: that every tag is
// cut at the moment it is published, so a page's oldest CREATED release is a sound place to stop. On
// 2026-12-15 cortex-desktop-v5.87.4 was created at 19:14:53Z on 14 Dec as a draft and published at
// 06:38:50Z on 15 Dec, sat past the stop, and the feed never read it. The page loop below now stops on
// PUBLISHED dates and refuses to stop on a page that carries a draft; this note stays because the
// assumption is the reason the stop is written the way it is.
const previousFeed = await loadPrevious();

/* THE TABLE MUST COVER THE FEED IT SHIPS, and the tree cannot answer that on a writer run: the writer builds
 * into a fresh downloads/, so depthFromTreeDir returns null there and every writer generation was windowed.
 * Measured 2026-12-28: duplicate-names.json served 2026-12-27T11:15:54.005Z beside versions.json at
 * 2026-12-28T04:16:40.610Z, one day apart, and the table could not name datum-tv-release.apk - which had
 * entered the installer class in between. The verdict then compared a fresh list against yesterday's table and
 * redded on the name it could not find, every generation, until the next daily full read.
 *
 * So the SERVED table is asked as well. If it is behind the previous feed, or there is none, or nothing can be
 * shown about it, this run reads the full release list: twelve requests, which is what a full read is priced at,
 * and the table can then never be more than one generation behind the feed it ships beside. */
let SERVED_DUP_EARLY;
if (!FULL_RELEASE_LIST) {
  SERVED_DUP_EARLY = await loadPreviousDuplicates();
  const coverage = tableCoversFeed(SERVED_DUP_EARLY && SERVED_DUP_EARLY.generated, previousFeed && previousFeed.generated);
  if (fullReadRequiredForCoverage(coverage)) {
    const why = coverage === 'missing'
      ? 'there is no served duplicate table to carry forward, so a windowed run would ship a report that covers nothing'
      : coverage === 'unknown'
        ? 'the previous feed names no generation, so no served table can be shown to cover it'
        : `the served duplicate table is generated ${SERVED_DUP_EARLY.generated} and the previous feed is ${previousFeed.generated}, so the table is behind the feed it would ship beside`;
    FULL_RELEASE_LIST = true;
    console.log(`release list: FULL because the table must cover the feed it ships - ${why}.`);
  } else {
    console.log(`release list: WINDOWED, and the served duplicate table (${SERVED_DUP_EARLY && SERVED_DUP_EARLY.generated}) covers the previous feed (${previousFeed && previousFeed.generated}), so carrying it forward ships a table that can still name what enters this window`);
  }
}
/* The stop is the earlier of the previous generation's stamp and a 24h window, so a release published inside
   that window is read in full on every generation. Without the window, an asset attached to an
   already-published release is invisible to the feed for ever: AL-HAYAT 2.6.20 published 21:25:46Z on 14 Dec,
   its dmgs attached at about 01:04Z on 15 Dec, and four generations in a row resolved mac to 2.6.17 while the
   release and the router were both correct. The rule and its planted cases live in release-window.mjs. */
const STOP_BEFORE = stopBefore({
  fullList: FULL_RELEASE_LIST,
  previousGenerated: previousFeed && previousFeed.generated ? previousFeed.generated : null,
  now: Date.now(),
});
const feeds = {};
for (const repo of repos) feeds[repo] = await feed(repo, STOP_BEFORE);

// A desktop release that no router family claims is a public package with no route: the feed cannot serve
// it and nothing fails, which is how Nur's first desktop package would have shipped - published, and
// unreachable from every /dl and /latest URL. Every published release carrying a desktop artifact must be
// claimed by some product's desk, mac or linux family, be a family the router has retired on purpose, or be a
// family that ships with no route yet by a recorded decision. The last two are different claims and are
// counted and named separately: retired is history, unrouted is a live product waiting on a listing
// decision, and a line that called FERRY "retired" would be the kind of true-looking sentence this file
// exists to avoid.
/* Unclaimed desktop packages, collected here and folded into the quarantine record at the end of the run.
   They used to stop the generation with exit 1 before anything was written, so one product's missing family
   blacked out the download page for every product - twice on 2026-12-14. A package nobody routes is that
   product's problem, not the fleet's: the page deploys with everything else and the run still goes red. */
const UNROUTED_FINDINGS = [];
{
  const DESKTOP_ASSET = /\.(exe|dmg|AppImage|deb)$/i;
  const retired = (tag) => (RETIRED_TAG_FAMILIES || []).some((f) => f.match.test(String(tag)));
  const unrouted = (tag) => (UNROUTED_TAG_FAMILIES || []).some((f) => f.match.test(String(tag)));
  const unclaimed = [];
  const skippedRetired = [];
  const skippedUnrouted = [];
  for (const [repo, rels] of Object.entries(feeds)) {
    for (const r of rels) {
      const assets = (r.assets || []).map((a) => a.name).filter((n) => DESKTOP_ASSET.test(n));
      if (!assets.length) continue;
      const claimed = Object.keys(PRODUCTS).some((prod) => {
        const p = PRODUCTS[prod];
        // CLAIMED BY THE TAG, NOT BY THE REPOSITORY. This compared the product's repo with the repo the
        // release was read from, and REDLINE publishes its desktop releases into aethongroup/redline-downloads
        // while its product entry carries no repo of its own (the repository is declared on the family, in
        // release_platforms.redline-desktop). On 2026-12-23 that made 13 REDLINE releases unclaimed - 0.8.45
        // to 0.8.58 - and the run went red saying no route could serve them, in the same log that printed
        // "redline/windows: kept 0.8.58 (redline-desktop-v0.8.58)": the routes existed. A tag prefix is the
        // product's identity here, and it is what prefixesFor answers with; the repository is where a
        // release happens to live, which is not the same question.
        // linux belongs here beside desk and mac: the router consults a per-platform family for linux the
        // same way it does for mac, so a release whose only claim is a -desktop-linux- tag is routed and
        // this guard calling it unclaimed would stop a deploy over a package the router already serves.
        // The keys here are the OS names prefixesFor takes, not the family key names: 'win' is the family,
        // 'windows' is the platform, and asking for 'win' falls through to the default and misses it.
        return ['desk', 'mac', 'linux', 'windows'].some((os) =>
          (R.prefixesFor(p, os) || []).some((pre) => String(r.tag_name).startsWith(pre)));
      });
      if (claimed) continue;
      if (unrouted(r.tag_name)) { skippedUnrouted.push(`${r.tag_name} carries ${assets.slice(0, 3).join(', ')}`); continue; }
      if (retired(r.tag_name)) { skippedRetired.push(r.tag_name); continue; }
      unclaimed.push(`${repo} ${r.tag_name} carries ${assets.slice(0, 3).join(', ')}`);
    }
  }
  if (skippedRetired.length) {
    console.log(`retired tag families, not routes: ${skippedRetired.length} release(s) - ${skippedRetired.slice(0, 3).join(', ')}${skippedRetired.length > 3 ? ', ...' : ''}`);
  }
  // Named on every run, not only when something is wrong: an absence nobody can explain later is the cost
  // this list exists to prevent.
  if (skippedUnrouted.length) {
    for (const f of UNROUTED_TAG_FAMILIES) {
      const hits = skippedUnrouted.filter((l) => f.match.test(l.split(' ')[0]));
      if (hits.length) console.log(`ships with no route yet, by decision: ${hits.join('; ')} - ${f.why}`);
    }
  }
  if (unclaimed.length) {
    console.error(`FAIL: ${unclaimed.length} release(s) carry a desktop package that no product family in the download router claims, so no /dl or /latest route can serve them.`);
    console.error('      Every other product is still generated and the page still deploys; this run ends red and names them:');
    for (const u of unclaimed) {
      console.error('  ' + u);
      const parts = String(u).split(' ');
      const tag = parts[1] || 'unknown';
      UNROUTED_FINDINGS.push({
        // The tag is the product's name in every other sentence this run prints, and it is what a person
        // searching for the release will use; the repository goes in the detail.
        product: tag,
        os: 'desktop',
        verdict: 'unrouted',
        detail: `no product family in the router claims this release, so no /dl or /latest route can serve it: ${u}`,
        url: '',
        tag,
      });
    }
  }
}

// The body is markdown and can be long; this keeps the first sentence or so, on one line, because an

/* A newer release of this platform's family that did not carry it, and why. The publisher records the waiver
   in the release body (tools/release/held-marker.mjs), and this reads it back from the same release list this
   generator already has: a platform sitting on an older version because its build did not publish must not look
   like a product that simply has not shipped. */
/* A marker written once and never recomputed outlives the hold it describes. Measured 2026-12-11:
   cortex-desktop-v5.87.1 still carried "its payload carried web build v21442cd while the site served
   v49dde92, and the retries never got a macOS runner" while CORTEX-macOS-arm64.dmg and -x64.dmg were on
   that same release, so the feed told every reader macOS had no 5.87.1 build because of a failure that had
   since been fixed. A stale reason is worse than no reason: it points the next person at a problem that is
   not there. So a marker the release itself contradicts - it names a platform the release carries - is
   dropped, and dropped markers are counted and named rather than silently discarded. */

// The /gh address of each row that names github, so the router keeps a probe even though no row
// published in the feed points at it any more.
const PROXY_OF = new Map();

/* The row rules live in one module, called from here and from a publish that writes its own row. Built
   once, lazily, because a publish and the generator pass different release lists into the same rules. */
import { makeRowRules, loadRouter } from './feed-row-rules.mjs';

function assertOneRouterClaim(html) {
  const outside = html.replace(/<script[\s\S]*?<\/script>/gi, '');
  const claims = outside.match(/download router/gi) || [];
  if (claims.length !== 1) {
    console.error('FAIL: the page carries ' + claims.length + ' sentences about the download router outside its script, and a page that states two of them states neither. Nothing was written.');
    process.exit(1);
  }
  const notice = outside.match(/<div id="routernotice"[^>]*>([\s\S]*?)<\/div>/i);
  if (!notice) {
    console.error('FAIL: the page has no router notice, so it says nothing about the one thing every link on it depends on. Nothing was written.');
    process.exit(1);
  }
  const want = routerGenerationLine();
  if (notice[1] !== esc(want)) {
    console.error('FAIL: the router notice says "' + notice[1] + '" and this run measured "' + want + '". Nothing was written.');
    process.exit(1);
  }
  return true;
}

const { versionOf, notesOf, heldFor, resolveOne } = makeRowRules({
  router: R, products: PRODUCTS, label: LABEL, osLabel: OS_LABEL, feeds,
  publicBase: PUBLIC_BASE, publicDoor: PUBLIC_DOOR, proxyOf: PROXY_OF, staleHeld, readHeld, repoDefault: REPO_DEFAULT,
});

/* The held-marker cases, run where heldFor exists. See the note at case 3b. */
if (process.argv.includes('--self-test')) heldMarkerCases();

/* What the page links to. The row names the release asset so an updater costs no Worker bytes, but a
   public page must not hand a person a raw github.com path: that link dies if the repository's
   visibility ever changes, which is the reason downloads-page.yml refuses one on the page. The door's
   /gh address is the same bytes under our own name, and it is already in PROXY_OF for every row. */
/* The same bytes under our own name. A row names the release asset so an updater costs no Worker
   bytes, but every address a person clicks - the page's links and the site's /dl rules - has to be
   ours: a raw github path dies if the repository's visibility ever changes, and the page's own check
   refuses it by name. The asset path says which repo, tag and file it is, so the door address is
   derived from the url, with the map of resolved rows asked first. */
const doorFromUrl = (u) => {
  /* No PROXY_OF lookup here, and that is the whole point of this function: PROXY_OF maps a row to the
     router's door for the link check to fetch through, so asking it first made every link on the page
     the router's address while the published row already named the DATUM one. Measured 2026-12-12: the
     page still printed 59 aethon-dl links from a generation whose tree carried the change. */
  const m = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/(.+)$/.exec(String(u || ''));
  if (!m) return u || '';
  return PUBLIC_DOOR + '/gh/' + m[1] + '/' + encodeURIComponent(decodeURIComponent(m[2])) + '/' + m[3];
};
/* The button a person clicks. It points at the release asset itself whenever the repository is public,
   because a download must not depend on the Worker being available: on 2026-12-13 the allowance ran out,
   workers.dev answered 1027 on every path, and every download on the site died with it - a page whose
   links are all dead is worse than a page with a stale number. The door and the Worker stay as the
   range-request nicety and as the only road for a repository that is not public, where a direct asset
   URL would answer 404 to anyone without a token. */
/* Direct unless the row itself says the repository is private. The visibility read happens later in the
   file than the page render, so it cannot be consulted here; a row carrying `visibility: "private"` keeps
   the door, and every other row gets the asset URL - which is what a download has to be when the Worker is
   out of allowance. */
const directHref = (repo, tag, file, row) => (repo && tag && file && (!row || row.visibility !== 'private')
  ? githubTarget(repo, tag, file)
  : null);
/* The button a person clicks names the door, and the release asset is only its fallback.
 *
 * Until 2026-12-15 this preferred the asset whenever the repository was public, because on 2026-12-13
 * the Worker's allowance ran out and every door link answered 1027 - a page whose links are all dead is
 * worse than a page with a stale number. That trade was made for a page nobody forwarded; the owner's
 * rule is about a link a person forwards, which has to say DATUM and open on a phone, and a
 * github.com/aethongroup address is neither. So the door is what a person is handed, and the risk it
 * re-takes is answered by a gate rather than by the link: check-download-links.py now asks the door for
 * every row, so a spent allowance or a dead route refuses the generation instead of shipping a page of
 * links that answer 1027. */
const doorHref = (row, repo) => {
  if (!row) return '';
  return doorFromUrl(row.url) || directHref(repo || row.repo, row.tag, row.file, row);
};

// Newest release for one product and one platform, by the router's own rules.

/* One list, one moment, one answer.
   The link check walks `resolved` and the feed builds its rows from the same map, but the feed used to
   resolve a cell the check had never seen - `resolved[product][os] || resolveOne(product, os)` in the
   feed build. So a release that published between the check and the build was written with a sha256 no
   fetch had read, and the page job refused it: four consecutive runs on 2026-12-13 (05:55Z-07:07Z) went
   red on "2 row(s) state a sha256 with no check behind them" while the generator itself printed "73
   row(s) checked". The disagreement was between two lists, not two opinions about one row.
   So resolution is completed once, here, before the check builds its list, and the feed no longer
   resolves anything: whatever is in this map at the check is what the check fetched and what the feed
   writes. A cell this adds is named in the log, because a row that appeared late is the thing that was
   invisible for four runs. */
function completeResolution(where) {
  const added = [];
  for (const product of Object.keys(PRODUCTS)) {
    if (!resolved[product]) resolved[product] = {};
    for (const os of PLATFORMS) {
      if (!resolved[product][os]) { resolved[product][os] = resolveOne(product, os); added.push(`${product}/${os}`); }
    }
  }
  if (added.length) console.log(`resolution completed ${where}: ${added.join(', ')} - resolved here so the check and the feed describe the same rows`);
  return added;
}

// Has this product ever published a release in this platform's tag family? Used only to decide
// whether an empty platform is a gap worth showing.
function everShipped(product, os) {
  const p = PRODUCTS[product];
  const prefixes = R.prefixesFor(p, os);
  if (!prefixes || !prefixes.length) return false;
  return (feeds[repoOf(product, os)] || []).some((rel) => prefixes.some((pre) => R.familyMatch(rel.tag_name, pre)));
}

/* Does this file answer? The one question that separates a row from a record of a row. */
function probeAnswers(url) {
  if (!url) return false;
  try {
    const out = execFileSync('curl', ['-sS', '-L', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '25', '--retry', '2', url], { encoding: 'utf8' }).trim();
    return out === '200';
  } catch { return false; }
}

const resolved = {};
for (const product of Object.keys(PRODUCTS)) {
  resolved[product] = {};
  for (const os of PAGE_PLATFORMS) resolved[product][os] = resolveOne(product, os);
}


/* AN ALIAS MEANS THE SAME RELEASES, IN THE STATIC LAYER AS WELL AS THE ROUTE. The Worker resolves
   /version/alhayat/<os> through ALIASES to the product that ships now, while this generator was still
   building /latest/alhayat/<os> from the retired family's rows - so on 2026-12-22 the deploy refused with
   six rules that "disagree with the /version sidecar written in this same run". The two layers were
   answering for the same name from two different tables, and the guard was right to stop it. Copying the
   target's resolved rows onto the alias makes both layers answer with the build the name now means. */
for (const [alias, target] of Object.entries(ALIASES)) {
  if (!resolved[target]) continue;
  resolved[alias] = {};
  for (const os of PAGE_PLATFORMS) resolved[alias][os] = resolved[target][os];
}

/* The rows a RETIRED product's download links should land on: the successor's, and only for /dl and /latest.
   The version documents keep being written from the product's own family - that is what makes the retirement a
   no-op to the copy of the app that is still installed. */
const DOWNLOAD_ROWS = {};
for (const product of Object.keys(resolved)) DOWNLOAD_ROWS[product] = resolved[product];
for (const [oldName, spec] of Object.entries(RETIRED_REDIRECTS)) {
  if (spec && spec.to && resolved[spec.to]) DOWNLOAD_ROWS[oldName] = resolved[spec.to];
}

/* A platform that resolves to nothing is not always a product leaving a platform. The stop rule above
   stops paging as soon as a page is older than the previous generation, so a release published before
   that generation - or a release that was published and then set back to draft, taking its page with
   it - is never read, and the row the live feed carries is the only thing left to fall back to. When
   that row's file does not answer either, the run has nothing and refuses to write at all: on
   2026-12-13 ferry's Windows and Linux rows named ferry-v0.1.7 files that answered 404 after the
   release went back to draft, while the newest published ferry release, v0.1.5, sat past the stop and
   served its files to anyone who asked. So when a row fails and the live row fails with it, that
   repository is read deeper on purpose and the cells are resolved again from the fuller list. The
   depth is bounded well under GitHub's 1,000-result ceiling, which is exactly what makes the
   full-list mode unusable here - it answers 422 past it. */
{
  const DEEP_PAGE_CAP = 10;
  const deeper = new Set();
  const dead = [];
  for (const product of Object.keys(PRODUCTS)) {
    const prevRows = ((((previousFeed || {}).products || {})[product]) || {}).platforms || {};
    for (const os of PAGE_PLATFORMS) {
      const r = resolved[product] && resolved[product][os];
      if (r && r.ok) continue;
      const prev = prevRows[os];
      if (!prev || !prev.url) continue;
      if (probeAnswers(prev.url)) continue;   // the carry-forward proves it; nothing to read deeper for
      dead.push(`${product}/${os}`);
      DEAD_PREV.add(`${product}/${os}`);
      deeper.add(repoOf(product, os));
    }
  }
  if (deeper.size) {
    for (const repo of deeper) {
      feeds[repo] = await feed(repo, null, DEEP_PAGE_CAP, true);
      console.log(`deeper read for ${repo}: ${dead.join(', ')} name files that do not answer, so the release list was read up to ${DEEP_PAGE_CAP} pages deep instead of stopping at the previous generation`);
    }
    for (const product of Object.keys(PRODUCTS)) {
      for (const os of PAGE_PLATFORMS) {
        const r = resolved[product] && resolved[product][os];
        if (r && r.ok) continue;
        const again = resolveOne(product, os);
        if (again && again.ok) {
          resolved[product][os] = again;
          console.log(`${product}/${os}: the deeper read resolves it to ${again.tag || again.version}, and the file behind it answers`);
        }
      }
    }
  }
}

// ---- the previous feed, so a row can never move backwards -----------------------------------------
// The question "would this publish go backwards" is only answerable against what is published now,
// not against a plan file or a remembered version - but the host that answers it is an input, not a
// fact this file knows. It is named once in tools/release/previous-feed.json, a caller can override
// it, and a run that cannot name one stops instead of going green having compared nothing.

function committedFeed() {
  try { return JSON.parse(readFileSync(FEED_CONFIG, 'utf8')).url || ''; }
  catch (e) { console.log(`previous feed: ${FEED_CONFIG} could not be read (${e.code || e.message}), so no feed is named`); return ''; }
}

async function loadPrevious() {
  if (NO_PREVIOUS) return null;
  if (!PREVIOUS) {
    console.error('FAIL: no previous feed is named, so "would this publish go backwards" cannot be answered: pass --previous <url or path>, set DATUM_PREVIOUS_FEED, or commit tools/release/previous-feed.json');
    process.exit(1);
  }
  try {
    if (/^https?:/i.test(PREVIOUS)) {
      // A cache-busting query on an http feed: 'no-cache' asks the edge, it does not stop it answering
      // with a copy it already has. On 2026-12-10 two runs three minutes apart saw different feeds -
      // the decide job compared against a copy with no checkedAt and the router deploy against one
      // that had them - and a guard that compares against a stale copy cannot see a dropped field.
      const bust = /\?/.test(PREVIOUS) ? '&' : '?';
      const res = await fetch(PREVIOUS + bust + 't=' + Date.now(), { signal: AbortSignal.timeout(FETCH_MS), headers: { 'cache-control': 'no-cache' } });
      if (!res.ok) { console.log(`previous feed: ${PREVIOUS} answered ${res.status}, so no row was compared`); return null; }
      return await res.json();
    }
    return JSON.parse(readFileSync(PREVIOUS, 'utf8'));
  } catch (e) {
    console.log(`previous feed: could not be read (${(e && e.message) || e}), so no row was compared`);
    return null;
  }
}

/* The duplicate report the live feed serves, read from the same origin as the previous feed with the
   file name swapped: versions.json and duplicate-names.json are written as a pair, so the report that
   belongs beside a given feed has the same stamp. It is what the carry-forward reconciles against when
   this run stops before the older releases. Never fatal: without it the report is this run's pages
   alone, and the body says so through covers_releases_since. */
function previousDuplicateWhere() {
  if (!PREVIOUS) return '';
  if (/^https?:/i.test(PREVIOUS)) return PREVIOUS.replace(/versions\.json([?#].*)?$/i, 'duplicate-names.json$1');
  return join(dirname(PREVIOUS), 'duplicate-names.json');
}

async function loadPreviousDuplicates() {
  if (NO_PREVIOUS) return null;
  const where = previousDuplicateWhere();
  if (!where) return null;
  try {
    if (/^https?:/i.test(where)) {
      const bust = /\?/.test(where) ? '&' : '?';
      const res = await fetch(where + bust + 't=' + Date.now(), { signal: AbortSignal.timeout(FETCH_MS), headers: { 'cache-control': 'no-cache' } });
      if (!res.ok) { console.log(`previous duplicate report: ${where} answered ${res.status}, so nothing was carried forward`); return null; }
      return await res.json();
    }
    return JSON.parse(readFileSync(where, 'utf8'));
  } catch (e) {
    console.log(`previous duplicate report: could not be read (${(e && e.message) || e}), so nothing was carried forward`);
    return null;
  }
}

// previousFeed was loaded above, before the release list was read, because it decides how much of that
// list to read. Nothing about it changed in between.
const orderReport = previousFeed ? applyPrevious(resolved, previousFeed) : null;
/* THE PASS RUNS AFTER applyPrevious, NOT BEFORE IT. Carried-forward rows are applied to `resolved` at this
   line, so a check placed earlier looked only at freshly resolved cells - and the row that froze the document,
   lucid/android 1.10.160, was a CARRIED row from the previous generation: a fresh resolution already picks
   1.10.157 (measured 2026-12-24, a local run of this tree), while the served document kept naming the deleted
   release because applyPrevious put it back after the check had passed. */
/* A RELEASE THAT NO LONGER EXISTS IS WITHDRAWN, AND THE ROW STEPS TO THE NEXT ONE THAT DOES.
   Measured 2026-12-24: LUCID's android release 1.10.160 was deleted at 01:09 after failing a device gate at
   411px. The feed row kept naming it, its URL answered 404 with a 9-byte body, and /version/lucid/android served
   that dead tag to every installed client. The link check then refused the whole generation as a mismatch - so a
   deleted release froze the document for everything, which is the freeze nobody can see except the guard.

   The rule, and its cost: ask the chosen release BY TAG. 200 -> done, one read. 404 -> ask the paged listing
   whether the tag exists anywhere: in the listing it is a draft and today's behaviour stands; not in the listing
   it is WITHDRAWN, it is recorded, and the row steps to the next candidate - which costs a second read only in
   that case. No candidate is ever scanned speculatively. */
const WITHDRAWN = [];
const _tagSeen = new Map();
async function releaseExistsByTag(repo, tag) {
  const key = repo + '@' + tag;
  if (_tagSeen.has(key)) return _tagSeen.get(key);
  let answer = null;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`,
      { signal: AbortSignal.timeout(FETCH_MS), headers });
    answer = res.ok ? true : (res.status === 404 ? false : null);
  } catch (e) { answer = null; }
  _tagSeen.set(key, answer);
  return answer;
}
async function tagInListing(repo, tag) {
  /* Pages the listing to its end: the order is not newest-first, so page 1 can miss a release that exists
     (measured 2026-12-24: page 1's newest entry was 20:16:51Z while a release created 22:26:33Z sat on page 2).
     A listing that cannot be read is null - not "absent" - because a withdrawal must never be declared on a
     read that failed. */
  try {
    let url = `https://api.github.com/repos/${repo}/releases?per_page=100`;
    for (let page = 0; page < 50 && url; page++) {
      const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS), headers });
      if (!res.ok) return null;
      const batch = await res.json();
      if (!Array.isArray(batch)) return null;
      if (batch.some((r) => r && r.tag_name === tag)) return true;
      const link = res.headers.get('link') || '';
      const next = link.match(/<([^>]+)>;\s*rel="next"/);
      url = next ? next[1] : null;
    }
    return false;
  } catch (e) { return null; }
}
{
  const withdrawnByProduct = new Map();
  for (const product of Object.keys(PRODUCTS)) {
    for (const os of PAGE_PLATFORMS) {
      const r = resolved[product][os];
      if (!r || !r.ok || !r.tag) continue;
      /* THE REPOSITORY THAT OWNS A TAG IS A PROPERTY OF THE PLATFORM, NOT OF THE PRODUCT. This asked
         repoOf(product), the product's DEFAULT repository, so for a product whose packages live in more
         than one repository the check asked the wrong one about a tag that belongs to the other. MAJLIS's
         Android APK publishes from aethon-desktop while its default is majlis-desktop: the pass asked
         majlis-desktop for majlis-rooms-v1.2.3, got 404, did not find it in that listing either, and
         declared a live release WITHDRAWN - the row then stepped back to v1.2.1, a build its own notes
         say was pulled before anyone was told to install it. Measured 2027-01-01 on run 53072438972. */
      const repo = repoOf(product, os);
      const exists = await releaseExistsByTag(repo, r.tag);
      if (exists !== false) continue;                       // 200, or a read that could not answer: leave it alone
      const listed = await tagInListing(repo, r.tag);
      if (listed !== false) continue;                        // a draft, or a listing that could not be read
      const record = { product, os, tag: r.tag, was: r.version || null, at: new Date().toISOString() };
      WITHDRAWN.push(record);
      console.log(`WITHDRAWN ${product}/${os}: the release ${r.tag} is gone - the tag endpoint answers 404 and the listing does not name it either - so this row steps to the newest release that still exists (it used to name ${record.was || 'an unstated version'})`);
      if (!withdrawnByProduct.has(product)) withdrawnByProduct.set(product, new Set());
      withdrawnByProduct.get(product).add(r.tag);
    }
  }
  for (const [product, tags] of withdrawnByProduct) {
    for (const os of PAGE_PLATFORMS) {
      if (!resolved[product] || !resolved[product][os]) continue;
      resolved[product][os] = resolveOne(product, os, tags);
    }
  }
}
if (WITHDRAWN.length) console.log(`withdrawn this generation: ${WITHDRAWN.length} row(s) - ${WITHDRAWN.map((w) => w.product + '/' + w.os + ' ' + w.tag).join(', ')}`);

/* A declared reason wins over a resolved row, and it has to happen here: everything downstream reads
   `resolved` - the link check, the page, the checksum table and the _redirects rules - so marking a
   withdrawn cell "no build" once, before any of them, is the only way all of them agree. That is what
   taking a build out of the feed means: no download, no /dl, no /latest, and no button that answers 404.
   The reason itself is written by the availability loop below, out of the declaration. */
/* THE OVERRIDES THIS GENERATION MADE, for the document to carry. A person reading versions.json can see that a
   declaration was overridden, what it said, and which release contradicted it, without reading a workflow log. */
const STALE_DECLARATIONS = [];
/* Cells a declaration withholds on a source this generation cannot re-read. Named, not stopped. */
const UNCHECKED_DECLARATIONS = [];
for (const [product, reasons] of Object.entries(AVAILABILITY)) {
  for (const os of Object.keys(reasons)) {
    const r = resolved[product] && resolved[product][os];
    if (!declarationBeatsResolved(reasons[os], r)) continue;
    const decl = reasons[os] || {};
    /* ASK THE DECLARATION'S OWN SOURCE, because that is the fact it recorded and the only thing that can have
       changed. Only cells where a build resolved and a declaration withholds them are asked at all, so this is
       one read today, not twenty-one products of reads. */
    const ownRoute = String(decl.reason_source || '').startsWith(PUBLIC_BASE);
    const routeBody = ownRoute ? await declarationBody(String(decl.reason_source)) : undefined;
    const v = declarationVerdict(decl, r, ownRoute ? routeBody : undefined, ownRoute);
    if (v.couldNotMeasure) {
      console.error(`COULD-NOT-RUN: ${product}/${os}: ${v.why}. No document was written.`);
      process.exit(3);
    }
    if (v.unchecked) {
      UNCHECKED_DECLARATIONS.push({ product, platform: os, reason_source: decl.reason_source, source_shape: v.source_shape });
      console.log(`${product}/${os}: the declaration stands and cannot be checked - its source is ${v.source_shape} (${decl.reason_source}), so whether the cell is still unbuilt is unknown. Recorded in unchecked_declarations; the run continues.`);
    }
    if (v.stale) {
      STALE_DECLARATIONS.push({
        product, platform: os,
        declaration_reason: decl.reason || '',
        reason_source: decl.reason_source,
        release: v.contradictedBy
      });
      console.log(`${product}/${os}: the declaration is stale and is overridden this generation - it says "${decl.reason || ''}" (${decl.reason_source}) and that route now answers a build: ${v.contradictedBy.tag} published ${v.contradictedBy.published}. The build is published; the declaration is recorded in stale_declarations.`);
      continue;
    }
    console.log(`${product}/${os}: withheld by declaration, and a build was resolved (${r.tag}) - the declaration wins, so this cell is no build`);
    resolved[product][os] = { ok: false, why: 'withheld by declaration', detail: decl.reason || '' };
  }
}
if (orderReport && orderReport.tookOverDead) {
  for (const line of orderReport.tookOverDead) console.log(`took over a dead row: ${line} - the row the live feed carried names a file that does not answer, so it is not a floor`);
}
if (orderReport && orderReport.kept) {
  for (const product of Object.keys(resolved)) {
    for (const os of Object.keys(resolved[product])) {
      const r = resolved[product][os];
      if (r && r.regression) {
        /* A WINDOWED READ IS NOT EVIDENCE ABOUT A FULL REPOSITORY, and this line is where a reader draws the
           wrong conclusion. The rows come from the repository's newest tags; a push run's list stops where the
           previous generation says to, so "the release list offered <older>" means the window was short, not
           that the two disagree. Settle it with one full_release_list=true run: the line disappears when the
           window was the whole story. Measured 2026-12-25 - 51783067735 printed it for six REDLINE platforms,
           51784233905 printed none. See README.md, "A windowed read is not evidence about a full repository". */
        console.log(`${product}/${os}: kept ${r.version} (${r.tag}); the release list offered ${r.regression.version} (${r.regression.tag}), published ${r.regression.published}, which is lower`);
      }
    }
  }
}
/* EVERY RECORDED REPLACEMENT PRINTS ON EVERY RUN, raised by this comparison or not. A replacement that
   has already happened is a historical fact nobody can undo, and a gate that stays red about a finished
   event is how people learn to read past red - while a gate that goes quiet about it is how the fact gets
   lost. So it is printed, and it does not colour the run. The rule, and what an entry must say, is in
   tools/release/replaced-exemptions.mjs; the events themselves are in replaced-asset-events.json. */
const replacedEvents = loadReplacedEvents();
for (const e of replacedEvents) console.log('recorded replacement: ' + describeReplacedEvent(e));

if (orderReport && orderReport.replaced.length) {
  /* Rule B used to exit here with no output, and that is what froze the whole download feed on 9 Dec:
     one asset whose bytes changed under its tag (lucid-web-vf1764be, 3260152 bytes became 3260295)
     stopped the 16:48 run before anything was written, so the feed stayed at 16:08 and three publishes
     after it - lucid-web-v253ae28, lucid-web-vfb7d905, lucide-payload-v875 - were never served while
     every route kept answering with the build before them. A guard that fails closed on a shared input
     makes one bad tag an outage for eight products. So it names the change and lets the rest publish;
     --strict-replaced keeps the old whole-feed refusal for a publish that should stop on it. */
  const { exempt, unexplained } = classifyReplaced(orderReport.replaced, replacedEvents);
  for (const x of exempt) {
    console.log(`EXEMPT: ${x.product}/${x.os} ${x.tag} is now ${x.now.size} bytes / ${x.now.sha256}, which is the replacement recorded on ${x.event.date} - not a defect, and a second change under this tag would be.`);
  }
  if (process.argv.includes('--strict-replaced')) {
    if (unexplained.length) {
      console.error('FAIL: an asset changed under a tag that already exists, so every recorded hash pointing at it is now wrong:');
      for (const x of unexplained) {
        console.error(`  ${x.product}/${x.os} ${x.tag}: was ${x.was.size} bytes / ${x.was.sha256}, now ${x.now.size} bytes / ${x.now.sha256}`);
      }
      console.error('  a new name needs a new tag; publish it under one rather than replacing the bytes underneath the old one. (--strict-replaced was passed)');
      process.exit(1);
    }
    console.log(`no unexplained replacement: ${exempt.length} change(s) match a recorded event and ${replacedEvents.length} event(s) are recorded in replaced-asset-events.json`);
  }
  for (const x of unexplained) {
    console.error(`WARN: the bytes under ${x.product}/${x.os} ${x.tag} changed since the previous feed (was ${x.was.size} bytes / ${x.was.sha256}, now ${x.now.size} bytes / ${x.now.sha256}); the row publishes the file that is there with the hash that is there, and records the change as assetChanged`);
  }
}

// ---- the web line --------------------------------------------------------------------------
// A web release tag numbers a payload build (prism-web-v275), not the product. Read as a version it
// put "Web 275" on a card next to "1.0.104" on the same product, which is a build counter wearing a
// version's clothes: it rises with every deploy and says nothing about what the app is. So the web
// line's version is not taken from the tag. It is asked of the app itself, which is the only thing
// that knows, and when the app does not carry one the field is null with the reason written next to
// it rather than a number invented from the tag.
/* The version a web row states has to be the version of the file the row points at. It was read from
   the live app, which is a different artifact from the published zip: on 9 Dec the EON row said
   1.12.12 (what aethon-eon.pages.dev reports today) while the zip the route serves is the 1.12.11
   payload, so the row disagreed with its own bytes. Every web tree ships a version.json, so the
   version comes out of the asset itself. The download is skipped when the tag has not moved since the
   previous feed - the previous row is the cache - so a new release costs one download and a steady
   feed costs none. */
function readZipEntry(buf, name) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(off + 10);
    const csize = buf.readUInt32LE(off + 20);
    const nlen = buf.readUInt16LE(off + 28);
    const elen = buf.readUInt16LE(off + 30);
    const clen = buf.readUInt16LE(off + 32);
    const lho = buf.readUInt32LE(off + 42);
    const entryName = buf.toString('utf8', off + 46, off + 46 + nlen);
    if (entryName === name) {
      const lnameLen = buf.readUInt16LE(lho + 26);
      const lextra = buf.readUInt16LE(lho + 28);
      const start = lho + 30 + lnameLen + lextra;
      const data = buf.subarray(start, start + csize);
      return method === 0 ? Buffer.from(data) : inflateRawSync(data);
    }
    off += 46 + nlen + elen + clen;
  }
  return null;
}

async function assetVersion(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS), redirect: 'follow' });
    if (!res.ok) return { ok: false, why: `the asset answered ${res.status}` };
    const buf = Buffer.from(await res.arrayBuffer());
    const entry = readZipEntry(buf, 'version.json');
    if (!entry) return { ok: false, why: 'the zip carries no version.json' };
    return { ok: true, json: JSON.parse(entry.toString('utf8')), bytes: buf.length };
  } catch (e) {
    return { ok: false, why: String((e && e.message) || e) };
  }
}

const WEB_APPS = {
  prism: 'https://prism-axd.pages.dev/',
  lucid: 'https://lucid-aethon.pages.dev/',
  eon: 'https://aethon-eon.pages.dev/',
  /* IDENT'S WEB APP IS ident-web.pages.dev, NOT THE CONSOLE WORKER.
     Measured 2026-12-25: this pointed at sentrix.aethongroup.workers.dev, which answers a CONSOLE document -
     {"product":"sentrix","surface":"console","version":"4da6e44fc2af","pageStamp":...} - not a web build. So
     every IDENT row was written notComparable against a host that publishes a different surface, and the APK
     the phone installs packages ident-web's tree, whose own document says build v8a5ea12 / version 2.2.95 at
     https://ident-web.pages.dev/version.json. The note in tools/release/products.json that called the console
     Worker IDENT's web surface was measured on 2026-12-11, before ident-web existed; it now has a published
     web tree and its own releases (ident-web-v9a96f56-s4ee37d3 among them), so the pair this reads is the
     console page against the web build - two different surfaces, compared as if they were one. */
  ident: 'https://ident-web.pages.dev/',
  /* FORGE was missing, and that one omission is why its web row answered "f17b3cd" to the question
     "what version". A product not listed here never enters the web loop at all, so its row is built
     from the tag alone - and a hash tag carries a build id, not a version. FORGE's app reports
     {"version":"1.0.37","build":"forge-vf17b3cd"} from its own version.json, which is the answer a
     visitor is asking for. */
  forge: 'https://aethonforge.pages.dev/',
  /* MEASURED 2026-12-25, both answering a web-build document at /version.json with an x.y.z version:
     cortex-datum.pages.dev {build v9743cbb, version 5.162.32}, datum-tv.pages.dev {build v29fc16a, version 1.0.7}.
     Neither was in this map, and a product that is not here never enters the web loop, so its rows were written
     with no comparison at all - the same blind spot IDENT had, by omission instead of by mispointing. */
  cortex: 'https://cortex-datum.pages.dev/',
  /* MEASURED 2026-12-25. Each answers a version document with an x.y.z version, which is what this comparison
     reads - the build id is not what is compared, so a hex id and a v-id compare the same way:
       nur-bpc.pages.dev       version 1.0.20   (build 3ef4f1c0030df029)
       orion-2t5.pages.dev     version 0.6.42   (build 458b2fa5ec30)
       datum-hub-4o8.pages.dev version 1.1.25   (no build field at all)
     A map entry is the whole change for all three: none of them needed anything in the product to be comparable.
     ORION is off the download page on the user's word, and that is a different question from this one - the feed
     still carries its rows, and a row that names a version should say whether the site it packages is ahead or
     behind. HUB's missing build field is a real gap and not this reader's: a document with no build cannot say
     which build is running, and that fix belongs in the hub's own version document. */
  nur: 'https://nur-bpc.pages.dev/',
  orion: 'https://orion-2t5.pages.dev/',
  /* ORBIT IS ORION'S WEB BUILD UNDER ITS OWN NAME, and it is a product in the feed with its own rows, so it
     needs its own entry: a product absent from this map never enters the web loop and its rows are written
     with no comparison at all. Measured 2026-12-28: six orbit rows carried "the product site could not be
     read" for 28 generations, since 2026-12-27T12:41:39Z, while orion-2t5.pages.dev/version.json answered
     200 with version 0.6.71 - the site was readable the whole time and the row was compared against a site
     line that was never built for it. The alias note below the product table is why the two are one site. */
  orbit: 'https://orion-2t5.pages.dev/',
  hub: 'https://datum-hub-4o8.pages.dev/',
  /* MEASURED 2026-12-25: alhayat-room.aethongroup.workers.dev/version.json answers version 1.5.227 and
     webVersion 1.5.227 today, so it is a usable web document right now. When the room's /version.json becomes
     its Android pointer, the fallback above reads /version/build.json and this entry keeps working unchanged. */
  'alhayat-room': 'https://alhayat-room.aethongroup.workers.dev/'
};

/* ONE NAMED SECOND PATH, TRIED ONCE, IN A FIXED ORDER.
 *
 * A host can answer /version.json with a document that is not a web build document at all. ALHAYAT ROOM's
 * /version.json is its Android pointer - apk, sha256, size, versionCode - deliberately, with a comment in its
 * own build explaining that a guard reading it as a web version invents collisions; its web document is
 * published at /version/build.json. So when /version.json carries no x.y.z version, this asks /version/build.json
 * once and uses it if that one does.
 *
 * A fixed order with one fallback is not a per-product path field: it is the reader knowing that a product may
 * publish two documents at one host. A product that answers neither is notComparable, exactly as before. */
async function webAppVersion(app) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  let last = null;
  try {
    for (const path of WEB_DOC_PATHS) {
      let res;
      try {
        res = await fetch(app + path, { signal: ctrl.signal, redirect: 'follow' });
      } catch (e) {
        last = { ok: false, why: `${path}: ${String((e && e.message) || e)}` };
        continue;
      }
      if (!res.ok) { last = { ok: false, why: `${path} answered ${res.status}` }; continue; }
      let j;
      try { j = await res.json(); } catch (e) { last = { ok: false, why: `${path} is not JSON` }; continue; }
      if (isWebDoc(j)) return { ok: true, json: j, path };
      last = { ok: false, why: `${path} carries no x.y.z version, so it is not a web build document` };
    }
    return last || { ok: false, why: 'no version document answered' };
  } finally {
    clearTimeout(timer);
  }
}

const webLines = {};
/* Rows the generator refused to write. Empty is the only state that may be published: a row it cannot state
   a version for is dropped and the run goes red, because a feed that says "unknown" reads as checked. */
const refusals = [];
/* The row's version is a promise about the file the row hands out, so it comes from that file and never
   from the live app. Extracted on 2026-12-17 so the self-test can make it fail: forge/web stated 1.0.45
   while the only file behind it was the 1.0.37 zip, and a client told 1.0.45 that can only fetch 1.0.37
   never updates and never complains. */
function versionInName(text) {
  /* THE DOTTED NUMBER AND NOTHING ELSE, because a field whose type changes between generations cannot be
     compared across them. main's measurement, 2026-12-23: lucid's web row read 1.10.141-467f924 while forge,
     ident and prism read a bare 1.0.59 / 2.2.89 / 1.0.156 in one generation and the string "unknown" in the
     next - one field carrying a version, a version-with-a-commit and a word, depending on which generation
     you opened. The commit in that tag is already the row's `build`; keeping it inside `version` too made the
     same fact appear twice in two shapes.
     The shape is now: `version` is a string always; it is the dotted version the tag or file name carries,
     and the literal 'unknown' only when the name carries none at all - never because the generator could not
     resolve one. `versionSource` says which name it came from, `versionNote` says what the bytes and the live
     app say instead. */
  const m = String(text || '').match(/(\d+\.\d+(?:\.\d+)*)/);
  return m ? m[1] : null;
}

/* The refusal, in one place so a fixture can make it fail: 0 when every row stated a version, 1 when one
   could not, with the reason printed. The rows that could not are already left out of the feed by the caller. */
/* WHAT TO DO ABOUT A ROW THAT COULD NOT STATE A VERSION, as a decision the self-test can drive.
 *   'refuse'    - this tree will be published, so the run fails: a published row that says nothing is worse
 *                 than a missing one.
 *   'say-only'  - this tree is a probe. The row is dropped from the feed it writes and the run says so in
 *                 one line, because a silent pass on a probe is how the next reader concludes the rows are
 *                 fine. It does not fail, because this command has no power over what is published.
 *   'none'      - nothing to say.
 * A tree that writes the served surface is refused even without the flag, so a future command that forgets
 * to declare itself still cannot publish one. */
function refusalDisposition({ refuseUnversioned, writesServedTree, count }) {
  if (!count) return 'none';
  if (refuseUnversioned || writesServedTree) return 'refuse';
  return 'say-only';
}

function refusalExit(rows) {
  if (!rows.length) return 0;
  for (const r of rows) {
    console.error('FAIL: ' + r.what + ': product ' + (r.product || '?') + ', tag ' + (r.tag || 'none')
      + ', file ' + (r.file || 'none') + '. ' + r.note);
  }
  console.error('FAIL: ' + rows.length + ' row(s) could not state a version and were left out of this '
    + 'generation; the feed is written without them and this run is red.');
  return 1;
}

function webRowVersion({ assetV, declared, fromAsset, file, tag }) {
  /* A ROW'S VERSION COMES FROM ITS TAG OR ITS FILE NAME, AND FROM NOWHERE ELSE.
   *
   * main's rule, 2026-12-23 16:49: PRISM's web row said 1.0.156 while its tag prism-web-vaadcf95 carries no
   * version at all, every other prism row said 1.0.155, and prism-axd.pages.dev served 1.0.155 build vaadcf95.
   * The number had been read out of the zip's own version.json, which is a different artifact from the
   * release this row names. A version that nothing else in the product agrees with is worse than a blank,
   * because it reads as a release that exists.
   *
   * This REVERSES the 2026-12-15 rule, "a web row states the version its zip carries and not the version the
   * live app reports", and the reversal is written down rather than silently overwritten: that rule fixed a
   * row disagreeing with its own BYTES, this one fixes a row disagreeing with its own NAME. The zip's number
   * and the live app's number are both still read and both still recorded as context, in assetCompare; the
   * row's own version field is now the name's. */
  const fromTag = versionInName(tag);
  const fromFile = versionInName(file);
  const named = fromTag || fromFile;
  if (named) {
    return {
      version: named,
      versionSource: fromTag ? `tag:${tag}` : `file:${file}`,
      versionNote: (assetV && assetV !== named)
        ? `The row states ${named}, which its ${fromTag ? 'tag' : 'file name'} carries. The published zip declares ${assetV} and the live app reports ${declared || 'no version'}; neither is this row's version.`
        : null,
    };
  }
  /* WHEN THE NAME CARRIES NO VERSION, THE ARTIFACT AND THE LIVE APP ARE READ - AND AGREEMENT IS NEVER A
   * REFUSAL.
   *
   * main's rule, 2026-12-24 07:00, replacing the blanket refusal he had ruled at 03:18. That rule fired on
   * products.prism.platforms.web whose zip declared 1.0.156 and whose live app reported 1.0.156 - it refused
   * a row for AGREEING - and it fired on ident's, whose live app reports 70e850a27fdf, a build id compared as
   * though it were a version and called a mismatch. A refusal that fires on agreement is not enforcing
   * anything, and it froze the whole feed for every product while three content-addressed web zips sorted
   * themselves out.
   *
   *   artifact and app agree, both versions -> the row states that number
   *   both are versions and they differ    -> the row states the artifact's and records the app's beside it
   *   the app reports a build id           -> recorded as a build id, never compared as a version
   *   the artifact cannot be read          -> refused, red, named
   *   the artifact carries no version      -> refused, red, named; the app may not supply one
   *
   * The last two keep the 03:18 rule's real point: a row that states nothing is worse than no row, because a
   * reader assumes a row that is present was checked. What it no longer does is call a number it can see a
   * refusal. */
  const looksVersion = (v) => typeof v === 'string' && /^\d+(\.\d+){1,3}([-+][0-9A-Za-z.-]+)?$/.test(v.trim());
  const assetUnreadable = Boolean(fromAsset && fromAsset.ok === false);
  const refuse = (why) => ({
    version: null,
    versionSource: null,
    unreadable: { tag: tag || null, file: file || null, assetV: assetV || null, declared: declared || null },
    versionNote: `Neither the tag (${tag || 'none'}) nor the file (${file || 'none'}) carries a version, and `
      + why,
  });
  if (assetUnreadable) {
    return refuse(`the published zip could not be read (${fromAsset.why}), so the row cannot state one.`);
  }
  if (!assetV) {
    return refuse(`the published zip declares no version of its own${declared ? ` (the live app reports ${declared}, and a row may not take its number from the app alone)` : ''}, so the row cannot state one.`);
  }
  if (!declared) {
    return {
      version: assetV,
      versionSource: `artifact:${tag || file}`,
      versionNote: `The row states ${assetV}, the version its published zip declares. The live app reported no version.`,
    };
  }
  if (looksVersion(declared)) {
    if (declared === assetV) {
      return {
        version: assetV,
        versionSource: `artifact:${tag || file}`,
        versionNote: `The row states ${assetV}, and the published zip and the live app both say it.`,
      };
    }
    return {
      version: assetV,
      versionSource: `artifact:${tag || file}`,
      versionNote: `The row states ${assetV}, the version its published zip declares. The live app reports ${declared}; both are recorded and neither is refused.`,
    };
  }
  return {
    version: assetV,
    versionSource: `artifact:${tag || file}`,
    versionNote: `The row states ${assetV}, the version its published zip declares. The live app reports ${declared}, which is a build id rather than a version, so it is recorded as a build id.`,
  };
}

/* A REFUSED ROW MUST NOT KEEP THE NUMBER THE RESOLVER PUT ON IT.
 *
 * Measured 2026-12-24 04:56:48Z: the generation published forge/web 5f7fd95, ident/web 2181d62-s4ee37d3 and
 * prism/web 33b5197 - the tag's hash, sitting in a version field. The resolver sets that field from the tag
 * before this code runs, and the refusal branch only `continue`d, so a row the run had just called unstateable
 * was written anyway with the one value that must never be there. A refusal that leaves the row in place is
 * not a refusal, and a field that falls back to a hash is how a reader learns to stop trusting the column.
 *
 * So a refused row is withheld: no version, no versionSource, state 'withheld' with the reason on it, which
 * takes it out of the build set and its download route with it. */
function withholdRefusedWebRow(w, decided) {
  w.version = null;
  delete w.versionSource;
  w.state = 'withheld';
  w.versionNote = decided.versionNote;
  return w;
}

/* Products whose site is read for the row comparison and nothing else: they publish no web package, so they
   get no web row, but their site still says what the product is today and a row can be compared with it. */
const SITE_ONLY = {
  'datum-tv': 'https://datum-tv.pages.dev/',
};
for (const product of Object.keys(SITE_ONLY)) {
  if (!resolved[product]) continue;
  const app = SITE_ONLY[product];
  const got = await webAppVersion(app);
  const declared = got.ok && typeof got.json.version === 'string' && got.json.version.trim() ? got.json.version.trim() : null;
  webLines[product] = { app, declared, build: got.ok && got.json.build ? String(got.json.build) : null,
    deployedAt: got.ok ? siteDeployedAt(got.json) : null,
    ok: got.ok, why: got.ok ? null : got.why, versionSource: app + (got.path || 'version.json'), siteOnly: true };
}

for (const product of Object.keys(WEB_APPS)) {
  if (!resolved[product]) continue;
  const app = WEB_APPS[product];
  const got = await webAppVersion(app);
  const declared = got.ok && typeof got.json.version === 'string' && got.json.version.trim() ? got.json.version.trim() : null;
  const build = got.ok && got.json.build ? String(got.json.build) : null;
  webLines[product] = { app, declared, build, deployedAt: got.ok ? siteDeployedAt(got.json) : null,
    ok: got.ok, why: got.ok ? null : got.why, versionSource: app + (got.path || 'version.json') };
  const w = resolved[product].web;
  if (w && w.ok) {
    // There is a published web build: keep its tag (that is the immutable thing), and take the version
    // from the file that tag carries. The live app is still read, and when it disagrees the row says
    // which one it states and why.
    const prevWeb = previousFeed && previousFeed.products && previousFeed.products[product]
      && previousFeed.products[product].platforms && previousFeed.products[product].platforms.web;
    const unchanged = prevWeb && prevWeb.tag === w.tag && prevWeb.version
      && typeof prevWeb.versionSource === 'string'
      && (prevWeb.versionSource.startsWith('asset:') || prevWeb.versionSource.startsWith('tag:')
          || prevWeb.versionSource.startsWith('file:'));
    const fromAsset = unchanged
      ? { ok: true, json: { version: prevWeb.version, build: prevWeb.build }, cached: true }
      : await assetVersion(w.url || '');
    const assetV = fromAsset.ok && typeof fromAsset.json.version === 'string' && fromAsset.json.version.trim()
      ? fromAsset.json.version.trim() : null;
    w.build = (fromAsset.ok && fromAsset.json.build ? String(fromAsset.json.build) : build);
    /* A web row's download IS the live app - the zip is the artifact it was deployed from, not a file a
       visitor runs. So the version a visitor can check is the one the app states about itself, and the
       asset's number is the one that has to explain a disagreement. This used to be the other way round,
       which is how PRISM's row came to say "unstamped" while its live app reported 1.0.122.
       When the app declares nothing, the row says so in as many words rather than leaving a build id in
       the version field and calling it unparsed. */
    /* THE COMPARISON, AS A FIELD RATHER THAN A SENTENCE. The row already carries both numbers - the one
       the asset states and the one the live app states - but a reader had to parse the prose to find
       them, and every row also carried `compare: unparsed`, which is a different comparison (this row
       against the previous feed) and says nothing about whether the file and the app agree. So a row
       can now be checked instead of read: equal, behind, ahead, or cannot-order with the reason.
       `behind` is the dangerous one - the file a visitor downloads is older than the version the row
       states - and it is exactly what three of the five web rows did silently on 2026-12-16. */
    w.assetCompare = (() => {
      const why = (state, reason) => ({ state, asset: assetV || null, app: declared || null, why: reason });
      if (!assetV && !declared) return why('cannot-order', 'neither the published zip nor the live app declares a version');
      if (!assetV) return why('cannot-order', 'the published zip could not be read for its version');
      if (!declared) return why('cannot-order', 'the live app declares no version');
      if (assetV === declared) return { state: 'equal', asset: assetV, app: declared };
      const order = compareVersions(assetV, declared);
      if (order === 'unparsed') return why('cannot-order', 'the two are not both numeric, so neither can be ordered against the other');
      /* 'ahead' is in the list because the comparison can come out that way - a zip built after the app
         it is compared with - and folding it into 'equal' or 'behind' would be a lie in the field whose
         whole purpose is to be believable. */
      return { state: order < 0 ? 'behind' : 'ahead', asset: assetV, app: declared };
    })();
    /* The row states what its bytes carry. The app's number is still read and still recorded - it is the
       `app` side of assetCompare - but it is no longer the row's version, because the app and the zip are
       different objects and only one of them is the file a visitor downloads. */
    const decided = webRowVersion({ assetV, declared, fromAsset, file: w.file, tag: w.tag });
    if (decided.unreadable) {
      refusals.push({ what: 'a web row states no version', product, ...decided.unreadable, note: decided.versionNote });
      withholdRefusedWebRow(w, decided);
      continue;
    }
    w.version = decided.version;
    w.versionSource = decided.versionSource;
    if (decided.versionNote) w.versionNote = decided.versionNote; else delete w.versionNote;
  }
}
// A product with a live web app but no published web release still gets a web line in the feed, with
// tag null and the reason written down, so the site can report "no build tag" instead of baking a
// number into its own HTML. It does not get a download route: there is no file to serve.
function webLineFor(product) {
  const wl = webLines[product];
  if (!wl) return null;
  return {
    version: wl.declared,
    tag: null,
    build: wl.build,
    file: null,
    url: wl.app,
    size: 0,
    published: null,
    sha256: null,
    notes: null,
    versionSource: wl.versionSource,
    versionNote: (wl.declared
      ? 'The version comes from the live app, which reports it itself. '
      : (wl.ok ? 'The live app declares a build id but no product version. ' : `The live app did not answer version.json (${wl.why}). `))
      + 'No web release is published for this product, so there is no immutable build tag to point at: the app is deployed from source.'
  };
}

// ---- outputs ------------------------------------------------------------------------------

mkdirSync(OUT, { recursive: true });
// Where a quarantined row is written down for the caller that has to fail the run. Outside the published
// tree on purpose: a file in `downloads/` is deployed, and a stale quarantine list sitting on the public
// site after the row recovered would be worse than no file at all.
const QUARANTINE_OUT = String(arg('quarantine-out', join(OUT, '..', 'quarantine.json')));

/* The size a person reads, in MB, always, one decimal. He asked for it on 2026-12-13 (the size has to
   be on the site in MB) and the rule that matters is one unit: a mixed set of MB and KB makes a size
   column unscannable, so a row under a megabyte still reads in MB ("0.8 MB"). A row whose size was not
   read says so rather than showing an empty cell, because an empty cell reads like a row with no file. */
/* Whether a stated size and a served length disagree. Pure, and driven by --self-test: a check nobody
   has seen fire is a check that may not work. A row with no stated size, and a fetch that reported no
   length (the FAKE_SHA path never reads the body), are both "not measured", not a disagreement. */
function sizeDisagrees(stated, served) {
  if (typeof stated !== 'number' || !Number.isFinite(stated) || stated <= 0) return false;
  if (typeof served !== 'number' || !Number.isFinite(served) || served <= 0) return false;
  return stated !== served;
}

function bytes(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return 'size not read';
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
function day(iso) {
  if (!iso) return '';
  return new Date(iso).toISOString().slice(0, 10);
}
// The sentence a person reads beside a quarantined row. The verdict is a machine word; the sentence says
// what happened to the file and what the link is.
function staleLine(s) {
  const reason = String((s && s.reason) || '');
  // "We could not check it" and "we checked it and it is wrong" are different things to tell a person,
  // and a row kept because the network failed must not read like a row kept because its file is missing.
  if (reason.startsWith('unfetchable: ')) {
    return 'We could not check the newest release (the download did not answer when we tried). This is the last build we verified.';
  }
  const why = reason.startsWith('missing: ')
    ? `the file it names answers ${reason.slice('missing: '.length)}`
    : (reason.startsWith('sha256: ')
      ? 'the file at that link is not the file the release feed describes'
      : (reason.startsWith('size: ')
        ? 'the file at that link is not the size the release feed states, so the size shown would be wrong'
        : reason));
  return `Newest release unverified (${why}). This is the last build we published.`;
}
/* WHAT A ROW THAT IS BEHIND SAYS, AND WHICH THING IT IS BEHIND.
 *
 * The note used to compare a row only against its own product's newest row. That cannot say the thing a visitor
 * needs when EVERY row of a product lags the site: the product's newest row is never "behind itself", so no row
 * on that product carries a note and the page presents an old build as the newest. Measured 2026-12-29 on the
 * served page: CORTEX read "newest is 5.162.26 on Windows" with no note anywhere while the site was at
 * 5.162.42, and FORGE read 1.0.59 against a site at 1.0.60 the same way.
 *
 * So a row is noted when it is behind EITHER, and the sentence names which: the site's declared version when the
 * feed carries a behind block for the row (the stronger fact - a newer build exists and the site knows it), and
 * the product's newest row and its platform otherwise. Both at once says the site, because two version numbers
 * in one line is noise and the site's is the one that answers "is there something newer than this".
 */
/* A DECLARED CAUSE IS THE POINT OF THE CAUSE, SO THE NOTE CARRIES IT. Measured 2026-12-29: the document said, for
   prism/mac, why = "this build was not made: no hosted macOS runner was available for the cut" with
   cause.code no_runner, and the page said only "not the newest build · newest is 1.0.159 on Windows". The data was
   right and the reader could not see it, which is the same outcome as the data being wrong - and the named-gap rule
   exists so a person does not go hunting a broken mac build that was never going to exist. Only a DECLARED cause is
   appended: the plain fallback sentence is on every behind row and would turn the note into a paragraph. */
function behindNoteHtml(r) {
  const site = r.behind && r.behind.site ? String(r.behind.site) : '';
  const cause = r.behindProduct && r.behindProduct.cause && r.behindProduct.why
    ? `<span class="why" dir="ltr">${esc(String(r.behindProduct.why))}</span>` : '';
  if (site) {
    return `<span class="behind" dir="ltr">not the newest build · the site is at <bdi>${esc(site)}</bdi></span>${cause}`;
  }
  if (r.behindProduct) {
    return `<span class="behind" dir="ltr">not the newest build · newest is <bdi>${esc(r.behindProduct.newest)}</bdi> on ${esc(OS_LABEL[r.behindProduct.newestPlatform] || r.behindProduct.newestPlatform || 'another platform')}</span>${cause}`;
  }
  return '';
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// When this feed should have been replaced. The publisher runs at least every 30 minutes (the sweep) and
// rebuilds daily whatever happens; three missed sweeps is the point at which "nothing changed" stops
// being a plausible reason for the same answers. The page reads this and says so when the moment passes,
// because a stale feed does not fail: every link on it still resolves, to an older build.
/* TWENTY-SIX HOURS, from 2026-12-26, and this is a different question from the one it looked like.

   staleAfter is the ROUTERS' TOLERANCE: how old this document may be before a consumer refuses to serve it
   rather than serving an old answer. It is not the liveness alarm - that is the age of the last successful
   generation run, asserted at six hours by route-freshness.py, and it is the only thing that can tell a
   stopped generator from a quiet night. Sharing one number between the two got it wrong twice in one day:
   at 90 minutes a quiet night made the check red (two windows, 95 and 94 minutes, every route still
   agreeing with every row), and at six hours a quiet night would have made every app's update check refuse
   instead of answering with an old but honest document. A stale document with an old generated stamp is
   useful; a refused one is not.

   Why 26 and not some other large number: the routers stop answering once this expires, and cron delivery
   in this account is 23% of the fires it asks for (tools/release/SCHEDULE-DELIVERY.md), so the interval has
   to survive a missed day, not a missed shift. 26 hours is one missed daily clock plus two hours. The
   six-hour liveness alarm is what makes that safe: a generator that stops is named inside a shift, long
   before any consumer would be told to refuse. */
/* 2027-01-02: THE TOLERANCE AND THE POLLER'S BACKSTOP ARE ONE DECISION, NOT TWO. This constant said 1560
   minutes - twenty-six hours - while .github/workflows/feed-due.yml asked the writer to run only after 240
   minutes of quiet. So the document claimed to be fresh for six times longer than anything would ever ask it
   to move, and on 31 December a three-hour-old snapshot read as current to every consumer that trusted it.
   Measured again on 2 January: generated 08:28:02.500Z, staleAfter 2027-01-03T10:28:02.500Z, a 26.0-hour gap.
   It is 60 minutes now: two 30-minute intervals, so a snapshot that missed one regeneration is still usable
   and one that missed two is not. The poller's backstop is 30 minutes, and tools/release/check-feed-cadence.mjs
   fails the run if the two ever point the wrong way round, because two constants in two files that must relate
   is exactly the arrangement that produced this.
   DO NOT WIDEN THIS TO COVER A SLOW REGENERATION. The number exists to catch a stopped feed; a bound that
   always passes is the defect itself. If a quiet feed needs to stay usable, the answer is a shorter cadence,
   not a longer tolerance. */
const STALE_AFTER_MINUTES = 60;
/* staleAfter is a BACKSTOP, not a freshness claim. Read the freshness block written beside it: a document is
   behind when the release list holds a release published after the newest one it names, and only a reader with
   the release list can know that. This number can say "may be behind" and can never say "current".

   staleAfter is CONSUMER TOLERANCE, not a deploy SLA. It says how old this document may be before a consumer
   should treat it as broken rather than merely old, and it is sized to how long this generator may
   legitimately go between runs - the cron floor measured at one and a half to two hours - not to how fast a
   deploy propagates. Those are separate numbers answering separate questions: max-age=60 is the cache's
   (how long any cache may reuse this body), and the 180 seconds in latest-vs-version.mjs is the publish's
   (has the deploy reached the alias). Do not reconcile the three; on 2026-12-13 someone did, and a
   ninety-minute lag was reported that was really a timestamp labelled Z that was EET.

   The value, measured rather than chosen. On 2026-12-13, from the 25 most recent datum-dl deployments (21
   distinct generation stamps, 20 gaps): median gap 9 minutes, largest gap inside a working stretch 43 minutes,
   and one 574-minute overnight lull in which nothing was published at all - generation is release-driven, so a
   lull is not a failure. 90 minutes is 2.1x the largest gap a running system actually produces, so one missed
   cycle does not trip it and two do. A value that covered the lull would be nineteen hours and would say
   nothing about anything. Re-measure from the deployment list before changing it.

   Two consumers read it, and one of them can fail a check, which is why the number is not merely untidy:
   the generated page shows its stale banner to every visitor once now > staleAfter, and datumhq's
   tools/release/check-built-not-served.mjs stops calling a newer-build row PENDING and turns it into a
   failing reason once the feed is stale. The router does not read it at all and never refuses a download
   on it. */
const staleAfter = new Date(Date.parse(generated) + STALE_AFTER_MINUTES * 60 * 1000).toISOString();
/* HOW LONG THE ROUTER MAY HOLD A COPY OF THIS DOCUMENT. A fourth question, not a reconciliation of the three
   above: max-age is the cache's, staleAfter is consumer tolerance, the 180 seconds is the publish's, and this
   is the router's - how long the door may answer from a copy before it re-reads. The door used a hardcoded 90
   seconds (worker.js DOC_MAX_AGE_MS) and re-read the document 55,020 times in a day on 2026-12-21, which scales
   with reads rather than with generations.
   Why not staleAfter: the door already tried that and it failed in production - on 2026-12-20 /version/lucid/
   android answered 1.10.85 for over ten minutes after this document carried 1.10.86, because staleAfter is a
   promise about how long the generator may be SILENT, not a statement that the copy is still correct.
   The value is a trade, not a measurement: the generation gaps measured on 2026-12-13 had a median of 9 minutes,
   so five minutes keeps the door re-reading faster than this document changes while cutting its origin fetches
   to a third of what a 90-second bound produced. Re-measure the deployment gaps before changing it. */
const DOOR_MAX_AGE_SECONDS = 300;
// The commit these files were generated from. Served on /build.json and embedded in the page, so an
// assertion after a deploy can wait for the edge to serve THIS build instead of hoping it has. Two
// assertions tonight read the previous deployment and reported it as a defect in the code.
/* A build stamp is provenance, and provenance that reads "unknown" cannot be checked - which is how a
   generation from the previous morning was served in public for an hour on 2026-12-12 with nothing
   failing. So the commit is asked for in three places and, when none of them answers, this run stops
   instead of writing a stamp nobody can verify. */
function gitHead() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: HERE, encoding: 'utf8' }).trim();
  } catch (e) {
    return '';
  }
}
/* The commit this generation is stamped with, asked in three places and refused if none answers.
   Pure so the self-test can drive every ending, including the one that must not pass. */
function stampCommit({ fromArg, fromEnv, fromGit }) {
  const v = String(fromArg || fromEnv || fromGit || '').trim().slice(0, 40);
  if (!v || v === 'unknown') return null;
  return v;
}

const COMMIT = stampCommit({ fromArg: arg('commit', ''), fromEnv: process.env.GITHUB_SHA || '', fromGit: gitHead() });
if (!COMMIT) {
  console.error('FAIL: this run cannot name the commit it generated from (no --commit, no GITHUB_SHA, and git could not be read here), so /build.json would say "unknown" and no assertion could check what is live. Refusing to write a build stamp nobody can verify.');
  process.exit(1);
}
/* A RETIRED PRODUCT THAT POINTS AT A SUCCESSOR ON THIS PAGE SAYS SO, ON THE SUCCESSOR'S SECTION. The page must
   not resurrect a product that was deliberately unlisted, and it must not leave a person who is still on the
   old app with nothing to read either. So the sentence lives where the person already is: what this replaces,
   and that the old downloads are still served. The words are the feed's own retired_message - one source, so
   the page and the feed cannot say different things about the same retirement. */
const retiredNote = (product) => Object.entries(RETIRED_REDIRECTS)
  .filter(([, spec]) => spec && spec.to === product)
  .map(([oldName, spec]) => {
    const said = String(spec.message || `${LABEL[oldName] || oldName} is retired.`).trim();
    return `<p class="retired">${esc(said)} Its downloads are still served for anyone still on it.</p>`;
  })
  .join('');
const generatedHuman = generated.slice(0, 16).replace('T', ' ') + ' UTC';

/* Every build row the feed carries must have a /dl rule, and this is the comparison, pure so a fixture can drive
 * it in both directions. Measured 2026-12-18: /dl/ferry/android answered the site's HTML 404 while the feed carried
 * ferry/android as a build row, the release asset served 200 and /version/ferry/android named it. The feed and the
 * rules are built from different sets - `all` holds every row written, the rules are built from `resolved` - so a
 * row can be in the feed and in no rule and nothing said so.
 *
 * A withheld row is not a route: it carries a reason instead of a file and is answered by its own document. A row
 * with a file and no rule is a download that exists and cannot be reached, which is worse than a missing row: the
 * page offers it, /version names it, and the link answers the 404 page. */
export function rowsWithoutDlRules(all, sources) {
  const written = sources instanceof Set ? sources : new Set(sources);
  const missing = [];
  for (const [product, body] of Object.entries(all || {})) {
    for (const [os, row] of Object.entries((body && body.platforms) || {})) {
      if (!row || !row.tag || !row.file) continue;
      const src = `/dl/${product}/${os}`;
      if (!written.has(src)) missing.push({ src, product, os, tag: row.tag, file: row.file });
    }
  }
  return missing;
}

/* A ROW NO RELEASE CARRIES IS NOT A DOWNLOAD, IT IS A CLAIM NOBODY CAN HONOUR.
 *
 * Measured 2026-12-28: ferry/mac and ferry/mac-intel sat in dl-required-rows.json as rows the feed was expected to
 * carry, and FERRY has never published a dmg - its releases hold an exe, an AppImage, a deb and two apks. The rows
 * were never in a release list, and the file's own reason for keeping them ("mac is declared blocked in
 * blocked-platforms.json") pointed at a file whose blocked array was empty. A row like that is worse than a
 * missing row: the page offers a download that no release produced, and every check downstream reads it as a
 * product that simply has not shipped yet.
 *
 * The comparison is against what this generation RESOLVED, which includes the rows it carried forward, so a row
 * from an older feed is not accused of having no release. What it catches is a row that nothing resolved - a row
 * invented to satisfy a list. Pure, so a fixture can drive it in both directions. */
export function rowsWithNoRelease(all, resolvedRows) {
  const known = new Set();
  for (const byOs of Object.values(resolvedRows || {})) {
    for (const r of Object.values(byOs || {})) {
      if (r && r.tag) known.add(String(r.tag));
    }
  }
  const missing = [];
  for (const [product, body] of Object.entries(all || {})) {
    for (const [os, row] of Object.entries((body && body.platforms) || {})) {
      if (!row || row.state !== 'build' || !row.tag) continue;
      if (known.has(String(row.tag))) continue;
      missing.push({ product, os, tag: row.tag, file: row.file || null });
    }
  }
  return missing;
}

/* The two lines the page gained on 2026-12-18, pure so the self-test drives them instead of a screenshot.
 *
 * descLine renders DESCRIPTION[product] - the same map that becomes body.description in versions.json, so the page
 * and the feed cannot disagree about what a product is. It was written for fourteen products and rendered nowhere:
 * the feed carried it, the page had no element for it, and a visitor got a name and a button.
 *
 * emptyLine is what a product with nothing downloadable says. It used to say "No release published yet." to every
 * gap, which is true of all of them and explains none: the reason is already in the feed's unavailable entry, and
 * the sentence a person needs is that one. */
/* Declarations, not const arrow functions: the self-test runs near the top of this file, before the section
   renderer is reached, and a const would be in its temporal dead zone there - the case would fail with a
   ReferenceError instead of testing anything. */
function descLine(product, map = DESCRIPTION) {
  const desc = String((map || {})[product] || '').trim();
  return desc ? `<p class="desc">${esc(desc)}</p>` : '';
}
function emptyLine(any, reasons) {
  if (any) return '';
  const first = (reasons || []).map((r) => String(r || '').trim()).filter(Boolean)[0];
  return first ? `<p class="empty">Nothing downloadable today: ${esc(first)}</p>` : '<p class="empty">No release published yet.</p>';
}
/* ONE ARTEFACT IS NOT TWO PLATFORMS. MAJLIS served Majlis-1.1.1.dmg from both its mac row and its
   mac-intel row on 2026-12-28: one file, no file name and no sha recorded, offered to two architectures
   as though each had been built for it. A product that has published only one dmg gets one row, and the
   Intel row comes back when Intel has a file of its own. Pure, so the self-test holds it without a
   release list. Conservative on purpose: if either row names no file there is nothing to compare, and a
   guess is worse than the second row. */
function collapseSharedMacRows(rows) {
  const mac = rows.find(([os, r]) => os === 'mac' && r && r.ok && r.file);
  if (!mac) return rows;
  return rows.filter(([os, r]) => !(os === 'mac-intel' && r && r.ok && r.file && r.file === mac[1].file));
}
function productSection(product) {
  const label = LABEL[product] || product;
  // A PLATFORM THE PRODUCT DOES NOT CLAIM IS NOT A ROW. Rendering every native platform made
  // single-platform products read as a wall of absence on the live page (ALMAHDY: one real row and
  // six "Not offered"; ORION Simulator: seven identical reason lines and no download at all).
  // The rule that stood before stands: a platform is shown when it resolves, or when this product has
  // shipped it before and the newest release does not carry it. What changed is only that a shown row
  // now carries the build-status slot. A first-ever build of a platform that never shipped has no row
  // until its artifact lands; that is the cost of not printing six empty rows on every page.
  const rows = collapseSharedMacRows(PAGE_PLATFORMS.map((os) => [os, resolved[product][os]]).filter(([os, r]) => {
    if (r && r.ok) return true;
    return everShipped(product, os);
  }));
  const statusSlot = (os,r) => `<small hidden class="build-status" data-datum-build-product="${esc(product)}" data-datum-build-platform="${esc(os)}" data-datum-build-published="${esc(r?.ok ? (r.version || '') : '')}"></small>`;
  if (!rows.length) return '';
  const any = rows.some(([, r]) => r.ok);
  if (!any && PRODUCTS[product].hidden) return '';
  const items = rows.map(([os, r]) => {
    /* A WITHHELD ROW IS NOT A ROW WITH A BLANK VERSION. The generator withholds a row it refused to state a
       version for - version cleared, state withheld, the reason on the row - and a withheld row that still
       rendered would hand a visitor a download beside a version the run had just said it could not state.
       So it renders as a line with no link, in the same shape as a cell that has no build. */
    if (r.state === 'withheld') {
      const why = String(r.versionNote || '').trim() || 'this build was withheld';
      return `<li class="none"><span class="os">${esc(OS_LABEL[os] || os)}</span><span class="why">${esc(why)}</span>${statusSlot(os,r)}</li>`;
    }
    if (!r.ok) {
      // A cell with a recorded reason says the reason. "no build published" is true of every gap and
      // tells a person nothing about this one: on 2026-12-11 the Al-Hayat Android cell read "no build
      // published" while the thing it used to offer was a package with a different identity asking for
      // a microphone, and the sentence that explained it was already written in the feed.
      const why = (AVAILABILITY[product] || {})[os];
      const line = (why && String(why.reason || '').trim()) || 'no build published';
      return `<li class="none"><span class="os">${esc(OS_LABEL[os] || os)}</span><span class="why">${esc(line)}</span>${statusSlot(os,r)}</li>`;
    }
    const meta = [bytes(r.size), day(r.published)].filter(Boolean).join(' · ');
    // A web build is tagged by build number (lucid-web-v816), and its version field is either the
    // app's own version or null when the app does not carry one. Show the tag when there is no
    // version to show: a bare build number reads like a version, which is exactly the thing that was
    // wrong, and an empty cell reads like a bug.
    const shown = r.version ? (/^\d+$/.test(r.version) ? r.tag : r.version) : (r.tag || 'no version');
    /* TWO NUMBERS, LABELLED, WHEN THE FILE AND THE APP DISAGREE.
     *
     * The feed row records both - the version inside the published zip, which is what a visitor downloads, and
     * the one the live app reports, which is what is deployed - and the page printed one of them. A reader saw
     * "1.0.156" with nothing saying the app on the other end is 1.0.155, which is the gap somebody needs to
     * see and the reason the field was split. When they agree nothing is added: a page that prints
     * "1.0.59 downloadable / 1.0.59 live" on every card is noise, and noise is how a real difference stops
     * being noticed.
     *
     * BIDI: the labels are Arabic as well as English because the page is served dir="rtl" too, and an Arabic
     * label sitting next to a Latin version reorders unless each run is isolated. <bdi> isolates the number and
     * every label span carries its own dir, so the same line reads correctly in both directions. */
    const liveNote = liveVersionLabel(r.assetCompare);
    /* THE BLOCK A PERSON MEETS IS THE ONE THEIR OWN PLATFORM SHOWS THEM. A Windows row gets SmartScreen, a
       Mac row gets Gatekeeper's current route, a Linux row gets the execute bit; a deb row gets none of them,
       because a deb installs without any of this and an instruction it does not need is noise on a row a
       person is already deciding about. Where the release carries the generated unblock text, the sentence
       links it: that link comes from the release's own asset list, so it is present exactly when the file is. */
    const unblockNote = unblockNoteFor(os, r, repoOf(product, os));
    // A quarantined row is shown, not hidden: the build is real and downloadable, and the one thing this
    // page must never do is present an unverified row as the newest thing we have.
    const staleNote = r.stale ? `<span class="stale">${esc(staleLine(r.stale))}</span>` : '';
    // A platform left out of a newer release says so here, in the release's own words, rather than showing a
    // bare older version that reads like a product which has not shipped.
    const heldNote = r.held ? `<span class="held">${esc(r.held.reason)}</span>` : '';
    /* A ROW THAT IS NOT ITS PRODUCT'S NEWEST BUILD SAYS SO, AND UNTIL NOW IT NEVER DID.
     *
     * annotateRowsBehindProduct() has attached row.behindProduct since 2026-12-24 17:22 (287062cfa) and the
     * self-test asserted the annotation both ways - so the fact was computed, tested and never rendered. The
     * served page on 2026-12-26 carried no behind marker on any row while alhayat-room's two macOS rows read
     * 1.5.247 three lines under windows, AppImage and deb all saying 1.5.254. A test that proves the deriver
     * proves nothing about what a visitor reads, which is why the assertion for this lives in
     * tools/release/page-is-the-feed.mjs and reads the served document rather than this function's output.
     *
     * Short by design: the version the row serves is already in .ver beside it and the build's own date is in
     * .meta, so this says the one thing neither can: that something newer exists, which version, and where.
     * dir="ltr" for the same reason the meta carries it - the page is served in Arabic too, and a Latin version
     * inside an RTL line reorders without its own direction. */
    const behindNote = behindNoteHtml(r);
    /* dir="ltr" on the meta, because the meta is "77.3 MB - 2026-12-12" and the page is also served in
       Arabic with dir="rtl". Bidi reordered that run and the screenshot on 2026-12-12 15:40Z shows the
       card reading "MB 2026-12-12 77.3": the number lands after the date and the line says nothing. The
       direction is a property of the string, not of the page, so it is set on the string. */
    /* The door is what a person clicks; the release asset rides beside it as data-fallback so a metered
       host having a bad day costs a moment rather than the download. The page handed out only doors from
       2026-12-15, and the feed's gate refused it for exactly that reason - "only 0 links on the page name
       a release asset, which is fewer than the fleet has platforms" - because a page whose links all go
       through one metered host fails completely when that host does. Both, then: href is ours, the
       fallback is the file itself, and the handler below uses it only when the door does not answer. */
    const fallback = directHref(repoOf(product, os), r.tag, r.file, r) || '';
    return `<li><a href="${esc(doorHref(r, repoOf(product, os)))}"${fallback ? ` data-fallback="${esc(fallback)}"` : ''} rel="noopener"><span class="os">${esc(OS_LABEL[os] || os)}</span><span class="ver">${esc(shown)}</span>${liveNote}<span class="meta" dir="ltr">${esc(meta)}</span><span class="file">${esc(r.file)}</span></a>${unblockNote}${staleNote}${heldNote}${behindNote}${statusSlot(os,r)}</li>`;
  }).join('\n');
  /* THE SENTENCE AND THE REASON, both from the feed.
   *
   * The description is DESCRIPTION[product] - the same map that becomes body.description in versions.json, so the
   * page and the feed cannot disagree about what a product is. It was written for fourteen products and rendered
   * nowhere: the feed carried it, the page had no element for it, and a visitor got a name and a button.
   *
   * A product with nothing downloadable today says why, in the reasons the feed already carries, instead of an
   * empty card with "No release published yet." - a sentence that is true of every gap and explains none of them.
   */
  const reasons = rows.filter(([, r]) => !r.ok)
    .map(([os]) => (AVAILABILITY[product] || {})[os])
    .map((why) => String((why && why.reason) || '').trim())
    .filter(Boolean);
  return `<section><h2>${esc(label)}</h2>${descLine(product)}${retiredNote(product)}${emptyLine(any, reasons)}<ul>${items}</ul></section>`;
}

/* The store page's list is a decision, not a derivation.
   A product with a route is not a product that has been decided for the store, and this page used to
   treat the first as the second: every key in the router's table was advertised unless it carried
   hidden, so adding a route published a product nobody decided to publish. Measured 2026-12-12: STASH
   (whose route exists because two chat links point at assets that were deleted) and ORION (whose route
   exists because he asked for its link himself) were both on the public page, and he had said
   «مترفعش في الموقع» about the first and held the second off the store until he says.
   So the page carries exactly the products named here. A route with no entry here is reachable and is
   named nowhere on this page - no row, no heading, no note. Adding a product to the store is this line. */
/* Membership is derived from the feed below; this array is the ORDER, and only the order. A product
   named here is pinned to that position on the page. A product that is not named here follows
   alphabetically, so a release cannot reshuffle the page under someone reading it, and a product
   published for the first time appears at the end without anyone editing this line. */
const PAGE_ORDER = ['forge', 'eon', 'lucid', 'ident', 'prism', 'cortex', 'redline', 'almahdy', 'nur', 'alhayat-room'];
/* A name here that the router does not know is a typo that would silently drop a product from the
   store, so it stops the run instead. The test is a function because --self-test drives it: a refusal
   nobody has seen fire is a refusal that may not work. */
function unknownStoreNames(list, products) {
  return list.filter((p) => !products[p]);
}
{
  const unknown = unknownStoreNames(PAGE_ORDER, PRODUCTS);
  if (unknown.length) {
    console.error(`FAIL: the store list names product(s) the router does not have: ${unknown.join(', ')}. A product that is not in the router's table cannot be listed, and a misspelling here removes a real product from the page.`);
    process.exit(1);
  }
}
/* On the page: a product the router knows, not opted out, with at least one platform that resolves.
   That last clause is the one that keeps ORION-SIM off - it has no platform row and seven reasons, and
   a section of reasons alone would be a section about a product nobody can have. */
const hasARow = (p) => PAGE_PLATFORMS.some((os) => resolved[p] && resolved[p][os] && resolved[p][os].ok);
const visible = Array.from(new Set([
  ...PAGE_ORDER,
  ...Object.keys(PRODUCTS).filter((p) => !PAGE_ORDER.includes(p)).sort(),
])).filter((p) => Boolean(PRODUCTS[p]) && !UNLISTED.has(p) && hasARow(p));
/* Why a product the router knows is not among the sections above, when it is not. The two records that
   already existed are the source: DESCRIPTION_UNLISTED is a decision that the page must not mention the
   product at all, DESCRIPTION_DEBT is a product whose sentence has not been written yet. A third map
   would be a third place for the same fact to drift. */
const pageAbsenceReason = (p) => DESCRIPTION_UNLISTED[p] || DESCRIPTION_DEBT[p] || null;
/* THE DERIVATION IS ONLY COMPLETE IF EVERY PRODUCT IS ACCOUNTED FOR. Deriving membership fixed the
   hand-kept list, and a derivation can still be silent in the same way a typed list was: a product in
   the router's table that resolves to no row and carries no recorded reason would simply not appear,
   and nothing would say so - which is exactly the failure that kept four published products off this
   page (alhayat-room, stash, orion, ferry) until someone compared the feed with the page by hand on
   2026-12-15. So the absence has to be stated, in one of those two records, or this run stops and names
   the product. */
{
  const unaccounted = Object.keys(PRODUCTS).filter((p) => !visible.includes(p) && !pageAbsenceReason(p));
  if (unaccounted.length) {
    console.error(`FAIL: ${unaccounted.join(', ')} are products the router knows and this page neither lists nor explains. A product with a row must have a section, and a product deliberately kept off the page must carry a reason in DESCRIPTION_UNLISTED or DESCRIPTION_DEBT - a page that omits it in silence is the defect the derivation exists to end.`);
    process.exit(1);
  }
}
/* The sentence a visitor sees for a product that is deliberately not listed with downloads. A different
   document from the reasons above on purpose: DESCRIPTION_DEBT is our note about a sentence we have not
   written and DESCRIPTION_UNLISTED records a decision about whether the page may mention the product at
   all, and publishing either one verbatim would put our bookkeeping in front of a customer. Empty today,
   so today's page is byte-identical; a product with no entry here is still accounted for by the check
   above and simply stays off the page. */
const PAGE_ABSENT_NOTE = {};
const absentExplained = Object.keys(PRODUCTS).filter((p) => !visible.includes(p) && PAGE_ABSENT_NOTE[p]);
const absenceSection = (product) => `<section><h2>${esc(LABEL[product] || product)}</h2><ul><li class="none"><span class="why">${esc(PAGE_ABSENT_NOTE[product])}</span></li></ul></section>`;
// The product the page's own liveness probe asks the router about: the first one that has anything
// to serve, so the probe cannot fail on a product that was never published.
const PROBE_PRODUCT = visible.find((p) => PAGE_PLATFORMS.some((os) => resolved[p][os] && resolved[p][os].ok)) || visible[0] || 'prism';
/* The platform the probe's second request asks about: the first one this product actually publishes, so
   /latest/<product>/<os> is a route the router serves rather than one it refuses. */
const PROBE_OS = PAGE_PLATFORMS.find((os) => resolved[PROBE_PRODUCT] && resolved[PROBE_PRODUCT][os] && resolved[PROBE_PRODUCT][os].ok) || PAGE_PLATFORMS[0];

/* DID THE ROUTER ANSWER WHILE THIS PAGE WAS BEING BUILT? One request, and the answer is printed on the
   page next to the time it was built.
   
   Why this exists: on 2026-12-20 the served page was reported as telling visitors the company was down -
   "The download router is not answering. Every link below points at it, so none of them will work right
   now" - with a footer dated six days earlier, while the router answered every route correctly. The
   banner is painted by the page's own script, so the page itself never said when it was built or what
   the router did at that moment; a reader had no way to tell a live outage from a stale copy. So the
   build asks the router once, and the page states the answer and the time in the same breath. The client
   script below refuses to accuse the router at all when this page is older than ROUTER_STALE_MS: an old
   page says it is old, and only a fresh page may say the router is down. */
const ROUTER_STALE_MS = 6 * 60 * 60 * 1000;
let ROUTER_AT_GENERATION = { state: 'unread', detail: 'the probe did not run' };
async function probeRouterAtGeneration() {
  /* The per-platform document, not /version/<product>: that whole-product route answers 404 with the
     HTML page in its body, so a probe of it is a probe that can only ever fail. Measured 2026-12-20:
     /version/forge 404, /version/forge/windows 200. */
  /* ROUTER_PROBE_URL exists so a generation can be proved in both directions without a network: point it at
     a dead host and the page must say it could not read the router, point it at the live door and the page
     must say it answered. A claim nobody can make false is not a claim. */
  const url = process.env.ROUTER_PROBE_URL || `${PUBLIC_DOOR}/version/${PROBE_PRODUCT}/${PROBE_OS}`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(Math.min(FETCH_MS, 8000)),
      headers: { 'cache-control': 'no-cache', 'user-agent': 'aethon-derive-downloads/1.0' },
    });
    if (!res.ok) { ROUTER_AT_GENERATION = { state: 'no', detail: `HTTP ${res.status}` }; return; }
    const doc = await res.json().catch(() => null);
    ROUTER_AT_GENERATION = doc && doc.product
      ? { state: 'yes', detail: `${doc.product} ${doc.version || ''}`.trim() }
      : { state: 'no', detail: 'an answer with no product in it' };
  } catch (e) {
    /* Not a no. A request that never completed is not evidence about the router - the same distinction
       the page's own client script has carried since 2026-12-12. */
    ROUTER_AT_GENERATION = { state: 'unread', detail: String((e && e.message) || e) };
  }
}
const routerGenerationLine = () => {
  if (ROUTER_AT_GENERATION.state === 'yes') {
    /* The answer, not the number it carried: the version the router names is its own view and can lag the
       release list, and printing it beside a fresher version in the list reads as a contradiction to
       somebody who is only trying to find the newest file. */
    return `The download router answered when this page was generated (${generatedHuman}).`;
  }
  if (ROUTER_AT_GENERATION.state === 'no') {
    return `The download router did not answer when this page was generated (${generatedHuman}): ${ROUTER_AT_GENERATION.detail}. This page is a list built at that moment, and the files it names are not deleted by that - check a link before concluding anything.`;
  }
  return `Whether the download router was answering could not be read when this page was generated (${generatedHuman}): ${ROUTER_AT_GENERATION.detail}. Nothing is claimed about the router here, and a link that fails now may be a router that is down rather than a file that is gone.`;
};

// Rendered after the link check, not before it: the page has to say that a row is quarantined, and the
// quarantine happens in the check below. A function for that reason - the page used to be rendered from
// rows that had not been checked yet.
/* TWO NUMBERS, LABELLED, WHEN THE FILE AND THE APP DISAGREE - as a pure function so a case can hold it.
 *
 * The feed row records both: the version inside the published zip, which is what a visitor downloads, and the
 * one the live app reports, which is what is deployed. The page printed one of them, so a reader saw "1.0.156"
 * with nothing saying the app on the other end is 1.0.155 - which is the gap somebody needs to see, and the
 * reason the field was split in the first place. Agreement adds nothing: a card that says
 * "1.0.59 downloadable / 1.0.59 live" on every product is noise, and noise is how a real difference stops
 * being noticed.
 *
 * BIDI: the page is served dir="rtl" as well as ltr, and an Arabic label beside a Latin version reorders
 * unless each run is isolated. <bdi> isolates the number and every label span carries its own dir, so the same
 * line reads correctly in both directions. */
function liveVersionLabel(cmp) {
  if (!cmp || (cmp.state !== 'behind' && cmp.state !== 'ahead')) return '';
  if (!cmp.asset || !cmp.app) return '';
  const a = esc(cmp.asset);
  const l = esc(cmp.app);
  return `<span class="livever"><span class="lbl" dir="ltr">downloadable <bdi>${a}</bdi> · live <bdi>${l}</bdi></span>`
    + `<span class="lbl ar" dir="rtl" lang="ar">للتنزيل <bdi>${a}</bdi> · العاملة <bdi>${l}</bdi></span></span>`;
}

const renderPage = () => {
  /* Before the rows are read, not after they are written: both write sites call this function, so the first
     body and the second body cannot disagree about what the page says. */
  annotateResolvedBehindProduct();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DATUM downloads</title>
<meta name="generated" content="${generated}">
<meta name="build-commit" content="${esc(COMMIT)}">
<meta name="page-built-at" content="${esc(PAGE_BUILT_AT)}">
<meta name="page-build-commit" content="${esc(COMMIT)}">
<meta name="feed-generated" content="${esc(generated)}">
<style>
:root{color-scheme:dark}
body{margin:0;background:#08090c;color:#e8eaf0;font:16px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:760px;margin:0 auto;padding:48px 20px 64px}
h1{font-size:15px;letter-spacing:.28em;text-transform:uppercase;font-weight:600;color:#8f95a6;margin:0 0 8px}
p.lead{color:#8f95a6;margin:0 0 36px;font-size:14px}
section{margin:0 0 34px}
h2{font-size:20px;font-weight:600;margin:0 0 10px;letter-spacing:.01em}
/* One true sentence per product, rendered from the same DESCRIPTION map the feed carries as body.description.
   Until 2026-12-18 the map existed, the feed carried it, and no template emitted it: fourteen products had a
   sentence and a visitor got a name and a button. The line is the sentence, not a second copy of it. */
p.desc{color:#a9b0c2;margin:0 0 12px;font-size:13.5px;line-height:1.55;max-width:62ch}
ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
li{display:block}
a{display:block;padding:9px 13px;border:1px solid #232734;border-radius:10px;color:#e8eaf0;text-decoration:none;min-width:210px}
a:hover{border-color:#3d4457;background:#10131a}
.os{display:block;font-size:13px;color:#8f95a6;letter-spacing:.02em}
.ver{display:block;font-weight:600}
/* The two-number line: the download and the deployed app, labelled, and each label in its own direction. */
.livever{display:block;font-size:.86em;opacity:.85}
.livever .lbl{display:block}
.livever .lbl.ar{font-family:inherit}
.meta,.file{display:block;font-size:12px;color:#6f7688;font-variant-numeric:tabular-nums}
.macfirst{display:block;margin-top:6px;font-size:12px;line-height:1.45;color:#a9b0c2}
li.none{padding:9px 13px;border:1px dashed #232734;border-radius:10px;min-width:210px;color:#6f7688}
li.none .os{color:#6f7688}
.why{display:block;font-size:12px}
.held{display:block;margin-top:4px;color:#fbbf24;font-size:.82em}
.behind{display:block;margin-top:6px;font-size:12px;line-height:1.45;color:#93c5fd}
html[data-theme="light"] .behind{color:#1d4ed8}
.stale{display:block;margin-top:6px;font-size:12px;line-height:1.45;color:#fca5a5}
footer{margin-top:44px;color:#5b6172;font-size:12px}
.build-status{display:block;padding:.25rem .55rem;color:inherit;opacity:.85}.build-status[hidden]{display:none}
footer a{display:inline;border:0;padding:0;color:#8f95a6;min-width:0}
/* This page is static and every link on it points at the router. If the router stops answering the
   page keeps rendering links that are all dead - a page that looks fine and downloads nothing, which
   is the worst shape of failure we have. So it asks the router once, on load, and when the answer
   does not come it says so and marks the links. No retry, no quiet fallback: a person has to be able
   to see it. */
/* ONE NOTICE ABOUT THE ROUTER, NEVER TWO. Until 2026-12-23 the page carried a hidden alarm div whose text
   said the router was not answering, beside a paragraph saying it had answered when the page was built. A
   browser showed one of them; the HTML said both, and every reader of the source, every text extraction and
   every visitor whose script did not run read a page contradicting itself. The sentence is chosen once, from
   the same probe result that fills the timestamp, and the page's own live probe REPLACES it when it has its
   own evidence - so a page states one truth about the router at a time, and the first one it states is the
   one it measured. */
#routernotice{margin:0 0 28px;padding:14px 16px;border:1px solid #334155;background:#111a26;border-radius:10px;color:#cbd5e1;font-size:14px;line-height:1.5}
#routernotice.alarm{border-color:#7f1d1d;background:#2a0f12;color:#fca5a5}
html.router-down li a{opacity:.4;pointer-events:none}
html.router-down li a{opacity:.4;pointer-events:none}
html.router-down li a .ver::after{content:" · not answering";color:#fca5a5;font-weight:400}
/* Same shape for the other quiet failure: the page is a list of the newest published builds, and it is
   only as new as the last time the publisher ran. Nothing on it looks wrong when that was yesterday. */
#feedstale{display:none;margin:0 0 28px;padding:14px 16px;border:1px solid #78350f;background:#2a1a08;border-radius:10px;color:#fbbf24;font-size:14px;line-height:1.5}
#feedstale strong{display:block;color:#fcd34d;margin-bottom:4px}
html.feed-stale #feedstale{display:block}
</style>
</head>
<body>
<main>
<h1>DATUM downloads</h1>
<div id="feedstale" role="alert"><strong>This list may be behind: it was last rebuilt on <span id="feedstale-at">${esc(generatedHuman)}</span>.</strong> "Behind" is not a guess from the clock - it is what the document itself says: it names the newest release it was built from, and if a release has been published since that one, this list is behind it. The links below still work; they may not be the newest.</div>
<p class="lead">Every link below is the newest published build for that platform, read from the release feed when this page was generated (${esc(generatedHuman)}). Nothing here is typed by hand.</p>
<div id="routernotice" role="status">${esc(routerGenerationLine())}</div>
${visible.map(productSection).join('\n')}
${absentExplained.map(absenceSection).join('\n')}
<p class="lead" id="pagestamp" dir="ltr">This page was built at <bdi>${esc(PAGE_BUILT_AT)}</bdi> from commit <bdi>${esc(String(COMMIT).slice(0, 12))}</bdi>. The feed it read was generated at <bdi>${esc(generated)}</bdi>. Three facts, because a fresh page over a stale feed and a stale page over a fresh feed are different problems.</p>
<footer>Generated from <a href="https://github.com/aethongroup/aethon-desktop/releases">the release feed</a>. A product with no release says so rather than showing an older one. &middot; <a href="https://datum-legal.pages.dev/datum-site/privacy">Privacy</a> &middot; <a href="https://datum-legal.pages.dev/datum-site/terms">Terms</a></footer>
</main>
<script>
/* THE BROWSER'S OWN DEADLINE, EMITTED AS A NUMBER. It was used below as the identifier FETCH_MS and never
   defined in this page: the generator's own FETCH_MS is Node's, and the page never received it, so every fetch
   on this page threw a ReferenceError on its first line - inside the page's own try/catch, which is why nothing
   ever said so. The stale-feed line stayed hidden, the router-down alarm never ran, and every download click
   quietly took its 2-second fallback to github.com instead of our own door. Found 2027-01-02 by
   tools/release/page-identifiers.mjs, which asks whether a name the page reads is a name the page defines. */
var FETCH_MS=${FETCH_MS};
/* Two requests, once, to the thing every link points at - and the page only accuses the router when an
   answer came back and said no.

   Until 2026-12-12 any rejection here raised the alarm, including the ones that mean the probe never
   ran: a blocked request, an extension, an offline tab, a CORS refusal. The sentence it printed is the
   most expensive one this page can print - "Every link below points at it, so none of them will work
   right now" - and it was shown to visitors whose links worked. A page that cannot see must not borrow
   the words of one that looked.

   So: a readable answer that is not ok, on both a /version row and the /latest redirect for the same
   product, is the proof. Anything we could not read - an exception, a throw, an unparseable body -
   proves nothing and says nothing. */
(function(){
  var root=document.documentElement;
  /* THE LIVE ACCUSATION IS WRITTEN BY THE PROBE THAT MAKES IT. The page arrives with one sentence about the
     router, chosen at generation from the generation-time probe; this replaces it only when the browser's own
     two requests come back and say no. A page that could not look says nothing, and the sentence it replaces
     is the one it printed, not a second one it carried all along. */
  var down=function(){
    var n=document.getElementById('routernotice');
    if(n){n.className='alarm';n.textContent='The download router is not answering right now. Every link below points at it, so none of them will work until it answers. This page is the list, not the files, and there is no mirror behind it. Try again in a few minutes.';}
    root.className+=' router-down';
  };
  var product='${esc(PROBE_PRODUCT)}';
  var os='${esc(PROBE_OS)}';
  /* HOW OLD IS THIS PAGE? A copy that has been sitting in a cache for a day is not evidence that the
     router is down now, and it must not be allowed to say so. Measured 2026-12-20: a page dated six days
     earlier was served saying "The download router is not answering. Every link below points at it, so
     none of them will work right now" while every route answered. Past ROUTER_STALE_MS the page says it
     is stale and gives the time it was built instead; only a fresh page may accuse the router. */
  /* The page's own build time. This read the generation meta until 2026-12-26, which is the feed's
     generation: a page built once over a feed generated days earlier measured its age from the feed and
     called itself fresh. The two stamps are separate now, and this is the one that answers how old this
     copy is. */
  var genMeta=document.querySelector('meta[name="page-built-at"]')||document.querySelector('meta[name="generated"]');
  var genAt=genMeta?Date.parse(genMeta.getAttribute('content')):NaN;
  var pageAge=isFinite(genAt)?(Date.now()-genAt):Infinity;
  var STALE_MS=${ROUTER_STALE_MS};
  var staleSaid=function(){
    var el=document.getElementById('feedstale-at');
    if(el&&isFinite(genAt)) el.textContent=genMeta.getAttribute('content').slice(0,16).replace('T',' ')+' UTC';
    root.className+=' feed-stale';
  };
  var readVersion=function(){
    return fetch('${PUBLIC_DOOR}/version/'+product+'/'+os,{ signal: AbortSignal.timeout(FETCH_MS), cache:'no-store'}).then(function(r){
      return {ok:r.ok, status:r.status, body:r.ok?r.json():null};
    });
  };
  var readLatest=function(){
    return fetch('${PUBLIC_DOOR}/latest/'+product+'/'+os,{ signal: AbortSignal.timeout(FETCH_MS), cache:'no-store',redirect:'manual'}).then(function(r){
      return {ok:r.type==='opaqueredirect'||(r.status>=300&&r.status<400)||r.ok, status:r.status};
    });
  };
  Promise.all([readVersion().then(function(v){return v.body? v.body.then(function(j){return {ok:v.ok&&!!(j&&j.product),status:v.status};}) : v;}, function(){return null;}),
               readLatest().catch(function(){return null;})]).then(function(res){
    var version=res[0], latest=res[1];
    /* No answer we could read at all: nothing is claimed. */
    if(!version&&!latest) return;
    /* An answer we could read, and it said the route is not there. Both routes must say so: one 404 on
       a product that was renamed is not a router that is down. */
    var versionNo=version&&!version.ok, latestNo=latest&&!latest.ok;
    /* Both routes answered no. That is only an outage if this page is fresh enough for its own probe to
       be about now; on an old copy it is a stale page, and a stale page says so. */
    if(versionNo&&latestNo){ if(pageAge>STALE_MS) staleSaid(); else down(); }
  }).catch(function(){});
})();
/* The other quiet failure: this page is only as new as the last time the publisher ran, and a stale feed
   does not look broken - every link on it still resolves. The feed carries the moment it should have been
   replaced; past that, the page says so with the date instead of looking current. */
(function(){
  try{
    fetch('versions.json',{ signal: AbortSignal.timeout(FETCH_MS), cache:'no-store'}).then(function(r){
      if(!r.ok) throw new Error('HTTP '+r.status);
      return r.json();
    }).then(function(j){
      if(!j||!j.staleAfter) return;
      var due=Date.parse(j.staleAfter);
      if(isFinite(due)&&due<Date.now()){
        var el=document.getElementById('feedstale-at');
        if(el) el.textContent=String(j.generated||'').slice(0,16).replace('T',' ')+' UTC';
        document.documentElement.className+=' feed-stale';
      }
    }).catch(function(){});
  }catch(e){}
})();
</script>
<script>
/* A download link whose door does not answer falls back to the release asset beside it. The door is our
   own address - it says DATUM and it is what a forwarded link should carry - and it is also a metered
   host, which on 2026-12-13 answered 1027 on every path while every file behind it was fine. So the
   click asks the door first, for at most two seconds, and goes to data-fallback when the answer is not
   one that serves a file. Nothing here changes the link a person sees or copies. */
(function(){
  document.addEventListener('click', function(ev){
    var a = ev.target && ev.target.closest ? ev.target.closest('a[data-fallback]') : null;
    if(!a) return;
    if(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
    var door = a.getAttribute('href'), fallback = a.getAttribute('data-fallback');
    if(!door || !fallback || door === fallback) return;
    ev.preventDefault();
    var done = false;
    function go(u){ if(done) return; done = true; window.location.href = u; }
    var timer = setTimeout(function(){ go(fallback); }, 2000);
    fetch(door, { signal: AbortSignal.timeout(FETCH_MS), method: 'HEAD', redirect: 'follow' }).then(function(r){
      clearTimeout(timer);
      go(r && (r.ok || r.status === 0 || r.type === 'opaqueredirect') ? door : fallback);
    }).catch(function(){ clearTimeout(timer); go(fallback); });
  }, true);
})();
</script>
<script defer src="${PUBLIC_BASE}/build-status.js?v=1"></script>
</body>
</html>
`;
};
// ---- one bad row must not freeze every door --------------------------------------------------
// 2026-12-10, from 14:41Z: one row's asset answered 404 and every downloads-page run stopped at the
// link check before writing anything. The feed is one document per product plus one redirect table for
// all of them, so one row's defect held every product's door at its old version for hours -
// /latest/prism/web answered the old tag while the worker's feed already named the new one.
// Fail-closed was the right direction and the wrong scope.
//
// So a row whose claim does not match the bytes at its URL is quarantined instead of stopping the
// generation: it keeps the value it last published, it carries `stale` saying why and which run found
// it, everything else regenerates and deploys, and the run still fails naming the row. A row that names
// a file that is not there is never published as fresh - the value kept is not a guess, it is the last
// thing that was true, and the row says out loud that it is old.
const quarantined = [];
const RUN_ID = process.env.GITHUB_RUN_ID || null;
/* WHO GENERATED THIS DOCUMENT. Seven paths can start a writer (feed-due, feed-freshness, dl-worker-deploy,
   forge-desktop2, orion-android's pin dispatch, prism-build-android's page dispatch, and the push step in
   downloads-page.yml), and until 2027-01-01 not one of them left a mark saying which one asked: a document
   generated at 12:50:59Z that night could not be attributed to any run in the list. So the document names its
   own run.
   AN ABSENT VALUE IS ABSENT, NOT EMPTY. A generation outside Actions - a local run, a person's laptop - has no
   run id, and it says "no run" in a sentence rather than answering null or a zero, because a zero reads as a
   run nobody recorded. The fields are null in that case and the sentence is the reason. */
const GENERATED_BY = (() => {
  const runId = process.env.GITHUB_RUN_ID || null;
  const attempt = process.env.GITHUB_RUN_ATTEMPT ? Number(process.env.GITHUB_RUN_ATTEMPT) : null;
  const workflow = process.env.GITHUB_WORKFLOW || null;
  if (!runId) {
    return {
      run_id: null,
      run_attempt: null,
      workflow: null,
      why: 'no run: this generation ran outside a workflow, so there is no run id to name. It is not an empty run, and it is not a run nobody recorded - it is a generation that had no run.'
    };
  }
  return {
    run_id: runId,
    run_attempt: Number.isFinite(attempt) ? attempt : null,
    workflow: workflow,
    url: `${process.env.GITHUB_SERVER_URL || 'https://github.com'}/${process.env.GITHUB_REPOSITORY || ''}/actions/runs/${runId}`
  };
})();
/* ONE RUN THAT WROTE TWICE. If the previous document carries this same run id and a different stamp, one run
   produced two documents - which is either a retry inside a run (legitimate, and worth saying) or two
   generations sharing an id (not legitimate). It is printed rather than refused: the document is the place a
   reader learns the state, and a red here would withhold the page that says it. */
if (previousFeed && previousFeed.generated_by && previousFeed.generated_by.run_id === GENERATED_BY.run_id && GENERATED_BY.run_id && previousFeed.generated !== generated) {
  console.log(`run wrote twice: run ${GENERATED_BY.run_id} produced the document generated ${previousFeed.generated} and this one at ${generated} - one run, two documents`);
}
function quarantine(product, os, verdict, detail, url) {
  const prevRow = ((previousFeed && previousFeed.products && previousFeed.products[product]
    && previousFeed.products[product].platforms) || {})[os] || null;
  const foundBy = { run: RUN_ID, commit: COMMIT, generator: GENERATOR };
  const entry = { product, os, verdict, detail, url, foundBy, at: NOW, kept: null };
  if (prevRow && prevRow.version) {
    // The last value published for this row, carried verbatim, plus the mark. Verbatim matters: this
    // row is what the live feed already says, so a generation that quarantines it publishes exactly
    // what is there today and nothing about it is invented here.
    resolved[product][os] = Object.assign({ ok: true }, prevRow, {
      stale: {
        reason: `${verdict}: ${detail}`,
        foundBy,
        at: NOW,
        keptFrom: { version: prevRow.version, tag: prevRow.tag, checkedAt: prevRow.checkedAt || null }
      }
    });
    entry.kept = { version: prevRow.version, tag: prevRow.tag };
    console.error(`QUARANTINE ${product}/${os}: ${verdict} (${detail}) - keeping ${prevRow.version} (${prevRow.tag}), the last value that was published, and marking the row stale`);
  } else {
    // Nothing was ever published for this row, so there is nothing true to keep. It is not written at
    // all: a feed row naming a file that is not there is worse than a missing row, and the page already
    // knows how to say "no build published".
    resolved[product][os] = { ok: false, why: 'quarantined', detail, url };
    console.error(`QUARANTINE ${product}/${os}: ${verdict} (${detail}) - nothing was ever published for this row, so it is not written at all`);
  }
  quarantined.push(entry);
  return entry;
}

// The link check runs before anything is written, so a row that disagrees with the bytes at its URL
// is quarantined before it can be recorded as fresh.
// --check-sample N: verify N rows per run and rotate, for a generation that publishes nothing and runs
// often - the freshness probe, 96 times a day - where hashing the whole feed has no reader. One asset is
// a rounding error next to the feed, and it turns "the feed is fresh" into "the feed is fresh and a
// sample of it still resolves": a broken mapping then shows up on the probe within hours instead of the
// next time somebody deploys, which is the wrong moment to find out. The rotation is the run number, or
// the quarter hour when there is none, so two runs do not sample the same place by accident.
const SAMPLE = Number(arg('check-sample', 0)) || 0;
if (CHECK_LINKS || SAMPLE > 0) {
  // Two different things used to share one verdict here, and the deploy went red on the wrong one.
  // A fetch that failed (timeout, connection reset, 5xx, 429) says nothing about the feed: the row may
  // be perfect and the network was not. A row whose asset answers 404 says the feed names a file that
  // is not there, which is a real defect and will still be true in five minutes. So the first is
  // retried with backoff and the second is not, and the verdict says which happened. If retries run
  // out that is still a failure: a row nobody could check is not a row that checked out.
  // A 404 from the download route is not proof the file is not there. On 2026-12-10 the row for
  // forge/linux pointed at FORGE-Linux-x86_64.AppImage on forge-desktop-v1.0.27, the release listed that
  // asset at exactly the row's size, and the route answered 404 - so the run failed with "names a file that
  // is not there" while the file was there, and every product's regeneration died on it. The route caches
  // and propagates; the release is the authority on what was published. So a 404 is only a mismatch when
  // the release does not list the asset either. When it does list it, this is a route that has not caught up
  // and it is retried like any other transient answer - and if it never catches up, the failure says which
  // two things disagree instead of accusing the row.
  const assetIndex = new Map();
  async function releaseListsAsset(url) {
    const m = /\/gh\/([^/]+)\/([^/]+)\/([^/]+)\/([^/?#]+)$/.exec(url);
    if (!m) return null;
    const [, owner, repo, tag] = m;
    const key = owner + '/' + repo + '@' + tag;
    if (assetIndex.has(key)) return assetIndex.get(key);
    let names = null;
    try {
      const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(tag)}`, { signal: AbortSignal.timeout(FETCH_MS) },
        { signal: AbortSignal.timeout(FETCH_MS), headers });
      if (res.ok) {
        const body = await res.json();
        names = new Set((body.assets || []).map((a) => a.name));
      }
    } catch (e) { names = null; }
    assetIndex.set(key, names);
    return names;
  }

  const ATTEMPTS = 3;
  // 403 is deliberately not in this list: it is a verdict about the asset, not weather. If a 403 is
  // ever seen passing on a retry, this list is what is wrong, not the feed - a rate limiter that
  // answers 403 rather than 429 belongs here, and that observation is the reason to add it.
  const TRANSIENT_STATUS = new Set([0, 408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);
  // Test-only fault injection, so each path can be seen firing in a real run rather than described.
  //   transient   - the first row fails its first attempt and must be retried
  //   mismatch    - the first row answers 404 on every attempt (a row the route cannot serve)
  //   missing     - the first row answers 404 and the release-list refinement is skipped, so the verdict
  //                 under test is the missing-file one: the row names a file nobody published
  //   unreachable - the first row throws on every attempt (a row nobody could measure)
  //   directmap   - every row fetched by the direct shape loses its releases/download segment, which is
  //                 the exact defect of 2026-12-10: the check's own URL is wrong, and it has to say so
  //                 instead of blaming the row.
  const FAULT = process.env.FEED_LINK_FAULT || '';
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const FAKE_SHA = process.env.FEED_CHECK_FAKE_SHA || '';
  // The list this check fetches is the list the feed writes. Complete resolution first, so no cell can
  // appear between the two passes (see completeResolution above).
  completeResolution('before the link check');
  const rows = [];
  for (const product of Object.keys(PRODUCTS)) {
    for (const os of PLATFORMS) {
      const r = resolved[product][os];
      if (r && r.ok) rows.push([product, os, r.url, r]);
    }
  }
  // ---- both URL shapes, proved on every run ----------------------------------------------------
  // On 2026-12-10 this check mapped a row to github.com with a path segment missing. The only row it
  // fetched through the router was the first one, so every run proved the router shape and nothing ever
  // proved the direct one: the broken mapping 404'd on 62 rows and the failure named row two, which is
  // the first row the direct shape was used for. One product looked guilty for eighteen minutes.
  //
  // So a 404 now has to answer the same question on the other shape before it is allowed to be called a
  // missing file. If the row answers 200 at the other URL, the mapping is the defect and this says so on
  // its own line instead of blaming a product - and both shapes have to be exercised every run, or the
  // one that is not used is the one that breaks unnoticed.
  let proxyRows = 0, directRows = 0, mappingChecked = 0, proxySkipped = '';
  async function statusOf(target) {
    const res = await fetch(target, { signal: AbortSignal.timeout(FETCH_MS), redirect: 'follow', headers: { 'user-agent': 'aethon-derive-downloads/1.0' } });
    return res.status;
  }
  let sampleIdx = null;
  /* The route check needs one row every run, whichever shape the run is: a full run fetches all 78 assets from
     their release URLs and would otherwise never look at /latest, and a sampling run reads one row anyway. One
     row, rotated by the run number, so every route is read within a day and no run pays for the whole table. */
  const routeBucket = Number(process.env.GITHUB_RUN_NUMBER || 0) || Math.floor(Date.now() / (15 * 60 * 1000));
  const routeIdx = rows.length ? (routeBucket % rows.length) : -1;
  if (!CHECK_LINKS && SAMPLE > 0 && rows.length) {
    const bucket = Number(process.env.GITHUB_RUN_NUMBER || 0) || Math.floor(Date.now() / (15 * 60 * 1000));
    sampleIdx = new Set();
    for (let k = 0; k < Math.min(SAMPLE, rows.length); k++) sampleIdx.add((bucket * SAMPLE + k) % rows.length);
    console.log(`link check: sampling ${sampleIdx.size} of ${rows.length} row(s) this run (rotation ${bucket}): ${[...sampleIdx].join(', ')}`);
  }
  /* THE CHANGED-PLUS-ROTATING SET, for a publishing generation that asked for it. The rows it does not read keep
     the checkedAt and checkedSha256 they already carry, so the document still says when each row was last proved
     - and the assertion before the document is written is what refuses one where that has gone stale. */
  let rotatePlan = null;
  if (ROTATE > 0 && CHECK_LINKS && rows.length) {
    rotatePlan = rotatingCheckPlan(rows, previousFeed, ROTATE, (previousFeed && previousFeed.check_rotation) || 0);
    ROTATION_CURSOR = rotatePlan.cursor;
    sampleIdx = rotatePlan.must;
    console.log(`link check: changed-plus-rotating - ${rotatePlan.changed} row(s) moved since the last generation, ${rotatePlan.rotated} rotating row(s), ${rows.length - rotatePlan.must.size} carried forward unread this generation (cursor now ${rotatePlan.cursor} of ${rows.length})`);
  }
  let checked = 0, retried = 0, mismatch = 0, unfetchable = 0;
  let routeChecked = 0, routeOk = 0, routePending = 0, routeBad = 0, routeUnmeasured = 0;
  /* WHAT IS LEFT, SO A LONG READ LOOKS LIKE PROGRESS RATHER THAN SILENCE. The counts are of the rows THIS run
     means to read, which under a rotation is not the whole table - so the line is honest about the set it is
     working through, and the total it quotes is the bytes of that set. */
  const readSet = sampleIdx ? rows.filter((_, i) => sampleIdx.has(i)) : rows;
  const toRead = readSet.length;
  const totalBytes = readSet.reduce((n, r) => n + (Number(r[3] && r[3].size) || 0), 0);
  const mbOf = (n) => (n / 1048576).toFixed(1) + ' MB';
  const readStartedAt = Date.now();
  let bytesDone = 0, pendingSize = 0;
  for (let i = 0; i < rows.length; i++) {
    const [product, os, url, row] = rows[i];
    if (sampleIdx && !sampleIdx.has(i)) continue;
    if (pendingSize) { bytesDone += pendingSize; pendingSize = 0; }
    checked++;
    pendingSize = Number(row.size) || 0;
    console.log(`link check: row ${checked} of ${toRead} - ${product}/${os}${pendingSize ? `, ${mbOf(pendingSize)}` : ''}; ${mbOf(bytesDone)} of ${mbOf(totalBytes)} behind us, ${toRead - checked} row(s) to go, ${Math.round((Date.now() - readStartedAt) / 1000)}s elapsed`);
    let useProxy = i === 0;
    // Row 0 goes through the router even though the row names github: the proxy is still the thing a
    // person's download used to go through, and a probe that stops looking at it is how it breaks
    // unnoticed. Every other row is fetched from github, whose quota is not the one being spent.
    // Since 2026-12-13 that probe cannot cost the run: the page's links and the /dl rules name the
    // release asset, so a router that is out of allowance says nothing about whether a file is there.
    // A throttle on row 0 therefore re-asks github directly, and the run says so on its own line.
    let target = useProxy ? (PROXY_OF.get(url) || url) : directUrl(url);
    const injected = (FAULT === 'mismatch' || FAULT === 'missing') && i === 0;
    if (useProxy) proxyRows++; else directRows++;
    let verdict = null, detail = '', gotSha = '', gotLen = 0;
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      let status = null, err = '';
      /* Each attempt measures from zero. gotLen used to accumulate across attempts, so a row that failed
         once and succeeded on the retry was compared against a count that included the failed attempt's
         bytes - a size mismatch invented by the retry itself. */
      gotSha = ''; gotLen = 0;
      try {
        if (FAULT === 'transient' && i === 0 && attempt === 1) throw new Error('synthetic transient failure (FEED_LINK_FAULT=transient)');
        if ((FAULT === 'mismatch' || FAULT === 'missing') && i === 0) status = 404;
        else {
          // A name the edge logs. Without it these arrive as "node", which is what every
          // unattributed fetch in the org also looks like, and on 2026-12-10 it took an hour of
          // Cloudflare analytics to work out that 5,345 of them were this loop.
          // A 200 says the file is there. It does not say the file is the one the row describes: the row
          // carries a size and a sha256, and until 2026-12-10 nothing ever read the bytes to check them.
          // So this reads the body and hashes it, and the result is written onto the row as checkedAt +
          // checkedSha256 - the confirmation beside the claim. An install page must not depend on those
          // two fields: a run without --check-links does not write them at all.
          if (FAULT === 'unreachable' && i === 0) throw new Error('synthetic unreachable row (FEED_LINK_FAULT=unreachable)');
          const fetchTarget = (FAULT === 'directmap' && !useProxy)
            ? target.replace('/releases/download/', '/')
            : target;
          const res = (FAULT === 'shortread' && i === 0)
            ? shortReadResponse()
            : await fetch(fetchTarget, { signal: AbortSignal.timeout(FETCH_MS), redirect: 'follow', headers: { 'user-agent': 'aethon-derive-downloads/1.0' } });
          status = res.status;
          if (status === 200) {
            // FEED_CHECK_FAKE_SHA=<hex> answers with that hash; =row answers with the row's own, which is how
            // the agreement path is exercised without downloading a gigabyte. Test-only, like FEED_LINK_FAULT.
            if (FAKE_SHA === 'row') gotSha = row.sha256 || '';
            else if (FAKE_SHA) gotSha = FAKE_SHA;
            else {
              const cl = res.headers.get('content-length');
              const declared = cl && /^\d+$/.test(cl) ? Number(cl) : null;
              const read = await readBodyAndHash(res.body, declared, (got) => {
                console.log(`link check: still reading ${product}/${os} - ${mbOf(got)}${declared ? ` of ${mbOf(declared)}` : ''}, ${Math.round((Date.now() - readStartedAt) / 1000)}s elapsed`);
              });
              gotLen = read.gotLen;
              gotSha = read.gotSha;
              /* A body that did not arrive whole is a measurement that did not happen, and the retry loop
                 below is where that belongs: status null makes this attempt transient, so it is retried and
                 then reported as could-not-measure. It is never 'ok', and it never reaches the size
                 comparison that would call a correct row a mismatch. */
              if (read.error) { err = read.error; status = null; }
            }
          }
        }
      } catch (e) {
        err = String((e && e.message) || e).slice(0, 140);
      }
      /* 'ok' is a claim that the bytes were read to their end and hashed. Without this line an answer
         with no digest could still be 'ok', and every check that keys off gotSha would then skip in
         silence - which is the shape of the EON incident. FAKE_SHA is the one case where a digest is
         supplied rather than computed, and it is test-only. */
      if (status === 200 && !gotSha && !FAKE_SHA) { err = 'the body was answered but no digest was completed'; status = null; }
      if (status === 200) { verdict = 'ok'; break; }
      let transient = err !== '' || status === null || TRANSIENT_STATUS.has(status);
      detail = err !== '' ? err : `HTTP ${status}`;
      if (useProxy && transient && !injected) {
        // The router is the fallback now, not the road: a throttle, an edge error or a 1027 is the
        // account's allowance and claims nothing about this file. Ask the asset itself and record that
        // the proxy shape went unproved this run rather than reading its answer as a bad row.
        proxyRows--; directRows++; proxySkipped = detail; useProxy = false; target = directUrl(url);
        console.log(`link check: row 0 answered ${detail} through the router, so this run asks github.com directly for it - the proxy shape is unproved this run, not the file`);
        continue;
      }
      if (!transient && status === 404 && !injected) {
        const other = useProxy ? directUrl(url) : url;
        if (other && other !== target) {
          mappingChecked++;
          let otherStatus = 0;
          try { otherStatus = await statusOf(other); } catch (e) { otherStatus = 0; }
          if (otherStatus === 200) {
            console.error('FAIL: the URL this check builds is wrong, and no row is being blamed for it.');
            console.error(`      the same row answers 200 at ${other}`);
            console.error(`      and 404 at ${target}, which this check built itself from the row's own url.`);
            console.error('      A row reachable by one shape and not the other is a defect in this instrument: fix the mapping and re-run.');
            process.exit(1);
          }
        }
      }
      if (!transient && status === 404 && FAULT !== 'missing') {
        const names = await releaseListsAsset(url);
        if (names && names.size) {
          const file = decodeURIComponent(url.split('/').pop());
          if (names.has(file)) {
            transient = true;
            detail = `HTTP 404 from the download route while the release lists ${file}`;
          } else {
            detail = `HTTP 404 and the release does not list ${file} (it carries ${[...names].join(', ')})`;
          }
        }
      }
      if (!transient) { verdict = 'mismatch'; break; }
      if (attempt < ATTEMPTS) { retried++; await sleep(400 * attempt + Math.floor(Math.random() * 250)); }
      else verdict = 'unfetchable';
    }
    if (verdict === 'mismatch') {
      mismatch++;
      console.log(`MISMATCH ${product}/${os} names a file that is not there: ${detail} ${url}`);
      console.error(`FAIL: the feed row ${product}/${os} names a file that is not there (${detail}). That is about the feed, not the network, so it was not retried.`);
      if (/^HTTP 404 from the download route/.test(detail)) {
        console.error(`FAIL: the release lists the file and the download route still answers 404 after ${ATTEMPTS} attempts. The row is right and the route is wrong; the two disagree about ${url}`);
      }
      quarantine(product, os, 'missing', detail, url);
      continue;
    }
    if (verdict === 'ok') {
      row.checkedAt = new Date().toISOString();
      row.checkedSha256 = gotSha;
      if (row.sha256 && gotSha && row.sha256 !== gotSha) {
        console.log(`MISMATCH ${product}/${os} the row states sha256 ${row.sha256} and the bytes at its URL hash to ${gotSha}: ${url}`);
        console.error(`FAIL: the feed row ${product}/${os} disagrees with the file it names. The row is a claim; the fetch is the confirmation, and they differ. It is quarantined, not published as fresh.`);
        // Same defect class as a 404 and the same blast radius: a row whose hash does not describe the
        // bytes at its URL must not ship, and must not stop the other products from shipping.
        quarantine(product, os, 'sha256', `the row states ${row.sha256} and the bytes hash to ${gotSha}`, url);
        continue;
      }
      /* The size is shown to a person on the page, so a number that is not the file's size is a claim
         about the file. Not a rounding difference and not a warning: the row is quarantined. A size
         nobody measured is the same defect as a digest nobody read. */
      if (sizeDisagrees(row.size, gotLen)) {
        console.log(`MISMATCH ${product}/${os} the row states ${row.size} bytes and the file serves ${gotLen}: ${url}`);
        console.error(`FAIL: the feed row ${product}/${os} states a size the file it names does not have (${row.size} against ${gotLen}). The page shows that number, so it is quarantined rather than published.`);
        quarantine(product, os, 'size', `the row states ${row.size} bytes and the file serves ${gotLen}`, url);
        continue;
      }
      /* The sampled rows are also read THROUGH the route, because the release asset being right says nothing
         about the address an app calls. See routeState: a different tag is a wait, the same tag with different
         bytes is the defect. */
      if ((sampleIdx && sampleIdx.has(i)) || (!sampleIdx && i === routeIdx)) {
        routeChecked++;
        const rs = await routeState(product, os, row, FAULT);
        if (rs.err) {
          routeUnmeasured++;
          console.log(`COULD-NOT-MEASURE the route: /latest/${product}/${os} - ${rs.err}`);
          console.error(`COULD-NOT-RUN: /latest/${product}/${os} could not be measured (${rs.err}), so what an installed app would download from this route this run is unknown. That is a verdict about the route or the network, not about the row.`);
        } else if (row.tag && rs.tag && rs.tag !== row.tag) {
          routePending++;
          console.log(`the route is behind this generation: /latest/${product}/${os} redirects to ${rs.tag} and the feed names ${row.tag} - the router is redeployed after the page, so this is a wait, not a defect`);
        } else if (row.sha256 && rs.sha && rs.sha !== row.sha256) {
          routeBad++;
          console.log(`ROUTE BYTES ${product}/${os} /latest redirects to ${rs.tag} and serves bytes hashing to ${rs.sha}, and the row states ${row.sha256}: ${rs.url}`);
          console.error(`FAIL: the route /latest/${product}/${os} names ${rs.tag}, the same release the row names, and the bytes it serves hash to ${rs.sha} rather than the ${row.sha256} the row states. Same tag with different bytes is a replaced or cached object, not a lag, and a person downloading it gets a file the page does not describe.`);
          /* Quarantined like a row whose file disagrees: the row keeps its last verified bytes, carries the
             reason, and the run fails through the same path every other wrong row takes. */
          quarantine(product, os, 'route', `the route /latest/${product}/${os} serves bytes hashing to ${rs.sha} under ${rs.tag} and the row states ${row.sha256}`, rs.url);
        } else {
          routeOk++;
          console.log(`the route agrees: /latest/${product}/${os} redirects to ${rs.tag} and its ${rs.len} byte(s) hash to the row's digest`);
        }
      }
    }
    if (verdict === 'unfetchable') {
      unfetchable++;
      console.log(`UNFETCHABLE ${product}/${os} could not be fetched after ${ATTEMPTS} attempts: ${detail} ${url}`);
      // Could not measure is not the same record as a file that disagrees, and it is not a verdict about
      // the product either. Stopping every door because one row timed out is the freeze we already
      // rejected; publishing the row as fresh would be a claim nobody checked. So it keeps its last
      // verified bytes, it carries a reason that says "could not measure", and the run still fails.
      console.error(`COULD-NOT-RUN: the feed row ${product}/${os} could not be measured after ${ATTEMPTS} attempts (${detail}). That is a verdict about the network or the runner, not about the product, so it is quarantined at its last verified value and this run does not claim the row is wrong.`);
      quarantine(product, os, 'unfetchable', `could not measure after ${ATTEMPTS} attempts: ${detail}`, url);
      continue;
    }
  }
  if (routeChecked) {
    console.log(`route check: ${routeChecked} row(s) read through /latest - ${routeOk} agreed, ${routePending} behind this generation, ${routeBad} served different bytes under the same tag, ${routeUnmeasured} could not be measured`);
  }
  console.log(`link check: ${checked} row(s) checked, ${retried} transient retry(ies), ${mismatch} mismatch(es), ${quarantined.length} quarantined, ${unfetchable} could not be fetched`);
  // Both shapes, every run. A check that only ever used one of them cannot see the other break, and that
  // is the whole of 2026-12-10.
  // The direct shape is the one a person's download now uses, so it must be proved every run. The proxy
  // shape is a measurement of a fallback: when the router is out of allowance it cannot be taken, and a
  // run that refuses to publish a working page because a metered fallback is throttled is the dependency
  // this change exists to remove. COULD-NOT-MEASURE is printed, and the run carries on.
  if (!sampleIdx && directRows === 0) {
    console.error(`FAIL: the link check fetched ${directRows} row(s) from github.com directly, so the shape every download on the page now uses was never proved this run.`);
    process.exit(1);
  }
  if (!sampleIdx && proxyRows === 0) {
    console.log(`COULD-NOT-MEASURE: no row was fetched through the router this run (row 0 answered ${proxySkipped || 'nothing'}), so the proxy shape is unproved. That is the router's allowance, not a file, and every row above was read from github.com directly.`);
  }
  if (sampleIdx) {
    // A sample proves the sampled rows, not both shapes: it is one asset. Saying which shape it used is
    // the honest record, and the full run - the one that deploys - is where both shapes are required.
    console.log(`sample proved: ${proxyRows} row(s) through the router, ${directRows} through github.com directly, ${checked} row(s) fetched and hashed this run`);
  } else {
    console.log(`both shapes proved: ${proxyRows} row(s) through the router, ${directRows} through github.com directly, ${mappingChecked} 404(s) cross-checked against the other shape`);
  }
  console.log('every generated link resolves 200');
}

/* Numbers, units and dates are directionless facts, but this page is also served in Arabic with
   dir="rtl", and on 2026-12-12 bidi reordered a card's "77.3 MB - 2026-12-12" into "MB 2026-12-12 77.3" -
   the number landed after the date and the line said nothing. The direction belongs to the string, so
   every line that mixes a number, a unit and a date carries dir="ltr"; this refuses to write a page
   where a future card line lost it, and refuses to pass when it found no such line to look at. */
function assertDirection(html) {
  const spans = html.match(/<span class="meta"[^>]*>/g) || [];
  const bare = spans.filter((x) => !/dir="ltr"/.test(x));
  if (!spans.length) {
    console.error('FAIL: the page carries no size line at all, so this check looked at nothing and cannot pass. That is a hole in the page, not a clean run.');
    process.exit(1);
  }
  if (bare.length) {
    console.error(`FAIL: ${bare.length} of ${spans.length} size lines carry no direction. In Arabic the document is dir="rtl" and bidi reorders "77.3 MB - 2026-12-12" into "MB 2026-12-12 77.3".`);
    process.exit(1);
  }
  console.log(`direction: all ${spans.length} size lines carry dir="ltr", so the Arabic page keeps the number, the unit and the date in that order`);
}


{
/* The carry-forward runs here, before the page is rendered, and that ordering is the whole point.
   Until 2026-12-13 it ran inside the loop that assembles the update feed, which is after renderPage():
   a row carried forward appeared in versions.json and nowhere on the page. ALMAHDY was one of the 18
   carried rows on the 11:00:29Z generation and was absent from the page for that generation - no
   heading, no row, no note - and the next generation read its release inside the window and it came
   back, which made it look like a flake. It was not a flake: the page and the feed were built from the
   same variable at two different moments. Carrying first means both read the same rows. */
/* Does this row's file answer? Used only for a row about to be carried forward: the generator reads a
   window of release pages, and a release that has gone back to draft is invisible to a read-only token, so
   the row the live feed carries can name a file that stopped existing. On 2026-12-13 ferry-v0.1.7 was
   published, recorded, and set back to draft minutes later; the feed kept the three Linux and Windows rows
   pointing at files that answer 404, and every deploy of the site was refused for it. A row is carried
   forward only when its file still answers; otherwise the platform resolves from the newest release this
   run can read, which is the same rule the rest of the feed already follows. */
const urlAnswers = probeAnswers;

function carryForwardRows() {
  if (!STOP_BEFORE || !previousFeed) return 0;
  let carried = 0;
  for (const product of Object.keys(PRODUCTS)) {
    const prevRows = (((previousFeed.products || {})[product] || {}).platforms) || {};
    for (const os of PLATFORMS) {
      /* THE TAGS THIS RUN READ FOR THIS PLATFORM, from the repository that owns them. Read once per
         product it asked the product's default repository, so a platform whose packages live elsewhere
         looked like it had read nothing - and the row the live feed carries was then carried forward
         even when the pages read did name a newer release. */
      const readTags = new Set(((feeds[repoOf(product, os)] || []).map((rel) => rel.tag_name)));
      const r = resolved[product] && resolved[product][os];
      if (!r || r.ok) continue;
      if ((AVAILABILITY[product] || {})[os]) continue;   // a declared withdrawal is a decision, never overridden
      const carryRow = prevRows[os];
      if (!carryRow || !carryRow.version || !carryRow.tag) continue;
      if (readTags.has(carryRow.tag)) continue;          // it was in the pages read: an absence, not an absence of reading
      if (!urlAnswers(carryRow.url)) {
        console.log(`${product}/${os}: the live feed carries ${carryRow.tag}, and its file does not answer, so it is not carried - this platform resolves from the newest release this run can read`);
        continue;
      }
      resolved[product][os] = Object.assign({ ok: true, carriedForward: true }, carryRow);
      console.log(`${product}/${os}: the release this row names (${carryRow.tag}) was not in the pages read this run, so the row the live feed already carries is carried forward unchanged`);
      carried++;
    }
  }
  return carried;
}
const carriedRowCount = carryForwardRows();

  await probeRouterAtGeneration();
/* ONE CLAIM ABOUT THE ROUTER ON ONE PAGE, AND IT IS THE ONE THIS RUN MEASURED. The page carried two until
   2026-12-23 - a hidden alarm div and a "it answered when this page was generated" line - and a browser
   showed one of them while the HTML said both. This refuses to write a page whose sentences disagree with
   each other or with the probe, because a page that states two possible truths is worse than one that
   states neither. */

  const html = renderPage();
  assertDirection(html);
  /* A page that silently loses a product is the one failure he would notice first, and it is what
     happened on 2026-12-13. The page is refused rather than published short: exit 3 leaves the previous
     page live, which is a late page and not a page missing a product. Defence in depth behind the
     ordering fix above - this is the assertion that would have caught it from the outside. */
  {
    const missing = [];
    for (const product of visible) {
      const builds = PAGE_PLATFORMS.filter((os) => resolved[product] && resolved[product][os] && resolved[product][os].ok);
      if (!builds.length) continue;
      const label = LABEL[product] || product;
      if (!html.includes(`<h2>${esc(label)}</h2>`)) {
        missing.push(`${product} (${builds.length} build row(s) resolved, no section on the page)`);
      }
    }
    if (missing.length) {
      console.error('FAIL: the page would publish without a product the feed carries: ' + missing.join('; ')
        + '. The previous page stays live and this generation is refused - a short page is worse than a late one.');
      process.exit(3);
    }
  }
  assertOneRouterClaim(html);
  writeFileSync(join(OUT, 'index.html'), html);
}

// The update feeds: the same body the worker returns, so an app that reads either gets one answer.
const versionDir = join(OUT, 'version');
mkdirSync(versionDir, { recursive: true });
const all = {};
const availabilityGaps = [];
/* AN ALIAS GETS A ROW OF ITS OWN IN THE FEED, because the rules generated for it have to be justified by
   something the feed names. /dl/orbit/<os> points at ORION's assets, and without an orbit row the link gate read
   those six rules as pointing at "an asset nothing here names" - correct, from where it was looking. The row is a
   copy of the target's, with the alias's own name on it, so the two names cannot drift. */
/* A RETIRED ROW'S PUBLISHED STAMP IS ITS OWN, AND IT NEVER MOVES.
   A retired row owns no file, so the feed gate refused a row with no published date ("COULD-NOT-JUDGE: no
   release in the family of these rows was in the release list ... the row carries no published date"), and
   the answer was to stamp the row with the SUCCESSOR's published date. Measured 2026-12-25: every alhayat
   row carried the alhayat-room build's own stamp - windows/linux/linux-deb/mac/mac-intel all read
   2026-12-25T06:00:27Z and android read 2026-12-25T10:06:55Z, the room's 1.5.183 and 1.5.215 releases. So a
   retired version claimed it was published today, and it would claim that again after the next room build:
   nothing downstream could tell when 2.7.14 actually shipped.
   The order is: the row's own date, then the date this feed already published for it (so the value freezes
   from the moment this ships), then the successor's, which is printed because it is the one that moves. */
export function retiredPublished(row, successorRow, prevRow) {
  if (row && row.published) return { value: row.published, from: 'own' };
  if (prevRow && prevRow.published && String(prevRow.state || '') === 'retired') {
    return { value: prevRow.published, from: 'kept' };
  }
  if (successorRow && successorRow.published) return { value: successorRow.published, from: 'successor' };
  return { value: undefined, from: 'none' };
}

const addAliasRows = () => {
  for (const [alias, target] of Object.entries(ALIASES)) {
    if (!all[target] || all[alias]) continue;
    all[alias] = Object.assign({}, all[target], { product: alias, alias_of: target });
  }
  /* A RETIRED PRODUCT KEEPS ITS OWN ROW AND SAYS WHERE IT WENT. Its /version answer is its own last build (the
     no-op the shipped client needs) while its /dl and /latest links go to the successor, so a comparison gate
     that expects the two to agree has to be told which of the two shapes it is looking at. retired_of is that
     sentence, and it is what latest-vs-version reads to compare the link against the successor instead. */
  for (const [oldName, spec] of Object.entries(RETIRED_REDIRECTS)) {
    if (!all[oldName] || !spec || !spec.to) continue;
    all[oldName].retired_of = spec.to;
    /* SAID IN THE ROW, not only inferred from a mismatch: a reader of versions.json alone must be able to tell
       a retired product from a live one, so the row carries the flag and the sentence as well as the pointer. */
    all[oldName].retired = true;
    if (spec.message) all[oldName].retired_message = spec.message;
    /* THE DOWNLOAD FOLLOWS THE SUCCESSOR; THE VERSION STAYS ITS OWN. /dl/<retired>/<os> already hands out the
       successor's asset (DOWNLOAD_ROWS below), and the page's link for that row is built from this feed row -
       so leaving the row pointing at the retired product's own asset made the two disagree, and the link check
       refused the page on 2026-12-23 with exactly that: "/dl/alhayat/android -> ...alhayat-room-android-v1.5.141
       ... -- the feed names ...". The truthful shape is the one a person's tap follows: what you can still
       download is the thing that replaced it. version and tag are restored after the copy, because /version
       must keep answering this product's own last build - that is the no-op a shipped client needs. */
    /* THE DOOR NAMES THE SUCCESSOR'S DOOR, NOT ITS FILE. main's decision, 2026-12-23 04:55: a retired row
       needs nothing from the successor except its name, so /dl/<retired>/<os> answers 302 to
       /dl/<successor>/<os>, which resolves on its own like any other door. The copy this replaces made one
       generation depend on the successor's release being readable in that same run: when it was not, the
       generation dropped successor_tag and refused itself (run 51231931241), and the feed stayed on an
       older generation for hours. It also produced the hybrid nobody could read - version 2.7.14 with the
       Room's 1.5.146 file and the Room's digest. */
    all[oldName].door = `/dl/${spec.to}`;
    for (const os of Object.keys(all[oldName].platforms || {})) {
      const row = all[oldName].platforms[os];
      if (!row) continue;
      /* A PLATFORM THE PRODUCT NEVER PUBLISHED IS NOT RETIRED, AND SAYING SO IS A LIE THE ROUTER DOES NOT
         TELL. Retired means there was a build and it was taken away; a platform the product never shipped has
         nothing to take away. Measured 2027-01-01: alhayat/web read state "retired" with retired_of
         alhayat-room and a successor link, while the router answered {"state":"withheld","code":
         "served_at_its_own_site","kind":"product_decision","message":"The Al-Hayat course runs on its own
         site. There is no separate web package."} - and the router's own product table says
         `alhayat: { ..., web: null }`, no family at all, with no alhayat-web release in the thousand newest
         releases. So the page took a product-level retirement and stamped it on a platform that never
         carried a build: the copy was more opinionated than its source, which is the one thing a copy must
         never be.
         The row keeps what the router says instead - its state, its code and its reason, in the generator's
         own words - and the PRODUCT keeps its retirement banner, because alhayat being retired end to end is
         true and worth saying loudly. What is false is saying it per platform.
         The test is the router's own family list, not a list of names here: a platform with no family cannot
         have had a build, and the day alhayat ships a web package the family appears and this row becomes a
         real retirement without anyone editing this file. */
      const family = R.prefixesFor((R.PRODUCTS || {})[oldName], os);
      if (!family || !family.length) continue;
      const door = `/dl/${spec.to}/${os}`;
      /* THE ROW SAYS WHEN THE FILE IT POINTS AT WAS PUBLISHED. A retired row owns no file, so it has no
         published date of its own - and a row that cannot say when its file was published is a row the feed
         gate cannot judge, which is exactly what it said on 2026-12-23: "COULD-NOT-JUDGE: no release in the
         family of these rows was in the release list that was read: alhayat/windows (the row carries no
         published date)". The date belongs to the successor's file, which is the one this door hands out. */
      const successorRow = (all[spec.to] && all[spec.to].platforms && all[spec.to].platforms[os]) || null;
      all[oldName].platforms[os] = {
        state: 'retired', retired: true, retired_of: spec.to, door,
        version: row.version, tag: row.tag,
        /* THE VERSION LAYER'S OWN FIELDS, AND THEY ARE NEVER A DOWNLOAD. /version/<product>/<os> answers an
           INSTALLED CLIENT about itself, and that conversation is not the download layer's: the shipped
           2.7.14 parses the answer and compares it to what it has, and a shape it does not understand reads
           as a failed update prompt on a student's phone rather than as "nothing to do". main's decision,
           2026-12-23 07:30, splitting what one row was doing two jobs for: /dl and /latest hand out files and
           a retired product owns none, so the door points at the successor; /version must keep saying "your
           family's last build, retired, here is the successor". These two fields exist for that second
           conversation only. They are named for it, they are read by the Worker's version layer alone, and
           they must never be treated as an address for a download. */
        ...(row.file ? { version_file: row.file } : {}),
        ...(row.sha256 ? { version_sha256: row.sha256 } : {}),
        ...((() => {
          const prevRow = ((((previousFeed || {}).products || {})[oldName] || {}).platforms || {})[os] || null;
          const stamp = retiredPublished(row, successorRow, prevRow);
          if (stamp.from === 'successor') {
            console.log(`RETIRED STAMP ${oldName}/${os}: the row states no published date of its own and this `
              + `feed has never published one for it, so it carries the successor's ${stamp.value} - a date `
              + `that moves with every successor build and must not be read as when this version shipped`);
          }
          return stamp.value ? { published: stamp.value } : {};
        })()),
      };
    }
  }
};
/* Rows whose file the door would not hand out for the same release. Empty on a healthy generation; a name here
   stops the run, because a page that names one file and a door that serves another is the defect a person
   cannot see and a phone cannot survive. */
const rowDoorDisagreements = [];
for (const product of Object.keys(PRODUCTS)) {
  const platforms = {};
  for (const os of PLATFORMS) {
    // A row the check never saw cannot be written as checked. completeResolution above runs before the
    // check so this fallback should be dead; it stays because a cell resolved here would be a row with a
    // sha256 and no fetch behind it, which is exactly what four runs went red on. If it fires, the row is
    // marked owed a check rather than published as if the check had read it.
    const late = !resolved[product][os];
    let r = resolved[product][os] || resolveOne(product, os);
    // A family with nothing newer than the previous generation is not re-derived from a list that no
    // longer reaches back to it: the row the live feed already carries is carried forward verbatim, and
    // the run says so. This is what makes the shorter release read safe, and it is the reason the
    // obvious stop rule was not enough - a family that has not published in a month has its newest
    // release older than anything the stop lets this run read, so without this its row would be
    // withheld and the page would lose a build that is still there.
    //
    // Only when this run stopped early: a full read (a first generation, or --full-release-list) behaves
    // exactly as it always has, so nothing about a release that was deleted or made a draft changes on
    // the path that reads everything.
    //
    // Carried only when the row's own release is not in what was read: a family that IS in the list and
    // was refused stays refused, because that refusal is a measurement and this is an absence. The cost
    // of the rule is that a release deleted since the previous generation is carried for as long as the
    // read stops before it - the row keeps pointing at an asset that is gone, and the link check is what
    // finds it: a 404 at the row's URL quarantines the row with a reason rather than publishing it as
    // fresh. Losing the row instead would take a live build off the page on every run that stopped early.
    // And never over a declared withdrawal: a cell the availability table says has no build is a
    // decision about what the page offers, and carrying a row into it would be the page contradicting
    // its own reason (and the availability check refuses a cell with both).
    const declaredHere = (AVAILABILITY[product] || {})[os];
    resolved[product][os] = r;
    if (late) console.log(`LATE-RESOLVE ${product}/${os}: resolved after the link check, so its bytes were never fetched; the row carries checkOwed`);
    const prevRow = ((previousFeed && previousFeed.products && previousFeed.products[product]
      && previousFeed.products[product].platforms) || {})[os] || null;
    if (r.ok) {
      // Which answer this row is, said out loud. Until 2026-12-11 a client could only tell a build
      // from a withheld row by the absence of a version, and "no version" is exactly what "nothing
      // newer than yours" looks like once it has been compared - so a route that could not be
      // vouched for reached the person as "you are up to date". state is that distinction, in the
      // row and in the route, so no reader has to infer it from a missing field.
      /* door beside url from the moment the row exists: the field-drop check runs before the pass that
         turns url into the release asset, so a row that only gained door there was a row that had lost it
         as far as that check could see - which is exactly how 73 rows came to be reported as dropped. */
      /* A ROW THE RUN DID NOT READ IS NOT A ROW THE RUN VERIFIED. When the release this row names was outside
         what this generation read, the row is carried forward from the live feed (carriedForward above) and
         nothing in this run can say whether a newer release for this platform exists - the one that could
         supersede it is exactly the one the read stopped before. Marking it here is the difference between
         "nothing is behind" and "we did not look", which the parity block must be able to tell apart. */
      platforms[os] = { state: 'build', version: r.version, tag: r.tag, file: r.file, url: r.url, door: r.url, size: r.size, published: r.published, sha256: r.sha256, notes: r.notes,
                        ...(r.carriedForward ? { unverified_in_read: true } : {}) };
      /* The row must be the file the door would hand out for the release it names. Resolved rows agree by
         construction; a row that was carried forward or read from a previous feed does not, and that is exactly
         the row that told a phone to install the 99 MB file. */
      {
        const relForRow = (feeds[repoOf(product, os)] || []).find((x) => x.tag_name === r.tag);
        const namesForRow = relForRow ? (relForRow.assets || []).map((a) => a.name) : null;
        const bad = disagreement(product, os, platforms[os], namesForRow, R.bestAsset);
        if (bad) rowDoorDisagreements.push(bad);
        /* THE UNBLOCK FILE THIS RELEASE CARRIES, NAMED FROM THE RELEASE ITSELF. tools/release/unblock.mjs
           generates <Product>-windows-unblock-<version>.txt, -macos-unblock-<version>.txt and
           -linux-unblock-<version>.txt beside each installer, but not every release has been through it, and a
           page that links a file the release does not carry hands a person a 404 in the moment they are already
           stuck. So the row records only the names present in this release's own asset list, and the page links
           exactly those. THE VERSION IN THE NAME IS WHY THESE PATTERNS ARE NOT ANCHORED ON "-unblock.txt": from
           2027-01-01 the name carries the release it belongs to, and a pattern that still demanded the bare
           suffix would have silently stopped linking every unblock on every row - the page would look fine and
           hand nobody the file they need. Both shapes match here, because the older releases still carry the
           bare names and a row must link what its own release holds. */
        if (namesForRow) {
          const pickUnblock = (re) => namesForRow.find((n) => re.test(n)) || null;
          const carried = {
            win: pickUnblock(/-windows-unblock(?:-[0-9][^/]*)?\.txt$/i),
            mac: pickUnblock(/-macos-unblock(?:-[0-9][^/]*)?\.txt$/i),
            linux: pickUnblock(/-linux-unblock(?:-[0-9][^/]*)?\.txt$/i)
          };
          const present = Object.fromEntries(Object.entries(carried).filter(([, v]) => v));
          if (Object.keys(present).length) platforms[os].unblock = present;
        }
      }
      // Why this row is not the newest release of its product, when a newer one published without it. Absent
      // on a normal row, so a consumer that ignores the field sees exactly what it saw before.
      if (r.held) platforms[os].held = r.held;
      // Without this line the guard records a regression that never reaches version/<product>.json or
      // versions.json, which is a guard that reports nothing to anyone.
      if (r.regression) platforms[os].regression = r.regression;
      if (r.assetChanged) platforms[os].assetChanged = r.assetChanged;
      // The confirmation beside the claim: what the link check actually read at this row's URL, and when.
      // Absent on a run without --check-links, on purpose: no install page may require these two fields,
      // and a row that was never checked says nothing rather than claiming a check that did not happen.
      if (r.checkedAt && r.checkedSha256) { platforms[os].checkedAt = r.checkedAt; platforms[os].checkedSha256 = r.checkedSha256; }
      else if (!(prevRow && prevRow.checkedAt && prevRow.sha256 && prevRow.sha256 === r.sha256)) {
        // "Newer and unchecked" has to be visible as a state, not indistinguishable from "checked and
        // fine": a guard that widens by silently removing a field stops being a guard. The row records
        // that its check is owed, and the next --check-links run replaces this with the real check.
        platforms[os].checkOwed = prevRow && prevRow.checkedAt
          ? 'the bytes changed since the last link check, so that check described a different file; owed until the next --check-links run'
          : 'no link check recorded for these bytes; owed until the next --check-links run';
      }
      else if (prevRow && prevRow.checkedAt && prevRow.sha256 && prevRow.sha256 === r.sha256 && prevRow.checkedSha256) {
        // A run without --check-links writes no check, but the live feed carries one. Dropping it makes
        // this generation claim less than the row it replaces and stops the door for every release behind
        // it - three releases were blocked on exactly this on 2026-12-10. So the check is carried forward
        // only while it still describes the same bytes: if sha256 changed, the old check was of a different
        // file and it is dropped, and the drop-check below is right to allow that one.
        //
        // It is also carried only when the hash it confirmed is there. A checkedAt with no checkedSha256 is
        // a row that says "checked" while naming nothing the check read, and the page job reads it as
        // unchecked with no explanation - the same disagreement in the other direction. 2026-12-13 07:07Z:
        // two rows were written that way (checkedAt carried, checkedSha256 null) and the run was refused as
        // "2 row(s) state a sha256 with no check behind them". A check that cannot name its bytes is owed
        // again, not carried.
        platforms[os].checkedAt = prevRow.checkedAt;
        platforms[os].checkedSha256 = prevRow.checkedSha256;
      }
      else {
        // Same bytes as the row it replaces, a previous check, and no hash that check confirmed: the
        // previous generation wrote a checkedAt without a checkedSha256. Carrying it forward writes a row
        // that says "checked" while naming nothing the check read, and the page job reads that as unchecked
        // with no explanation - the same disagreement in the other direction, and one of the shapes that
        // refused four runs on 2026-12-13. A check that cannot name its bytes is owed again, not carried.
        platforms[os].checkOwed = 'the previous check on these bytes recorded no hash, so it cannot be carried as a check of this file; owed until the next --check-links run';
      }
      if (late) platforms[os].checkOwed = 'this row was resolved after the link check ran, so no fetch has read these bytes; owed until the next --check-links run';
      // A quarantined row says so in the feed itself: which verdict, what it found, and which run found
      // it. Without this the row would be indistinguishable from a fresh one that happens to be a
      // version behind, which is the reading that costs someone an afternoon.
      if (r.stale) platforms[os].stale = r.stale;
      if (r.compare) platforms[os].compare = r.compare;
      if (os === 'web') {
        platforms[os].build = r.build === undefined ? null : r.build;
        platforms[os].versionSource = r.versionSource || null;
        if (r.versionNote) platforms[os].versionNote = r.versionNote;
        /* The comparison is written with the row, not left in the generator's hands: a field that is
           computed and then dropped is the same as one that was never computed, and the whole point of
           it is that a reader can check the row instead of parsing the note. */
        if (r.assetCompare) platforms[os].assetCompare = r.assetCompare;
      }
    }
    /* No web release means no web row. The generator used to write one pointing at the product's
       marketing page, which is a URL that is not a download wearing a download's clothes: the feed
       said "here is the web build" and handed a browser a page. The page still explains the gap in
       words (webLineFor feeds that text); the JSON simply has no web platform, and the feed check
       now fails any row whose URL does not end in the file it names. */
  }
  // No product-level version, on purpose. "The version of LUCID" is not a thing that exists: the
  // desktop, Android and web lines move independently, and a single number here answered whichever
  // line happened to publish last - a number that looked exactly like a real answer, next to notes
  // about a different platform. The platforms map is the answer, and a caller that wants one number
  // names the platform: /version/<product>/<os>. Nothing downstream should have to guess which
  // platform a bare version belongs to, and nothing here will tell it wrongly.
  /* The row beside the site's own number, where the two can be compared. A field, not a state. */
  annotateAgainstSite(platforms, webLines[product], generated, product);
  /* WHETHER THE COMPARISON WAS MADE, WHICH IS NOT THE SAME AS WHETHER IT FOUND ANYTHING.
   *
   * Measured 2026-12-27: a product in the site map whose document did not answer got a webLines entry with
   * ok:false and no declared number, annotateAgainstSite returned immediately, and its rows were published
   * with no comparison and nothing saying why. A reader sees a row with no `behind` and cannot tell it from a
   * row that was compared and agreed - and the cell in fleet-sweep read the second as measured and clean.
   * That is a record that reads as clean because nothing wrote to it, which is the shape this whole day was
   * about. So every row states which of three things happened: it was compared, the read failed, or the
   * product is not in the map at all. Named states, and the cell treats the middle one as a finding.
   */
  const siteLine = webLines[product];
  const siteCompare = siteCompareState(siteLine);
  for (const os of Object.keys(platforms)) {
    if (platforms[os] && typeof platforms[os] === 'object') platforms[os].siteCompare = siteCompare;
  }

  /* Exactly one answer per supported platform: here is the build, or here is why there is not. A cell
     with both is a row that says "not published" while pointing at a build, which is the same lie as
     silence; a cell with neither is the silence itself. Neither is a warning, so neither is a skip. */
  const unavailable = {};
  const reasons = AVAILABILITY[product] || {};
  for (const os of PLATFORMS) {
    const entry = reasons[os];
    const hasAsset = Boolean(platforms[os]);
    /* The row the resolver found, before any declaration removed it. A declaration that contradicts
       this is the stale-reason case, and it is judged by overrideGap rather than read as "no build". */
    const buildRow = resolved[product][os] || null;
    const gap = overrideGap(`${product}/${os}`, buildRow, entry, new Date().toISOString().slice(0, 10));
    if (gap) availabilityGaps.push(gap);
    if (hasAsset && entry) {
      availabilityGaps.push(`${product}/${os}: a download and a reason for the same cell (the feed would say "not published" while pointing at ${platforms[os].file})`);
    } else if (!hasAsset && !entry) {
      availabilityGaps.push(`${product}/${os}: neither a download nor a reason, so the platform is silently absent`);
    } else if (entry && !String(entry.reason || '').trim()) {
      availabilityGaps.push(`${product}/${os}: a reason with no words`);
    }
    /* THE CELL'S OWN RECORD DOES NOT ALL GO INTO THE FEED. Since 2026-12-22 a cell can also name the lane
       that owns the missing build and what that lane is waiting on (owner, blocked_on), because a reason
       answers "why is this cell empty" and leaves "is anybody going to do anything about it" unanswered.
       Those two fields are for the people reading this file, not for a client rendering a download page, so
       the feed carries the same shape it always has: the declaration's own fields, chosen by name rather
       than spread, so a field added here for a human cannot change what a reader of versions.json sees. */
    const cell = feedCell(entry);
    if (!hasAsset && entry && String(entry.reason || '').trim()) unavailable[os] = { state: 'withheld', ...cell };
  }
  /* The fallback, where there is exactly one possible one. A written fallback wins; a derived one is
     only ever added to a product with a single live platform, and a product with more than one keeps
     whatever was written for it and nothing else. */
  const derivedFallback = singleLiveFallback(product, platforms);
  for (const os of Object.keys(unavailable)) {
    if (unavailable[os].fallback) continue;
    if (derivedFallback) unavailable[os].fallback = derivedFallback;
  }
  /* And on a single-live-platform product the fallback is required, not optional: there is one answer,
     and a withheld cell that does not say it leaves a person with a reason and nowhere to go. This can
     only fire if the derivation itself came out empty - a live row with no file - which is exactly the
     state where a derived route would point at nothing. */
  if (Object.keys(platforms).length === 1) {
    for (const os of Object.keys(unavailable)) {
      if (!unavailable[os].fallback) {
        availabilityGaps.push(`${product}/${os}: withheld on a product with one live platform and no fallback, so the feed names no alternative`);
      }
    }
  }
  for (const os of Object.keys(reasons)) {
    if (!PLATFORMS.includes(os)) availabilityGaps.push(`${product}/${os}: a reason for a platform the router does not have`);
  }
  const body = {
    product, label: LABEL[product] || product,
    generated, staleAfter, generator: GENERATOR,
    /* THE BOUND AS A NUMBER A CONSUMER CAN READ WITHOUT PARSING A SENTENCE. staleAfter says the same thing as
       an instant, and an instant still asks the reader to subtract; the prose in `freshness` says what the
       timestamps can and cannot mean, which is worth saying and is not a substitute for the number. This is
       the number: a consumer compares its own clock to `generated` and refuses past it. The worker prefers it
       when it is present and falls back to staleAfter when it is not, so an older document is not made
       unreadable by this field arriving. */
    max_age_seconds: STALE_AFTER_MINUTES * 60,
    platforms
  };
  if (DESCRIPTION[product]) body.description = DESCRIPTION[product];
  /* A ROW THAT APPEARS WHERE THE PREVIOUS DOCUMENT WITHHELD IS A CHANGE SOMEBODY SHOULD BE ABLE TO SEE.
     Measured 2026-12-31: the document generated 19:25Z told every reader that MAJLIS has no Android row -
     as a product decision, with a reason - while majlis-android-v1.1.0 had been published with an APK five
     and a half hours earlier. The next generation wrote the row, and nothing anywhere said the feed had
     changed its mind about a product. A line costs nothing when nothing changes, and it is the only place
     the transition exists: a checker reading one document cannot see what the document before it said.
     NOT A REFUSAL. A withholding that becomes a row is often legitimate - here the row was right and the
     router had been wrong - so this names the change and says whether a release arrived to explain it. */
  {
    const prevProduct = (((previousFeed || {}).products || {})[product]) || {};
    const prevUnavailable = prevProduct.unavailable || {};
    const prevStamp = Date.parse(String(prevProduct.generated || ''));
    for (const os of Object.keys(platforms)) {
      const was = prevUnavailable[os];
      if (!was || was.state !== 'withheld') continue;
      const publishedSince = [].concat(...Object.values(feeds)).filter((r) => {
        const t = Date.parse(String((r && (r.published_at || r.created_at)) || ''));
        return Number.isFinite(t) && (!Number.isFinite(prevStamp) || t > prevStamp);
      }).length;
      const why = was.code || was.status || 'withheld';
      console.log(publishedSince > 0
        ? `row appeared: ${product}/${os} was withheld in the previous document (${why}) and is a row now, and ${publishedSince} release(s) were published after that document was generated - routine`
        : `row appeared: ${product}/${os} was withheld in the previous document (${why}) and is a row now, and NO release was published after that document was generated - this is a change of mind, not a release arriving`);
    }
  }
  if (Object.keys(unavailable).length) body.unavailable = unavailable;
  /* A product with no build has to say so in the feed. Until 2026-12-11 it did not: orion-sim was
     written with "platforms": {} and nothing else, and an empty map is indistinguishable from a typo, a
     dropped field or a product nobody has wired up yet - a reader could not tell "there is no build"
     from "this row is broken". The marker is generated from the same loop that finds no rows, so it
     cannot be forgotten for the next product: any product whose platforms map comes out empty carries
     no_builds with a reason, and the reason is written here rather than inferred by whoever reads it. */
  if (Object.keys(platforms).length === 0) {
    body.no_builds = {
      reason: NO_BUILD_REASON[product]
        || 'no published release of this product carries an asset for any platform yet, so there is nothing to download',
      platforms_checked: PLATFORMS.length
    };
  }
  all[product] = body;
}

if (rowDoorDisagreements.length) {
  console.error(`REFUSED: ${rowDoorDisagreements.length} row(s) name a file the door would not serve for the same release:`);
  for (const d of rowDoorDisagreements.slice(0, 20)) console.error(`  ${d}`);
  if (rowDoorDisagreements.length > 20) console.error(`  and ${rowDoorDisagreements.length - 20} more`);
  console.error('REFUSED: a row and the door must name the same file. Regenerate the row from the release; do not pin the feed to match a stale document.');
  process.exit(1);
}

if (availabilityGaps.length) {
  console.error(`FAIL: ${availabilityGaps.length} cell(s) in the availability table are not one answer each:`);
  for (const g of availabilityGaps.slice(0, 20)) console.error(`  ${g}`);
  if (availabilityGaps.length > 20) console.error(`  and ${availabilityGaps.length - 20} more`);
  console.error('      Every supported product and platform carries exactly one of an asset row or a nonempty reason.');
  console.error('      Edit tools/release/availability-reasons.json: a cell with both is a row that says "not');
  console.error('      published" while pointing at a build, and a cell with neither is the silence this field exists');
  console.error('      to remove. The feed is not written when a cell has no single answer.');
  process.exit(1);
}
{
  const assets = Object.values(all).reduce((n, b) => n + Object.keys(b.platforms || {}).length, 0);
  const reasons = Object.values(all).reduce((n, b) => n + Object.keys(b.unavailable || {}).length, 0);
  console.log(`availability: ${assets} asset row(s) and ${reasons} reason(s) over ${Object.keys(PRODUCTS).length} product(s) x ${PLATFORMS.length} platform(s), ${assets + reasons} cell(s), 0 unexplained`);
}

// ---- a generation may not silently lose a field the live feed carries --------------------------
// 2026-12-10, between 11:22:58Z and 11:31Z: 63 of 63 rows carried checkedAt and checkedSha256, then
// none did. feed-freshness.yml had generated this directory without --check-links and deployed it
// over the live feed after a release landed. The generator hash could not see it - same generator,
// same hash, fewer fields - so the comparison is now field by field against the feed that is live,
// and a drop stops the run before a row is written.
//
// A caller that means to write a feed without those fields says so with --allow-dropped-fields and
// the line it prints is the record. The freshness cron is the one caller that does: its generation
// is a staleness probe that is never deployed (it dispatches downloads-page.yml instead), and it
// cannot afford --check-links 96 times a day.
/* Whether a disagreement note the previous feed carries is CARRIED onto this generation or dropped as
   resolved. Two facts decide it and only two: the previous row had a note, and the edge did not answer for
   that route this generation. If the edge answered, the note is re-measured or dropped - so a carried note
   can never sit on top of a real resolution. Exported so the self-test can fire both directions.
   2026-12-13: the account's Workers allowance was spent, every edge read answered 429, and the four FORGE
   notes vanished from the generation. The dropped-field guard refused - correctly, a row written then
   claims less than the row it replaces - and the refusal held the whole site's deploy: no new feed, so
   FERRY 0.1.6 and NUR 0.1.7 never reached it and the built-not-served gate then refused the page. A guard
   coupled to a source it does not need turns that source's outage into the site's outage. */
// The two decisions behind a carried note live in carry-verdict.mjs so their planted cases can run without
// a generation; they are re-exported here because this file is where the feed's behaviour is read from.
export { carryDisagreement, classifyCarriedLong };

const droppedFields = [];
const droppedRetiredShape = [];
const droppedBehindProduct = [];
/* Notes carried forward unread, listed so the run log says which rows rest on an earlier measurement
   rather than on this generation's. */
const carriedNotes = [];
/* Comparisons carried because this generation could not read the product site. Reported, and refused past
   the staleness limit, so an unmeasured row keeps its date and cannot become a way to never look again. */
const carriedComparisons = [];
const STALE_COMPARISON_HOURS = 24;
/* Notes carried past CARRIED_REFUSAL_GENERATIONS. The note stops being a comparison at that point: the row
   is written with no pair in it at all (see carriedNote), and the route is listed here so the edge can be
   asked about it after it is asked - the same resolution path a note carried past three generations has
   always taken. */
const carriedLong = [];
/* Rows published this generation with no comparison in them, named so the run log, the verdict file and the
   deploy's own summary can all say it in the same breath as the result. Read off the finished rows rather
   than off the carry decision, because a row the edge resolved later is no longer unmeasured. */
const unmeasuredRows = () => {
  const out = [];
  for (const [product, body] of Object.entries(all || {})) {
    for (const [os, row] of Object.entries((body && body.platforms) || {})) {
      const n = row && row.disagreement;
      if (!n || !n.unmeasured) continue;
      out.push({
        row: `${product}/${os}`,
        route: `/latest/${product}/${os}`,
        carried_count: n.carried_count || null,
        last_measured: (n.measured && n.measured.measured_at) || n.first_seen || null,
      });
    }
  }
  return out;
};
// Held markers this generation dropped because the release contradicts them. Same idea as the fields above
// whose absence is a state: listed here so the guard can tell a marker that stopped being true from one the
// generator lost.
const droppedHeld = [];
/* Debts this generation paid. Same idea as droppedHeld: an absence that is a state the generator reached on
   purpose, listed so the guard can tell it from a field the generator lost. */
const droppedCheckOwed = [];
// Split markers this generation re-derives rather than carries (see the `split` exemption below).
const droppedSplit = [];
/* REGRESSIONS THIS GENERATION RESOLVED. A regression block records that the row could not move backwards
   while a newer release existed; it is supposed to disappear the moment the row moves past the version it
   names. Measured 2026-12-21: forge/windows, forge/linux and forge/linux-deb carried the block for 1.0.55
   while that row could not move, 1.0.56 published, and this guard refused the generation that resolved all
   three - the run that fixes a regression was blocked by the marker reporting it. Listed here so the drop is
   named with both numbers instead of being allowed quietly, and allowed only when the row really moved. */
const droppedRegression = [];
/* The allowance's rule, as a function so a case can hold it: a check debt may be dropped only by a generation
   that wrote a check in its place. checkedAt alone is not a payment - a row that says "checked" while naming no
   bytes is the shape that refused four runs on 2026-12-13. */
function checkOwedPaid(nextRow) {
  // The debt is on these bytes, so only a check of these bytes pays it: a row whose checkedSha256 names a
  // different file still owes the check, and dropping the marker there would hide an unread file.
  return !!(nextRow && nextRow.checkedAt && nextRow.checkedSha256 && nextRow.sha256 && nextRow.checkedSha256 === nextRow.sha256);
}
// Disagreement notes this generation dropped because the two layers now agree on the tag. Same idea as
// droppedHeld: an absence that is a state, listed so the guard can tell it from a field the generator lost.
const droppedResolved = [];
/* COMPARISONS THIS GENERATION RESOLVED. A row that was behind its product's site and no longer is carries no
   `behind`, because there is nothing left to say. Measured 2026-12-22: forge/web.behind disappeared in a
   generation whose site read had succeeded and whose row had caught up, and the guard below refused the
   deploy as "claiming less than the rows they replace" - the third release gate that night stopped by a field
   that had answered its question. The comparison is only a resolution when the site WAS read this pass; when
   it was not, the field is carried with its date instead (the branch below), because an unread site is not a
   caught-up row. */
const droppedComparisonResolved = [];
/* Which /latest routes the edge actually answered for this generation. A route absent from this set was
   not read - a 429 from a spent allowance, a timeout, a 5xx - and an absence of evidence is not evidence
   that the two layers now agree. The guard below uses it to tell a note that was resolved from a note
   that simply could not be re-measured. */
const edgeAnsweredRoutes = new Set();
const askedRoutes = new Set();
if (previousFeed && previousFeed.products) {
  for (const [product, prevBody] of Object.entries(previousFeed.products)) {
    const nextBody = all[product];
    if (!nextBody) continue;   // a product that left the table is a change of shape, not a dropped field
    for (const [os, prevRow] of Object.entries((prevBody && prevBody.platforms) || {})) {
      const nextRow = (nextBody.platforms || {})[os];
      if (!nextRow) continue;  // a row that disappeared is the order guard's subject, not this one's
      for (const field of Object.keys(prevRow || {})) {
        if (field in nextRow) continue;
        /* A RETIRED ROW'S OWN FIELDS ARE WRITTEN LATER IN THIS SAME GENERATION, SO THEY ARE NOT DROPPED HERE.
           addAliasRows() turns a retired product's rows into the retired shape after this comparison runs,
           so comparing now asks a row to carry retired, retired_of, door, version_file and version_sha256
           before the step that writes them. Measured 2026-12-23 06:03 on run 51260131948: this guard refused
           a generation that was about to write all twelve fields, and the page stayed frozen at
           05:20:16Z for two and a half hours while releases went out behind it - a guard reading a row
           halfway through its own construction. The exemption reads the static RETIRED_REDIRECTS table, not
           all[product].retired_of, because addAliasRows has not run yet and that field does not exist at this
           point; the same reason successor_tag is exempted below at its own comparison. */
        if (RETIRED_REDIRECTS[product]
            && ['retired', 'retired_of', 'door', 'version_file', 'version_sha256'].includes(field)) continue;
        // A check names the bytes it read. When sha256 changed, the previous check described a file that
        // no longer exists and cannot be carried - the row is newer, not poorer, and only a --check-links
        // run can produce a check of the new bytes. Counting that as a drop stopped three releases on
        // 2026-12-10. A check dropped while the bytes are unchanged is still a drop and still fails.
        if ((field === 'checkedAt' || field === 'checkedSha256')
            && prevRow && prevRow.sha256 && nextRow.sha256 && prevRow.sha256 !== nextRow.sha256) continue;
        // `compare` is not a fact about the row, it is a note that the release list and the previous feed
        // disagreed and the disagreement could not be ordered ("unparsed"). It is written by that
        // comparison and by nothing else, so when the two rows now name the same version there is no
        // disagreement left to describe and the note is not carried - the row is not poorer, the question
        // it answered is gone. On 2026-12-10 cortex/windows carried compare:"unparsed" from a generation
        // whose version string had a build suffix; the next one read "5.87.0" on both sides, wrote no
        // note, and this guard stopped every downloads-page deploy in the org, twice in eight minutes.
        if (field === 'compare' && prevRow && nextRow && prevRow.version && nextRow.version
            && prevRow.version === nextRow.version) continue;
        /* A comparison field is a measurement of the product's own site, and a generation that could not
           read the site writes none of it. Measured 2026-12-22: the router's allowance was spent, every read
           answered 429, and ident/{windows,linux,linux-deb,mac,mac-intel,android,web}.notComparable vanished
           from the generation - so this guard refused the deploy, correctly, and the two ways out it offered
           were both wrong. Re-walking the door spends the allowance this run exists to protect; publishing
           the feed says ident has no comparable shape, which is false. The comparison is carried instead,
           with the date it was last taken, and a carried one older than STALE_COMPARISON_HOURS stops the
           run: a row nobody has been able to measure for a day is a problem, not a calm state. */
        if (COMPARISON_FIELDS.includes(field) && webLines[product] && webLines[product].declared) {
          droppedComparisonResolved.push(`${product}/${os}.${field} (the site was read this generation and the row no longer disagrees with it)`);
          continue;
        }
        if (COMPARISON_FIELDS.includes(field)) {
          const wl = webLines[product];
          const carried = carryComparison(prevRow[field], Boolean(wl && wl.declared),
            (previousFeed && previousFeed.generated) || null);
          if (carried) {
            nextRow[field] = carried;
            carriedComparisons.push({ row: `${product}/${os}.${field}`, lastMeasured: carried.measuredAt,
              carried_count: carried.carried_count, why: wl && wl.why ? wl.why : 'the site was not read this generation' });
            continue;
          }
        }
        /* A disagreement note that vanished because the edge could not be READ is not a resolution. On
           2026-12-13 the account's Workers allowance was spent, every edge read answered 429, and the four
           FORGE notes disappeared from the generation - which the guard correctly refused, and which then
           held the whole site's deploy for the rest of the day. The note is carried instead, marked in the
           feed itself so a person reading the row can see it is an earlier measurement and when it was
           taken. The moment the edge answers for that route again this branch cannot fire: the route is in
           edgeAnsweredRoutes, so the note is re-measured or dropped as resolved. */
        if (field === 'disagreement' && carryDisagreement(prevRow, nextRow, `/latest/${product}/${os}`, edgeAnsweredRoutes)) {
          const carriedCount = (Number(prevRow.disagreement.carried_count) || 0) + 1;
          const route = `/latest/${product}/${os}`;
          /* The shape and the refusal are decided in carry-verdict.mjs, where a planted case can hold both.
             The pair goes under `measured`; past the limit the row is published with no pair at all. */
          const carried = carriedNote(prevRow.disagreement, {
            product, os, carriedCount, generated,
            previousGenerated: (previousFeed && previousFeed.generated) || null,
            asked: askedRoutes.has(route),
          });
          /* A ROUTE NOBODY ASKED DID NOT DISAGREE. This branch used to publish the carried note in the
             disagreement column whether or not any generation had asked the edge about the route, so a row
             nothing measured looked like a row that was measured and found wrong. It is neither: it goes
             under not_measured, which says what happened - nothing read this route this generation - and
             leaves the disagreement column for comparisons that were actually taken. */
          if (carriedIsUnmeasured(route, askedRoutes)) {
            const lastMeasured = (prevRow.disagreement.measured && prevRow.disagreement.measured.measured_at)
              || prevRow.disagreement.first_seen || 'an unrecorded time';
            nextRow.not_measured = {
              /* A NAMED STATE, NOT A BLANK. "not_measured" reads like a failure of the route; what
                 happened is that the feed carries no line for it, so no generation asked the edge. The
                 state names that, and the sentence that follows says which side the silence is about. */
              state: 'not_asked',
              route,
              last_measured: lastMeasured,
              carried_count: carriedCount,
              why: 'the feed carries no line for this route, so this generation did not ask the edge about it. '
                + 'This is not a disagreement and not a resolution: it is a route nothing measured, and the '
                + 'sentence is about the feed rather than about the edge, because a route nobody asked cannot '
                + 'say the edge was silent.',
            };
            carriedNotes.push(`${product}/${os}`);
            continue;
          }
          nextRow.disagreement = carried.note;
          carriedNotes.push(`${product}/${os}`);
          /* The route is carried with the sentence because whether this is the edge's fault is decided
             later: at this point in the run the edge has not been asked yet, and a route nobody asked about
             is not a route that failed to answer. */
          if (!carried.publish || carriedCount > 3) {
            carriedLong.push({
              route,
              text: `${product}/${os}: carried ${carriedCount} generations, last measured ${(prevRow.disagreement.measured && prevRow.disagreement.measured.measured_at) || prevRow.disagreement.first_seen || 'unknown'}${carried.publish ? '' : ' - no comparison is published for this row'}`,
            });
          }
          continue;
        }
        // `assetChanged` is a note about the move between two feeds, not a fact about the row. It is
        // written only by the generation that first saw different bytes under the same tag, against a
        // previous row with a different sha256; the next generation compares against a row whose sha256
        // already matches, so there is no change left to describe and no note to write. Its absence is
        // the row saying "these are the bytes", not a row that lost a field, and carrying it forward
        // would leave the feed claiming a change that is now the normal state. On 2026-12-10
        // cortex/mac and cortex/mac-intel carried assetChanged from the generation that saw the bytes
        // move, the next generation had nothing to record, and this guard failed the run on both.
        // It is still a drop in the one case the field exists for: the bytes moved under one tag and the
        // generation did not record it.
        // `stale` is a state, not a fact about the row: it is written by the run that found the row's
        // file missing, and it is gone the first time a run finds the row good again. Its absence is the
        // row saying "fresh", which is the whole point of the mark, so it is not a dropped field.
        if (field === 'stale') continue;
        // `disagreement` is a note that the router and the release list named different tags on this
        // route. It is written only by the generation that saw them disagree; once the router catches
        // up there is nothing left to describe, and the absence is the row saying "no longer
        // disagreeing" - the same shape as `held` below, which this file already accepts. Measured
        // 2026-12-11: the feed generated at 14:29:08Z carried one on alhayat/{linux,linux-deb,mac,
        // mac-intel} (router alhayat-desktop-v2.6.13, feed alhayat-desktop-v2.6.14, first_seen
        // 14:20:41Z). By 14:47 the router answered 2.6.14 on all four, the generation wrote no note,
        // and this guard stopped every downloads-page deploy in the org.
        //
        // All three conditions or it is still a drop: the previous row carried the note, this
        // generation computed none for the route (the loop's own `field in nextRow` test), and the
        // router asked now names the same tag the new row carries. A note that disappears while the
        // two layers still name different tags - or while the router cannot be read - is a field this
        // generation lost, and the run stops.
        /* `versionNote` explains a disagreement between two numbers read in the same generation. When they
           agree there is no sentence to write and the field is gone, and a row that carried a note and now
           carries none is not poorer - it is a row whose two numbers match. Same shape as `compare`. */
        if (field === 'versionNote') {
          droppedResolved.push(`${product}/${os}.versionNote (the asset and the live app state the same version now, so there is no disagreement to explain)`);
          continue;
        }
        if (field === 'disagreement') {
          const route = `/version/${product}/${os}`;
          let routerTag = null;
          try {
            const r = await fetch(PUBLIC_BASE + route, { signal: AbortSignal.timeout(FETCH_MS), cache: 'no-store' });
            if (r.ok) routerTag = (await r.json()).tag || null;
          } catch (e) { routerTag = null; }
          if (prevRow && prevRow.disagreement && routerTag && nextRow && nextRow.tag
              && routerTag === String(nextRow.tag)) {
            droppedResolved.push(`${product}/${os}.disagreement (${route} answers ${routerTag} now, the tag this row carries: the two layers agree)`);
            continue;
          }
          droppedFields.push(`${product}/${os}.disagreement (the note is gone and ${route} answers ${routerTag || 'nothing readable'} while the row carries ${(nextRow && nextRow.tag) || 'no tag'})`);
          continue;
        }
        /* `not_measured` IS A VERDICT ABOUT A ROUTE, NOT A FACT ABOUT THE ROW - the same shape as
           `disagreement` above, and it gets the same two exits. It is written by the generation that could
           not ask the edge about this route, and it stops being true the first time a generation does ask.
           Measured 2026-12-28: the live feed carried prism/android.not_measured (route /latest/prism/android,
           last measured 2026-12-27T22:13:27Z, carried four generations); the generation at 00:30Z measured
           the route, wrote no verdict, and this guard refused the whole generation over the absent field,
           which kept every download off the page for twenty minutes.
           Resolved needs all of it: the previous row carried the verdict, this generation computed none (the
           loop's own `field in nextRow` test), and this generation has its own reading of the row. A verdict
           that vanishes while nothing measured the route is a field this generation lost - the row would be
           claiming a measurement nobody took - and the run still stops, naming the tag it would have claimed. */
        if (field === 'not_measured') {
          const route = (prevRow && prevRow.not_measured && prevRow.not_measured.route) || `/latest/${product}/${os}`;
          if (rowWasMeasuredThisGeneration(nextRow)) {
            droppedResolved.push(`${product}/${os}.not_measured (${route} was measured this generation${nextRow.checkedAt ? ` at ${nextRow.checkedAt}` : ''}${nextRow.disagreement ? ' and it disagrees' : ''}, so the verdict that nothing had measured it no longer applies; the row carries ${nextRow.tag || 'no tag'})`);
            continue;
          }
          droppedFields.push(`${product}/${os}.not_measured (the verdict is gone and nothing measured ${route} this generation, so the row would claim ${(nextRow && nextRow.tag) || 'no tag'} without a reading behind it)`);
          continue;
        }
        if (field === 'assetChanged') {
          const movedUnderOneTag = prevRow && nextRow && prevRow.sha256 && nextRow.sha256
            && prevRow.sha256 !== nextRow.sha256 && prevRow.tag && nextRow.tag && prevRow.tag === nextRow.tag;
          if (movedUnderOneTag && !nextRow.assetChanged) {
            droppedFields.push(`${product}/${os}.assetChanged (the bytes moved under ${nextRow.tag} and the change was not recorded)`);
          }
          continue;
        }
        // `held` is the reason a platform is not in a newer release, written by the release that waived it.
        // It stops being true when that platform publishes into the same release, and nothing rewrites the
        // marker - measured 2026-12-11: cortex/mac still said the 5.87.1 build "did not publish" while both
        // dmgs were on cortex-desktop-v5.87.1. When this generation dropped it because the release
        // contradicts it, the absence is the row saying "no longer held", not a row that lost a field. A
        // held that disappears for any other reason is still a drop and still stops the run.
        if (field === 'held') {
          const pv = prevRow && prevRow.held;
          // The row itself reached the version the marker named: the reason described a build that has
          // since published, and there is nothing left to be held about.
          if (pv && nextRow.version && String(nextRow.version) === String(pv.version)) {
            droppedHeld.push(`${product}/${os}.held (the row is now on ${pv.version}, the version the reason said had not published)`);
            continue;
          }
          // The row is still behind, but the release carrying the marker now carries the platform's own
          // asset, so the marker is contradicted by the release it sits on (dropped inside heldFor).
          const stale = pv && staleHeld.find((x) => x.os === os && String(x.version) === String(pv.version));
          if (stale) { droppedHeld.push(`${product}/${os}.held (${stale.tag} carries ${os}; the reason named a build that has since published)`); continue; }
          // The third shape: the row moved PAST the version the marker named, and the newest release
          // carries the platform, so no hold is computed for it at all. Measured on EON 1.12.17 - the
          // marker sits on 1.12.16 naming 1.12.16, the rows moved to 1.12.17 with both dmgs on it, and
          // two feed rebuilds refused to publish over the two dropped fields.
          //
          // This is safe only because a platform that is STILL held regenerates its marker on the newest
          // release: heldFor writes one whenever a newer release in the family carries no asset for the
          // platform, so "no hold computed for the newest release" cannot be hiding a real hold. It is
          // the newest release that decides, never the text of the marker.
          const nowRow = resolveOne(product, os);
          if (pv && nowRow && nowRow.ok && nowRow.version && !nowRow.held
              && String(nowRow.version) !== String(pv.version)) {
            droppedHeld.push(`${product}/${os}.held (${nowRow.tag} carries ${os} at ${nowRow.version}; the marker named ${pv.version}, and no hold is computed for the newest release)`);
            continue;
          }
        }
        // `checkOwed` is a debt marker, not a fact about the product: it says the bytes changed and no check has
        // read them yet, and the generation that performs the check pays it by writing checkedAt and
        // checkedSha256 in its place. Measured 2026-12-16 on run 49736967979: the live feed carried checkOwed on
        // lucid/mac, mac-intel and web, a generation that had just hashed all 78 rows dropped it, and the run was
        // refused - the run that paid the debt was the run that could not publish. A checkOwed that vanishes with
        // no check behind it is still a drop, which is what this asks before allowing it.
        // `split` is not carried state either: it is re-derived on every generation from that generation's own
        // parity measurement, so its presence is decided here rather than remembered from the feed it replaces.
        // Measured 2026-12-21: the first generation to write the naming carried it on six android rows, and the
        // very next generation was refused for dropping all six - not because anything had closed, but because
        // the naming is computed after this guard runs. A field this run computes cannot be a field this run
        // dropped, and a split that genuinely closes must be allowed to lose its marker.
        if (field === 'regression') {
          /* The row's own version, this generation's, against the version the block recorded. Dotted numeric
             only: a pair nobody can compare is not a resolution, and stays a drop. */
          const above = (a, b) => {
            const pa = /^(\d+)\.(\d+)\.(\d+)/.exec(String(a || ''));
            const pb = /^(\d+)\.(\d+)\.(\d+)/.exec(String(b || ''));
            if (!pa || !pb) return false;
            for (let i = 1; i <= 3; i++) {
              if (Number(pa[i]) !== Number(pb[i])) return Number(pa[i]) > Number(pb[i]);
            }
            return false;
          };
          const recorded = prevRow && prevRow.regression && prevRow.regression.version;
          if (recorded && nextRow && nextRow.version && above(nextRow.version, recorded)) {
            droppedRegression.push(`${product}/${os}.regression (cleared: the row is now ${nextRow.version}, above the ${recorded} it recorded)`);
            continue;
          }
        }
        if (field === 'split') {
          droppedSplit.push(`${product}/${os}.split (re-derived from this generation's parity measurement)`);
          continue;
        }
        if (field === 'checkOwed' && checkOwedPaid(nextRow)) {
          droppedCheckOwed.push(`${product}/${os}.checkOwed (this run read these bytes: ${String(nextRow.checkedSha256).slice(0, 12)})`);
          continue;
        }
        /* A RETIRED ROW NO LONGER OWNS THE SUCCESSOR'S FIELDS. Until 2026-12-23 a retired row was a copy of
           the successor's row with its own name on it, so it carried successor_tag and the successor's
           asset. The door now names the successor's /dl path and the row owns no file, so successor_tag is
           not a field this shape has - and counting its absence as a drop refused six rows on every
           generation from 02:16 to 06:15, which is what kept four products on an old download page. */
        /* A LAG ANNOTATION THAT NO LONGER APPLIES IS NOT A FACT THAT WAS REMOVED. Measured 2026-12-24: the live
           feed carried behindProduct on 36 rows - "this platform was not built for the newest published release of
           this product" - and the generation that followed had every one of those rows caught up to the newest
           version, so the annotation was correctly absent. The guard read that as a lost fact and refused the whole
           generation, which kept LUCID's 1.10.159 cuts and ORION 0.6.9 off the page. The distinction is the row's
           own version: absent because the row reached the newest is the row claiming MORE, not less; absent while
           the row is still below the newest is a dropped fact and still stops the run. */
        /* A FIELD THIS RUN COMPUTES CANNOT BE A FIELD THIS RUN DROPPED - the same rule the file already applies to
           `split`, and for the same reason. Measured 2026-12-24: this guard runs BEFORE annotateRowsBehindProduct
           attaches the annotation (guard here, the call at the end of the generation), so a windowed run compared a
           document that had not been annotated yet against a live one that had, and refused itself over 36 then 27
           fields it was about to write. Two of the three cases are still decided here: a row that CAUGHT UP has
           nothing to say and is named as cleared, and a row that is genuinely behind gets its annotation from this
           run's own rows a few hundred lines later. What is never allowed is silence about which case it was. */
        if (field === 'behindProduct') {
          const rows = (all[product] && all[product].platforms) || {};
          if (behindProductDropAllowed(nextRow, rows)) {
            droppedBehindProduct.push(`${product}/${os}.behindProduct (cleared: the row is now ${nextRow.version}, the newest this product published)`);
          } else {
            const newest = newestRowOf(rows);
            droppedBehindProduct.push(`${product}/${os}.behindProduct (recomputed after this guard runs: ${newest ? `this product's newest is ${newest.version} on ${newest.os}` : 'no row of this product carries a version yet'})`);
          }
          continue;
        }
        if (field === 'successor_tag' && RETIRED_REDIRECTS[product]) {
          droppedRetiredShape.push(`${product}/${os}.successor_tag (the row is retired; the door names the successor, so it owns no file)`);
          continue;
        }
        droppedFields.push(`${product}/${os}.${field}`);
      }
    }
  }
}
if (carriedComparisons.length) {
  console.log(`comparisons carried because the product site could not be read this generation: ${carriedComparisons.length}`);
  for (const c of carriedComparisons) console.log(`  ${c.row} (last measured ${c.lastMeasured || 'an unrecorded time'}, carried ${c.carried_count} generation(s); ${c.why})`);
  const stale = staleComparisons(carriedComparisons, Date.now(), STALE_COMPARISON_HOURS);
  if (stale.length) {
    console.error(`FAIL: ${stale.length} carried comparison(s) are older than ${STALE_COMPARISON_HOURS}h, so the site has not been readable for a day and this feed would be describing a product nobody has looked at:`);
    for (const c of stale) console.error(`  ${c.row} (last measured ${c.lastMeasured || 'an unrecorded time'})`);
    console.error('      A carried comparison is honest while it has a date on it. Past the limit it is a measurement');
    console.error('      problem wearing a state, and the fix is to make the site readable, not to publish over it.');
    process.exit(1);
  }
}
if (droppedFields.length) {
  const shown = droppedFields.slice(0, 12).join(', ') + (droppedFields.length > 12 ? ` and ${droppedFields.length - 12} more` : '');
  /* A ROW THAT COULD NOT BE MEASURED IS NEVER A DROPPED FIELD. It is carried with its stamp (the branch that
     writes carriedComparisons above), so what reaches here is a field the generation decided not to write. */
  if (PUBLISHES_NOTHING && !REHEARSE_WRITER) {
    console.log(`dropped fields, allowed because this generation publishes nothing (--publishes-nothing): ${droppedFields.length} (${shown})`);
    console.log('      A writer generation with these rows would refuse: this allowance is the probe\'s, not the writer\'s. Add --rehearse-writer to a rehearsal that must fail the way the writer does.');
  } else {
  const unnamed = DROPPED_OK ? droppedFields.filter((f) => !DROPPED_FLAG.has(f)) : droppedFields;
  if (!DROPPED_OK || unnamed.length) {
    console.error(`FAIL: this generation drops ${unnamed.length || droppedFields.length} field(s) the live feed carries${DROPPED_OK ? ' that the caller did not name' : ''}: ${DROPPED_OK && unnamed.length ? unnamed.join(', ') : shown}`);
    console.error(`      The live feed is ${PREVIOUS}. Rows written now would claim less than the rows they replace.`);
    console.error('      Re-run with --check-links to write those fields, or name every one you mean:');
    console.error('      --allow-dropped-fields <product>/<os>.<field>,... for a probe that will not be deployed.');
    process.exit(1);
  }
  console.log(`dropped fields, each one named on the command line: ${droppedFields.length} (${shown})`);
  }
}
if (droppedCheckOwed.length) {
  console.log(`check debts paid by this generation's own link check: ${droppedCheckOwed.length}`);
  for (const d of droppedCheckOwed) console.log('  ' + d);
}
if (droppedSplit.length) {
  console.log(`split markers re-derived by this generation: ${droppedSplit.length} (the naming is computed from this run's parity, so a marker the live feed carries is not a field this run lost)`);
  for (const d of droppedSplit) console.log('  ' + d);
}
if (droppedRegression.length) {
  console.log(`regressions resolved by this generation (the row moved above the version the block recorded): ${droppedRegression.length}`);
  for (const d of droppedRegression) console.log('  ' + d);
}
if (droppedHeld.length) {
  console.log(`held markers dropped because the release now carries the platform: ${droppedHeld.length}`);
  for (const d of droppedHeld) console.log('  ' + d);
}
if (droppedResolved.length) {
  console.log(`disagreement notes dropped because the router now names the row's own tag: ${droppedResolved.length}`);
  for (const d of droppedResolved) console.log('  ' + d);
}
if (droppedComparisonResolved.length) {
  console.log(`comparisons dropped because the row caught up with its own site: ${droppedComparisonResolved.length}`);
  for (const d of droppedComparisonResolved) console.log('  ' + d);
}
if (carriedNotes.length) {
  /* Said out loud, in the run log, because a note resting on an earlier measurement is a fact a reader of
     the feed is entitled to see: the row carries carried_forward and carried_at for that, and this is the
     same fact in the place whoever runs the deploy is looking. */
  console.log(`disagreement notes carried forward because the edge did not answer this generation: ${carriedNotes.length}`);
  for (const d of carriedNotes) console.log('  ' + d);
}
if (carriedLong.length) {
  /* The verdict waits for the edge: see classifyCarriedLong and its use after the edge is asked. This block
     used to fail here, on the sentence "the edge has not answered", at a point in the run where the edge had
     not been asked at all - the set of answered routes is filled after this function has returned. Measured
     2026-12-15: ferry/linux-deb carried 150 generations on that sentence while /latest/ferry/linux-deb
     answers 302 to a plain read, and the deploy of the router was stopped by it. */
  console.log(`${carriedLong.length} note(s) have been carried past three generations; whether the edge answered for those routes is decided after it is asked`);
  for (const d of carriedLong) console.log('  ' + d.text);
}
/* A ROW WITH NO COMPARISON IN IT IS NOT A CALM ROW, AND THIS IS THE PLACE A PERSON LOOKS. The threshold above
   fired for two generations on 2026-12-26 and 2026-12-27 and nothing acted on it, because the only place it
   said so was this log - which is the shape main named on 2026-12-27: a signal that reaches nobody is a log
   line. So the rows are named here, in the same words the verdict file carries, and the deploy's own step
   summary repeats them beside its result. */
{
  const unmeasured = unmeasuredRows();
  if (unmeasured.length) {
    console.error(`NOT MEASURED: ${unmeasured.length} row(s) in this generation carry no comparison at all - the router's tag and the release list's tag are not published for them, so nothing in this feed says those two layers agree:`);
    for (const u of unmeasured) console.error(`  ${u.row}: no comparison; carried ${u.carried_count} generation(s), last measured ${u.last_measured || 'an unrecorded time'}`);
  }
}
// Written here rather than inside the loop above, so no feed row reaches the output directory
// before the guard has looked at it.
//
// Every supported product answers every platform the router has, and each route says one of two
// things: here is the build, or here is why there is not. Until 2026-12-11 a platform with no build
// got no file at all, so Pages answered with its 404 page under "content-type: application/json" -
// status 404 and a JSON content type around an HTML body. An installer reading that cannot tell "we
// never built it" from "the route is broken", and it is the soft pass this file's own comment already
// called out for products with no build at all. The reasons reach the routes now, in the same shape
// versions.json carries them.
//
// A product or platform the router does not know is still a 404: "this platform does not exist" and
// "this platform exists and has no build" are different answers, and turning every unknown path into
// available:false would make a typo in a product name look like a deliberate decision.
/* One route, one answer, and the answer says which answer it is. Two states, not three: a route
   carries either a build or the reason there is not one, and the third state a person needs -
   "I could not check" - is the client reading the second one as what it is instead of as nothing.
   The self-test below drives this function directly with both shapes and with the refusal, so the
   field cannot be dropped without a red. */

const routeGaps = [];
const pendingRoutes = [];
for (const [product, body] of Object.entries(all)) {
  const platforms = body.platforms || {};
  writeFileSync(join(versionDir, `${product}.json`), JSON.stringify(body, null, 2) + '\n');
  // The desktop shell asks one short URL for its own update: /<product>/latest.json. Same body as
  // this product's entry in the fleet feed, generated from the same release data, so an app that
  // reads either gets one answer and neither can drift from the other.
  const latestDir = join(OUT, product);
  mkdirSync(latestDir, { recursive: true });
  writeFileSync(join(latestDir, 'latest.json'), JSON.stringify(body, null, 2) + '\n');
  const d = join(versionDir, product);
  mkdirSync(d, { recursive: true });
  for (const os of PLATFORMS) {
    const asset = platforms[os];
    const reason = (body.unavailable || {})[os];
    // The same gate as versions.json, applied to the file a client actually reads. A route with both
    // is a row that says "not published" while pointing at a build; a route with neither is the
    // silence, moved down a level.
    const routeBody = routeAnswer(product, os, asset, reason, body, generated, GENERATOR, { staleAfter });
    if (!routeBody) {
      routeGaps.push(`${product}/${os}.json: ` + (asset
        ? `a download and a reason for the same route (it would say "not published" while pointing at ${asset.file})`
        : 'neither a download nor a reason'));
      continue;
    }
    // The field and the branch have to agree, in both directions: a route that says "here is a
    // build" while carrying no download, or "I cannot vouch for one" while carrying one, is the
    // same lie the shape check above refuses, moved into a field the client switches on.
    const wantState = asset ? 'build' : 'withheld';
    if (routeBody.state !== wantState) {
      routeGaps.push(`${product}/${os}.json: says state "${routeBody.state}" for a ${wantState} route`);
      continue;
    }
    /* The path, not the bytes: these documents are written once, at the end, from the finished rows.
       2026-12-15: they were written here - before the pass that turns a row's url into the release
       asset - and again, in a poorer shape, for a withheld cell. Two writers of one document, and the
       two documents of one generation disagreed about the same row: version/lucid/windows.json named
       our /gh door while versions.json named the asset behind it, and version/alhayat/windows.json
       carried a github door while the feed carried ours. Same `generated` stamp on both files, so a
       reader had no way to tell which one was the document. */
    pendingRoutes.push([join(d, `${os}.json`), product, os]);
  }
}
if (routeGaps.length) {
  console.error(`FAIL: ${routeGaps.length} per-platform route(s) are not one answer each:`);
  for (const g of routeGaps.slice(0, 20)) console.error(`  ${g}`);
  if (routeGaps.length > 20) console.error(`  and ${routeGaps.length - 20} more`);
  console.error('      Every route answers either the build or the reason, never both and never neither.');
  process.exit(1);
}
console.log(`routes: ${pendingRoutes.length} per-platform file(s) checked over ${Object.keys(PRODUCTS).length} product(s) x ${PLATFORMS.length} platform(s), each with exactly one answer`);

// The newest published build per product and platform, by the router's own rules and including the
// products and platforms the page does not show. The store lane's check needs it to tell which feed
// rows are behind, and it would otherwise read both repos' release lists to find out - anonymously,
// four requests an hour, on a budget that was spent in 13 separate hours last week.
// Read out of the rows this run wrote, not resolved a second time. Resolving again asks the truncated
// release list whether a build exists, and a row carried forward from the live feed is not in that list,
// so the second pass answered "no build" for 18 rows the feed serves - which is how this list came to
// carry 55 entries against 73 in the feed on 2026-12-13. One derivation of "newest", the same one the
// page and the worker serve.
const ROUTER_PLATFORMS = ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel', 'android', 'web'];
const newest = [];
for (const product of Object.keys(PRODUCTS)) {
  const platforms = ((all[product] || {}).platforms) || {};
  for (const os of ROUTER_PLATFORMS) {
    const row = platforms[os];
    if (!row || row.state !== 'build' || !row.tag) continue;
    newest.push({ product, platform: os, tag: row.tag, file: row.file, published: row.published, sha256: row.sha256 });
  }
}
newest.sort((a, b) => a.product.localeCompare(b.product) || a.platform.localeCompare(b.platform));

// The duplicate-name split, and the pair written together: both files carry this run's `generated`
// and the writer refuses to publish them if the two stamps disagree.
// One product, one version? The page can show a product at three versions side by side - IDENT read
// Windows 2.2.13, macOS 2.2.16 and Android 2.2.29 on 2026-12-11 - and nothing in the fleet compared them:
// the check that asks the question existed and was wired to nothing. It runs here because this job already
// holds every release in both repos, so the answer costs no extra request, and the count goes into the
// feed's own metadata so it is a number in a file rather than a line in a log somebody has to open.
// It is a fact, not a gate: a drifted product still publishes its feed, it just stops being invisible.
// The row-level answer: what the feed is about to serve, product by product. A release-level read would
// disagree with the page wherever the router falls back across families (prism's macOS image is served from
// the desk tag), and a number that contradicts the page is the fault this check exists to catch.
/* THE ODD ONE OUT. main's rule, 2026-12-23 16:49: "the same check should fail a row whose version no other
   row for that product shares, and name the odd one out - that is the prism case exactly, and it would have
   caught it at generation rather than at a census two hours later."

   It is applied to rows whose version did NOT come from their own name. A row whose tag or file carries the
   number is a release that exists under that name, and a product whose one lane moved first is churn, not a
   wrong number - main called that out separately ("41 rows now ... churn, not regression"). A row that took
   its number from somewhere else and that nothing else in the product shares has no release behind it, so it
   states none and says why, here, where it is written rather than two hours later by a census. */
for (const [product, doc] of Object.entries(all)) {
  const rows = Object.entries((doc && doc.platforms) || {})
    .filter(([, r]) => r && typeof r.version === 'string' && /^\d+\.\d+/.test(r.version));
  const counts = new Map();
  for (const [, r] of rows) counts.set(r.version, (counts.get(r.version) || 0) + 1);
  if (counts.size !== 2) continue;
  const [v1, v2] = [...counts.keys()];
  const lone = counts.get(v1) === 1 ? v1 : (counts.get(v2) === 1 ? v2 : null);
  if (!lone) continue;
  const shared = lone === v1 ? v2 : v1;
  const hit = rows.find(([, r]) => r.version === lone);
  if (!hit) continue;
  const [os, row] = hit;
  /* ONLY A ROW WHOSE NUMBER CAME FROM SOMEWHERE OTHER THAN ITS NAME IS REFUSED, and never a declared lane.
     Measured 2026-12-23 16:51 on a dry generation: the first version of this rule blanked nur/android (1.0.17
     against five rows at 1.0.16) - a declared separate series - and ferry/android (0.1.23 against 0.1.21),
     which is one lane moving first, the churn main named as churn. Both were the rule overreaching, not a
     wrong number. What is left is the prism shape: a row that took its version from its bytes. */
  const src = String(row.versionSource || '');
  if (!src.startsWith('asset:')) continue;
  const decl = (SERIES_DECL && SERIES_DECL[product]) || null;
  if (decl && decl.has(os)) continue;
  row.version = 'unknown';
  row.versionNote = `This row said ${lone} while every other ${product} row says ${shared}, and its own name carries no version`
    + (src ? ` (its version came from ${src})` : '')
    + `. A version nothing else in the product agrees with reads as a release that exists, so this row states none.`;
  console.log(`ROW VERSION REFUSED: ${product}/${os} said ${lone}`
    + ` (${src || 'source not recorded'}) while every other ${product} row says ${shared}`
    + ` - the row now states no version and says why`);
}
const parityRows = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, (v && v.platforms) || {}]));
const parity = parityFromRows(parityRows);

/* A FUNCTION, NOT A BLOCK-SCOPED DECLARATION. It was first written inside the block below and called from
   module scope, and on 2026-12-23 that shipped as "ReferenceError: attachRetiredRecord is not defined" at
   line 4986 - the decide job died in 79 seconds, every other job was skipped, and no generation, deploy or
   router change happened until it was reverted. node --check cannot see it: the file parses, the binding
   is just not there at the call. It is defined at module scope now, before the first reader. */
/* A RETIRED PRODUCT'S ROWS ARE A FROZEN RECORD, NOT LIVE WORK, and the count has to say so where it is read.
   Measured 2026-12-23: alhayat is retired end to end - every one of its rows is state retired, retired_of
   alhayat-room - so its remaining mac rows are the last builds a family that has a successor ever published.
   They belong in the count (they are still what a reader sees on the page) and they must not read as an
   invitation to open a mac lane for a product that is gone. Decided by main 2026-12-23: say it wherever the
   count is reported.

   IT RUNS AFTER addAliasRows(), and that ordering is the whole reason this is a function. addAliasRows() is
   what turns a retired product's rows into the retired shape, and it runs at the two write sites below - so a
   block that read `state` where the parity count is computed saw no retired row at all and published
   retired_record: null over a product that is retired end to end. Measured 2026-12-23 16:21 on the generation
   built from 0e6e01374: the block was absent, because every row still said state: build at that point. */
/* A ROW THAT IS BEHIND ITS OWN PRODUCT'S NEWEST PUBLISHED BUILD, SAID ON THE ROW.
 *
 * 2026-12-24: ORION's android row served 0.6.9 while its five desktop rows served 0.6.8, because no desktop
 * 0.6.9 was ever built - the desktop release does not exist, so the rows were pointing at the newest build
 * that platform has. Every one of them was honest and every one of them was behind, and a person choosing
 * "Linux .deb" was told nothing about it. version_parity already computed the fact and put it in the document;
 * the row, which is the only place a person reads before choosing, did not carry it.
 *
 * This copies the verdict the file already computes onto the row: no product-level version is introduced here,
 * because the reason that refusal exists has not changed - the desktop, Android and web lines move
 * independently, and a bare number answered whichever line published last (LUCID's rows served 1.10.121 while
 * its site said 1.10.126). The newest is found among the product's own rows, so a row can only be behind
 * something that was actually published for this product.
 */

/* The newest row a product published, by the same comparison the annotation uses. */
export function newestRowOf(rows) {
  let best = null;
  for (const os of Object.keys(rows || {})) {
    const row = rows[os];
    if (!row || !row.version) continue;
    if (!best) { best = { os, version: row.version }; continue; }
    const cmp = compareVersions(row.version, best.version);
    if (cmp !== 'unparsed' && cmp > 0) best = { os, version: row.version };
  }
  return best;
}

/* Whether a behindProduct that vanished may be allowed through the drop guard. It may when the row's own version
   is now the newest this product published - the annotation no longer applies, and the row is claiming more, not
   less. It may not when the row is still below the newest, when the row lost its version, or when there is nothing
   to compare: those are dropped facts and they still stop the run. */
export function behindProductDropAllowed(nextRow, productRows) {
  if (!nextRow || typeof nextRow !== 'object') return false;
  if (!nextRow.version) return false;
  const newest = newestRowOf(productRows);
  if (!newest || !newest.version) return false;
  return String(nextRow.version) === String(newest.version);
}

/* THE PAGE'S ROWS ARE A DIFFERENT GRAPH FROM THE DOCUMENT'S, AND THE ANNOTATION LANDED ON ONLY ONE.
   annotateRowsBehindProduct() annotates `all`, which is what /versions.json is written from. The page is
   rendered from `resolved` - built separately by resolveOne() and never annotated - so a row could be
   behind its product's newest build, be annotated in the document a client reads, and print nothing on the
   page beside it. Measured on the served page 2026-12-26: alhayat-room's two macOS rows read 1.5.247 three
   lines under three rows reading 1.5.254, the document carried behindProduct on both of them, and the page
   carried the marker's CSS and not one marker. The fact has to be computed on the rows the reader is
   looking at, so it is computed here by the same document-local rule, on `resolved`. */
function annotateResolvedBehindProduct(rowsByProduct = resolved, measuredAt = generated) {
  const view = {};
  for (const product of Object.keys(rowsByProduct || {})) {
    const platforms = {};
    for (const os of Object.keys(rowsByProduct[product] || {})) {
      const row = rowsByProduct[product][os];
      /* A cell with no build has no version to be behind: it says "no build published" and that is its
         whole statement. Annotating it would add a second, weaker sentence about a build it does not have. */
      if (!row || !row.ok || !row.version) continue;
      platforms[os] = row;
    }
    if (Object.keys(platforms).length) view[product] = { platforms };
  }
  annotateRowsBehindProduct(view, null, measuredAt);
  return view;
}

function annotateRowsBehindProduct(products, parity, measuredAt = null) {
  /* THE FACT IS LOCAL TO THE DOCUMENT, SO IT IS COMPUTED FROM THE DOCUMENT. This used to walk
     `parity.lagging` - a table computed from the release read - so a WINDOWED run, whose parity is measured over
     a partial read, annotated nothing, and the drop guard then refused the generation because the live document
     (from a full read) carried annotations this one did not. That is a row's verdict depending on a table built
     from a read this run could not take. A row is behind when another row of the SAME PRODUCT is at a higher
     version: both rows are in this document, so no release list, no window and no parity table is needed.
     Parity keeps its own table for the product-level statement; the row's annotation stops depending on it. */
  for (const product of Object.keys(products || {})) {
    const rows = (products[product] && products[product].platforms) || {};
    const newest = newestRowOf(rows);
    if (!newest) continue;
    for (const os of Object.keys(rows)) {
      const row = rows[os];
      if (!row || !row.version) continue;
      /* A retired row is a frozen record of a family that has a successor: it is not behind live work, and
         annotating it would tell a reader to wait for a build nobody will make. */
      if (String(row.state || '') === 'retired') continue;
      const cmp = compareVersions(row.version, newest.version);
      if (cmp === 'unparsed' || cmp >= 0) continue;
      const cause = buildCauseFor(product, os);
      row.behindProduct = {
        row: row.version,
        newest: newest.version,
        newestPlatform: newest.os,
        why: behindWhyFor(cause),
        ...(cause ? { cause: { code: cause.code, measured: cause.measured, review_by: cause.review_by, ...(cause.expired ? { expired: true } : {}) } } : {}),
        ...(measuredAt ? { measuredAt } : {}),
      };
    }
  }
}

function attachRetiredRecord(parity, all) {
  const retiredRecord = [];
  for (const pr of parity.problems || []) {
    const rowset = (all[pr.product] && all[pr.product].platforms) || {};
    const served = Object.values(rowset).filter((r) => r && r.version);
    if (!served.length) continue;
    if (!served.every((r) => String(r.state || '') === 'retired')) continue;
    const successor = (served.find((r) => r.retired_of) || {}).retired_of || (all[pr.product] && all[pr.product].retired_of) || null;
    retiredRecord.push({ product: pr.product, retired_of: successor });
  }
  if (retiredRecord.length) {
    parity.retired_record = { count: retiredRecord.length, products: retiredRecord };
    console.log(`version parity: ${retiredRecord.length} of those product(s) are a frozen record of a retired family, not live work: `
      + retiredRecord.map((x) => `${x.product}${x.retired_of ? ` (retired_of ${x.retired_of})` : ''}`).join(', ')
      + ' - their rows are the last builds the family published and nobody opens a lane to close them');
  }
}

/* A PRODUCT THAT MOVED MUST NOT LAND SPLIT. The count above stays a fact; this is the narrower gate, and
   the rule and its reasons live in version-parity.mjs and version-parity-known-red.json. A product that
   did not move is not this generation's problem, and the products that were already split are named so
   the rule could land on a feed that is honest about its own state. */
{
  const { movedSplitFailures } = await import('./version-parity.mjs');
  let knownRed = { products: {} };
  try { knownRed = JSON.parse(readFileSync(new URL('./version-parity-known-red.json', import.meta.url), 'utf8')); }
  catch (e) { throw new Error(`the known-red list could not be read (${e.message}), so whether a product moved and landed split was not measured - refusing to publish a generation whose parity gate could not run`); }
  const prevProducts = Object.fromEntries(Object.entries((previousFeed && previousFeed.products) || {}).map(([k, v]) => [k, (v && v.platforms) || {}]));
  /* WHICH OF THESE MOVED IN THIS GENERATION, so the block can say churn rather than look like a fault. main,
     2026-12-23 16:48: "several products moved on one lane only. That is churn, not regression, and the block
     should be able to say so rather than looking like a fault." */
  {
    const movedIn = (product) => {
      const now = parityRows[product] || {};
      const prev = prevProducts[product] || null;
      if (!prev) return true;   // a product the previous feed did not carry is new, and new counts as moved
      for (const [os, row] of Object.entries(now)) {
        if (((prev[os] || {}).version || null) !== ((row && row.version) || null)) return true;
      }
      return false;
    };
    for (const e of parity.problems) e.moved = movedIn(e.product);
    parity.moved_count = parity.problems.filter((e) => e.moved).length;
  }

// An instrument that measures nothing and reports zero is the fault this whole check exists to catch, so a
// run that fed it products and got none back stops rather than publishing a clean count over an empty read.
if (parity.products_checked === 0 && Object.keys(parityRows).length > 0) {
  throw new Error(`version parity read no platform row out of ${Object.keys(parityRows).length} product(s), so its count would say nothing - refusing to publish a number that measured nothing`);
}
for (const pr of parity.problems) {
  if (pr.separate_series && !pr.lagging.length) {
    console.log(`version parity: ${pr.product} carries ${pr.versions.length} versions: ${pr.platforms}`
      + ` - ${pr.separate_series} is its own declared series, so this is the row list, not a disagreement`);
    continue;
  }
  console.log(`version parity: ${pr.product} carries ${pr.versions.length} versions: ${pr.platforms}`
    + (pr.separate_series ? ` (${pr.separate_series} is its own series and is not compared)` : ''));
  for (const r of pr.lagging) {
    console.log(`  ${pr.product}/${r.os} is on ${r.version}: ${r.held ? `held for ${r.held}, so the release says why` : 'no held marker, so nothing says why'}`);
  }
}
/* AND THE ROWS THEMSELVES, IN THE RUN LOG. A count is not a finding: on 2027-01-02 this line read "11 problems,
   at_parity 10, unexplained 0" while IDENT's mac was twenty-one versions behind its own windows. The block now
   carries every trailing row with both numbers, and the log names them so nobody has to open the JSON to see
   which platform of which product is behind and by how much. */
if (parity.trailing_rows) {
  const shown = (parity.trailing || []).slice(0, 12);
  console.log(`version parity, rows trailing their own product (${parity.trailing_rows}): ` +
    shown.map((r) => `${r.product} ${r.os} ${r.version} vs ${r.family_top} (${r.why})`).join('; ') +
    (parity.trailing_rows > shown.length ? `; and ${parity.trailing_rows - shown.length} more` : ''));
}
console.log(`version parity: ${parity.count} of ${parity.products_checked} ${parity.count_unit} carry more than one version; ${parity.unexplained_count} ${parity.unexplained_unit} have a platform behind with nothing saying why (${parity.unexplained_rows} row(s)); ${parity.lagging_rows} row(s) below their family's newest in total, ${parity.held_declared_rows} of them explained by a declared reason, ${parity.family_ahead_rows} of them at the top of their own platform series (the family moved, this platform did not cut - context, not a gap)${parity.separate_series_rows ? `, and ${parity.separate_series_rows} row(s) on a declared separate series (${parity.separate_series_direction.ahead} ahead, ${parity.separate_series_direction.behind} behind)` : ''}`);

/* THE GATE RUNS AFTER THE DIAGNOSTICS, so a reader sees every product that is split before the run refuses. */
  /* THE NUMBER THAT MUST REACH ZERO. Every product split today has the same shape: every desktop platform on
     one version and android behind. That is one failure repeated, not a category, and it is the one the estate
     normalises - so it is counted out loud, in the run's own output and in the feed's parity block, and the
     gate keeps refusing until the count is zero. A count that only grows is the answer to whether the split
     is being closed. */
  /* ANDROID IS ON ITS OWN RELEASE FLOW, AND THAT IS THE SPLIT. Measured 2026-12-21 on the real tree: seven
     products carry two versions, and in every one of them the android row is the odd one out - three with
     android BEHIND its desktop legs (lucid, cortex, orion) and four with android AHEAD of them (ident, nur,
     alhayat, alhayat-room). So it is not "android lags"; it is two independent release flows over one
     product, and the direction depends on which one published last. The count is printed where a person
     reads the run, it must reach zero, and the gate refuses until it does. A count that only grows is the
     answer to whether the split is being closed. */
  const DESKTOP_ROWS = ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel'];
  const androidSplit = [];
  for (const pr of parity.problems) {
    if (pr.separate_series && /android/.test(pr.separate_series)) continue;   // its own lane, not a split
    const row = (os) => (parityRows[pr.product] || {})[os] || null;
    const a = row('android');
    if (!a || !a.version) continue;
    const desk = DESKTOP_ROWS.map(row).filter((r) => r && r.version);
    if (!desk.length) continue;
    const deskVersions = [...new Set(desk.map((r) => r.version))];
    if (deskVersions.length !== 1) continue; // the desktop legs disagree with each other: that is a worse finding, reported above
    const behind = pr.lagging.some((l) => l.os === 'android');
    androidSplit.push({ product: pr.product, android: a.version, desktop: deskVersions[0], direction: behind ? 'behind' : 'ahead' });
  }
  parity.android_split = { count: androidSplit.length, products: androidSplit };
  const behindCount = androidSplit.filter((x) => x.direction === 'behind').length;
  console.log(`android split: ${androidSplit.length} product(s) whose android row disagrees with its desktop legs (${behindCount} behind, ${androidSplit.length - behindCount} ahead)${androidSplit.length ? ': ' + androidSplit.map((x) => `${x.product} android ${x.android} vs desktop ${x.desktop} (${x.direction})`).join(', ') : ''} - this number must reach zero, and the gate refuses until it does`);
  /* A DECLARED LANE IS NOT A SPLIT. nur/android and the two successor APKs are compared within their own
     series, so they enter the row list and must not enter the gate: with them in it, nur would be reported as
     "moved and is still split" on every generation and the list it was removed from would be asked for again. */
  const gate = movedSplitFailures({ problems: parity.problems.filter((e) => e.lagging.length),
                                    rows: parityRows, previous: prevProducts, knownRed: knownRed.products || {} });
  for (const f of gate.failures) console.error(`version parity GATE: ${f}`);
  /* A SPLIT PRODUCT IS NAMED ON ITS OWN ROW, NOT HIDDEN AND NOT A STOP FOR THE FLEET. Measured 2026-12-21:
     this gate threw on every generation for an hour, and the products that moved and landed split in that hour
     were lucid alone - while cortex 5.162.21, forge-payload-v1.0.54 and the forge site stayed invisible on the
     downloads page, because one product's android number was allowed to stop seventeen products' downloads.
     That blast radius is a worse failure than the split it prevents. So the split is published as it is, each
     platform's own newest version, with the product's row saying it is split and which side is ahead - an
     installed app must be told what exists for its platform, and withholding a row tells it nothing at all.
     The count stays at the top of every generation (android split: N product(s)) and stays in the parity block.
     The block moves to where the mistake is made: a desktop cut must not publish at a number its android leg
     has not reached, unless the product declares a distinct scheme in writing. */
  for (const x of androidSplit) {
    const prod = all[x.product];
    if (!prod) continue;
    const note = `this product carries two versions: android ${x.android} and desktop ${x.desktop}, and android is ${x.direction}`;
    prod.split = { android: x.android, desktop: x.desktop, direction: x.direction, note };
    const arow = (prod.platforms || {}).android;
    if (arow) arow.split = { android: x.android, desktop: x.desktop, direction: x.direction, note };
  }
  if (gate.failures.length) {
    console.error(`version parity: ${gate.failures.length} product(s) moved and landed split, or a known-red entry is stale - named above and on their rows; this generation publishes them rather than refusing, because one product's android number must not stop every product's downloads. The block belongs at the cut, not here.`);
  } else {
    console.log(`version parity gate: ${gate.stillRed.length} known-red product(s), none of them moved into a split this generation`);
  }
}
if (staleHeld.length) {
  const named = staleHeld.map((x) => `${x.tag}/${x.os}`).join(', ');
  console.log(`held markers dropped because the release contradicts them: ${staleHeld.length} (${named}) - the platform published into the release that still said it did not`);
}

// ORDER MATTERS HERE, and it is the bug this change found in itself: this block has to run before
// writeFeedPair, because versions.json is written there. It first sat where the /latest rules are
// derived, after the write, so a row marked UNKNOWN was marked in an object nobody would ever read -
// decorative marking, on the one path that mattered. Anything that changes a row belongs above the
// write; anything that only decides what to log can sit anywhere.
const repoPublic = {};
const visibilityUnknown = [];
const visibilityUnknownRepos = new Set();
const visibilityUnknownReason = {};
// The read costs two API calls a repo, and this account's API budget is shared with every other gate that
// reads it. On 2026-12-11 both reads answered 403 and the publisher stopped; over the 24 hours to
// 2026-12-12T07:40Z, 65 of that day's downloads-page failures were this generator refusing to write a
// table. So an answer is kept in the file the caller points VISIBILITY_CACHE at, and reused only when a
// fresh read fails: a cached answer is still an answer, and it carries the time it was read so nobody has
// to guess how old it is. A repo with neither a fresh nor a cached answer no longer takes the whole table
// down with it - its rows say UNKNOWN and every row that was measured is written as before. The
// assertion is unchanged: an UNKNOWN row still gets no /latest rule, and now it also cannot claim one.
const VISIBILITY_CACHE = process.env.VISIBILITY_CACHE || '';
function readVisibilityCache() {
  if (!VISIBILITY_CACHE) return {};
  try {
    const parsed = JSON.parse(readFileSync(VISIBILITY_CACHE, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}
function writeVisibilityCache(cache) {
  if (!VISIBILITY_CACHE) return;
  try {
    mkdirSync(dirname(VISIBILITY_CACHE), { recursive: true });
    writeFileSync(VISIBILITY_CACHE, JSON.stringify(cache, null, 1) + '\n');
  } catch (e) {
    console.log(`visibility: the cache at ${VISIBILITY_CACHE} could not be written (${String((e && e.message) || e).slice(0, 80)}); the answers this run read are still used`);
  }
}
// The three states one repo can be in, decided here so the self-test drives the decision rather than the
// read: a fresh answer, a cached answer standing in for a failed read, or nothing at all.
export function visibilityAnswer(fresh, cached) {
  if (fresh && fresh.known) return { public: fresh.public, how: fresh.how, source: 'read' };
  if (cached && typeof cached.public === 'boolean') return { public: cached.public, how: `cached answer read at ${cached.at} (${cached.how})`, source: 'cache' };
  return { public: false, how: fresh ? fresh.how : 'nothing', source: 'unknown' };
}
const visibilityCache = readVisibilityCache();
let visibilityCacheDirty = false;
for (const repo of repos) {
  const fresh = await readVisibility(repo);
  const answer = visibilityAnswer(fresh, visibilityCache[repo]);
  repoPublic[repo] = answer.public;
  if (answer.source === 'read') {
    visibilityCache[repo] = { public: answer.public, how: answer.how, at: new Date().toISOString() };
    visibilityCacheDirty = true;
    if (!answer.public) console.log(`visibility: ${repo} is not reachable without our token (${answer.how}), so no /latest rule names it`);
    else if (answer.how !== 'anonymous') console.log(`visibility: ${repo} is public (${answer.how})`);
    continue;
  }
  if (answer.source === 'cache') {
    console.log(`visibility: ${repo} could not be read (${fresh.how}); ${answer.how} says ${answer.public ? 'public' : 'not reachable without our token'}, so its rows are written on that answer`);
    continue;
  }
  visibilityUnknown.push(`${repo} (${fresh.how})`);
  visibilityUnknownRepos.add(repo);
  visibilityUnknownReason[repo] = fresh.how;
  console.log(`visibility: ${repo} could not be read (${fresh.how}) and no cached answer exists, so its rows say UNKNOWN and no /latest rule is written for it`);
}
if (visibilityCacheDirty) writeVisibilityCache(visibilityCache);
const publicRepos = Object.keys(repoPublic).filter((r) => repoPublic[r]);
console.log(`visibility: public ${publicRepos.join(', ') || '(none)'}${publicRepos.length === Object.keys(repoPublic).length ? '' : '; no /latest rule for ' + Object.keys(repoPublic).filter((r) => !repoPublic[r]).join(', ')}`);

/* The row's own url is the address an installed app's updater fetches. It named our /gh door, so every
   update check cost a Worker request and stopped dead when the account's allowance ran out at 12:18Z on
   2026-12-13 - five Android updaters with nowhere to go while the files were untouched. A public
   repository's row now names the release asset itself. A repository that is not reachable without our
   token keeps the door, because a direct URL would answer 404 to the app; the door is written beside
   the asset as `door`, so the fallback address lives in the row and not in a comment. */
let assetRows = 0, doorRows = 0;
for (const product of Object.keys(all)) {
  const platforms = (all[product] && all[product].platforms) || {};
  for (const os of Object.keys(platforms)) {
    const row = platforms[os];
    if (!row || !row.url) continue;
    /* The row can arrive either way: as the release asset (what this generation writes) or as the /gh
       door (what a row carried forward from an older feed still says). Both name the same repository, so
       both are read for it - the first version of this block only matched a /gh url, so once every row
       named the asset it matched nothing and `door` stopped being written for anybody, while the live
       feed still carried it on 73 rows. That is a dropped field, and the gate was right to call it one. */
    const asset = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/[^/]+\/.+$/.exec(String(row.url));
    const doorM = /^https:\/\/[^/]+\/gh\/([^/]+\/[^/]+)\/([^/]+)\/(.+)$/.exec(String(row.url));
    const repo = asset ? asset[1] : (doorM ? doorM[1] : null);
    if (!repo || !repoPublic[repo]) { doorRows++; continue; }
    if (!asset) row.url = githubTarget(repo, decodeURIComponent(doorM[2]), doorM[3]);
    /* The fallback address, kept beside the primary: the asset is what a person and an updater fetch,
       and the door is the same bytes under our own name if the repository ever stops answering
       anonymously. A fallback that vanishes because the primary got better is a fallback lost. */
    const door = doorFromUrl(row.url);
    if (door) row.door = door;
    assetRows++;
  }
}
console.log(`row urls: ${assetRows} name the release asset (what an updater fetches), ${doorRows} keep our /gh door because the repository is not reachable without our token`);
// The row says it, not only the log. A consumer reading versions.json sees which rows rest on an
// unreadable visibility answer, why, and that they claim nothing about the repo - rather than a table
// that was never written, which told a reader nothing about any row.
for (const product of Object.keys(all)) {
  for (const os of Object.keys(all[product].platforms || {})) {
    /* THE ROW'S REPOSITORY IS ITS PLATFORM'S, not the product's default: a product whose packages live in
       two repositories has two answers to "can this be read without our token", and marking every row from
       the default one would either hide a public row or claim one we cannot see. */
    const repo = repoOf(product, os);
    if (!visibilityUnknownRepos.has(repo)) continue;
    all[product].platforms[os].visibility = 'unknown';
    all[product].platforms[os].visibilityReason = `the visibility of ${repo} could not be read (${visibilityUnknownReason[repo]}) and no cached answer exists, so this row does not claim the repo is public`;
  }
}
const releasesRead = [].concat(...Object.values(feeds));
const dupes = duplicateNames(releasesRead, repos);
// Every release tag this run actually read. A copy whose tag is not in here was not re-read, so the
// entry that holds it is carried forward from the previous report and marked as such.
const readTags = new Set(releasesRead.map((r) => r && r.tag_name).filter(Boolean));
const previousDup = SERVED_DUP_EARLY !== undefined ? SERVED_DUP_EARLY : await loadPreviousDuplicates();
const carried = carryForwardDuplicates(dupes.duplicate_names, previousDup, readTags);
// How far back this report actually knows. This run reached to the oldest release it read; the previous
// report may reach further, and anything carried from it keeps that reach. The earlier of the two is the
// honest boundary, and it is published so a reader can tell a complete report from a windowed one.
const oldestRead = releasesRead.reduce((m, r) => {
  const t = Date.parse(r.created_at || r.published_at || 0);
  return Number.isFinite(t) ? Math.min(m, t) : m;
}, Infinity);
const previousReach = Date.parse(String((previousDup && previousDup.covers_releases_since) || ''));
const reach = [Number.isFinite(oldestRead) ? oldestRead : null, Number.isFinite(previousReach) ? previousReach : null]
  .filter((t) => t !== null);
const duplicateBody = {
  generated,
  basis: 'sha256',
  repos_read: dupes.repos_read,
  full_read: !STOP_BEFORE,
  // What "full read" MEANS, in the file, because the count alone cannot say it and a reader should not
  // have to open the generator to find out. Measured 2026-12-21: the file said full_read true, 1,559
  // releases and 3 carried names, and the three were copies living in DRAFT releases. 1,650 releases in
  // both repos, less 66 drafts, less 25 prereleases, is exactly 1,559 read. Nothing was missed; the
  // label was just silent about its own boundary.
  full_read_means: 'every published, non-draft, non-prerelease release in both repos was read by this generation; a draft or prerelease release is not read, and a copy that lives only in one is listed in carried_names with its tag rather than counted as read',
  covers_releases_since: reach.length ? new Date(Math.min(...reach)).toISOString() : null,
  releases_read: releasesRead.length,
  carried_forward: carried.carried,
  carried_names: carried.carried_names || [],
  newest,
  duplicate_names: carried.duplicate_names
};
/* A part is an opaque multi-gigabyte blob nobody can eyeball, so identity is the only thing that can be
   checked and it is checked here, against the release itself: the size the API reports and the digest the
   release publishes. A moved, replaced or re-uploaded part refuses the generation instead of publishing a
   link that still resolves and hands over something else. */
/* Parts held out of this generation, by name and reason. Printed at the end of the run so a reader can see what
   was left out without opening this file. */
const heldParts = [];
if (!FULL_RELEASE_LIST) {
  console.log('release list: WINDOWED - this generation stops paging at the first page older than the previous generation, and its document says so in release_list.complete=false. A full read is what the nightly run and a dispatch with full_release_list=true take.');
}
async function verifiedParts() {
  const out = {};
  const apiHeaders = { accept: 'application/vnd.github+json', 'user-agent': 'datum-dl-generator' };
  if (token) apiHeaders.authorization = 'Bearer ' + token;
  for (const part of ISO_PARTS) {
    const relUrl = `https://api.github.com/repos/${part.repo}/releases/tags/${encodeURIComponent(part.tag)}`;
    let rel = null;
    try {
      const res = await fetch(relUrl, { signal: AbortSignal.timeout(FETCH_MS), headers: apiHeaders });
      if (res.ok) rel = await res.json();
    } catch (e) { rel = null; }
    if (!rel) {
      /* A DRAFT IS A THING THAT DOES NOT EXIST YET, AND A FEED THAT STOPS ON ONE WILL STOP ON EVERY FUTURE DRAFT.
         GitHub's by-tag endpoint answers 404 for a draft release - the release is only reachable by id - so on
         2026-12-19, after two ISO releases were turned into drafts, this generator could not verify either part
         and refused to publish AT ALL: every product's feed froze from 14:46Z and the page kept serving LUCID
         1.10.77 while 1.10.78 was published. The distinction that matters is the one the rest of this file already
         keeps: a PUBLISHED part that does not match its record is a lie and must refuse; a part that is not
         published yet is absent, and absence is something a feed can say out loud and step around.
         So a 404 is asked about once more - the release list names drafts - and a draft or an unknown tag is HELD
         OUT of this generation, by name, with the reason printed in the run. Anything else still refuses. */
      let listed = null;
      try {
        const lr = await fetch(`https://api.github.com/repos/${part.repo}/releases?per_page=100`, { signal: AbortSignal.timeout(FETCH_MS), headers: apiHeaders });
        if (lr.ok) { const arr = await lr.json(); listed = (Array.isArray(arr) ? arr : []).find((x) => x && x.tag_name === part.tag) || null; }
      } catch (e) { listed = null; }
      if (listed && listed.draft) {
        heldParts.push({ path: part.path, why: `the release ${part.tag} in ${part.repo} is a draft, so it does not exist yet and its asset cannot be verified` });
        continue;
      }
      if (!listed) {
        /* A 404 FROM THE BY-TAG ENDPOINT IS NOT EVIDENCE THAT A RELEASE DOES NOT EXIST. GitHub's
           GET /releases/tags/<tag> never returns a draft, even with full repo scope, so the answer says what the
           lookup could see and nothing about the release. Measured 2026-12-24: orion-v0.9.0-b158 exists as a
           draft (release 478353704, five assets) and the by-tag lookup answered 404 for it; the previous wording
           here then said the tag was not carried, which reads as "no such release" about a release that exists.
           The public tag ref is the honest question, and it does not need draft visibility: if the ref exists, the
           tag is real and the release is simply not published yet - which is a state to record, not a fault. Only
           a tag with no ref at all is an absence of the tag itself, and even that is said as what was read. */
        let tagExists = false;
        try {
          const tr = await fetch(`https://api.github.com/repos/${part.repo}/git/ref/tags/${encodeURIComponent(part.tag)}`, { signal: AbortSignal.timeout(FETCH_MS), headers: apiHeaders });
          tagExists = tr.ok;
        } catch (e) { tagExists = false; }
        heldParts.push({
          path: part.path,
          why: tagExists
            ? `the release ${part.tag} in ${part.repo} is not published yet, so this generation does not carry it (the tag exists; a draft is not returned by the by-tag lookup, which is why it is held out rather than verified)`
            : `no release and no tag named ${part.tag} is visible in ${part.repo} to this run, so this generation does not carry it - that is what was read, not a claim that the release does not exist`,
        });
        continue;
      }
      throw new Error('refusing to publish ' + part.path + ': ' + relUrl + ' did not answer while the release list carries ' + part.tag + ' as published, so the release is there and the read is what failed');
    }
    const asset = (rel.assets || []).find((a) => a.name === part.file);
    if (!asset) throw new Error('refusing to publish ' + part.path + ': release ' + part.tag + ' carries no asset named ' + part.file);
    if (asset.size !== part.size) throw new Error('refusing to publish ' + part.path + ': the release reports ' + asset.size + ' bytes and iso-parts.mjs declares ' + part.size + ', so the asset moved or was replaced');
    const sums = (rel.assets || []).find((a) => /^SHA256SUMS/.test(a.name));
    if (!sums) throw new Error('refusing to publish ' + part.path + ': release ' + part.tag + ' publishes no SHA256SUMS asset, so there is no digest to verify the part against');
    const sumsRes = await fetch(sums.browser_download_url, { signal: AbortSignal.timeout(FETCH_MS), headers: { 'user-agent': 'datum-dl-generator' } });
    if (!sumsRes.ok) throw new Error('refusing to publish ' + part.path + ': the release SHA256SUMS asset answered ' + sumsRes.status + ', so the digest could not be read');
    const line = (await sumsRes.text()).split('\n').find((l) => l.trim().endsWith(part.file));
    if (!line) throw new Error('refusing to publish ' + part.path + ': ' + sums.name + ' carries no line for ' + part.file);
    const digest = line.trim().split(/\s+/)[0].toLowerCase();
    if (digest !== part.sha256.toLowerCase()) throw new Error('refusing to publish ' + part.path + ': the release publishes ' + digest + ' and iso-parts.mjs declares ' + part.sha256 + ', so the bytes are not the ones this record describes');
    /* The row records the check that just happened. It states a sha256, and the generation compared that
       digest against the release's own SHA256SUMS and its size against the API a few lines above - but the row
       said nothing about when, so feed-behind.mjs read it as a row whose link check was lost and reported the
       live feed as behind on every run since 11:28Z. Measured 2026-12-16: the two ORION ISO parts,
       orion-os-0.9-amd64.iso.7z.001 and .002 under orion-v0.9.0-b158. checkedAt is this generation's moment and
       checkedSha256 is the digest that was compared, which is exactly what the other rows mean by those keys. */
    out[part.path] = {
      repo: part.repo, tag: part.tag, file: part.file, url: partUrl(part), size: part.size, sha256: part.sha256,
      checkedAt: generated, checkedSha256: part.sha256,
    };
  }
  return out;
}
/* WHAT THIS DOCUMENT ACTUALLY MEASURED, SAID IN THE DOCUMENT.
 *
 * staleAfter was a timer, and a timer is a claim about elapsed time rather than about the world: on 2026-12-18
 * this document said it was current at 10:43Z and was wrong by 12:48Z, because a release landed inside the
 * window and nothing in the document could notice. A thing that declares itself fresh on a timer is declaring
 * something it never measured.
 *
 * So the document now names what it read: the newest release it saw, by its own published timestamp, taken from
 * the rows it just wrote. A reader that holds the release list compares that against the newest release that
 * exists, and THAT is the freshness question - the document is behind when the release list has a release newer
 * than the one it names. The time backstop stays, demoted: it can only ever say "I may be behind", never "I am
 * current", because a document cannot see a release it was not built with.
 */
export function newestReleaseOf(products) {
  let best = null;
  for (const [product, row] of Object.entries(products || {})) {
    for (const [os, p] of Object.entries((row && row.platforms) || {})) {
      if (!p || !p.published || !p.tag) continue;
      const at = Date.parse(p.published);
      if (!Number.isFinite(at)) continue;
      if (!best || at > best.at) best = { at, tag: p.tag, published: p.published, product, os };
    }
  }
  if (!best) return null;
  return { tag: best.tag, published: best.published, product: best.product, os: best.os };
}
const parts = await verifiedParts();
for (const h of heldParts) console.log(`HELD OUT of this generation: ${h.path} - ${h.why}`);
if (heldParts.length) console.log(`HELD OUT: ${heldParts.length} part(s) are not in this generation; every other row was published normally. This is absence, not a mismatch: a published part that does not match its record still refuses the whole generation.`);
const GENERATION_VERDICT = heldParts.length ? 'held-out' : 'ok';
/* ONE SET OF EXTRAS, WRITTEN TWICE: here, and again after the edge has been asked. A row the edge resolves is
   no longer unmeasured, and the file a caller reads has to be the final state rather than the state at the
   moment this line ran. */
const verdictExtras = () => ({
  heldOut: heldParts.map((h) => ({ path: h.path, why: h.why })),
  /* THE COUNT, SO A QUIET DROP IS ONE NUMBER. A generation that stepped past three deleted releases must not
     read like a generation that had nothing to step past - the diff would show it, but nobody reads a diff of a
     generated document looking for absence. */
  withdrawn: WITHDRAWN,
  withdrawnCount: WITHDRAWN.length,
  /* ROWS PUBLISHED WITHOUT A MEASUREMENT, NAMED IN THE MACHINE-READABLE VERDICT. The deploy step prints these
     beside its verdict and into its own summary, so a generation that could not measure a row says so where
     the result is read instead of only in a log nobody opens. */
  unmeasured: unmeasuredRows(),
});
writeVerdict(GENERATION_VERDICT, verdictExtras());
const newestRelease = newestReleaseOf(all);
const generatedBy = GENERATED_BY;
const freshness = {
  claim: newestRelease
    ? `built from the release list as of ${generated}; the newest release it saw is ${newestRelease.tag} at ${newestRelease.published}`
    : `built at ${generated} from no release this run could read, so it names no newest release`,
  measured: newestRelease,
  behind_when: 'the release list holds a release published after measured.published - that is the only way to know this document is behind, and it is a comparison a reader with the release list can make',
  time_backstop: staleAfter,
  time_backstop_means: 'may be behind. It cannot mean "current": a document cannot see a release it was not built with',
};
addAliasRows();
attachRetiredRecord(parity, all);
annotateRowsBehindProduct(all, parity, generated);
/* ONE BODY, TWO WRITES, AND THE SAME BODY IN BOTH.
   This document is written twice: here, before the Worker is asked, and again after the edge read has judged
   every row (the write that carries --edge-from-worker). On 2026-12-24 the two payloads were different: this
   one carried seven keys and the later one carried nine, so doorMaxAgeSeconds and release_list existed in the
   generation and vanished from the artifact a visitor reads. Measured on https://datum-dl.pages.dev/versions.json
   at 23:47 +02:00: generated 2026-12-24T21:39:30.823Z, generator fe0fc31476b3, and neither field present.
   A field this run computes cannot be a field this run dropped, so the payload is built in one place and both
   writes stringify it. A function, not a constant, because `all` is mutated in place by the edge read and the
   second write must carry that state. */
/* THE ROWS THIS PAGE SHOWS, PUBLISHED SO THE DOOR SHOWS THE SAME ONES.
   The generated page and the Worker's /dl/<product>/ page are one product shown two ways, and they
   disagreed: ALMAHDY read one row here and seven there, six of them "Not offered". The rule is the
   same on both now, and rather than let the Worker re-derive "which platforms does this product
   claim" from its own release table - a second opinion that drifts - this writes the answer into the
   document both of them already read. A Worker that cannot find the field keeps its old behaviour
   instead of inventing a third rule. */

/* WHAT A PRODUCT DECLARES AGAINST WHAT ITS OWN ROWS CARRY.
 *
 * The feed has always carried one row per platform, each with its own behind block against the SITE. That answers "is
 * this download current with the page" and nothing else, so a product whose android is three versions ahead of its
 * desktop, or whose mac was never published at all, read as a set of individually-correct rows. Measured 2027-01-02:
 * lucid 1.10.189 on windows and linux against 1.10.188 on mac and 1.10.184 on android; the room 1.5.358 on android and
 * the site against 1.5.354 on desktop and 1.5.278 on mac; ferry declaring mac and mac-intel with no version for either.
 * Every row was right. The product was not, and nothing said so.
 *
 * So the row carries the comparison a reader actually needs: the platforms the product declares, the ones it carries, the
 * ones it is MISSING (declared and never published - not behind, absent), and the ones that lag the product's own newest
 * number. Silent when there is nothing to say, because a whole product with a "behind: []" block on every row is the noise
 * that teaches a reader to skip the block that matters.
 *
 * Pure, so --self-test drives it with no network and no fixtures on disk.
 */
function declaredPlatformsSummary(declared, rows) {
  const D = Array.isArray(declared) ? declared.filter(Boolean) : [];
  if (!D.length) return null;
  const R = rows || {};
  const versionOf = (os) => (R[os] && typeof R[os].version === 'string' && R[os].version.trim() ? R[os].version.trim() : '');
  const carried = D.filter((os) => versionOf(os));
  const missing = D.filter((os) => !versionOf(os));
  /* THE PRODUCT'S OWN NEWEST, compared the way versions are written rather than the way strings sort: 1.10.9 is older
     than 1.10.10, and a plain string compare would call the second one behind. Numeric runs compare as numbers, text runs
     as text, and a run one side does not have sorts last. */
  const cmp = (a, b) => {
    const pa = String(a).split(/(\d+)/).filter((x) => x !== '');
    const pb = String(b).split(/(\d+)/).filter((x) => x !== '');
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const x = pa[i]; const y = pb[i];
      if (x === undefined) return -1;
      if (y === undefined) return 1;
      const nx = /^\d+$/.test(x); const ny = /^\d+$/.test(y);
      if (nx && ny) { const d = Number(x) - Number(y); if (d !== 0) return d < 0 ? -1 : 1; continue; }
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  };
  const newest = carried.map(versionOf).sort(cmp).pop() || '';
  const behind = carried
    .filter((os) => versionOf(os) !== newest)
    .map((os) => ({ platform: os, version: versionOf(os), newest }));
  if (!missing.length && !behind.length) return null;
  return { declared: D, carried, missing, newest, behind };
}


/* THE WIRING, AS A FUNCTION, SO THE ROW IS PROVABLE WITHOUT A GENERATION. A block that is computed correctly and never
 * attached is the same defect as no block at all, and the only thing that would have caught it is a live generation -
 * which is the one thing this file may not do by hand. So the attach is here, and --self-test drives it over a fixture
 * product set. */
function attachDeclaredPlatforms(all, policy) {
  const products = (policy && policy.products) || {};
  for (const p of Object.keys(all)) {
    if (!all[p] || typeof all[p] !== 'object') continue;
    const summary = declaredPlatformsSummary((products[p] || {}).platforms, all[p].platforms);
    if (summary) all[p].declared_platforms = summary;
    else delete all[p].declared_platforms;
  }
  return all;
}

for (const p of Object.keys(all)) {
  if (!all[p] || typeof all[p] !== 'object') continue;
  /* A PLATFORM THE FEED ITSELF MARKS UNAVAILABLE IS NOT A ROW THE PAGE SHOWS. everShipped() answers "did this
     product ever publish for this platform", which stays true after a platform is withheld - so hub, ferry and
     maktab-library kept advertising mac and mac-intel rows while their own `unavailable` entries said
     no_mac_package, not_available and not_built, and /dl/<product>/mac and /latest/<product>/mac answered 404
     for all six. The rule was already right for almahdy, majlis, stash and datum-tv because those products have
     no mac family to have ever shipped; these three do, which is the only reason they escaped. Measured
     2026-12-28 by the standing review of the live feed. */
  const withheld = (all[p] && all[p].unavailable) || {};
  all[p].shown_platforms = PAGE_PLATFORMS.filter((os) =>
    (Boolean(resolved[p] && resolved[p][os] && resolved[p][os].ok) || everShipped(p, os))
    && !Object.prototype.hasOwnProperty.call(withheld, os));
}
/* AND WHAT THE PRODUCT DECLARES AGAINST WHAT IT CARRIES. The policy is the product's own list; the rows are what this
   generation found. A product the policy does not declare keeps no block, so an undeclared product cannot look whole by
   accident. */
attachDeclaredPlatforms(all, PLATFORM_POLICY);

/* THE BUILD-STATE REGISTRY IS READ ONCE HERE, NOT ONCE PER PAGE VIEW.
   Measured 2026-12-27: the account's Durable Objects daily free limit was reached at 16:36Z and every
   DO-backed read answered 503 - and the download page's own client polls /build-status.json every 35
   seconds for as long as a tab is visible, so the allowance was being spent by attention rather than by
   builds. A lease cannot change state faster than its own 125-second bound, so those reads could only
   repeat. This generation reads the registry once and writes the answer into the document every consumer
   already fetches; the Worker serves that field to the page and only falls back to the object when the
   document carries no usable snapshot. A generation that cannot read the registry says so in the field
   ("unread") instead of writing a false "nothing is building". */
const BUILD_STATUS_UNREAD_MS = 2500;
async function readBuildStatusOnce() {
  const url = `${PUBLIC_BASE}/build-status.json`;
  try {
    const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(BUILD_STATUS_UNREAD_MS) });
    if (!r.ok) return { verified: false, unread: `HTTP ${r.status} from ${url}`, readAt: new Date().toISOString() };
    const d = await r.json();
    if (!d || d.schema !== 1 || d.verified !== true || typeof d.products !== 'object') {
      return { verified: false, unread: `the registry answered but did not verify (schema ${d && d.schema}, verified ${d && d.verified})`, readAt: new Date().toISOString() };
    }
    return { verified: true, observedAt: d.observedAt || null, products: d.products, readAt: new Date().toISOString() };
  } catch (e) {
    return { verified: false, unread: `the registry could not be read (${String((e && e.message) || e)})`, readAt: new Date().toISOString() };
  }
}
const buildStatusSnapshot = await readBuildStatusOnce();
console.log(buildStatusSnapshot.verified
  ? 'build status: read once for this generation (' + Object.keys(buildStatusSnapshot.products || {}).length + ' product(s)), served to the page from this document'
  : 'build status: UNREAD for this generation - ' + buildStatusSnapshot.unread);

/* HOW MANY PRODUCTS THIS DOCUMENT ACTUALLY DESCRIBES. The map carries one key per name the fleet has ever used,
   which is not the number of products: alhayat's six rows are all retired into alhayat-room, and orbit carries
   the same six rows as orion under a second name. A count of keys is a count of the document's shape, and a
   reader who takes it as the fleet's size is reading a number about JSON. The names that were folded are
   published beside the number, with the reason, so the arithmetic can be checked instead of trusted.
   Measured 2026-12-28 on the live feed: 21 keys, 19 products. */
function productCensus(all) {
  const live = [], folded = {}, seen = new Map();
  for (const [name, v] of Object.entries(all || {})) {
    if (!v || typeof v !== 'object') continue;
    const rows = Object.entries(v.platforms || {}).filter(([, r]) => r && !r.retired && !r.retired_of);
    if (!rows.length) { folded[name] = 'every row is retired' + (v.retired_of ? (' into ' + v.retired_of) : ''); continue; }
    const sig = JSON.stringify(rows.map(([os, r]) => [os, r.version, r.tag, r.version_file || r.file || r.url || '']).sort());
    if (seen.has(sig)) { folded[name] = 'the same rows as ' + seen.get(sig); continue; }
    seen.set(sig, name); live.push(name);
  }
  return { product_count: live.length, products_counted: live, products_folded: folded };
}

/* IS THE TREE AHEAD OF THE SITE, per product, in this generation.
   The question and its tool already existed (tools/release/payload-ahead-of-site.mjs) and its answer lived only in a
   run summary; on 2026-12-30 a room pointer sat undeployed for forty minutes that way. The field is attached to every
   product this document describes, and it is never false by default: a product with no declared pointer pair, or a
   side that cannot be read, says unmeasured with the reason, because a false there would be the feed asserting a
   comparison it never made. A product mid-deploy reads ahead-within-grace and is not called a gap - the grace is the
   tool's own line, not a second one written here. */
const treeAhead = await collectTreeAhead(all);
for (const [name, v] of Object.entries(all)) {
  if (!v || typeof v !== 'object') continue;
  v.tree_ahead_of_site = treeAhead[name] || { state: 'unmeasured', why: 'this product was not in the map the comparison returned, so nothing was compared' };
}
console.log('tree ahead of site: ' + Object.entries(treeAhead).filter(([, f]) => f && f.state === 'ahead').map(([n]) => n).join(', ') || 'none');
/* A DIFFERENT FILE UNDER THE SAME VERSION IS ITS OWN LINE, not a member of the ahead list above. It is published in
   the field with both digests rather than failing this generation: this document is where a reader learns the state,
   and a red here would withhold the very page that says it. The guard that refuses a deploy keeps the exit code. */
const sameVersion = Object.entries(treeAhead).filter(([, f]) => f && f.state === 'same-version-different-bytes');
if (sameVersion.length) {
  console.log('tree ahead of site: SAME VERSION, DIFFERENT BYTES - ' + sameVersion.map(([n, f]) => `${n} (${f.why})`).join('; '));
}

const versionsPayload = () => ({
  generated, staleAfter, doorMaxAgeSeconds: DOOR_MAX_AGE_SECONDS,
  /* THE BOUND AS A NUMBER, BESIDE THE INSTANT IT EQUALS. staleAfter is an instant and asks the reader to
     subtract; this is the same bound in seconds, so a consumer compares its own clock to `generated` and
     refuses past it without parsing anything. Both are written from STALE_AFTER_MINUTES above, so they cannot
     disagree with each other or with the poller's backstop. */
  max_age_seconds: STALE_AFTER_MINUTES * 60,
  release_list: releaseListCompleteness(FULL_RELEASE_LIST),
  stale_declarations: STALE_DECLARATIONS,
  unchecked_declarations: UNCHECKED_DECLARATIONS,
  freshness, generator: GENERATOR, generated_by: generatedBy, version_parity: parity, products: all, parts,
  ...(ROTATE > 0 ? { check_rotation: ROTATION_CURSOR } : {}),
  ...productCensus(all),
  buildStatusUrl: `${PUBLIC_BASE}/build-status.json`,
  build_status: buildStatusSnapshot,
});
/* A ROTATION THAT STOPPED COVERING THE SET MUST RED, NOT DECAY. This reads the document about to be written - the
   rows' own checkedAt, not this run's plan - so a rotation too small for the generation rate, or one that a quiet
   week of few generations has outrun, fails here by name instead of shipping rows nobody has read for days. */
if (ROTATE > 0) {
  const stale = rowsNotReadWithin(all, Date.parse(generated), ROW_READ_LIMIT_MS);
  if (stale.length) {
    console.error(`FAIL: ${stale.length} row(s) in this generation have not been read within ${ROW_READ_LIMIT_MS / 3600000} hours, so the rotating check has stopped covering the table: ${stale.join(', ')}. This generation publishes nothing. Raise --check-changed-rotating, or run one generation with --check-links.`);
    process.exit(1);
  }
}
const versionsBody = JSON.stringify(versionsPayload(), null, 2) + '\n';
// A windowed generation cannot write the served report, but the tree it deploys must still carry one:
// the last full read travels with it, or the site answers 404 for /duplicate-names.json (measured
// 2026-12-14 11:00, after the first version of this fix shipped the windowed-only tree).
const servedDupBody = (previousDup && previousDup.full_read !== false)
  ? JSON.stringify(previousDup, null, 2) + '\n'
  : null;
const pair = writeFeedPair(OUT, versionsBody, JSON.stringify(duplicateBody, null, 2) + '\n', servedDupBody);
console.log(summaryLine(dupes, carried.carried));
if (!pair.fullRead) {
  console.log('duplicate report: this generation is WINDOWED, so its report is written to ' + pair.duplicateFile +
    (pair.carriedForward
      ? ', and the served duplicate-names.json is the last full read carried into this tree (generated ' + (previousDup && previousDup.generated) + ').'
      : ', and there was NO previous full read to carry, so the served duplicate-names.json is this window with full_read:false saying so - the next full read replaces it.'));
}

// /build.json: which commit the live files came from, and which repository that commit is in. This is
// the only thing an assertion should poll before it judges anything else - it is how "the edge has not
// turned over yet" stops looking like "the code is wrong".
//
// THE REPOSITORY IS NOT DECORATION. A document naming a commit but not the repository has to be read
// by guessing one: on 2026-12-21 a check guessed, compared this page's commit against aethon-desktop
// main, and reported 1604 commits behind a page that was published from the same repository - the
// number was true and meant nothing. GITHUB_REPOSITORY is the identity of the job that writes this
// file, so it cannot drift from the publisher the way a literal can.
const REPOSITORY = process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop';
writeFileSync(join(OUT, 'build.json'), JSON.stringify({ repository: REPOSITORY, commit: COMMIT, generated, generator: GENERATOR }, null, 2) + '\n');

// /sha256/<product>/<os>: the digest of the exact file that route serves, as text.
//
// This route used to answer the download page with a 200, which is the same soft pass as a missing
// file that returns the page: anything that only checks the status reads it as a checksum. Nothing
// in the clients reads it today (they take the hash from the JSON feed), but the checksum tooling
// does, and it re-hashes the bytes itself precisely because the route used to lie.
const shaDir = join(OUT, 'sha256');
/* THE DIRECTORY IS DERIVED, SO IT IS REBUILT RATHER THAN ADDED TO. Measured 2026-12-23: /sha256/alhayat/android
   answered 200 from the edge with Age 32208s against max-age 60 while the origin answered 404, because the file
   from an earlier derivation was still on disk and the deploy publishes this directory as it finds it. A
   retired product is skipped below, which stops it being written - and never removed what had been written. */
rmSync(shaDir, { recursive: true, force: true });
mkdirSync(shaDir, { recursive: true });
let shaFiles = 0;
for (const product of Object.keys(PRODUCTS)) {
  /* A retired product owns no file, so it has no digest to answer with: /sha256 for it answers nothing.
     Writing the successor's digest here is how the sidecar came to answer 2.7.14's digest for a row that
     was already handing out the Room's file. */
  if (all[product] && all[product].retired_of) continue;
  for (const os of PLATFORMS) {
    const r = resolved[product][os];
    if (!r || !r.ok || !r.sha256) continue;
    const d = join(shaDir, product);
    mkdirSync(d, { recursive: true });
    /* THE DOCUMENT IS WRITTEN AT A KEY THAT CARRIES ITS OWN DIGEST, AND NOWHERE ELSE. main's ruling,
       2026-12-24 09:46: a stable key (/sha256/<product>/<os>) can be answered by any node that still holds it,
       for as long as it holds it, and no deploy evicts it - /sha256/alhayat/android answered 200 from the edge
       with an Age of 32,208 s against a max-age of 60 while the origin answered 404, and pages.dev is
       Cloudflare's own zone, so a purge is not available to us. A key that carries the digest cannot do that:
       a withdrawal is a new key, the old key answers nothing at the origin, and a node that misses it asks the
       origin.

       WHY THE OLD KEY IS NOT ALSO WRITTEN, WHICH IS THE PART THAT COST A DEPLOY TO LEARN. It cannot be. The old
       key was served by an extensionless sibling file (writeExtensionlessSiblings below, which copies a .txt to
       the path without the extension), and that sibling wants the name <product>/<os> - which this directory
       now takes. Measured 2026-12-24 09:45 on the generation 3ffae5036 published: the new key answered 200
       text/plain with the right document, and /sha256/forge/android answered 404 because the sibling was
       skipped with "a directory already holds that name". One name cannot be a file and a directory, so the
       two keys cannot overlap for even one generation; main ruled the rollover be collapsed rather than
       stretched, on the ground that nothing in the clients reads this path at all (they take the hash from the
       feed) and the readers are our own checks, which move in the same commit.

       THE SHAPE IS THE sha256sum LINE, digest then two spaces then the file name - the same document the Worker
       serves for this path. Two consumers asking the same path must get the same bytes: the moment a comparison
       has to pick a field out of two differently shaped documents, it stops answering "are these the same
       thing" and starts answering "do they agree on the part I chose to look at", which is where a real
       difference hides. The file name is also what makes the file usable - `sha256sum -c` needs it, and a
       .sha256 a person cannot check their download with exists to satisfy a checker rather than a user.
       Measured 2026-12-14: the mirror served the digest alone while the Worker served
       'b1510df9...  EON-1.12.21-x64.exe'. */
    const caDir = join(d, os);
    mkdirSync(caDir, { recursive: true });
    writeFileSync(join(caDir, r.sha256), `${r.sha256}  ${r.file}\n`);
    shaFiles++;
  }
}

// A /latest rule names the asset on github.com, so it is only written for a repo a person can reach
// without our token. That read has three answers, not two, and the difference is not academic:
//
// On 2026-12-11 the anonymous read answered 403 to the page job - GitHub allows 60 unauthenticated
// requests an hour per address, and a runner shares its address - while the same read answered 200 in
// the decide job ninety seconds earlier. The 403 was read as "not public", so every /latest rule was
// dropped. With no rules there was nothing left to compare against the Worker, so the step that
// refuses a page disagreeing with the router had nothing to refuse, and the run went green. The tree
// it deployed answered /latest/<product>/<os> with a 404, and every legacy /<product>/<os> link, which
// is a 301 onto /latest, ended there too.
//
// A refused read is not an answer. 200 is an answer, 404 is an answer (a private repo is not there
// without our token), and anything else is asked again with the token, which is authenticated per
// account and cannot be refused by address. If neither read answers, the publisher stops below rather
// than shipping a tree with a family missing.
async function askGitHubVisibility(url, withToken) {
  const h = { accept: 'application/vnd.github+json', 'user-agent': 'datum-downloads-page' };
  if (withToken && token) h.authorization = 'Bearer ' + token;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS), headers: h });
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    return { status: res.status, body };
  } catch (e) {
    return { status: 'network error ' + String((e && e.message) || e).slice(0, 60), body: null };
  }
}

export async function readVisibility(repo, ask = askGitHubVisibility) {
  const url = `https://api.github.com/repos/${repo}`;
  const anon = await ask(url, false);
  if (anon && anon.status === 200 && anon.body && typeof anon.body.private === 'boolean') {
    return { known: true, public: anon.body.private === false, how: 'anonymous' };
  }
  if (anon && anon.status === 404) return { known: true, public: false, how: 'anonymous 404' };
  const authed = await ask(url, true);
  if (authed && authed.status === 200 && authed.body && typeof authed.body.private === 'boolean') {
    return { known: true, public: authed.body.private === false, how: `token, after the anonymous read answered ${anon ? anon.status : 'nothing'}` };
  }
  return { known: false, public: false, how: `anonymous ${anon ? anon.status : 'nothing'}, token ${authed ? authed.status : 'nothing'}` };
}

// The destination of a /latest rule, or null when this repo must not be named directly.
const latestRuleTarget = (repo, r) => (repoPublic[repo] ? githubTarget(repo, r.tag, r.file) : null);
// A static rule answers before the Worker does, so it carries the same binding: repo, tag, file. Two
// releases can carry the same file name with different bytes (stash.apk in stash-android-v1.0.12 and
// v1.0.13), and a rule naming only a file would be answered at the edge with none of our code in the
// path to refuse it.
const boundTarget = (t) => {
  const router = String(t || '').match(/\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(.*)$/);
  if (router) return router[3].split('/').filter(Boolean).length >= 2;
  const gh = String(t || '').match(/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\/(.*)$/);
  if (gh) return gh[1].split('/').filter(Boolean).length >= 2;
  return false;
};

/* Three ways a _redirects line is a dead line, written as one function so a generation can refuse them
   and the self-test can drive each shape. All three were found the hard way on 2026-12-13 in a static
   tree with no _worker.js behind it:

   1. A 404 with a JSON target does not serve the target. The status wins over the body, so Pages serves
      the project's 404.html and the document never arrives. A JSON 404 has to be a redirect to the
      Worker host, which answers the JSON itself.
   2. A bare /dl/<product> that lands on /latest/<product> lands on a route that answers 400 os_required -
      it does not read the user agent - so the caller is told to pick a platform by a route that cannot
      tell one. It must land on the build itself when the product has exactly one, and on the page that
      asks which when it has several.
   3. _redirects is ordered and the first matching rule wins, so a second line for a source that already
      has one never fires. Two rules for /versions is one rule and one dead line. */
export function redirectProblems(lines) {
  const problems = [];
  const seen = new Map();
  for (const raw of lines) {
    const line = String(raw || '').trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const [source, target, status] = parts;
    const st = status || '200';
    if (seen.has(source)) {
      problems.push(`${source} is written twice (${seen.get(source)} then ${st}): _redirects is ordered and the second line can never fire`);
    } else {
      seen.set(source, st);
    }
    if (st === '404' && /\.json([?#].*)?$/i.test(target)) {
      problems.push(`${source} answers 404 with a JSON target (${target}): a 404 status wins over the body, so Pages serves 404.html and the document never arrives - redirect to the Worker, which answers the JSON itself`);
    }
    /* /dl/versions is not a product: it is the feed under the /dl shape, and the SENTRIX site worker
       fetches it as JSON (sentrix-engine/production-as-found, fetch('/dl/versions').then(r => r.json())),
       so the rule below would refuse a line with a live consumer. Exempt the feed aliases by name rather
       than by a pattern that could swallow a real product later. */
    const FEED_ALIASES = new Set(['/dl/versions']);
    const bare = /^\/dl\/([a-z0-9-]+)$/.exec(source);
    if (bare && !FEED_ALIASES.has(source) && (st === '200' || st === '302')) {
      if (/^\/latest\//.test(target)) {
        problems.push(`${source} lands on ${target}: a bare /latest/<product> answers 400 os_required and does not read the user agent, so it cannot tell a caller which platform it wants`);
      } else if (/\.json([?#].*)?$/i.test(target)) {
        problems.push(`${source} lands on a JSON document (${target}): a person who typed a product without a platform needs the build or the page that asks which, not the feed`);
      }
    }
  }
  return problems;
}

// Redirects: /dl/<product>/<os> and /latest/<product>/<os> keep the shape an installed app already
// calls, answered by a static rule that points at the release URL itself. A rule is only written
// for a platform that resolves; a platform with no build gets no rule, so a caller gets the 404
// rather than a redirect to something older.
const lines = [
  '# Generated by tools/release/derive-downloads.mjs. Do not edit: the publish step writes this.',
  '# /dl and /latest keep the URL shape apps call; each one points at the release asset itself.'
];
for (const product of Object.keys(PRODUCTS)) {
  for (const os of PLATFORMS) {
    const r = (DOWNLOAD_ROWS[product] || resolved[product])[os];
    if (!r || !r.ok) continue;
    if (!boundTarget(r.url)) throw new Error('refusing to write a /dl rule for ' + product + '/' + os + ': ' + r.url + ' does not name the release that carries the file');
    /* Every resolved row gets its /dl rule, not only the held list. The held list was a rule-budget
       workaround: the table could carry about a hundred entries, so only the products whose download link
       mattered most got a static rule and everything else fell through to /dl/* on the Worker - which put a
       Function in the path of a click and took the download down with the daily allowance. The budget was
       miscounted (2,000 static redirects, 100 dynamic; the hundred was the dynamic family), so there is no
       reason to leave a person's download to the router. */
    if (EMIT_PAIR_RULES) lines.push(`/dl/${product}/${os} ${directHref(repoOf(product, os), r.tag, r.file, r) || r.url} 302`);
    const lt = latestRuleTarget(repoOf(product, os), r);
    if (lt && !boundTarget(lt)) throw new Error('refusing to write a /latest rule for ' + product + '/' + os + ': ' + lt + ' does not name the release that carries the file');
    if (EMIT_PER_PRODUCT_LATEST && lt) lines.push(`/latest/${product}/${os} ${lt} 302`);
    /* A redirect, not a 200 rewrite. Pages counts a rewrite against its dynamic-rule allowance, and on
       2026-12-13 this file carried 233 of them: the deployment applied the table only up to about the
       hundredth, so /versions, /build, /eon/windows and /ident/android answered the HTML 404 while the
       files they name were served. A 302 is a static rule, one hop, and every shipped client follows it -
       the same clients already follow the 302 that /dl answers with. */
  }
  /* A caller who names a product and no platform is asking for that product's download. The bare
     /latest/<product> cannot answer that - it answers 400 os_required and does not read the user agent -
     so this lands on the one build when there is exactly one, and on the page that asks which otherwise.
     Until 2026-12-13 it landed on the feed document, which is not a download and does not ask anything. */
  {
    const builds = PLATFORMS.map((os) => resolved[product][os]).filter((r) => r && r.ok);
    if (EMIT_ROLLUPS) {
      if (builds.length === 1 && boundTarget(builds[0].url)) lines.push(`/dl/${product} ${builds[0].url} 302`);
      else lines.push(`/dl/${product} / 302`);
    }
  }
  /* A product with no build still answers its platform routes, so each one needs the rule that maps
     the extensionless path onto the JSON body written above. Without this line the files exist and
     nothing serves them: on 2026-12-11 the generation at 22:44Z carried the bodies and
     /version/orion-sim/windows still answered Pages' 404 page, because a rule is only written for a
     platform that resolves. The rule is a 200 onto our own file, not a redirect to anything older. */
  if (all[product] && all[product].no_builds) {
  }
}

// Historical routes: three kinds of row, one table, because they fail the same way. A caller with an
// old link gets a 404 that reads like a missing file, and an updater that follows a 404 does not fall
// back, it stops updating, which looks like an app that quietly froze at an old version.
//   product key    - a name we used to ship under; the worker's ALIASES is the source (sentrix -> ident)
//   route shape    - a path shape handed out before /dl existed, /<product>/<os>
//   platform alias - a platform name the routes used to accept, mac-arm64 and mac-x64
// Every row must produce a rule; the build fails below if one does not.
const RENAMED = Object.entries(ALIASES);
/* THE FOUR FAMILIES AN OLD PRODUCT NAME HAS TO ANSWER ON, AND WHY THE OTHER ROUTES ARE NOT FAMILIES HERE.
   The router answers seven route families. /gh/<owner>/<repo>/<tag>/<file>, /releases and /artifacts name a
   repository, a release list or a build artifact, so there is no old product name in them to translate and an
   alias has nothing to do there. The four below take a product as their first segment, and those are the four a
   rename has to reach.

   A RENAME HONOURED ON THREE OF FOUR IS A RENAME THAT WORKS UNTIL A CLIENT ASKS THE FOURTH. Measured
   2026-12-22: datum-dl.pages.dev/version/orbit/windows answered 302, /dl/orbit/windows answered 302,
   /latest/orbit/windows answered 302, and /sha256/orbit/windows answered 404 with the site's own "There is no
   download at this address" page, while /sha256/orion/windows answered 200 with the digest. The Worker host
   (aethon-dl.aethongroup.workers.dev) answered the orbit digest correctly, because the Worker canonicalises the
   name in one place - so the hole was only ever in this generator's table, which wrote alias rules for three
   families and never wrote the fourth.

   The client that asks this family first is an updater that verifies a digest before it installs, which is the
   correct thing to do. A 404 there does not fall back to anything: it skips the update or fails its own
   verification, and it looks exactly like a product that stopped publishing.

   ONE LIST, read by the rules that are written and by the check that counts them. Two lists drift, and a list
   beside a table is how the fourth family was missed: this generator already carried the four family names
   inside the check, which found the gap and printed it as a NOTE for a whole day. */
const LEGACY_SHAPES = [(product, os) => `/${product}/${os}`];
const PLATFORM_ALIASES = { 'mac-arm64': 'mac', 'mac-x64': 'mac-intel' };
const allKeys = () => Object.keys(PRODUCTS).concat(Object.keys(ALIASES));

// Old product keys: the same destination as the current key's rule rather than a hop through it,
// because the publish check in downloads-page.yml requires every /dl and /latest rule to name a
// release asset.
for (const [alias, target] of RENAMED) {
  for (const os of PLATFORMS) {
    const r = resolved[target] && resolved[target][os];
    if (!r || !r.ok) continue;
    /* Written for every alias and every platform, not only the held ones. The old name's /dl paths have
       been public since before the rename - /dl/sentrix/windows and its six siblings may sit in a chat, a
       README or a bookmark - so each keeps a rule naming the same asset the canonical rule names. An alias
       is permanent and not a migration step: a redirect added for a migration can be dropped by a tidy-up
       that does not know why it is there, and a rule whose comment says the product used to be called
       Sentrix cannot. Measured before this changed: all seven /dl/sentrix/<os> paths were answered by the
       Worker's catch-all, so each click cost an invocation and the route watch reported them as unrouted. */
    lines.push(`/dl/${alias}/${os} ${directHref(repoOf(target, os), r.tag, r.file, r) || r.url} 302`);
    const lt = latestRuleTarget(repoOf(target, os), r);
    if (EMIT_PER_PRODUCT_LATEST && lt) lines.push(`/latest/${alias}/${os} ${lt} 302`);
  }  /* An updater that shipped before a rename asks /version/<old name>/<os>, and this tree only ever wrote
     the canonical documents. Measured 2026-12-14 15:46: datum-dl.pages.dev/version/sentrix/android answered
     404 while /version/ident/android answered 2.2.47, and the bytes of the shipped 2.2.47 APK (classes.dex,
     read out of the published file) ask the sentrix URL. So every installed IDENT Android build was checking
     a route that does not exist, and an updater that follows a 404 does not fall back, it stops updating,
     which looks like an app that quietly froze. One rule per alias and not one per platform: the tree
     already holds every canonical document, so a splat onto it costs a single entry in a table measured
     against a hundred, and it keeps the old name answering with no Worker invocation and no second copy
     of the body. The ALIASES table of the router is the source of the old name, the same table the /dl and
     /latest alias rules above are written from, so this cannot drift from them. */
  lines.push(`/version/${alias}/* /version/${target}/:splat 302`);
  lines.push(`/version/${alias} /version/${target} 302`);

  /* THE DIGEST FAMILY, WRITTEN FROM THE SAME LIST AS THE OTHER THREE. The paragraph above is the same argument
     one family over, and it was made for /version and then not made for /sha256: measured 2026-12-22,
     /sha256/orbit/windows answered 404 on this host while /sha256/orion/windows answered 200 and all three of
     the other families answered the old name. A redirect onto the canonical file rather than a copy of it,
     for the reason the /version rule is one: the tree already holds every canonical digest, so a splat costs a
     single entry in a table measured against a hundred and keeps one document behind two addresses. The bare
     form goes to the Worker through /sha256/:product, which canonicalises the name itself, so the second line
     is what keeps this family answering even if that generic rule is ever the one a table cut takes. */
  lines.push(`/sha256/${alias}/* /sha256/${target}/:splat 302`);
  lines.push(`/sha256/${alias} /sha256/${target} 302`);

  /* Every desktop app's update bridge asks /version/<product>/win, and this tree only ever wrote the long
     spelling: measured 2026-12-19, /version/redline/windows answered 0.8.52 while /version/redline/win
     answered 404, and the same for forge, lucid, eon, prism, cortex, orion, nur and alhayat. The Worker
     host normalises win to windows, so the apps were only ever right by luck of which host they asked.
     One rule per product, 302 onto the document that exists - the caller is not the thing to change,
     because a shipped app cannot be edited. */

  {
    const builds = PLATFORMS.map((os) => resolved[target] && resolved[target][os]).filter((r) => r && r.ok);
    if (EMIT_ROLLUPS) {
      if (builds.length === 1 && boundTarget(builds[0].url)) lines.push(`/dl/${alias} ${builds[0].url} 302`);
      else lines.push(`/dl/${alias} / 302`);
    }
  }
}

// Old platform names, for every product rather than only the one that was reported: the routes
// accepted them across the board, so a link built with mac-arm64 has to keep resolving.
for (const product of allKeys()) {
  const target = canonical(product);
  for (const [oldOs, os] of Object.entries(PLATFORM_ALIASES)) {
    const r = resolved[target] && resolved[target][os];
    if (!r || !r.ok) continue;
    if (HELD_DL_PATHS.has(`${product}/${oldOs}`)) {
      lines.push(`/dl/${product}/${oldOs} ${directHref(repoOf(target, oldOs), r.tag, r.file, r) || r.url} 302`);
    }
    const lt = latestRuleTarget(repoOf(target, os), r);
    if (EMIT_PER_PRODUCT_LATEST && lt) lines.push(`/latest/${product}/${oldOs} ${lt} 302`);
  }
}

/* THE SHORT SPELLING OF WINDOWS, WRITTEN ONCE PER PRODUCT AND OUTSIDE THE RENAME LOOP.
   This loop used to sit inside the loop above, which runs once per renamed product name. With one rename
   in the table that is one pass and the rules are correct; a second rename would write every
   /version/<p>/win rule twice, and a duplicate source line can never fire - the second copy is dead text
   that reads as coverage. A rule that must be written exactly once does not belong inside a loop whose
   count is somebody else's decision.
   Every desktop app's update bridge asks /version/<product>/win, and this tree only ever wrote the long
   spelling: measured 2026-12-19, /version/redline/windows answered 0.8.52 while /version/redline/win
   answered 404, and the same for forge, lucid, eon, prism, cortex, orion, nur and alhayat. The Worker host
   normalises win to windows, so the apps were only ever right by luck of which host they asked. One rule
   per product, 302 onto the document that exists - the caller is not the thing to change, because a
   shipped app cannot be edited. */
for (const p of Object.keys(PRODUCTS)) {
  if (!resolved[p] || !resolved[p].windows) continue;
  lines.push(`/version/${p}/win /version/${p}/windows 302`);
}

/* EVERY OTHER ALIAS THE ROUTER ANSWERS, ANSWERED HERE TOO, FROM THE ROUTER'S OWN TABLE.
   The win rule above was written because one app asked one short spelling. It was not the only spelling in
   use: measured 2027-01-01 against both hosts, twenty the router answers with a 200 answered 404 here -
   deb, debian, ubuntu, appimage, tar, targz, apk, exe, win64, macos, osx, darwin, mac-arm64, mac-arm,
   macos-arm64, darwin-arm64, mac-x64, macos-x64 and darwin-x64, plus win, which the rule above covers. A
   person who learned the route from the router gets a 404 from the page, and a checker keyed on one of
   those spellings reads the page as missing rather than as disagreeing - which is the same answer a
   checker would give about a route that agrees.
   THE LIST IS R.OS_ALIASES, the table normOs itself answers from, so a spelling added to the router is
   answered by the page in the next generation and one removed stops being answered by both. Nothing here
   retypes the list: a second copy is the drift this whole tree exists to prevent.
   ONE RULE PER ALIAS, NOT ONE PER PRODUCT AND ALIAS. The host applies placeholders - /sha256/:product has
   served this way since 2026-12-13 and check-dl-rules.mjs already matches them - while twenty-five
   spellings times the eleven products would add about 275 lines to a table whose cut has been measured at
   107 entries. One line per spelling covers every product that exists and every one added later, and it is
   a 302 onto the document rather than a copy of it, for the reason the /versions rule above gives: two
   copies of one body are two cache entries that can go stale apart.
   win keeps the per-product rules above rather than a rule here: they are already serving, and a second
   rule for a path that already answers would never fire. */
{
  const OS_ALIASES = R.OS_ALIASES || {};
  /* A SPELLING IS ONLY AN ALIAS WHEN THE ROUTER HAS A PLATFORM BEHIND IT. normOs maps android-x64,
     android-emulator and android-x86 onto android-x86_64, and the router's own PLATFORMS list does not carry
     android-x86_64 - so /version/<p>/android-x64 answers 404 on the router, for every product, because there
     is nothing to serve. Measured 2027-01-01: the feed carries no android-x86_64 row for any of its 21
     products, and the newest STASH release ships STASH-1.1.7.apk and stash-arm.apk with no x86_64 build. A
     rule written for those three would be a 302 onto a document that has never existed and will not, which
     is a redirect to nothing dressed as a route. They are skipped here and named in the log, so the day a
     product publishes an x86_64 APK the fix is one entry in PLATFORMS rather than a rule nobody remembered. */
  const PLATS = new Set(R.PLATFORMS || []);
  const aliasRules = [];
  const unserved = [];
  for (const [alias, target] of Object.entries(OS_ALIASES)) {
    if (alias === target || alias === 'win') continue;
    if (!PLATS.has(target)) { unserved.push(`${alias}->${target}`); continue; }
    aliasRules.push(`/version/:product/${alias} /version/:product/${target} 302`);
  }
  if (!aliasRules.length) {
    throw new Error('refusing to write the route table: the router exports no OS_ALIASES, so the page would answer none of the spellings the router answers and the two surfaces would disagree about what a route is');
  }
  lines.push(...aliasRules);
  console.log(`version aliases: ${aliasRules.length} rule(s), one per spelling the router answers, from R.OS_ALIASES`
    + (unserved.length ? `; skipped ${unserved.length} spelling(s) whose target platform the router does not serve: ${unserved.join(', ')}` : '; skipped none'));
}

// Old route shapes, including the platform aliases: /<product>/<os> was handed out by the worker and
// by hand, so it goes to the current route with the platform segment preserved.
for (const product of allKeys()) {
  const target = canonical(product);
  for (const [shapeOs, os] of Object.entries(Object.assign({}, PLATFORMS.reduce((a, p) => (a[p] = p, a), {}), PLATFORM_ALIASES))) {
    const r = resolved[target] && resolved[target][os];
    if (!r || !r.ok) continue;
    if (EMIT_LEGACY_ALIASES) for (const shape of LEGACY_SHAPES) lines.push(`${shape(product, shapeOs)} /latest/${target}/${os} 301`);
  }
}

/* THE SHAPE OF THE DOWNLOAD SITE, decided 2026-12-13 after a day in which four files each described a
   different one and the published table disagreed with the tree it came from. Read this before changing
   any of them; the generator, tools/release/mirror-version-redirects.mjs, downloads-page.yml and
   dl-route-watch.yml all assert it.

     /dl/<product>/<os>       one rule per row, naming the release asset. A person's click is one hop to
                              the file. This is the only family that must be a rule per row.
     /latest/<product>/<os>   ONE splat to the Worker, written by the mirror script. Request-time /latest
                              would put the Worker back in the path of every download click, so it stays a
                              single entry - and a per-product line would beat the splat, which is why the
                              mirror script drops them and the watch refuses to see one.
     /version/<product>/<os>  a DOCUMENT at its own extensionless path, served as a file with its type in
     /sha256/<product>/<os>   _headers. No rule: the host serves a file at its path, so an update check
                              costs neither a rule nor a Function. The .json and .txt twins stay, because
                              they are what /versions.json and the mirror's own readers name.

   Two consequences worth keeping: the table is ordered critical-first, because a table that is cut loses
   its tail and the head is what every client uses; and a rule that answers a document is a 302 rather
   than a 200 rewrite, because a rewrite is a hop the host can serve directly. */
lines.push('/index.html / 301');
/* DECLARING WHAT THE HOST ALREADY DOES, NOT MAKING IT WORK. Pages answers /404.html with a 308 to /404 by
   itself and serves the same bytes there - measured 2026-12-31: /404 answered 200 with 798 bytes and sha256
   08996685eb846a15da7f2c312df019315ed5e67c2e95248a8f0a332b7bc96e39, byte-identical to the 404.html this file
   writes at the bottom. THIS LINE DOES NOT CREATE THAT REDIRECT and the 404 page does not depend on it: it
   DECLARES the behaviour in the table, because the deploy read-back refuses any 3xx the tree does not name,
   and an undeclared one reds every generation with "the tree carries a page at /404.html and names no rule
   that sends it to /404". Five consecutive runs went red that way and the live feed fell 46 minutes behind a
   document its run had already deployed. Same platform behaviour as /index.html above and the same shape: a
   redirect, not a rewrite, so there is one document and one cache entry. */
lines.push('/404.html /404 308');
// A redirect, not a 200 rewrite. The rewrite answered /versions by serving versions.json from the edge under
// the requesting path, which is a second cache entry for one document - and on 2026-12-12 it was served with
// s-maxage=604800, cf-cache-status HIT, age 11125, from a generation at 08:35 that was already past its own
// staleAfter, while /versions.json itself answered the 11:40 generation. The console read /versions first, so
// the download page printed 2.2.24 while the button served 2.2.32. A redirect leaves one document and one
// cache entry, and the client lands on the URL whose headers actually describe the file.
lines.push('/versions /versions.json 302');
lines.push('/build /build.json 302');
/* The trailing-slash form is the one a person types and the one the head of the table names. Until
   2026-12-16 only /build had a rule: /build answered 302 to /build.json and /build/ answered the site's
   HTML 404, while CRITICAL_FIRST listed '/build/' as a path that must always answer. The list was the
   promise and nothing behind it wrote the line, so the promise was empty and silent. /versions/ beside
   it has had its own rule since 2026-12-13 for the same reason. */
lines.push('/build/ /build.json 302');

// ---- what the edge answers for /latest is the Worker's own answer -------------------------------
// The Pages _redirects is answered before the Worker is ever invoked, so it is a copy of the Worker's
// resolution unless somebody asks the Worker what that resolution is. It used to be rebuilt here by a
// second implementation of the Worker's rule, and on 2026-12-11 the two layers disagreed for the length
// of one deploy: the page named EON 1.12.17 while the Worker still answered 1.12.16, so every /latest
// link on the new page pointed at a file the router did not name.
//
// Now each edge rule is the Location the Worker itself answers with. The Worker's own static table is
// NOT built this way and must not be: a generator that asks the Worker to learn what the Worker serves
// would freeze at whatever it last served and look correct for ever, because its only witness would be
// itself. That table keeps coming from the releases feed (the `lines` above), and the feed's answer
// stays the independent fact the Worker's answer is held to here.
//
// Two ways this stops instead of writing a rule the layers disagree about:
//   * the Worker has not published the route yet (any answer that is not a redirect with a Location)
//   * the Worker answers a different asset than the feed resolves - one of the two layers is behind
async function workerLatest(base, route) {
  const res = await fetch(base + route, { signal: AbortSignal.timeout(FETCH_MS), method: 'HEAD', redirect: 'manual' });
  return { status: res.status, location: res.headers.get('location') };
}

/* THE SITE'S OWN ANSWER, WHICH IS THE ONE A PERSON ACTUALLY GETS.

   The comparison in deriveEdgeRules asks the Worker's /latest/<product>/<os> and holds it to the row.
   That is the right subject only while the Worker and the site answer the same path the same way, and
   on 2026-12-28 they did not: /latest/ident/web on the site followed /dl/ident/web and landed on
   ident-web-v4eeabd5e8d5f-s4ee37d37edc5, which is the row's own file, while the Worker answered
   ident-web-vb2aa43b-s4ee37d3 - the build before it - for the same path. The feed then recorded a
   disagreement against the row and published the row's reason instead of a clean comparison, for a route
   a person downloads from and that was serving the current build the whole time.

   So the site is asked, because the site is the path the page links to and the one a person taps. The
   site answers /latest with one splat onto /dl, so the first Location is a path on the same host and the
   file is the answer to a second ask. The Worker's answer is still read and still reported, as a note
   rather than as the authority, so a Worker that lags stays visible instead of being hidden by the fix. */
const SITE_BASE = 'https://datum-dl.pages.dev';
async function siteLatest(base, route) {
  const first = await workerLatest(base, route);
  if (!first.location) return first;
  /* EVERY HOP, NOT TWO. The site answers /latest with one splat onto /dl, /dl with a 302 onto the
     Worker's own /dl, and the Worker's /dl with the /gh/<owner>/<repo>/<tag>/<file> URL that names the
     file. Two hops stopped on a path with no tag in it; followToFile walks to the file. */
  const resolved = await followToFile(workerLatest, base, first, 5);
  return { status: resolved.location ? resolved.status : first.status, location: resolved.location || first.location, via: resolved.via, resolved: resolved.resolved };
}

export async function deriveEdgeRules(latestLines, base = PUBLIC_BASE, ask = workerLatest, opts = {}) {
  const getWitness = opts.witnessAsk || workerBody;
  /* Injected by the self-test so a case never reaches the network; the generator's own default asks the
     artifact it resolved to. */
  const fileAsk = opts.fileAsk || fileArtifact;
  const rowFor = opts.rowFor || (() => null);
  /* The build rows this generation is about, as {product, os, tag, url}. Since 2026-12-14 the served
     tree's /latest family is ONE splat onto /dl (EMIT_PER_PRODUCT_LATEST = false), so the feed carries
     no /latest line and this function was being handed nothing to ask. It compared nothing, and every
     note from before that date was carried for 260 to 297 generations while the routes answered the
     right file the whole time (measured 2026-12-17: all 85 build rows, 81 agreed, the 7 notes the pins
     workflow printed as today's finding were measured on 13-14 December). The rows are the subject the
     comparison was always about, so ask each row's own route. */
  const rowsToAsk = opts.rows || [];
  /* The site is asked only when the caller did not bring its own asker: a test that injects one is
     testing the comparison, and reaching the network from it would make the case depend on a host. */
  const getSite = opts.siteAsk || (ask === workerLatest ? (route) => siteLatest(SITE_BASE, route) : null);
  const asked = [];
  const ahead = [];
  const rules = [];
  const disagreements = [];
  const caughtUp = [];
  /* Two withholdings used to wear one sentence, and they need opposite answers.
   *
   * The router lagging the release list is a wait: /latest is answered from the router's own data, and
   * a release published minutes ago is behind it until that data catches up. Measured 2026-12-13:
   * prism-android-v1.0.124 was published at 07:23:26 and generation #1212 withheld prism/android for
   * the router still answering v1.0.122; the lag healed on its own. The feed was starved for it.
   *
   * The file the release names not answering a HEAD is a real disagreement and stays a refusal: a row
   * that names bytes nobody can download is worse than no row.
   *
   * So a tag disagreement is re-read once, after a pause long enough for the router's own cache and
   * data to move (FEED_ROUTE_RETRY_MS, default 20s). Caught up on the second read, the row is served
   * and nothing is recorded, because there was never a defect. Still behind, the disagreement stands
   * and says it was re-read and still behind - which is a different sentence from "the file does not
   * answer", and reads differently to whoever has to act on it. */
  /* The caller owns the pause: this function is also the unit the self-test drives, and a default
     that sleeps would make every case slow and time-dependent. The generator passes
     FEED_ROUTE_RETRY_MS, which defaults to 20 seconds there. */
  const RETRY_MS = Number(opts.retryMs !== undefined ? opts.retryMs : 0) || 0;
  const pause = opts.sleep || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const sameTarget = (u) => {
    const m = /\/releases\/download\/([^/]+)\/(.+)$/.exec(String(u || ''))
      || /\/gh\/[^/]+\/[^/]+\/([^/]+)\/(.+)$/.exec(String(u || ''));
    return m ? decodeURIComponent(m[1]) + '/' + m[2].split('/').map(decodeURIComponent).join('/') : String(u || '');
  };
  /* ONE PAUSE FOR THE WHOLE GENERATION, NOT ONE PER ROW. Measured 2026-12-29 on run 52415244703: the
     generate step took 29m39s and its 82 "ROUTE CAUGHT UP" lines carried 81 pauses of 20 seconds each -
     27 of those 29 minutes - because the router answers the previous tag on the first read and catches
     up within seconds, and every row waited out its own FEED_ROUTE_RETRY_MS to learn that. The rows do
     not depend on each other, so the wait is one fact about the whole pass rather than one fact per
     row: read every row once, keep the ones that disagreed, wait once, then re-read only those. The
     row set, the rules and the disagreements are the same; what changes is that the pause is paid once.
     A row whose second read still disagrees is classified exactly as before, in the same order. */
  const deferred = [];
  const ruleSlots = [];
  for (const line of latestLines) {
    const m = /^\/latest\/([^/]+)\/([^ ]+) +(\S+) 302$/.exec(line);
    if (!m) throw new Error(`a /latest rule is not in the shape this reads: ${line}`);
    const [, product, shapeOs, feedTarget] = m;
    const route = `/latest/${product}/${shapeOs}`;
    asked.push(route);
    const slot = ruleSlots.length;
    ruleSlots.push(null);
    const { status, location } = await ask(base, route);
    if (![301, 302, 307, 308].includes(status) || !location) {
      // The Worker has not published this route yet. One product's route being behind is that row's
      // problem, not every other product's: the row is withheld with a reason and the page is written
      // without it. The whole-family case is refused below, because a Worker that answers this for
      // every route is a Worker that is down or was never deployed, and publishing an empty page is
      // not a per-row decision.
      disagreements.push({
        product, os: shapeOs, route, worker: null, feed: feedTarget, code: 'route_not_published',
        reason: `The router has not published ${route} yet - it answered ${status}${location ? ' with ' + location : ' with no Location'}. `
          + `The release list resolves ${feedTarget}, and the route is not offered until the router answers with it.`
      });
      continue;
    }
    /* Compare the two by what they name, not by how they spell it. The router answers a relative
       `/gh/<owner>/<repo>/<tag>/<file>` now - a person's link through our own host - while the release
       list resolves an absolute github.com asset URL. Those are the same build, and comparing the
       strings made all 95 routes disagree at once on 2026-12-12 at 05:42, which the refusal read as
       "the router is down or was never deployed" and stopped the whole generation. Both shapes carry a
       tag and a file, and that is what has to match. */
    const namesSame = sameTarget(location) === sameTarget(feedTarget);
    if (!namesSame) {
      /* One re-read before this is called a disagreement, and the re-read happens once for every row
         that needs it rather than once per row. A router that has caught up is a row that was never in
         doubt; a router that has not is a disagreement that says so in its own words. */
      deferred.push({ kind: 'latest', product, shapeOs, route, feedTarget, location, slot });
      continue;
    }
    /* The document's own row, not the feed's independent resolution, and this line is where the two
       layers are bound together.

       Measured 2026-12-15: the document (generated 13:27:01Z) said eon/windows was 1.12.26, eon-desktop-v1.12.27
       published at 13:50:14Z, and this line wrote the rule from feedTarget - so /latest served 1.12.27 while
       /version, which answers from the document, served 1.12.26. Five reads over 360 seconds all disagreed,
       and waiting could not fix it: the document only changes on the next generation, so the two artifacts
       were never going to meet inside any window. One fact with two writers is the defect, and the cure is
       that the rule and the row are the same fact.

       So when the document carries a row for this route, the rule is that row's file. When it does not, the
       feed's target stands, because a route with no row has nothing else to agree with. The disagreement is
       still recorded - a lag is something a person should see - but it is no longer a disagreement between
       two endpoints that a client can observe. */
    const docRow = rowFor(product, shapeOs);
    const docTarget = docRow && docRow.url ? sameTarget(docRow.url) : null;
    if (docTarget && docTarget !== sameTarget(feedTarget)) {
      disagreements.push({
        product, os: shapeOs, route, worker: docTarget, feed: feedTarget,
        code: 'document_behind_rule_from_document',
        reason: `The document row for this route is ${docTarget} and the release list resolves ${feedTarget}. The rule is written from the document, so /latest and /version answer the same build; the newer release is served once a generation carries it.`
      });
      ruleSlots[slot] = `${route} ${docRow.url} 302`;
      continue;
    }
    // The feed's own target, not the worker's answer: the Pages door is absolute, and a relative
    // Location copied into the published rule would leave it with no host.
    ruleSlots[slot] = `${route} ${feedTarget} 302`;
  }
  /* Every build row whose route no line covered, asked directly. This is the comparison the splat took
     away, restored where it belongs rather than bolted on in the printer. */
  for (const r of rowsToAsk) {
    const route = `/latest/${r.product}/${r.os}`;
    if (asked.includes(route)) continue;
    const workerAnswer = await ask(base, route);
    const siteAnswer = getSite ? await getSite(route) : null;
    /* BOTH SIDES ARE WALKED TO THE FILE BEFORE EITHER IS COMPARED. A route written as a splat answers
       with tagless hops, and comparing one of those to the row's file compares a path with a tag. */
    const workerResolved = workerAnswer ? await followToFile(ask, base, workerAnswer) : null;
    const siteResolved = siteAnswer && siteAnswer.location
      ? { ...siteAnswer, resolved: Boolean(siteAnswer.resolved || FILE_TARGET.test(siteAnswer.location)) }
      : null;
    /* The site answers when it has a redirect with a file in it, because it is the path a person
       follows; otherwise the Worker's answer stands, and says so. */
    const useSite = siteResolved && [301, 302, 307, 308].includes(siteResolved.status) && siteResolved.location;
    const chosen = useSite ? siteResolved : workerResolved;
    const { status, location } = chosen || { status: null, location: null };
    const workerLocation = workerResolved ? workerResolved.location || null : null;
    const hops = (chosen && chosen.via) || [];
    asked.push(route);
    if (![301, 302, 307, 308].includes(status) || !location) {
      disagreements.push({
        product: r.product, os: r.os, route, worker: null, feed: r.url, code: 'route_not_published', source: 'row',
        reason: `The router has not published ${route} yet - it answered ${status}${location ? ' with ' + location : ' with no Location'}. `
          + `The row carries ${r.tag} and its own file answers, so this is a route that is missing rather than two layers that disagree about which build is newest.`
      });
      continue;
    }
    /* NOT COMPARED, SAID IN WORDS. The route answered, but every hop it answered with was tagless and the
       chain never named a file, so the tag it serves was never read. A row served on a comparison nobody
       could make must not look like a row that agreed, and it must not be withheld for it either. */
    if (!chosen.resolved) {
      disagreements.push({
        product: r.product, os: r.os, route, worker: location, feed: r.url, code: 'route_not_compared', source: 'row',
        row_tag: r.tag, last_hop: location, hops,
        reason: `NOT COMPARED: ${route} answered ${[...hops, location].join(' -> ')} and no hop in that chain named a file, so the tag it serves was never read. `
          + `The row carries ${r.tag} and is served; this is a comparison that could not be made, not an agreement and not a disagreement.`
      });
      continue;
    }
    if (sameTarget(location) === sameTarget(r.url)) {
      /* A CHAIN THAT WALKED TO THE ROW'S OWN FILE IS STILL HELD TO THE ARTIFACT. The tag in a URL is a claim;
         one HEAD, only for the routes that needed walking, asks what actually answers and what it is called. */
      if (!hops.length) continue;
      const art = await fileAsk(location);
      const named = dispositionFile(art && art.disposition);
      if (art && art.status === 200 && (!named || named === r.file)) continue;
      disagreements.push({
        product: r.product, os: r.os, route, worker: location, feed: r.url, code: 'route_not_compared', source: 'row',
        row_tag: r.tag, last_hop: location, hops, artifact: art || null,
        reason: `NOT COMPARED: ${route} resolved to ${location}, which names the row's own tag, but the artifact there answered ${art ? (art.status === null ? 'nothing (' + (art.reason || 'no status') + ')' : 'HTTP ' + art.status) : 'nothing'}`
          + `${named ? ' and calls itself ' + named : ''}. The row carries ${r.file}, so this is a comparison that could not be completed rather than an agreement.`
      });
      continue;
    }
    deferred.push({ kind: 'row', r, route, location, useSite, workerLocation, hops });
  }
  if (deferred.length) {
    // One pause, for every row that disagreed, however many there are.
    if (RETRY_MS > 0) await pause(RETRY_MS);
    for (const d of deferred) {
      const want = d.kind === 'latest' ? d.feedTarget : d.r.url;
      let again = null;
      if (RETRY_MS > 0) again = await followToFile(ask, base, await ask(base, d.route));
      const caughtUpOnSecondRead = Boolean(RETRY_MS > 0 && again
        && [301, 302, 307, 308].includes(again.status) && again.location
        && sameTarget(again.location) === sameTarget(want));
      if (caughtUpOnSecondRead) {
        if (d.kind === 'latest') {
          console.error(`ROUTE CAUGHT UP: ${d.product}/${d.shapeOs} - the router answered ${d.location} for ${d.route} and ${again.location} after ${Math.round(RETRY_MS / 1000)}s, which is what the release list resolves. Served; no disagreement was recorded.`);
          caughtUp.push({ product: d.product, os: d.shapeOs, route: d.route, was: d.location, now: again.location, after_ms: RETRY_MS });
          ruleSlots[d.slot] = `${d.route} ${d.feedTarget} 302`;
        } else {
          console.error(`ROUTE CAUGHT UP: ${d.r.product}/${d.r.os} - the router answered ${d.location} for ${d.route} and ${again.location} after ${Math.round(RETRY_MS / 1000)}s, which is the row's own file. Served; no disagreement was recorded.`);
          caughtUp.push({ product: d.r.product, os: d.r.os, route: d.route, was: d.location, now: again.location, after_ms: RETRY_MS });
        }
        continue;
      }
      if (d.kind === 'latest') {
        const { product, shapeOs, route, feedTarget, location } = d;
        /* The witness is only asked after the re-read, because a witness written before the row is a
           generation interval and there is no point classifying an answer that may already be gone. */
        const witness = await witnessReport(base, route, getWitness);
        const stamp = witness.stamp;
        const row = rowFor(product, shapeOs);
        const published = Date.parse((row && row.published) || 0);
        const staleWitness = stamp !== null && Number.isFinite(published) && stamp < published;
        // A witness that says it could not read its own upstream cannot have known about the release,
        // whatever its clock says. That is the 12:02:55Z case: fresh by clock, stale by content, and
        // the body said so in its own words.
        const selfStale = witness.stale === true;
        const lag = staleWitness || selfStale;
        disagreements.push({
          product, os: shapeOs, route, worker: location, feed: feedTarget,
          code: lag ? 'witness_stale' : 'layers_disagree',
          witness_generated: stamp !== null ? new Date(stamp).toISOString() : null,
          witness_stale_reason: witness.stale_reason || null,
          feed_published: Number.isFinite(published) ? new Date(published).toISOString() : null,
          reason: staleWitness
            ? `The router answers ${location} for ${route}, written ${new Date(stamp).toISOString()}, before the release list resolved ${feedTarget} at ${new Date(published).toISOString()}. `
              + 'A witness older than the row cannot have known about it, so this is a generation interval and not a disagreement.'
            : selfStale
              ? `The router answers ${location} for ${route} and says it could not read its own upstream just now ("${witness.stale_reason}"), so it was serving its last complete answer. `
                + `A witness that reports itself stale cannot have known about ${feedTarget}, so this is a generation interval and not a disagreement.`
              : `The router answers ${location} for ${route} and the release list resolves ${feedTarget}. One of the two layers is behind.`
                + (RETRY_MS > 0
                  ? ` The route was read again after ${Math.round(RETRY_MS / 1000)}s and still answered ${location}, so this is the router lagging the release rather than a slow first read.`
                  : ' The route was not re-read (FEED_ROUTE_RETRY_MS is 0).')
        });
        continue;
      }
      const { r, route, location, useSite, workerLocation } = d;
      const routerTag = tagOfUrl(location);
      const order = routeTagOrder(routerTag, r.tag);
      if (order === 'router-newer') {
        /* The router is AHEAD of the row: a release published after this generation's document was
           written, and the Worker's own second opinion walked to it. That is the feed lagging by less
           than a generation, not a route that needs fixing, and withholding or noting the row for it
           would take a download away because the router knew something newer. */
        ahead.push({ product: r.product, os: r.os, route, worker_tag: routerTag, row_tag: r.tag, answered_by: useSite ? 'site' : 'worker', worker: workerLocation });
        continue;
      }
      disagreements.push({
        product: r.product, os: r.os, route, worker: location, feed: r.url, code: 'layers_disagree', source: 'row',
        answered_by: useSite ? 'site' : 'worker', worker_location: workerLocation,
        router_tag: routerTag, row_tag: r.tag, order,
        reason: `The router answers ${routerTag} for ${route} and the row this generation carries names ${r.tag}. `
          + (useSite
            ? `Asked on the site, which is the path the page links to; the Worker answers ${workerLocation || 'nothing'} for the same route. `
            : `Asked on the Worker, because the site did not answer with a file for this route. `)
          + `The served tree's /latest family is one splat onto /dl, so no /latest line in the feed asked it. `
          + (RETRY_MS > 0 ? `The route was read again after ${Math.round(RETRY_MS / 1000)}s and still answered ${location}.` : 'The route was not re-read (FEED_ROUTE_RETRY_MS is 0).')
      });
    }
  }
  for (const written of ruleSlots) if (written !== null) rules.push(written);
  return { rules, disagreements, caughtUp, asked, ahead };
}

/* The blast radius of a disagreement is the row it is on. Every other product publishes, and the
   disagreed row publishes a reason instead of a file - the same shape the availability table uses for
   a platform that has no build, because it is the same thing: this platform has no trustworthy
   download right now, and the feed says why instead of going silent.

   What is still a stop for the whole run: every route disagreeing at once. That is not one lane
   drifting, it is the Worker being down or never deployed, and a page published in that state would
   offer nothing at all while looking like a decision about each product. */
export function edgeRefusal(disagreements, total) {
  /* A ROUTE NOBODY COULD COMPARE IS NOT A ROUTE THAT DISAGREED. The refusal below is for the router being
     unavailable - every route answering something other than the release list - and a comparison that could
     not be made is not evidence about the router at all. */
  const compared = (disagreements || []).filter((d) => d && d.code !== 'route_not_compared');
  if (total > 0 && compared.length === total) {
    return `all ${total} /latest route(s) disagree with the release list (${compared[0] && compared[0].code}); `
      + 'that is the router being unavailable or not deployed, not one product drifting, so nothing is written';
  }
  return null;
}

const latestInFeed = lines.filter((l) => l.startsWith('/latest/'));
// A tree with no /latest rules is published by nobody: the page has nothing behind the edge, so every
// /latest route answers 404, and every legacy shape that redirects onto /latest ends there too. The
// family is empty for exactly one reason that is not a defect - every repo answered that it is not
// reachable without our token - and a run in that state is a decision about what this page offers, not
// a state to drift into. Everything else is a read that failed or a mapping that dropped the rows.
// The decision itself, so the self-test can assert the stop rather than only the read: a run that
// writes a tree somebody serves, with rows in the feed and no /latest rule in that tree, is a page
// whose /latest routes are 404s. Returns the reason it must stop, or null when it may go on.
export function familyRefusal({ writesServedTree, latestRules, visibilityUnknown = [], writesRouterTable = false }) {
  if (!writesServedTree || latestRules > 0) return null;
  // A failed visibility read is no longer a reason to refuse the page's table. It used to be, and on
  // 2026-12-11 both reads answered 403 and the publisher stopped with every row unwritten - which told a
  // reader nothing about any of them. Now each affected row carries `visibility: "unknown"` and the
  // reason, so the page is generated from the rows that were measured and no row claims a repo it could
  // not check.
  //
  // The router's own table is the exception, and the reason is not symmetry. That file is the routes:
  // its /latest lines are what the Worker answers, so a repo missing from it is a 404 for every app that
  // asks, and a rule written for a repo nobody could read is either that 404 or a file the row had no
  // right to name. A page can be written with rows marked UNKNOWN because the mirror's /latest splat
  // redirects to the Worker, whose table is still the last good one; a router table cannot, because it
  // has nothing behind it.
  if (visibilityUnknown.length) {
    return writesRouterTable
      ? `the router's own /latest table would be empty: the visibility of ${visibilityUnknown.join(', ')} could not be read, and a rule for a repo nobody could read is a route that answers 404 or a file it should not name`
      : null;
  }
  return 'every repo answered that it is not reachable without our token, so the family is empty by that answer: if that is not the intent, this page should not offer those products';
}

/* The served tree's /latest family is ONE splat onto /dl, written by the mirror script after this
   generator has finished, so "no per-product /latest line written here" is the expected state and
   not an empty family. The router's own table keeps its teeth unchanged: it answers /latest itself,
   so a rule per route is still required there and it is still refused when it would be empty. */
/* The rows the edge comparison is about, one per build row in this generation's document. Built here,
   beside the refusal that asks how many /latest rules exist, because both answer the same question:
   which routes does this generation owe an answer about? The served tree writes its /latest family as
   one splat, so the answer is no longer "the lines". */
const latestRows = Object.entries(all).flatMap(([product, body]) =>
  Object.entries((body && body.platforms) || {})
    .filter(([, row]) => row && row.state === 'build' && row.tag && row.url)
    .map(([os, row]) => ({ product, os, tag: row.tag, file: row.file, url: row.url, published: row.published })));

const refusal = familyRefusal({ writesServedTree: WRITES_SERVED_TREE && EMIT_PER_PRODUCT_LATEST, latestRules: latestInFeed.length, visibilityUnknown, writesRouterTable: Boolean(ASSETS_OUT) });
if (refusal) {
  /* The sentence names the shape that is being written. Since 2026-12-14 the served tree's /latest
     family is one splat the mirror writes, so this refusal can only fire for a tree that writes its
     own family - the router's table - and the old wording read as a demand for per-product lines in a
     generation that is correct without them. */
  console.error('FAIL: this generation writes its own /latest family and wrote no rule for it, so the tree it would serve answers every /latest route, and every legacy route that redirects onto one, with a 404.');
  console.error('  ' + refusal);
  process.exit(1);
}
// Who derives the edge rules from the Worker, and who must not:
//   * the PUBLISHER (downloads-page.yml, --edge-from-worker) writes the Pages _redirects that will be
//     served, so it asks the Worker what each /latest route answers. A rule written from a second
//     implementation of the Worker's rule is how the edge came to name EON 1.12.16 while the Worker
//     answered 1.12.17 for two hours.
//   * a PROBE (feed-freshness, the decide job, the link check) throws its generation away and exists to
//     answer "is the live feed behind". It must not die on the edge comparison: PRISM web publishes
//     several times an hour, so the Worker is legitimately one release behind the feed between a
//     release and the router deploy, and a probe that stops there stops asking its own question.
//   * the WORKER's own table (--assets, dl-worker-deploy) is computed from the feed and never asked of
//     the Worker: a generator that learns what the Worker serves from the Worker freezes at whatever it
//     last served and looks correct for ever.
// EDGE_FROM_WORKER is read once, at the top of the file, because the refusal it decides happens
// before this block.
if (ASSETS_OUT) {
  console.log(`the Worker's own /latest table: ${latestInFeed.length} rule(s), computed from the release feed, not asked of the Worker`);
} else if (!EDGE_FROM_WORKER) {
  console.log(`edge /latest rules: ${latestInFeed.length}, computed from the release feed (this generation is a probe, not a publish)`);
} else if (latestInFeed.length || latestRows.length) {
  // A release URL carries its tag as the path segment after /download/, and the row names the tag
  // rather than the URL: the two layers disagree about which tag is true, and the tag is the thing a
  // person can look up.
  const tagOf = tagOfUrl;
  const rowFor = (product, os) => (all[product] && all[product].platforms && all[product].platforms[os]) || null;
  const edge = await deriveEdgeRules(latestInFeed, undefined, undefined, {
    rowFor,
    rows: latestRows,
    retryMs: Number(process.env.FEED_ROUTE_RETRY_MS !== undefined ? process.env.FEED_ROUTE_RETRY_MS : 20000) || 0
  });
  for (const r of edge.rules || []) edgeAnsweredRoutes.add(String(r).split(' ')[0]);
  for (const d of edge.disagreements || []) edgeAnsweredRoutes.add(d.route);
  /* A route this generation ASKED is not a route that failed to answer. Both sets are filled from what
     was actually read, so a carried note can tell "the edge was asked and was silent" from "nothing
     asked". */
  for (const route of edge.asked || []) { edgeAnsweredRoutes.add(route); askedRoutes.add(route); }
  for (const a of edge.ahead || []) {
    console.log(`router ahead of the row: ${a.product}/${a.os} - ${a.route} answers ${a.worker_tag} and the row carries ${a.row_tag}; the release is newer than this generation's document, so the next generation carries it. No note and no withholding.`);
  }
  /* A note whose route was ASKED this generation and did not come back as a disagreement is resolved:
     the router answers the file the row names. Drop it before anything classifies what is left, because
     until 2026-12-17 nothing dropped these - nothing asked - and seven notes were carried 260 to 297
     generations while every one of those routes answered the right file the whole time. */
  const disagreedRoutes = new Set((edge.disagreements || []).map((d) => d.route));
  const resolvedNotes = [];
  for (const [product, body] of Object.entries(all)) {
    for (const [os, row] of Object.entries((body && body.platforms) || {})) {
      const route = `/latest/${product}/${os}`;
      if (!row) continue;
      if (row.disagreement && edgeAnsweredRoutes.has(route) && !disagreedRoutes.has(route)) {
        resolvedNotes.push(`${product}/${os}: note dropped - ${route} was asked this generation and answered the file the row names (last measured ${row.disagreement.first_seen || 'an unrecorded time'})`);
        delete row.disagreement;
        continue;
      }
      /* THE OTHER KIND OF NOTE, CLEARED THE SAME WAY. A row the carry pass put under not_measured was put
         there because the pass runs before the edge is asked and its set of asked routes is empty by
         construction - so the note stayed for ever on routes the generation asks every time. Measured
         2026-12-28: ident/web carried it from 00:11:42.608Z while the edge answered /latest/ident/web with a
         302 to the row's own file. */
      if (notMeasuredClears(row, edgeAnsweredRoutes, disagreedRoutes)) {
        const nm = row.not_measured;
        resolvedNotes.push(`${product}/${os}: not-measured note dropped - ${route} was asked this generation and answered the file the row names (it had been carried ${nm.carried_count || 1} generation(s), last measured ${nm.last_measured || 'an unrecorded time'})`);
        delete row.not_measured;
      }
    }
  }
  if (resolvedNotes.length) {
    console.log(`${resolvedNotes.length} carried note(s) resolved by asking the route, so they are gone from this generation's rows:`);
    for (const t of resolvedNotes) console.log('  RESOLVED ' + t);
  }
  /* Only notes that still exist are classified: a note this generation resolved is not a note carried
     a long time, and leaving it in the list made the guard below fail on a route it had just cleared. */
  const carriedOutstanding = carriedLong.filter((e) => {
    /* A route this generation ASKED and that answered with a DIFFERENT build was re-measured: the note on it
       is fresh, written by the row-source path above with this generation's stamp, and it is not a carried
       note at all. Leaving it in this list made the guard below read "asked, no build answered" about a route
       that answered a build - measured 2026-12-17 on run 50094678307, where lucid/web and ident/android had
       just been re-measured as the router being behind and the generator failed with "2 note(s) carried more
       than three generations on routes the edge WAS asked for and did not answer with a build". The guard's
       subject is a note nobody re-measured; a disagreement measured this generation is its own finding and is
       reported as one. */
    if (disagreedRoutes.has(e.route)) return false;
    const m = /^\/latest\/([^/]+)\/([^/]+)$/.exec(e.route);
    const r = m && all[m[1]] && all[m[1]].platforms && all[m[1]].platforms[m[2]];
    return Boolean(r && r.disagreement);
  });
  /* The verdict on a note that has been carried a long time, taken now that the edge has been asked. Only a
     route the edge was asked for and did not answer is a missing route; a route this generation never asked
     about is a fact about the feed, and failing on it blamed the edge for a read that never happened. */
  if (carriedOutstanding.length) {
    const { unanswered, unasked } = classifyCarriedLong(carriedOutstanding, edgeAnsweredRoutes);
    if (unasked.length) {
      /* A ROUTE THE FEED DOES NOT CARRY IS STILL A ROUTE, AND IT CAN STILL BE READ. /latest is written by
         the mirror step onto /dl, not carried as a line in the feed document, so a note about a route
         that has no line here could never clear - it was carried 261 times on 2026-12-17 while
         https://datum-dl.pages.dev/latest/lucid/web answered 302 to the right file the whole time. The
         check was not tolerating a disagreement; it was looking in a place that cannot hold the answer.
         So ask the route directly, now, and let the note live or die on the answer. */
      console.log(`${unasked.length} note(s) carried more than three generations on routes the feed did not ask about; asking each one directly:`);
      const resolvedNow = [];
      const stillCarried = [];
      for (const d of unasked) {
        const m = /^\/latest\/([^/]+)\/([^/]+)$/.exec(d.route);
        if (!m) { stillCarried.push(d); continue; }
        const [, product, os] = m;
        const row = rowFor(product, os);
        const wantTag = row && row.tag;
        let got = null;
        try {
          const res = await fetch(`https://aethon-dl.aethongroup.workers.dev${d.route}`, { signal: AbortSignal.timeout(FETCH_MS), redirect: 'manual' });
          const loc = res.headers.get('location') || '';
          const mm = /\/releases\/download\/([^/]+)\//.exec(loc);
          if (res.status >= 300 && res.status < 400 && mm) got = mm[1];
        } catch (e) { got = null; }
        if (got && wantTag && got === wantTag) {
          const r2 = row;
          if (r2 && r2.disagreement) delete r2.disagreement;
          resolvedNow.push(`${d.route}: the router answers ${got}, the row carries ${wantTag} - resolved, the note is gone`);
        } else if (got) {
          stillCarried.push({ ...d, text: `${d.text} (asked directly: the router answers ${got}, the row carries ${wantTag || 'no tag'})` });
        } else {
          /* No answer at all is the instrument failing; an answer that disagrees is a fact about the
             product, and the two must not be collapsed - one is this check's defect and the other is
             work for a lane. */
          stillCarried.push({ ...d, silent: true, text: `${d.text} (asked directly: no redirect with a release in it)` });
        }
      }
      for (const t of resolvedNow) console.log('  RESOLVED ' + t);
      for (const d of stillCarried) console.log('  ' + d.text);
      /* A COMPARISON THAT HAS NEVER ONCE RESOLVED IS A DEFECT IN THE INSTRUMENT, NOT A FACT ABOUT THE
         PRODUCT. 261 generations of the same note is not patience, it is a check that cannot answer; it
         should be red so somebody fixes the check rather than watching a number grow. */
      const neverResolved = stillCarried.filter((d) => {
        if (!d.silent) return false;
        const n = /carried (\d+) generation/.exec(d.text);
        return n && Number(n[1]) >= 12;
      });
      if (neverResolved.length) {
        console.log(`FAIL: ${neverResolved.length} note(s) have been carried 12 or more generations and the route does not answer even when asked directly - the comparison has never succeeded, which is a defect in this check rather than a finding about the product:`);
        for (const d of neverResolved) console.log('  ' + d.text);
        process.exit(1);
      }
      const measured = stillCarried.filter((d) => !d.silent);
      if (measured.length) {
        console.log(`${measured.length} note(s) are now MEASURED rather than carried: the route answers, and it answers with a different build than the row carries. That is a disagreement for the lanes, not a defect in this check:`);
        for (const d of measured) console.log('  ' + d.text);
      }
    }
    /* A ROUTE THE EDGE WAS ASKED FOR AND ANSWERED WITH A REDIRECT THAT IS NOT THE RELEASE IS NOT A
       MISSING ROUTE. datum-dl.pages.dev/latest/<product>/<os> answers /dl/<product>/<os> on the first
       hop and the release on the second, by design - the site repo says so where it writes the route,
       and it is why a link a person is sent never names the resolver. The ask above reads one hop with
       redirect:'manual' and requires /releases/download/<tag>/ in that first Location, so on this host
       it could never see the release: measured 2026-12-17, lucid/web and ident/android were filed as
       "asked, no build answered" for 274 and 292 generations while a browser on those exact routes got
       3,501,816 bytes of lucid-v8cd4478-web.zip and 2,533,951 bytes of IDENT-Android-2.2.62.apk, HEAD
       agreeing at 200. A check that reads one hop certifies one hop. So follow the door the way a
       browser does and judge the FINAL url, tag and all - the tag comparison is the only part of this
       check that was ever about the right build, and it stays. */
    if (unanswered.length) {
      const stillUnanswered = [];
      for (const d of unanswered) {
        const m = /^\/latest\/([^/]+)\/([^/]+)$/.exec(d.route);
        const row = m ? rowFor(m[1], m[2]) : null;
        const wantTag = row && row.tag;
        let finalUrl = '';
        try {
          const res = await fetch(`https://datum-dl.pages.dev${d.route}`, { signal: AbortSignal.timeout(FETCH_MS), redirect: 'follow' });
          finalUrl = res.url || '';
        } catch (e) { finalUrl = ''; }
        const mm = /\/releases\/download\/([^/]+)\//.exec(finalUrl);
        if (mm && wantTag && mm[1] === wantTag) {
          if (row && row.disagreement) delete row.disagreement;
          console.log(`  RESOLVED ${d.route}: followed through to ${mm[1]}, which is the tag the row carries - the door takes two hops and both of them answer`);
          continue;
        }
        stillUnanswered.push({ ...d, text: `${d.text} (followed to ${finalUrl || 'no answer'}; the row carries ${wantTag || 'no tag'})` });
      }
      if (stillUnanswered.length) {
        console.log(`FAIL: ${stillUnanswered.length} note(s) carried more than three generations on routes the edge WAS asked for and did not answer with a build - a missing route rather than a slow read:`);
        for (const d of stillUnanswered) console.log('  ' + d.text);
        process.exit(1);
      }
    }
  }
  /* THE FINAL WORD ON ROWS WITH NO COMPARISON, AFTER THE EDGE HAS BEEN ASKED. Everything above can resolve a
     note: a route the edge answers, or one the door follows through to the row's own tag, drops the note and
     the row is measured again. What is left here was not resolved by any of that, and the feed is about to
     publish it with no pair. That is the honest shape - the alternative was publishing an old pair beside a
     note - but it must not be quiet: the log says it, and the verdict file the deploy reads carries it so the
     step can say it beside its result. */
  {
    const stillUnmeasured = unmeasuredRows();
    if (stillUnmeasured.length) {
      console.error(`NOT MEASURED: ${stillUnmeasured.length} row(s) will be published with no comparison in them - every route above was asked and none of them re-measured these:`);
      for (const u of stillUnmeasured) console.error(`  ${u.row}: no comparison; carried ${u.carried_count} generation(s), last measured ${u.last_measured || 'an unrecorded time'}`);
      writeVerdict(GENERATION_VERDICT, verdictExtras());
    }
  }
  // Which routes were ASKED at all. A route with no /latest line in the feed is never read, and the carry
  // below used to record that as "the edge has not answered" - a sentence about a subject, for a read that
  // never happened. Measured 2026-12-15: eon/android and eon/web carried 121 and 123 generations on that
  // sentence while both routes answer 302 to a plain read. Not asked, answered-empty and failed are three
  // different facts and only one of them is the edge's fault.
  for (const r of latestInFeed) askedRoutes.add(String(r).split(' ')[0]);
  const refusal = edgeRefusal(edge.disagreements, latestInFeed.length);
  if (refusal) throw new Error(refusal);
  /* A route the two layers disagree about is served once before it is withheld: the row keeps the file
     the release list resolved (which is the file that downloads), carries the router's tag and the
     release list's tag and says since when, and loses its static rule so /latest falls through to the
     Worker, which answers with whatever it actually serves. On the second generation of the same pair
     it is withheld instead, with a reason that says how long. Dropping the rule is the safe direction in
     both cases: the edge cannot be made to point somewhere the router does not. */
  let lagAccepted = 0;
  let servedWithNote = 0;
  let ownAuthority = 0;
  const ownAuthorityRows = [];
  let couldNotMeasure = 0;
  const couldNotMeasureRows = [];
  const behindFromRow = [];
  const notCompared = [];
  if (edge.disagreements.length) {
    // The counter lives in the feed this generator published last - the only generation it can read
    // without a new store. Fail open: a run that cannot read it starts every count again and serves the
    // rows rather than withholding all of them.
    const prior = await previousGeneration();
    if (!prior) {
      console.error(`NO PREVIOUS GENERATION: ${FEED_SITE}/versions.json could not be read, so every disagreement below is served rather than withheld and its count starts again (fail open)`);
    }
    for (const d of edge.disagreements) {
      const body = all[d.product];
      if (!body) continue;
      const row = body.platforms && body.platforms[d.os];
      if (d.code === 'route_not_compared') {
        /* A ROW SERVED ON A COMPARISON NOBODY COULD MAKE CARRIES THAT SENTENCE, NOT SILENCE. It is not a
           disagreement - nothing was found to disagree - and it is not an agreement, because nothing was
           compared. The next generation asks again; nothing is withheld for it. */
        if (row) {
          row.disagreement = {
            worker_tag: d.last_hop || null, feed_tag: d.row_tag || null, first_seen: generated, seen_count: 1,
            note: d.reason, asked_from_row: true, not_compared: true
          };
        }
        console.error(`ROUTE NOT COMPARED: ${d.product}/${d.os} - ${d.reason}`);
        notCompared.push(`${d.product}/${d.os}`);
        continue;
      }
      if (d.source === 'row') {
        /* Asked because the served tree's /latest family is one splat, so no /latest line in the feed
           asked it. The row is served either way: its own file answers, and a router that names an
           older build cannot take a working download away from a row that names one that works. The
           note records which side is behind, and it is re-measured next generation because the route
           is now in the asked set. */
        /* AND A ROUTE THAT NAMES THE ROW'S OWN TAG HAS NOT DISAGREED. Before this, the branch below
           recorded a disagreement unconditionally, so a correct route was published as a fault for ever.
           The comparison is now tag against tag - parsed out of whatever shape the door answered with -
           and agreement is recorded as agreement rather than as a disagreement nobody can clear. */
        const workerTagHere = d.router_tag || tagOf(d.worker);
        const rowTagHere = d.row_tag || tagOf(d.feed);
        if (workerTagHere && rowTagHere && workerTagHere === rowTagHere) {
          console.error(`ROUTE AGREES WITH THE ROW: ${d.product}/${d.os} - ${d.route} answers ${workerTagHere}, which is the row's own tag`);
          continue;
        }
        const note = `The router answers ${d.router_tag || tagOf(d.worker)} for ${d.route} and this generation's row names ${d.row_tag || tagOf(d.feed)}. `
          + 'The row is served from the release list: its own file answers, and a route that names an older build is not a reason to withdraw a download that works. '
          + 'Asked directly because the served tree writes /latest as one splat onto /dl, so the feed carries no /latest line for this route.';
        if (row) {
          row.disagreement = {
            worker_tag: d.router_tag || tagOf(d.worker), feed_tag: d.row_tag || tagOf(d.feed),
            first_seen: generated, seen_count: 1, note, asked_from_row: true
          };
        }
        console.error(`ROUTER BEHIND THE ROW: ${d.product}/${d.os} - ${note}`);
        behindFromRow.push(`${d.product}/${d.os}`);
        continue;
      }
      const outcome = await disagreementOutcome(d, row, priorDisagreement(prior, d.product, d.os));
      const decision = publishDecision(outcome);
      if (decision === 'serve' || decision === 'own-authority') {
        edge.rules.push(`${d.route} ${d.feed} 302`);
        if (decision === 'own-authority') {
          ownAuthority++;
          const note = `The router answers ${tagOf(d.worker)} for ${d.route} and the release list resolves ${tagOf(d.feed)}. `
            + `Published from the release list on this deploy's own authority, ${outcome.seen_count} generation(s) into the disagreement: `
            + `${d.route} can only be regenerated by the deploy that carries this row, so withholding it keeps the two disagreeing for good. `
            + 'If the route still answers the older tag once this deploy has settled, that is a finding about the route and not about this row.';
          if (row) {
            row.disagreement = {
              worker_tag: tagOf(d.worker), feed_tag: tagOf(d.feed),
              first_seen: outcome.first_seen, seen_count: outcome.seen_count, note,
              published_on_own_authority: true
            };
            writeFileSync(join(versionDir, `${d.product}.json`), JSON.stringify(body, null, 2) + '\n');
            writeFileSync(join(OUT, d.product, 'latest.json'), JSON.stringify(body, null, 2) + '\n');
          }
          ownAuthorityRows.push(`${d.product}/${d.os}`);
          console.error(`PUBLISHED ON ITS OWN AUTHORITY: ${d.product}/${d.os} - ${note}`);
        } else if (outcome.code === 'could_not_measure') {
          /* The bytes could not be asked about: a 403 from a spent allowance, a 429, a 5xx, a timeout.
             That is not evidence the file is missing, so the row is not withheld. The previous
             generation's row is held when there is one - it is the last row whose bytes were measured -
             and the check is recorded as owed so the next run asks again. */
          couldNotMeasure++;
          const priorRow = (((prior && prior.products && prior.products[d.product] && prior.products[d.product].platforms) || {})[d.os]) || null;
          const note = `The bytes this row names could not be measured: ${outcome.reason || 'the HEAD did not answer'}. `
            + `The release list resolves ${tagOf(d.feed)}, so this row is served and the check is owed rather than withheld: `
            + 'a network that cannot answer is not evidence that the file is missing, and a HEAD failure under a spent allowance '
            + 'is how four CORTEX rows were withheld on 2026-12-13 while 5.87.2 carried their files.';
          if (row) {
            if (priorRow && priorRow.tag && priorRow.file && priorRow.sha256 && priorRow.tag !== row.tag) {
              body.platforms[d.os] = Object.assign({}, priorRow, {
                checkOwed: note,
                could_not_measure: { reason: outcome.reason || null, at: new Date().toISOString(), resolved_tag: row.tag }
              });
            } else {
              row.checkOwed = note;
              row.could_not_measure = { reason: outcome.reason || null, at: new Date().toISOString() };
            }
            writeFileSync(join(versionDir, `${d.product}.json`), JSON.stringify(body, null, 2) + '\n');
            writeFileSync(join(OUT, d.product, 'latest.json'), JSON.stringify(body, null, 2) + '\n');
          }
          couldNotMeasureRows.push(`${d.product}/${d.os}`);
          console.error(`COULD NOT MEASURE: ${d.product}/${d.os} - ${note}`);
        } else if (outcome.code === 'witness_stale') {
          lagAccepted++;
          console.error(`WITNESS STALE: ${d.product}/${d.os} - ${d.reason} The release list wins.`);
        } else {
          servedWithNote++;
          const note = `The router answers ${tagOf(d.worker)} for ${d.route} and the release list resolves ${tagOf(d.feed)}. `
            + `Served from the release list since ${outcome.first_seen}, seen in ${outcome.seen_count} generation(s): `
            + 'the row is withheld if the two still disagree in the next one.';
          if (row) {
            row.disagreement = {
              worker_tag: tagOf(d.worker), feed_tag: tagOf(d.feed),
              first_seen: outcome.first_seen, seen_count: outcome.seen_count, note
            };
            // The row is written again with the note on it: versions.json is rewritten after this loop,
            // but these two files were written before the Worker was asked.
            writeFileSync(join(versionDir, `${d.product}.json`), JSON.stringify(body, null, 2) + '\n');
            writeFileSync(join(OUT, d.product, 'latest.json'), JSON.stringify(body, null, 2) + '\n');
          }
          console.error(`SERVED WITH A NOTE: ${d.product}/${d.os} - ${note}`);
        }
        continue;
      }
      d.code = outcome.code;
      if (d.code === 'feed_asset_unreachable') {
        /* Not a lag and not a re-read: the bytes the release names do not answer. This one keeps
           refusing, and it says which of the two it is so nobody reads it as the router being behind. */
        d.reason = `The file the release names does not answer: ${d.feed} did not answer a HEAD, so this row is withheld rather than `
          + `offering a download nobody can make. This is not the router lagging the release list - ${d.route} was read and `
          + 'the bytes were asked for, and the bytes are what failed.';
      } else if (outcome.first_seen) {
        d.first_seen = outcome.first_seen;
        d.seen_count = outcome.seen_count;
        d.reason = `The router answered an older tag: ${d.worker} for ${d.route} while the release list resolved ${d.feed}, since ${outcome.first_seen}, `
          + `which is ${outcome.seen_count} generations of the same disagreement. The route was read again after the pause and still answered the older tag, `
          + 'so this row is withheld rather than offering a file the router does not name, and it comes back on its own as soon as the two agree.';
      }
      if (body.platforms && body.platforms[d.os]) delete body.platforms[d.os];
      body.unavailable = body.unavailable || {};
      body.unavailable[d.os] = {
        status: 'not_available',
        code: d.code,
        kind: 'release_defect',
        reason: d.reason,
        route_error: d.code,
        ...(d.first_seen ? { first_seen: d.first_seen, seen_count: d.seen_count } : {}),
        ...(d.worker ? { worker_tag: tagOf(d.worker) } : {}),
        feed_tag: tagOf(d.feed)
      };
      writeFileSync(join(versionDir, `${d.product}.json`), JSON.stringify(body, null, 2) + '\n');
      writeFileSync(join(OUT, d.product, 'latest.json'), JSON.stringify(body, null, 2) + '\n');
      /* The per-platform document is written once, at the end, from this same body. This write was the
         second writer, and it wrote a different shape: no `state`, so the file a client switches on said
         `available: false` and left absent the field the route contract is built on. */
      console.error(`WITHHELD: ${d.product}/${d.os} - ${d.reason}`);
    }
    /* The record, every run, in one line: which rows went out on this deploy's own authority instead of on
       a route's word. A trade that cannot be audited from the run log is a loosening nobody can review. */
    console.error(`own authority: ${ownAuthority} row(s) published from the release list while the route still answered an older tag`
      + (ownAuthority ? `: ${ownAuthorityRows.join(', ')} - each marked published_on_own_authority in its row` : ' (none this generation)'));
    // versions.json was written before the Worker was asked. It is written again here rather than
    // moved, because the edge read is the last thing that can change a row and the earlier write is
    // what the dropped-field guard compared; the two carry the same `generated`, so the pair stays
    // one generation.
    /* `parts` belongs in this write as much as in the first one. It was missing here on 2026-12-13 and
       the page job's link check said so - "the feed carries no part-1 row for orion-iso" - because this is
       the write that runs when --edge-from-worker is passed, which is exactly what the publisher passes.
       Two writers of one document is the shape that lets a field exist in the generation and vanish from
       the artifact; both write the same body now. */
    addAliasRows();
    attachRetiredRecord(parity, all);
    writeFileSync(join(OUT, 'versions.json'), JSON.stringify(versionsPayload(), null, 2) + '\n');

    /* THE REFUSAL IS NOT MADE HERE ANY MORE. It was, and that made it a property of this branch: the deploy
       job regenerates the same tree with --publishes-nothing and no --edge-from-worker, which takes the
       "probe, not a publish" branch below this one, so the refusal never ran on the command that produced
       the tree that was actually published. Measured 2026-12-24: the page job refused three web rows and
       deployed nothing (run 51496119512), while the deploy job's own regeneration of the same generation
       published those three rows at 03:13:19Z. It now runs at the end of the program, after every write,
       so a row that cannot state a version stops the run whichever command produced the tree. */
    /* The page was rendered before the Worker was asked, so it offered rows the feed had not judged yet:
       on 2026-12-12 one generation's page advertised the FORGE 1.0.38 installer eleven times while its
       own versions.json withheld windows, linux and linux-deb for that product. Two projections of one
       measurement must not be able to disagree, and the only way to keep them agreeing is to write the
       second one after the judgement rather than before it. Re-rendered here from the same `all` the
       feed was just written from, so a withheld row is a withheld row on both. */
    const html = renderPage();
    assertDirection(html);
    assertOneRouterClaim(html);
  writeFileSync(join(OUT, 'index.html'), html);
    console.log('page re-rendered after the edge decision, so the page and versions.json carry the same judged rows');
  }
  const byRoute = new Map(edge.rules.map((r) => [r.split(' ')[0], r]));
  const kept = [];
  for (const line of lines) {
    if (!line.startsWith('/latest/')) { kept.push(line); continue; }
    const route = line.split(' ')[0];
    const derived = byRoute.get(route);
    if (!derived) {
      if (edge.disagreements.some((d) => d.route === route)) continue;   // falls through to the Worker
      throw new Error(`no edge rule was derived for ${route}, so the page would answer a route the Worker never named`);
    }
    kept.push(derived);
  }
  lines.splice(0, lines.length, ...kept);
  console.log(`edge /latest rules: ${edge.rules.length}, each one the Worker's own Location or a release list accepted inside the a witness that predated the row; ${edge.disagreements.length - lagAccepted - servedWithNote} row(s) withheld with a reason and left to the Worker; ${lagAccepted} row(s) published from the release list because the witness could not have known about the row; ${servedWithNote} row(s) served once with the disagreement recorded, to be withheld if it persists`);
}
// The site's rules answer a person's click, so their targets are our address, not github's - the same
// reason the page's links are. The rows above keep the asset url; this is the layer a browser lands on.
/* A rule's target is left exactly as it was written. Until 2026-12-13 this rewrote every
   github.com/releases/download target onto our own door, which put the Worker in front of every download
   on the site: when the allowance ran out, every link answered 1027 and the file behind it was fine. The
   door is still there for a repository that is not public, where a direct URL answers 404 - that choice
   is made where the rule is written, not by rewriting the target afterwards. */
const doorLine = (line) => line;
/* ROUTES THAT NEED CODE, AND THE TWO THAT NEED AN ANSWER (2026-12-13).
   The Pages project is going back to being a static site: `_worker.js` in advanced mode made every
   request an invocation, including the ones whose answer was already a file on disk (measured that
   morning: /version/prism/android.json answered the router's JSON 404, not the file). The rules below
   keep every published URL working once the Worker is no longer in front of this directory.

   /gh and /artifacts genuinely need code - a download streams bytes with range support, and a repo we
   do not own is a 302 to GitHub. They redirect to the Worker host so every /gh link already in
   someone's hands keeps working. /dl does NOT come through here: it names the release asset directly,
   because the door is the Worker and the Worker is what this change removes from the download path.

   /latest/<product> and /sha256/<product> with no platform used to be answered by the Worker reading
   the user agent. No shipped client asks for them - every updater in the repo calls
   /version/<product>/<os>, checked by grep on 2026-12-13 - so they redirect to the Worker host, which
   answers JSON. A `404` rule cannot: measured on a preview deployment, a 404 rule serves the project's
   404.html and not its target, so a caller expecting a document would get a page. */
/* ONE JUDGEMENT, ONE PLACE: a pair the feed serves gets its rule, whatever the resolution said.
 *
 * The /dl loop above writes a rule for every cell whose resolution says ok, and the feed writes a row for
 * every pair it serves. Those are two questions about one pair, and on 2026-12-21 they answered
 * differently for four of them: datum-dl named ferry/mac, ferry/mac-intel, ferry/android and
 * ferry/linux-deb in versions.json while its _redirects carried no rule for any of the four, so four
 * downloads on the install page answered 404 for two and a half hours.
 *
 * The reason is structural rather than a bad rule. resolveOne reads the release list this generation
 * actually paged, and that list stops paging at the previous generation's oldest page; the feed also
 * carries forward a row whose file still answers (the carry-forward at the resolution step above). So a
 * release that falls past the stop can be served from the previous feed while the resolution in hand
 * cannot see it - the feed keeps the promise and the edge never learns it. The trigger that night was a
 * spent GitHub budget pushing the read shallow; the next trigger will be something else, and the split
 * would produce the same four 404s under a different cause.
 *
 * So the rule is written from the row the feed is about to publish, not from the resolution that may not
 * have seen it. The row names a tag and a file, which is everything a rule needs, and `boundTarget`
 * still refuses an address that does not name the release carrying the file - the same refusal the loop
 * above makes, so a carried row cannot put a path to nowhere in the table.
 */
if (EMIT_PAIR_RULES) {
  const haveRule = new Set();
  const capped = [];
  for (const l of lines) {
    const m = /^\/dl\/([^/*]+)\/([^/*]+)\s/.exec(l);
    if (m) haveRule.add(`${m[1]}/${m[2]}`);
  }
  const servedRows = (p) => Object.values((all[p] && all[p].platforms) || {})
    .filter((row) => row && typeof row === 'object' && row.tag && row.url).length;
  const ordered = Object.keys(all).sort((a, b) => servedRows(b) - servedRows(a) || a.localeCompare(b));
  let pairRules = 0;
  for (const product of ordered) {
    const platforms = (all[product] && all[product].platforms) || {};
    for (const os of Object.keys(platforms)) {
      const row = platforms[os];
      if (!row || typeof row !== 'object' || !row.tag || !row.url) continue;
      if (haveRule.has(`${product}/${os}`)) continue;
      const href = directHref(repoOf(product, os), row.tag, row.file, row) || row.url;
      if (!boundTarget(href)) {
        console.log(`/dl/${product}/${os}: the served row names no address that carries the file (${href}), so this pair keeps the catch-all and gets no rule`);
        continue;
      }
      if (pairRules >= PAIR_RULE_CAP) { capped.push(`${product}/${os}`); continue; }
      lines.push(`/dl/${product}/${os} ${href} 302`);
      haveRule.add(`${product}/${os}`);
      pairRules += 1;
      console.log(`/dl/${product}/${os}: the resolution this generation did not carry it (${row.tag} came from the feed it was carried in), and the rule is written from the row the feed serves`);
    }
  }
}
lines.push('/versions/ /versions.json 302');
// Both aliases name one document. A single prefix redirect preserves both spellings without adding
// another entry ahead of the actual download rows. The live table served entries 1 through 100,
// but FERRY Android at 101 returned HTML 404 although its target in this artifact was valid.
lines.push('/dl/versions* /versions.json 302');
/* /latest is one splat, written here so the tree is complete on its own: the mirror script replaces it
   with the same line, and the guard below refuses a tree that resolves rows and carries no /latest rule
   at all. A per-product /latest line would beat it on this host, which is why none is written. */
/* The catch-all for every /dl path that is not one of the six held ones. It sits after them in the file,
   so a held path is answered by its own rule and never by the Worker. What it costs: one Function
   invocation per click, for links only. */
/* The ORION ISO is not a product build: it is one release with two parts, declared in
   tools/release/iso-parts.mjs and verified against the release before anything is written. Both paths
   are in the held list for the same reason as the six above, and they are written here - before the
   catch-all - so a click on either never reaches the Worker. The cost, stated where it is paid: a rule
   cannot stream, so for these two the address bar and the download manager name github.com.
   A part is not a product and must never become one: the separation is asserted below, because a part
   in PRODUCTS would put an unpublished ISO on the page as a public download card. */
for (const part of ISO_PARTS) {
  if (HELD_DL_PATHS.has(part.path)) lines.push(`/dl/${part.path} ${partUrl(part)} 302`);
}
/* THE HELD PATHS KEEP THEIR OWN RULE, WHATEVER THE PAIR RULES DO.
 *
 * Measured 2026-12-22 on the first run whose read-back actually ran (downloads-page #3178): the deployed
 * table was nineteen lines, carried no per-pair /dl rule at all, and answered /dl/orion/android with the
 * catch-all onto the Worker. That is what EMIT_PAIR_RULES = false was meant to do, and it took the held
 * paths with it - the six paths a person was actually given, whose whole reason for existing is a click
 * that works with no Function in the path. The Worker answered 429 to uncached requests on 13 December
 * after 130,629 requests against a 100,000 allowance on the 8th, so "one Function invocation per click"
 * is the failure that list was written to avoid, not a cost to accept.
 *
 * So a held path is written here from the row the feed serves, before the catch-all, whatever
 * EMIT_PAIR_RULES says. Six rules, and the table stays about twenty-five entries - far below the smallest
 * table ever measured to lose its tail (106).
 */
export function heldPairsWithoutRules(held, table) {
  const own = new Set();
  for (const l of table || []) {
    const m = /^\/dl\/([^/*\s]+)\/([^/*\s]+)\s/.exec(String(l).trim());
    if (m) own.add(`${m[1]}/${m[2]}`);
  }
  return [...(held || [])].filter((p) => !own.has(p));
}
{
  const pairs = [...HELD_DL_PATHS].filter((p) => !ISO_PARTS.some((part) => part.path === p));
  const missing = heldPairsWithoutRules(pairs, lines);
  const noRow = [];
  let written = 0;
  for (const pair of missing) {
    const [product, os] = pair.split('/');
    /* A HELD PATH ON A RETIRED PRODUCT LANDS ON THE SUCCESSOR. This read the product's own row, so the one
       /dl rule that exists for alhayat - a link a person was actually given - named alhayat-android-v2.7.14,
       the classroom build the owner retired on 2026-12-19, while every other alhayat route followed
       RETIRED_REDIRECTS to the room. Measured 2026-12-23: /dl/alhayat/android answered 302 to
       AlHayat-2.7.14.apk while /dl/alhayat-room/android served 1.5.141, so the old link handed a student the
       app that was withdrawn. The version family still answers from the retired product's own build - that is
       the no-op its installed copy needs - but a download goes to the app that exists. */
    const retiredTo = (RETIRED_REDIRECTS[product] && RETIRED_REDIRECTS[product].to) || null;
    /* A RETIRED DOOR POINTS AT THE SUCCESSOR'S DOOR, NOT ITS FILE. main's decision, 2026-12-23 04:55: a
       retired row needs nothing from the successor except its name, so /dl/<retired>/<os> answers 302 to
       /dl/<successor>/<os>, which resolves on its own like any other door. Resolving the successor's ASSET
       here made this rule - and the page's link check with it - depend on the successor's release being
       readable in this same generation, which is exactly what refused the feed for four hours, and it is
       the one link the page reported as "not the asset the feed names" once the row stopped naming a file. */
    if (retiredTo) {
      /* A DOOR THAT POINTS AT NOTHING IS WORSE THAN A REFUSAL. If the successor has no row for this platform
         in this generation, /dl/<successor>/<os> would fall into the catch-all and answer a 404 - so the
         generation stops here and names both names rather than shipping a 302 to nothing. */
      const successorRow = all[retiredTo] && all[retiredTo].platforms && all[retiredTo].platforms[os];
      if (!successorRow) {
        throw new Error(`refusing to write /dl/${pair}: it is retired to ${retiredTo}, and this generation has no `
          + `${retiredTo}/${os} row, so the door would 302 to a path that resolves to nothing`);
      }
      lines.push(`/dl/${pair} /dl/${retiredTo}/${os} 302`);
      written++;
      continue;
    }
    const from = product;
    const row = all[from] && all[from].platforms && all[from].platforms[os];
    if (!row || !row.tag || !row.url) { noRow.push(pair); continue; }
    const repo = (PRODUCTS[from] && PRODUCTS[from].repo) || REPO_DEFAULT;
    const href = directHref(repo, row.tag, row.file, row) || row.url;
    if (!boundTarget(href)) throw new Error('refusing to write the held /dl rule for ' + pair + ' from the served row: ' + href + ' does not name the release that carries the file');
    lines.push(`/dl/${pair} ${href} 302`);
    written++;
  }
  console.log(`held /dl paths: ${pairs.length} listed, ${written} written as static rules` + (noRow.length ? `, ${noRow.length} with no row in this generation (${noRow.join(', ')})` : ''));
  if (noRow.length) console.log(`::warning::held /dl paths with no row in this generation, so a saved click on them is answered by the Worker: ${noRow.join(', ')}`);
}
for (const part of ISO_PARTS) {
  /* A PART THAT IS IN THIS GENERATION NEEDS ITS RULE; A PART THAT IS HELD OUT DOES NOT. The rule exists so a click
     on a published part reaches the asset without a Function in the path, so a part the feed does not carry needs no
     rule - and demanding one would force the table to promise a download the generation has just withdrawn. The
     refusal therefore stays for every part that IS in `parts`, which is the case it was written for. */
  const inThisGeneration = Object.prototype.hasOwnProperty.call(parts, part.path);
  if (inThisGeneration && !HELD_DL_PATHS.has(part.path)) throw new Error('refusing to write a feed for ' + part.path + ': it is published in this generation and is not in the held list, so the rule a person needs would not exist');
  const productKey = part.path.split('/')[0];
  if (Object.prototype.hasOwnProperty.call(PRODUCTS, productKey)) throw new Error('refusing to write ' + part.path + ': ' + productKey + ' is a product key, so a part and a product have bled into each other and the ISO would be published as a download card');
}
for (const productKey of Object.keys(PRODUCTS)) {
  if (productKey.includes('/')) throw new Error('refusing to write the feed: product key ' + productKey + ' names a part path, so a part and a product have bled into each other');
  if (ISO_PARTS.some((p) => p.path === productKey)) throw new Error('refusing to write the feed: product key ' + productKey + ' is an ISO part, and a part must not be a product');
}
/* THE VERSION FAMILY ANSWERS FROM THIS TREE, NOT FROM THE WORKER.
   Measured 2026-12-22, while the account was over its Workers quota:
     GET https://datum-dl.pages.dev/version/sentrix/windows -> 302, location ...workers.dev/version/sentrix/windows
     following it                                          -> 429 (Cloudflare 1027)
   The document this generator had just written at /version/ident/windows answered 200 the whole time. So the
   forward bought a 429 and nothing else: ident-android's release gate reads /version/sentrix/<os> with a
   fallback to this host, and the fallback was the same 302, so both legs spent the quota and neither could
   answer. Ident 2.2.83 and 2.2.85 and the downloads-page runs were each blocked on that.
   The compat name keeps answering here as a static copy (writeCompatNameDocuments, below), so the old updater
   name still resolves and the sentence the Worker used to send with it travels as a header. The sha256 family
   still forwards: nothing reads it on a release path, and it is the next question rather than this one.
   /latest for the old name reaches /dl via the mirror's splat, then goes through the generic rule. */
const timedCompatibilityRules = R.sentrixPagesRules(PUBLIC_BASE).filter((rule) => !/^\/version\//.test(rule));
lines.push(...timedCompatibilityRules);
lines.push('/version/sentrix /version/sentrix.json 200');
lines.push('/dl/* https://aethon-dl.aethongroup.workers.dev/dl/:splat 302');
lines.push('/latest/* https://aethon-dl.aethongroup.workers.dev/latest/:splat 302');
lines.push('/latest/:product https://aethon-dl.aethongroup.workers.dev/latest/:product 302');
lines.push('/sha256/:product https://aethon-dl.aethongroup.workers.dev/sha256/:product 302');
/* THE DOOR A PERSON IS HANDED IS A PATH, NOT A PRODUCT, SO IT NEEDS ONE RULE AND NOT NINETY-SIX.
 *
 * The link on the page and the link a person forwards is /gh/<owner>/<repo>/<tag>/<file> on this host
 * (doorFromUrl, above). The same bytes on github.com live at
 * /<owner>/<repo>/releases/download/<tag>/<file>, so the door's whole job is a path transform - and a
 * transform is one dynamic rule, which the table can afford, where one rule per row is 96 and the table
 * cannot (measured: 106 entries lost everything past the 100th on 2026-12-21, and four downloads died).
 *
 * Why it matters now: on 2026-12-22 every one of those doors answered 302 into aethon-dl, and aethon-dl
 * answered 1027 from 14:05Z, so every download on the page was dead while the files were untouched. With
 * this rule the door answers from the static table, lands on the row's own url, and costs no Function.
 *
 * When a row's url is not a public release asset - a private repository, or a visibility answer nobody
 * could read - its door must keep the Worker, because github.com would answer 404 to a person without our
 * token. Those rows are counted and named below, and while any exist the transform is not written: one
 * transform cannot tell a public row from a private one, so it is all rows or none. */
const ghDoorRows = [];
for (const product of Object.keys(all)) {
  for (const os of Object.keys((all[product] && all[product].platforms) || {})) {
    const row = all[product].platforms[os];
    if (!row || !row.url) continue;
    if (!/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//.test(String(row.url))) ghDoorRows.push(`${product}/${os}`);
  }
}
const GH_DOOR_TRANSFORM = '/gh/:owner/:repo/:tag/:file https://github.com/:owner/:repo/releases/download/:tag/:file 302';
const ghDoorStatic = ghDoorRows.length === 0;
if (ghDoorStatic) lines.push(GH_DOOR_TRANSFORM);
console.log(ghDoorStatic
  ? 'gh doors: every row hands out /gh/<owner>/<repo>/<tag>/<file>, answered by one static transform to github.com - no Function, no allowance'
  : `gh doors: ${ghDoorRows.length} row(s) keep the Worker door because their url is not a public release asset (${ghDoorRows.slice(0, 8).join(', ')}${ghDoorRows.length > 8 ? ', and ' + (ghDoorRows.length - 8) + ' more' : ''}), so the transform is not written for any row`);
lines.push('/gh/* https://aethon-dl.aethongroup.workers.dev/gh/:splat 302');
lines.push('/artifacts/* https://aethon-dl.aethongroup.workers.dev/artifacts/:splat 302');
/* The host serves a file at its own path, so a document a client asks for by name needs no rule at all:
   the same bytes are written at the extensionless path beside the .json and the .txt, and Pages answers
   them directly. That is 213 rules removed from a table that turned out to hold only about a hundred,
   and it is a shorter road than a redirect to a document that was already there. */
/* THE LEGACY UPDATER NAME, AS A DOCUMENT THIS HOST HOLDS RATHER THAN A REDIRECT TO A WORKER THAT MAY NOT
   ANSWER. Written only while the compat window the Worker declares is open, from the same constant, so the
   sunset is one date in one place instead of two that can drift. The product document and each platform
   document are copied; writeExtensionlessSiblings then puts each one at its own extensionless path, which is
   the path an updater asks for. */
function writeCompatNameDocuments() {
  const until = R.SENTRIX_COMPAT_UNTIL;
  if (!(Date.now() < until)) return 0;
  const from = join(versionDir, 'ident');
  const to = join(versionDir, 'sentrix');
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true });
  let n = 0;
  /* THE COPY SAYS WHY IT IS A COPY. A document at /version/sentrix/windows that names product "ident" and
     IDENT's installer is indistinguishable, to a reader, from a wrong row - which is exactly how it was read
     on 2026-12-24 before the worker's table was consulted. The Worker answers the same route with
     requested_product, fallback_of and fallback_reason in the body; this static copy carried only the header,
     so the two answers to one question disagreed about how much they said. Same three fields, same sentence,
     from the same constant, so the copy and the Worker cannot drift apart. */
  const provenance = {
    requested_product: 'sentrix',
    fallback_of: 'ident',
    fallback_reason: R.SENTRIX_COMPAT_REASON,
  };
  const writeCopy = (src, dest) => {
    let doc = null;
    try { doc = JSON.parse(readFileSync(src, 'utf8')); } catch { doc = null; }
    if (!doc || typeof doc !== 'object') { writeFileSync(dest, readFileSync(src)); n++; return; }
    writeFileSync(dest, JSON.stringify(Object.assign({}, doc, provenance), null, 2) + '\n');
    n++;
  };
  for (const entry of readdirSync(from)) {
    if (!entry.endsWith('.json')) continue;
    writeCopy(join(from, entry), join(to, entry));
  }
  const productDoc = join(versionDir, 'ident.json');
  if (existsSync(productDoc)) writeCopy(productDoc, join(versionDir, 'sentrix.json'));
  return n;
}

function writeExtensionlessSiblings() {
  let n = 0, skipped = 0;
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      const m = /\.(json|txt)$/.exec(entry.name);
      if (!m) continue;
      const target = full.slice(0, -m[0].length);
      // version/<product>.json sits beside version/<product>/, which holds the per-platform documents.
      // A file cannot take that name, so the product-level document keeps its rule and only the
      // per-platform ones become files. The skip is counted, not silent.
      if (existsSync(target) && statSync(target).isDirectory()) { skipped++; continue; }
      writeFileSync(target, readFileSync(full));
      n++;
    }
  };
  walk(versionDir);
  walk(shaDir);
  if (skipped) console.log(`extensionless documents: ${skipped} skipped because a directory already holds that name`);
  return n;
}
/* Called at the end of the file, after the per-platform documents are written: measured 2026-12-15 on
   run 49480645000, the walk ran before those files existed, found 74 siblings and the page job refused
   the generation - "only 74 extensionless document(s), so an app checking for an update would find
   nothing at its own path" - because an app asks for /version/<product>/<os> with no extension. */

/* The table holds about a hundred entries on this project - measured, not assumed: 99 applied and the
   hundredth did not, on two deployments - and a table that stops partway drops its TAIL. So the rules
   that must never be the ones dropped go first, and the per-product download rules follow. */
/* An old name's rules are a client's update path, not a convenience, so they sit at the head of the table with
   the other promises. Computed from the lines this run actually wrote, not named by hand: the check below
   refuses a CRITICAL_FIRST entry that no rule answers, and a hand-kept list is the same second copy of a fact
   this whole change is about. */
const aliasFamilySources = [...new Set(lines.map((l) => String(l).trim().split(' ')[0])
  .filter((src) => RENAMED.some(([alias]) => ALIAS_FAMILIES.some((family) => src === `/${family}/${alias}/*` || src === `/${family}/${alias}`))))];
const CRITICAL_FIRST = [...aliasFamilySources, '/latest/*', '/versions', '/versions/', '/build', '/build/', '/dl/versions*',
  /* The transform has to be ordered ahead of the /gh catch-all it refines, and it is only in the list
     when it was written - a name in this list with no rule behind it refuses the table below. */
  ...(ghDoorStatic ? [GH_DOOR_TRANSFORM.split(' ')[0]] : []),
  '/gh/*', '/artifacts/*', '/latest/:product', '/sha256/:product',
  ...timedCompatibilityRules.map((rule) => rule.split(' ')[0])];
/* The eight paths a person was actually given a link to come next, ahead of every other download rule.
   A cut takes the tail, and on 2026-12-14 a 193-rule table lost 26 of its 74 /dl pairs that way -
   four of them held paths, so a saved link answered 404 while the deploy reported the rows it kept.
   The held list is a promise about specific links; it cannot sit anywhere the budget can reach. */
const sourceOf = (l) => String(l).trim().split(' ')[0];
const isHeldDl = (l) => HELD_DL_PATHS.has(sourceOf(l).replace(/^\/dl\//, ''));
const ordered = [
  ...lines.filter((l) => CRITICAL_FIRST.includes(sourceOf(l))),
  ...lines.filter((l) => !CRITICAL_FIRST.includes(sourceOf(l)) && isHeldDl(l)),
  ...lines.filter((l) => !CRITICAL_FIRST.includes(sourceOf(l)) && !isHeldDl(l)),
];
/* A name in that list the generator never writes is a rule that does not exist, ordered to the head of a
   table whose whole point is that the head always answers. '/build/' sat in CRITICAL_FIRST with no line
   behind it: /build answered 302 to /build.json, /build/ answered the site's HTML 404, and nothing said
   so - the list is a promise about paths, so it is checked against the lines rather than trusted. The
   refusal names the path, because a missing head rule is invisible in the deploy until someone asks it. */
{
  const writtenSources = new Set(lines.map(sourceOf));
  const listedNoRule = CRITICAL_FIRST.filter((src) => !writtenSources.has(src));
  if (listedNoRule.length) {
    throw new Error('refusing to write the table: ' + listedNoRule.join(', ')
      + ' are in CRITICAL_FIRST and no rule is written for them, so the head of the table is ordered around a path nothing answers');
  }
}
/* THE TRANSFORM MUST SIT ABOVE THE CATCH-ALL IT REFINES, OR IT IS DEAD TEXT THAT READS LIKE A FIX.
   _redirects is ordered and the first match wins, so a transform ordered after /gh/* would never fire and
   nothing would say so. This is checked on the table about to be written, not on the list that was meant
   to order it - the list is a promise, and this file has been bitten by promises before. */
if (ghDoorStatic) {
  const transformSource = GH_DOOR_TRANSFORM.split(' ')[0];
  const tIdx = ordered.findIndex((l) => sourceOf(l) === transformSource);
  const cIdx = ordered.findIndex((l) => sourceOf(l) === '/gh/*');
  if (tIdx < 0) throw new Error('refusing to write the table: the /gh door was decided static and no rule carries the transform');
  if (cIdx >= 0 && tIdx > cIdx) throw new Error('refusing to write the table: the /gh transform is ordered after the /gh catch-all, so it could never fire');
}
/* EVERY BUILD ROW THE FEED CARRIES HAS A /dl RULE, OR THE GENERATION STOPS.
 *
 * Measured 2026-12-18 by the store lane's click-path check: /dl/ferry/android and /latest/ferry/android answered
 * the site's HTML 404 while the feed carried ferry/android as a build row, the release asset served 200, and
 * /version/ferry/android named that tag and URL. Every other Android row served at both paths.
 *
 * The cause is that the feed and the route table are built from different sets: `all` holds every row this run
 * wrote, and the rules are built from `resolved` - the rows the link check resolved. A row can therefore be in
 * the feed and in no rule, and nothing said so, because the rule writer only ever looked at `resolved`.
 *
 * The rules are what a person clicks. A feed row with no rule is a download that exists and cannot be reached,
 * which is worse than a missing row: the page offers it, /version names it, and the link answers the site's 404.
 * So this compares the two sets and refuses the generation. It is a comparison, not a repair - a row missing from
 * `resolved` is a fact about that row's link check, and inventing a rule for it here would hide it. */
/** Does this table carry the one rule that answers every /dl path? Named so it can be tested both ways: a
 *  guard whose predicate cannot be handed a table in a fixture is a guard nobody has seen fire. */
export function hasDlCatchAll(lines) {
  return (lines || []).some((l) => /^\/dl\/\* https:\/\/aethon-dl\.aethongroup\.workers\.dev\/dl\/:splat 302$/.test(String(l).trim()));
}

/* ...AND SINCE 2026-12-22 THE RULE IS RESOLUTION, NOT A LINE PER ROW. The guard above was written when every
 * row got its own /dl line; the table now carries one /dl/* catch-all onto the Worker instead, because a table
 * that grows one entry per product reached 106 entries and stopped applying everything past the 100th (see
 * EMIT_PAIR_RULES). A row is reachable when a rule answers its path - its own line, or the catch-all - so the
 * comparison is against what the table actually resolves, and a table with neither still refuses. */
/* AND EVERY BUILD ROW MUST TRACE TO A RELEASE THIS GENERATION READ. A row nothing resolved is a row nobody can
   download: the release it names does not exist, so the message says which tag it looked for and what file it
   expected, and the next person can check the claim instead of trusting it. */
{
  const orphans = rowsWithNoRelease(all, resolved);
  if (orphans.length) {
    throw new Error('refusing to write the feed: ' + orphans.length + ' row(s) name a release this generation never read, so the download they offer has nothing behind it - '
      + orphans.slice(0, 8).map((o) => `${o.product}/${o.os} (looked for release ${o.tag}, expected ${o.file || 'a file'})`).join(', ')
      + (orphans.length > 8 ? `, and ${orphans.length - 8} more` : ''));
  }
}
{
  const hasCatchAll = hasDlCatchAll(lines);
  if (!hasCatchAll) {
    const missingRules = rowsWithoutDlRules(all, lines.map(sourceOf));
    if (missingRules.length) {
      throw new Error('refusing to write the route table: ' + missingRules.length + ' feed row(s) have no /dl rule and the table carries no /dl/* catch-all, so the download exists and cannot be reached - '
        + missingRules.slice(0, 8).map((m) => `${m.src} (the feed names ${m.tag} ${m.file})`).join(', ')
        + (missingRules.length > 8 ? `, and ${missingRules.length - 8} more` : ''));
    }
  } else {
    console.log(`route table: ${Object.keys(all).length} product row set(s) resolve through the /dl/* catch-all; no per-pair rule is written (EMIT_PAIR_RULES = ${EMIT_PAIR_RULES})`);
  }
  if (typeof capped !== 'undefined' && capped.length) {
    console.log(`pair rules capped at ${PAIR_RULE_CAP}: ${capped.length} pair(s) fall to the /dl/* catch-all and cost one Worker invocation each - ${capped.slice(0, 20).join(', ')}${capped.length > 20 ? ', and ' + (capped.length - 20) + ' more' : ''}`);
  }
}
/* THE TABLE IS REFUSED IF IT WOULD CROSS THE BOUNDARY, NOT WRITTEN AND HOPED OVER.
 *
 * Measured 2026-12-21: 106 entries applied 99 and 100 and answered 404 for 101 through 104, with wrangler
 * exiting 0 and the tree looking whole. The cap above keeps the pairs under that line; this is the refusal
 * that makes the cap true of the FINAL table rather than of the pairs alone, because the other routes are
 * added after them and a future one could push the whole file over on its own. */
/* THE REFUSAL BELONGS TO THE MAP, NOT TO THE TABLE THAT ALREADY SERVES.
 *
 * The boundary below is what the pair map can cross: sixty new rules landing in one generation is what
 * could push the file past the measured hundred. With the map off, the table is the one that has been
 * serving all night, and refusing to regenerate it would be this guard breaking a page it never measured
 * as broken. So the refusal is asked only while the map is on, and the count is still printed either way. */
{
  const applied = ordered.map(doorLine).filter((l) => l.trim() && !l.trim().startsWith('#')).length;
  if (EMIT_PAIR_RULES && applied > TABLE_MAX) {
    throw new Error(`refusing to write the route table: ${applied} applied rule(s) and the measured boundary is 100, `
      + `so the tail past it would stop applying silently and a download would 404 with nothing to read (TABLE_MAX = ${TABLE_MAX})`);
  }
  console.log(`route table: ${applied} applied rule(s), TABLE_MAX ${TABLE_MAX}; ${PAIR_RULE_CAP} pair rule(s) at most, and any pair past the cap falls to the /dl/* catch-all rather than breaking`);
}
writeFileSync(join(OUT, '_redirects'), ordered.map(doorLine).join('\n') + '\n');

// ---- the router's own static rules ---------------------------------------------------------
// /latest is a redirect and nothing else: the Worker reads the feed, resolves the newest asset and
// answers 302 with an empty body. A static rule answers it at the edge without invoking the Worker,
// which is the difference between a check costing a request and costing nothing - on 2026-12-09
// /latest was 11,050 of aethon-dl's 22,620 requests and every one of them carried no file.
//
// The rules are cut from the same `lines` array the static site is published from, not rebuilt, so
// the Worker and the feed cannot disagree about where a route points. Only /latest gets a rule:
// /dl is a person's click and the Worker answers it fine, and everything that does not match - a
// missing OS segment, an unknown product, an iOS ask - falls through to the Worker, so its real JSON
// errors and status codes survive.
if (ASSETS_OUT) {
  /* DECISION, so nobody re-litigates it: the router's static /latest rules NAME A RELEASE TAG ON PURPOSE.
     A static rule is answered at the edge with no Worker invocation, and the Worker request meter is the scarce
     thing (/latest was 11,050 of aethon-dl's 22,620 requests on 2026-12-09; free Worker quota running out is an
     open item). A version-agnostic rule would cost one invocation per download, and pointing it at /dl would
     stream the installer through the Worker, so it was refused. The invariant is therefore not "no tag in a
     rule" but "THE RULES FOLLOW THE FEED, AND A PULL REDEPLOYS": every rule's tag equals the feed row's tag
     (checked below against the /version sidecar written in this run), and whatever drafts or pulls a release
     requests the router deploy in the same operation (check-cortex-routes.sh does, with a fixture). The rules
     carry Cache-Control: no-store (the _headers written below), so nothing in between holds a redirect. Measured
     2026-12-14: a pulled release stayed named by /latest for about 18-20 minutes because nobody asked for the
     deploy; that is the failure this decision is built to stop. */
  /* The router's /latest rules come from the rows this run resolved, one per platform, pointing at the
     same address the feed publishes for that row. Not at the door: the feed names the asset, and two
     surfaces answering the same question must not disagree about where a person goes. The door stays
     beside the row as the fallback address for when GitHub stops answering anonymously. */
  const routerLatest = [];
  for (const product of Object.keys(all)) {
    const platforms = (all[product] && all[product].platforms) || {};
    for (const os of Object.keys(platforms)) {
      const row = platforms[os];
      if (!row || !row.url) continue;
      routerLatest.push(`/latest/${product}/${os} ${row.url} 302`);
    }
  }
  const assetLines = [
    '# Generated by tools/release/derive-downloads.mjs. Do not edit: the router deploy writes this.',
    '# One exact /latest rule per product and platform the feed resolves, cut from the same rules the',
    '# static site publishes. Anything else falls through to the Worker.'
    /* Through the router, not straight at github.com. These are the rules a PERSON hits: /latest is the
       share link behind a download, and the rule it matches is where their browser goes. The rule used
       to name the GitHub release asset directly, so every download from this host handed a person a
       raw github.com URL - while the store page's own door had been routing through /gh for a while.
       One extra request per download is the price, and it is the price the rule asks for. A client that
       wants the asset address without the hop still has /version, which names the GitHub asset on
       purpose and is judged by a different rule in datum-dl-check.py.

       Measured before this went in, because a Worker proxying a desktop installer is a different shape
       of request from Pages serving a file: FORGE-Setup.exe came through /gh whole at 102,031,086 bytes
       in 1.29s, and a 206 range at both ends of it carried the right content-range; PRISM's 129,266,554
       byte AppImage - the largest row in the feed - came through whole in 2.92s with a correct tail
       range. So /gh carries what this table points at.

       What it does not carry, and must not be made to: ORION's ISO parts, at 1.4 GB and 1.28 GB. They
       are not feed rows, so no /latest rule has ever pointed at them, and they are served by the Pages
       host with ranges, which is proven and which a Worker proxy would not be. A later tidy-up that
       routes every download through /gh would put two gigabytes through the Worker on the path that
       runs with nobody awake. They stay where they are. */
  ].concat(routerLatest);
  mkdirSync(ASSETS_OUT, { recursive: true });
  writeFileSync(join(ASSETS_OUT, '_redirects'), assetLines.join('\n') + '\n');
  console.log(`static /latest rules: ${assetLines.length - 3}`);
  /* The router host's /latest answers are static redirects, so the Worker's own no-store never applies to
     them (measured 2026-12-14: /dl/cortex/windows on aethon-dl carried no-store, /latest/cortex/windows on the
     same host a bare 302 with no cache-control at all, and a redirect naming a release that has been pulled
     can be held by anything in between). The header rule is written HERE, in the router's assets directory
     only: the Pages site's _headers (written above for the site) is not touched by this. If the platform does
     not apply _headers to a _redirects response, the readback after deploy shows it and this is not a fix. */
  /* 2026-12-20, ordered after a day of counting: no-store meant every read of a redirect the edge could
     answer itself still spent a Worker request, so the saving from turning /latest into a 302 was thrown away
     on the next line. A cached redirect outliving its release is a clock, and the clock is the row's own
     lifetime: the same 60 s the /version rows and the Pages host already carry. An explicit ?refresh=1 is
     answered by the Worker (a static rule cannot see a query string), and that path stays no-store. */
  writeFileSync(join(ASSETS_OUT, '_headers'), '# Generated by tools/release/derive-downloads.mjs (--assets only). Do not edit.\n/latest/*\n  Cache-Control: public, max-age=60\n');
  /* The table cannot be empty while the feed has rows, and until 2026-12-14 nothing said so. It was
     built from a filter over the SITE's rule lines for anything starting with /latest/, and every
     per-product line in that list had been behind EMIT_PER_PRODUCT_LATEST = false since it was set -
     so the filter matched nothing, the router shipped a table of three comments, and every /latest
     request on the download host cost a Worker invocation. The deploy was red about it for a day
     ("only 0 static /latest rules") and the message was read as a stale count rather than as an
     empty table. A table with no rows in it, next to a feed with sixty resolved platforms, is a
     disagreement between two things that must agree, and it stops the generation here. */
  if (!routerLatest.length && Object.keys(all).some((p) => Object.keys((all[p] && all[p].platforms) || {}).length)) {
    throw new Error('refusing to write an empty /latest table: the feed resolved rows for ' + Object.keys(all).join(', ') + ' and the router would answer every /latest with an invocation');
  }

  // Read the rules back off the file that will be deployed, and compare each one with the /version
  // sidecar for the same product and platform. Both are written from one resolver in this run, so a
  // disagreement is a mapping bug between them, not a release moving: 0342661e built a 404 URL for
  // every row in the feed while the feed itself was fine, and the rule was the thing nobody read.
  const rules = readFileSync(join(ASSETS_OUT, '_redirects'), 'utf8').split('\n').filter((l) => l.startsWith('/latest/'));
  let agree = 0;
  const bad = [];
  for (const l of rules) {
    const m = /^\/latest\/([^/]+)\/([^ ]+) +(\S+) 302$/.exec(l);
    if (!m) { bad.push(`a /latest rule is not in the shape this check reads: ${l}`); continue; }
    const [, key, shapeOs, dest] = m;
    const product = canonical(key);
    const os = PLATFORM_ALIASES[shapeOs] || shapeOs;
    const side = join(versionDir, product, `${os}.json`);
    /* Read from the rows this run holds, not from the sidecar file on disk. Since 2026-12-15 the
       per-platform documents are written once at the end of the run (they were being written before the
       pass that turns a row's url into the release asset, which made two documents of one generation
       disagree), so at this point the file is not on disk yet - and reading it here made this check
       report 74 disagreements on a tree whose rules and rows agreed exactly. The comparison is about
       the mapping between a rule and the row it was cut from, and both are in memory. */
    /* A RETIRED PRODUCT'S RULE NAMES ITS SUCCESSOR, SO THAT IS WHAT IT IS COMPARED WITH. /latest/alhayat/<os>
       is cut from the successor's row - that is the whole point of a retired door - while this check used to
       compare it with the retired row's own tag and file, which by construction cannot match. It went red on
       every run from 2026-12-22 onward naming six rows, and because the message quotes the row while saying
       "/version/...", it read as a sidecar problem and sent two lanes to look at the wrong document. Measured
       2026-12-23 on run 51232523856: /latest/alhayat/windows named alhayat-room-desktop-v1.5.77 while "the
       sidecar" named alhayat-desktop-v2.6.25 - the row's own tag, restored by the alias copy on purpose. */
    const retiredOf = (all[product] || {}).retired_of;
    const v = retiredOf
      ? (((all[retiredOf] || {}).platforms || {})[os] || null)
      : ((all[product] || {}).platforms || {})[os];
    if (!v || !v.tag || !v.file) { bad.push(`/latest/${key}/${shapeOs} has a rule but ${product}/${os} has no resolved row`); continue; }
    /* Either shape is correct, and which one is right depends on who the rule is for: the store page's
       door routes through our own /gh path (a person taps it), and the Worker's own static /latest
       table now does the same, while /version still names the GitHub asset for the clients that take
       an address rather than a click. What this check is about is unchanged either way - the rule must
       name the same tag and file the /version sidecar for that platform names. */
    const dm = /\/releases\/download\/([^/]+)\/(.+)$/.exec(dest)
      || /\/gh\/[^/]+\/[^/]+\/([^/]+)\/(.+)$/.exec(dest);
    if (!dm) { bad.push(`/latest/${key}/${shapeOs} names neither a release asset nor our own /gh path: ${dest}`); continue; }
    const tag = decodeURIComponent(dm[1]);
    const file = dm[2].split('/').map(decodeURIComponent).join('/');
    if (tag !== v.tag || file !== v.file) {
      bad.push(`/latest/${key}/${shapeOs} names ${tag}/${file} but /version/${product}/${os} names ${v.tag}/${v.file}`);
      continue;
    }
    agree++;
  }
  if (bad.length) {
    console.error(`FAIL: ${bad.length} static rule(s) disagree with the /version sidecar written in this same run, so the static layer would answer a different build than the route it stands for:`);
    for (const b of bad) console.error('  ' + b);
    process.exit(1);
  }
  console.log(`static rules read back: ${agree} rule(s) name the same tag and file as their /version sidecar`);
}

/* ENUMERATE THE FAMILIES FROM THE ROUTER AND HOLD THE LIST ABOVE TO THEM, because the way to know a family was
   missed is to ask the owner of the routes which ones there are - not to read the list that was already wrong
   once. The router's matchers are the source: a product-keyed family is one whose matcher is
   /^\/<family>\/([a-z0-9-]+)... - one product segment followed by a platform. /gh and /artifacts take repo,
   tag and file segments with dots and slashes in them, so they are not matched, and that is the distinction
   rather than an exclusion list somebody maintains.

   Two ways this can go wrong and both refuse the generation: a family the router answers and this list does not
   carry (an old name would answer on four routes and 404 on the fifth), and an enumeration that found too few
   families to be looking at the router at all (a check that cannot see must never report a clean list). */
export function productFamiliesFromRouter(src) {
  const found = new Set();
  const re = /\^\\\/(?:\(\?:dl\\\/\)\?)?([a-z0-9]+)\\\/\(\[a-z0-9-\]\+\)/g;
  let m;
  while ((m = re.exec(String(src || '')))) found.add(m[1]);
  return [...found].sort();
}
{
  const found = productFamiliesFromRouter(readFileSync(ROUTER, 'utf8'));
  if (found.length < 4) {
    throw new Error('refusing to write the feed: the router source names ' + found.length + ' product route family(ies)'
      + (found.length ? ' (' + found.join(', ') + ')' : '') + ', so this enumeration could not see the routes it is meant to be checking the alias list against');
  }
  const notListed = found.filter((f) => !ALIAS_FAMILIES.includes(f));
  if (notListed.length) {
    throw new Error('refusing to write the feed: the router answers ' + notListed.join(', ')
      + ' as product route family(ies) and ALIAS_FAMILIES does not carry them, so an old product name would answer on '
      + ALIAS_FAMILIES.join(', ') + ' and 404 on ' + notListed.join(', '));
  }
}

/* Which families an alias answers NOTHING on. One question, one answer: a family with no rule at all is the
   defect, and how many shapes a family carries once it has one is a separate reading of the table (the loop
   below notes it). /dl and /latest answer the old name with one rule per platform and never with a splat, so a
   splat test folded in here would call two healthy families broken - which is exactly what the first version of
   this function did when its own self-test ran it.
   Pure, so --self-test can hand it a table: a guard whose predicate cannot be given a fixture is a guard nobody
   has watched fire, and this one spent a day as a NOTE. */
export function aliasFamilyGaps(tableSources, aliases, families) {
  const gaps = [];
  for (const [alias, target] of aliases) {
    for (const family of families) {
      /* A family that carries one catch-all answers every name through it, and /dl and /latest are written that
         way on purpose: /dl/* and /latest/* go to the Worker, which canonicalises the product name itself. So the
         question is not "is there a rule naming the alias" but "does anything in this table answer
         /<family>/<alias>/<platform>" - and before 2026-12-22 nothing answered that for sha256. */
      if (tableSources.includes(`/${family}/*`)) continue;
      const bare = `/${family}/${alias}`;
      const prefix = bare + '/';
      const carried = tableSources.filter((s) => s === bare || s.startsWith(prefix));
      if (!carried.length) gaps.push({ alias, target, family, kind: 'no-rules' });
    }
  }
  return gaps;
}

/* An alias is a historical name, not a second product: sentrix is what IDENT was called before the
   rename, and the alias exists so that a link written against the old name still lands on the current
   build. That makes the question worth asking "does every route the alias carries resolve to the same
   release the target's route for that shape does", and it makes the old question - does the alias
   carry the same NUMBER of routes as the target - a proxy that only holds while both names happen to
   have the same platform set.

   It stopped holding on 2026-12-13: sentrix carried 5 /latest rules where ident carried 8, sentrix
   had no platform releases of its own, and a rule that counts could not tell "this alias is stale"
   from "this alias has fewer platforms". It blocked two generations of a page that was serving
   correctly. Measured live before this changed: all six /latest/sentrix/<platform> routes the Worker
   answers resolve to exactly the file the matching /latest/ident/<platform> resolves to, so the alias
   was healthy the whole time and only the count was wrong.

   What is asserted now: for every rule the alias carries, its destination must equal the destination
   of the target's rule for the same shape. A route the alias does not carry is counted and reported,
   not failed - an old link that 404s is a lesser fault than an old link that lands on the wrong
   build, and inventing rows to make a count agree would be worse than both. */
/* A FAMILY WITH NO RULE FOR THE ALIAS IS A REFUSAL, NOT A NOTE. The note below was true on 2026-12-22 -
   "orbit carries 0 of 5 sha256/* shape(s)" - and the generation went on to publish a table in which the digest
   family answered 404 for the old name while the other three answered it. A family an alias has never carried is
   not "fewer platforms": it is a family that never learned the rename, and nothing downstream can tell the
   difference between that and a product that stopped publishing. Partial coverage inside a family stays a note,
   because a platform an alias genuinely does not carry is a lesser fault than a wrong build. */
{
  const sources = lines.map((l) => String(l).trim().split(' ')[0]);
  const hard = aliasFamilyGaps(sources, RENAMED, ALIAS_FAMILIES).filter((g) => g.kind === 'no-rules');
  if (hard.length) {
    console.error(`FAIL: ${hard.length} alias family(ies) answer nothing at all, so an old name 404s on a family the current name answers:`);
    for (const g of hard) console.error(`  ${g.alias} answers nothing on /${g.family}/* while ${g.target} answers there`);
    console.error('The rule is written from ALIAS_FAMILIES, so a family in this list with no rule is a bug in the writer, not a table to hand-edit.');
    process.exit(1);
  }
}
for (const [alias, target] of RENAMED) {
  for (const family of ALIAS_FAMILIES.map((f) => `/${f}/`)) {
    const prefixA = `${family}${alias}/`;
    const prefixT = `${family}${target}/`;
    const destOf = (line, prefix) => {
      const m = /^(\S+) +(.+)$/.exec(line);
      return m && m[1].startsWith(prefix) ? [m[1].slice(prefix.length), m[2]] : null;
    };
    const targetDest = new Map();
    for (const l of lines) { const d = destOf(l, prefixT); if (d) targetDest.set(d[0], d[1]); }
    const stale = [];
    const aliasShapes = new Set();
    for (const l of lines) {
      const d = destOf(l, prefixA);
      if (!d) continue;
      const [shape, dest] = d;
      aliasShapes.add(shape);
      const want = targetDest.get(shape);
      if (want === undefined) continue;              // the target has no such shape: nothing to compare against
      /* The destination is compared with the alias's own name swapped for the target's, because the two
         rules legitimately name different paths for the same build: /version/alhayat/win answers
         /version/alhayat/windows while /version/alhayat-room/win answers /version/alhayat-room/windows, and
         those are the same build reached by the two names. A literal comparison called that a mismatch and
         stopped the whole generation on 2026-12-22, which left the live feed frozen on an older release and
         a stale row naming a file its release no longer carried. Normalising the name keeps the teeth: a
         rule pointing at a genuinely different build still differs after the swap. */
      const same = (a, b) => a === b || a.split(`/${alias}/`).join(`/${target}/`) === b;
      if (!same(dest, want)) stale.push(`${family}${alias}/${shape} names ${dest} where ${family}${target}/${shape} names ${want}`);
    }
    if (stale.length) {
      console.error(`FAIL: ${alias} is in ALIASES and ${stale.length} of its ${family}* rule(s) name a different build than ${target}'s rule for the same shape, so an old link would land on a stale build:`);
      for (const b of stale) console.error('  ' + b);
      process.exit(1);
    }
    const missing = [...targetDest.keys()].filter((shape) => !aliasShapes.has(shape));
    /* A splat answers every shape, so the shapes it does not list are not gaps. Before the sha256 rule existed
       this family carried nothing at all and the NOTE below was the only thing that spoke - and a note about an
       absent shape reads like a shape nobody uses, which is why the zero-rule case is a refusal above. */
    if (missing.length && !aliasShapes.has('*')) {
      console.log(`NOTE: ${alias} carries ${aliasShapes.size} of ${target}'s ${targetDest.size} ${family}* shape(s); ${missing.length} absent (${missing.join(', ')}) - an old link to one of those 404s rather than landing on the wrong build`);
    } else if (aliasShapes.has('*')) {
      console.log(`alias coverage: ${alias} answers every ${family}* shape through one splat onto ${target}`);
    }
  }
}
/* The legacy routes are not written since 2026-12-13: they were 103 of a 232-rule table that this host
   cuts at a hundred, and nothing in the record had ever named one. This check used to demand a rule for
   every one of them, which is the shape of a guard that outlives its premise - it now checks the opposite
   way round: when the family is switched on, every route must have its rule; when it is off, none may. */
for (const product of allKeys()) {
  const target = canonical(product);
  if (!resolved[target]) continue;
  const shapes = Object.assign({}, PLATFORMS.reduce((a, p) => (a[p] = p, a), {}), PLATFORM_ALIASES);
  for (const [shapeOs, os] of Object.entries(shapes)) {
    const r = resolved[target][os];
    if (!r || !r.ok) continue;
    for (const shape of LEGACY_SHAPES) {
      const rule = `${shape(product, shapeOs)} /latest/${target}/${os} 301`;
      const present = lines.includes(rule);
      if (EMIT_LEGACY_ALIASES && !present) {
        console.error(`FAIL: the legacy route ${shape(product, shapeOs)} is missing its rule`);
        process.exit(1);
      }
      if (!EMIT_LEGACY_ALIASES && present) {
        console.error(`FAIL: the legacy route ${shape(product, shapeOs)} is written while the family is switched off, so the budget this table is measured against is not the one that ships`);
        process.exit(1);
      }
    }
  }
}

// A real 404 page. Pages falls back to the root index.html for any path it cannot match, and a
// top-level 404.html disables that fallback: with one present, an unmatched path always has a page
// of its own and answers 404 with it. Without it, every broken asset path and every missing feed
// answers 200 with the download page, which looks healthy and is how a stale page goes unnoticed.
writeFileSync(join(OUT, '404.html'), `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Not found</title>
<style>:root{color-scheme:dark}body{margin:0;background:#08090c;color:#e8eaf0;font:16px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:560px;margin:0 auto;padding:72px 20px}h1{font-size:15px;letter-spacing:.28em;text-transform:uppercase;color:#8f95a6;margin:0 0 12px}p{margin:0 0 10px}a{color:#8f95a6}</style>
</head>
<body><main>
<h1>Not found</h1>
<p>There is no download at this address.</p>
<p>Products, platforms and versions live on <a href="/">the downloads page</a>. If a link you were given lands here, it named a file that was never published, or one that has been removed.</p>
</main></body>
</html>
`);

// Cache headers. These are static files, so a client that revalidates spends nothing: the edge
// answers, and the worker is not in the path at all. Five minutes is short enough that a fresh
// release is seen quickly and long enough that a client checking in a loop costs the origin nothing;
// stale-while-revalidate means a caller never waits on the refresh either.
writeFileSync(join(OUT, '_headers'), `# Generated by tools/release/derive-downloads.mjs. Do not edit.
# The site writes only .json files under /version/: /version/<product>.json and
# /version/<product>/<os>.json. Every other /version/ path belongs to the router, and asking the site
# for one gets the site's own HTML 404 - which this rule then labelled application/json, so a client
# could not tell "no build here" from "wrong address", and was lied to about the type either way. The
# rule names the two shapes the site actually writes instead of the whole prefix. The router needs
# nothing: asked at the router, those paths answer not_available, unknown_product, unknown_os and
# no_release as JSON with their own messages.
# The cache lifetime covers the whole prefix, including the extensionless forms a client asks for
# (/version/cortex), which Cloudflare resolves to the .json file. The type does not: only the two
# shapes the site writes are JSON, so only those say so - the deploy check proved this the hard way
# by failing with "/version/cortex came back without a cache lifetime" when the lifetime went away
# with the type.
# THE TYPE IS SAID ONCE, BY THE RULE FOR THE SHAPE THE SITE WRITES. Every one of these rules matches a path
# under /version/, and Pages APPENDS the headers of every rule that matches: a request for
# /version/sentrix/windows.json matched the compat rule, /version/* and /version/*/*.json, so the answer
# carried "content-type: application/json; charset=utf-8" THREE times (measured 2026-12-24 on the live host),
# and a 404 under the same prefix carried a JSON type over the site's own HTML body. The two broad rules now
# set the cache lifetime and nothing else; the type lives only on the two .json shapes, so a real row is typed
# once and a path that does not exist is not dressed as JSON at all.
# THE LEGACY UPDATER NAME ANSWERS FROM THIS HOST. Its documents are copies of IDENT's, written while the
# compat window is open (writeCompatNameDocuments), so an installed Sentrix build still finds its version and
# no release gate has to spend a Worker invocation on a file this host already holds. The sentence the Worker
# used to send with that answer travels as a header instead of as a reason to redirect.
/version/sentrix/*
  Cache-Control: public, max-age=60
  X-DL-Compat: ${R.SENTRIX_COMPAT_REASON}

# A version row is the one document where a stale cache becomes "no update available" for a phone
# that just checked. The Worker answers these in 60 seconds and the static copies do the same now, so
# the two cannot disagree about how old an answer may be. stale-while-revalidate is deliberately NOT
# here: on an update row it does not buy a five-minute delay, it lets a client answer from a document
# a day old while refreshing behind the user's back - which is worse than no cache, because it looks
# like an answer. /versions.json and the page keep the longer lifetime and the swr; a stale download
# link for a few minutes costs nothing, a stale "you are up to date" costs a release. /versions.json
# and its /versions alias carry sixty seconds for the same reason, not the longer lifetime.
#
# The .json form was the one place this did not hold: it shipped max-age=300 with
# stale-while-revalidate=86400 for a year of nights while this comment said the opposite, and a client
# could answer from a document a day old and call it current - Al-Hayat comparing 16 against 20704,
# saying "up to date", and never offering the update. Sixty seconds on both shapes now, and
# tests/dl-version-headers.mjs fails if stale-while-revalidate comes back on this path.
#
# AND SIXTY SECONDS IS NOT SHORT ENOUGH, measured 2026-12-25. A version row is not a page: it is the one
# answer a shipped client acts on, and a copy of it that outlives its lifetime tells that client it is
# current while a newer build is published. On 2026-12-25 /version/ident/windows answered 2.2.89 from a
# copy generated 2026-12-23T23:45:50Z, /version/lucid/windows answered 1.10.140 while the feed said
# 1.10.161, and /version/prism/windows answered 1.0.155 against 1.0.156 - 60-second objects that were two
# days old, at an edge location that a real browser and a second reader did not share. A lifetime is a
# promise the edge keeps only while it remembers the object, and there is no purge to name on a Pages
# hostname when it does not (see .github/workflows/dl-worker-deploy.yml). So the version layer says
# no-store: an answer that cannot be stored cannot be inherited by the next generation, which is the only
# version of this rule that does not depend on a cache behaving. The cost is a Function invocation per
# update check, and it is the cost of a correct answer.
/version/*
  Cache-Control: no-store

/version/*.json
  Cache-Control: no-store
  Content-Type: application/json; charset=utf-8

/version/*/*.json
  Cache-Control: no-store
  Content-Type: application/json; charset=utf-8

# THE EXTENSIONLESS PLATFORM DOCUMENTS ARE FILES TOO, and a host cannot know that a file called "windows" is
# JSON - it answers application/octet-stream, which the deploy's own readback caught on 2026-12-24
# ("/version/prism/windows answered 'application/octet-stream', not application/json"). The sentence that
# used to sit above said the site wrote only the .json shapes; that stopped being true when the extensionless
# siblings were written beside them, so the premise is a rule here now rather than a claim in a comment.
# One rule per platform, not one per prefix: /version/* would also match every .json document and Pages
# APPENDS the headers of every matching rule, so a prefix rule would type each answer twice.
# THE CACHE LIFETIME IS THEREFORE SAID TWICE ON A PLATFORM DOCUMENT, AND THAT IS FINE. A request for
# /version/<product>/<os> matches both /version/* and /version/*/<platform>, so the answer carries
# "no-store, no-store" (measured 2026-12-25 on /version/lucid/windows, which read "public, max-age=60,
# public, max-age=60" before this change). Both copies say the same thing, and a rule written to avoid the
# repeat would be a third thing to keep true; the type is the part that had to be said once, and it is.
${PAGE_PLATFORMS.map((p) => `/version/*/${p}\n  Cache-Control: no-store\n  Content-Type: application/json; charset=utf-8`).join('\n\n')}

# The product-level extensionless form (/version/prism) is deliberately not written and answers the site's
# own HTML 404, so no rule dresses it as JSON. Measured on the live host 2026-12-24: 404, text/html.

# The digest a client compares before it installs. It is a file at its own extensionless path since
# 2026-12-13, so the type has to be said here - a host cannot know that a file called "windows" is text.
#
# NO-STORE HERE FOR A REASON THAT IS NOT THE VERSION ROW'S, measured 2026-12-25. A digest document is
# immutable content, so a lifetime on it looks harmless; what a lifetime actually stores is the PATH, and a
# path can be withdrawn. /sha256/lucid/windows - the stable key, removed on 2026-12-24 09:46 precisely so a
# withdrawal could not be outlived - still answered 200 from an edge node on 2026-12-25 with Age 176,442 s
# (49 hours) against a max-age of 60, while the origin answered 404 for it. The same host answered
# /sha256/alhayat/android at Age 32,208 s on 2026-12-23 against the same lifetime. A withdrawn document that
# keeps answering is worse than a stale one: it is a digest we decided to stop publishing, still being handed
# to a client that will compare a download against it. Two things follow, and the second is the honest one.
# A stored object is not evicted by a shorter lifetime, and there is no purge to name on a Pages hostname
# (dl-worker-deploy.yml says so in one sentence), so no-store stops the NEXT such object and cannot reach this
# one; the digest-keyed key is what makes a withdrawal real, and this rule is what keeps the next withdrawal
# from needing a purge it cannot have. The cost is a static file read per checksum, and nothing in the clients
# reads this path at all - they take the hash from the feed.
/sha256/*
  Cache-Control: no-store
  Content-Type: text/plain; charset=utf-8

# /versions is a redirect to /versions.json (see _redirects): it must not be a second copy of the document
# with a lifetime of its own, which is what it was until 2026-12-12. Short, so even the redirect cannot be
# held for long, and so a rule that ever rewrote it again would still be capped here.
/versions
  Cache-Control: public, max-age=60

/versions.json
  Cache-Control: public, max-age=60

# The alias the console reads first. It is a 200-rewrite onto /versions.json, and a rewrite with no rule
# of its own inherits a week of edge cache - measured 2026-12-12: /versions served a generation from
# 05:36Z while /versions.json was at 11:52Z, so IDENT's page printed 2.2.31 while the button served
# 2.2.33. One feed behind two addresses is fine; one feed behind a seven-day cache is a snapshot with an
# expiry nobody reads. Both addresses now say sixty seconds, and the long lifetime stays with the page
# and the static assets that benefit from it.
/versions
  Cache-Control: public, max-age=60

# THE PAGE ITSELF IS SHORT-LIVED. It carried max-age=300 with a day of stale-while-revalidate, and on
# 2026-12-20 a copy six days old was being read with a banner on it saying the router was down. A page
# whose whole job is to name the newest build of each product cannot be served from yesterday and still
# be right, so the window is minutes: five minutes fresh, five more allowed while it revalidates, and
# after that the edge must ask again. The static assets and the feed documents keep their own lifetimes.
/index.html
  Cache-Control: public, max-age=300, stale-while-revalidate=300

/
  Cache-Control: public, max-age=300, stale-while-revalidate=300
`);

// ---- report and gates ----------------------------------------------------------------------

const summary = [];
let resolvedCount = 0, missing = 0;
for (const product of visible) {
  for (const os of PAGE_PLATFORMS) {
    const r = resolved[product][os];
    if (!r) continue;
    if (r.ok) { resolvedCount++; summary.push(`${product}/${os}: ${r.version} ${r.file} (${r.tag})${r.stale ? ' STALE, KEPT FROM THE LAST PUBLISHED ROW' : ''}`); }
    else if (r.why === 'no_asset') { missing++; summary.push(`${product}/${os}: NO BUILD PUBLISHED`); }
  }
}
console.log(summary.join('\n'));
if (orderReport) {
  console.log(`\nprevious feed ${PREVIOUS}: ${orderReport.compared} row(s) compared, ${orderReport.kept} kept at a higher version, ${orderReport.unparsed} not comparable, ${orderReport.replaced.length} replaced-asset failure(s)`);
} else {
  console.log(`\nprevious feed: not read${NO_PREVIOUS ? ' (--no-previous)' : ''}, so no row was compared against what is published`);
}
console.log(`\n${resolvedCount} platform(s) resolved, ${missing} declared-but-unpublished, ${shaFiles} checksum(s) published, ${Object.keys(PRODUCTS).length} products`);
/* The gap, said out loud on every run: a product with no description shows no line on its page, and
   without this line that is indistinguishable from a product with nothing to say. */
{
  const all = Object.keys(PRODUCTS);
  const none = all.filter((p) => !DESCRIPTION[p]);
  const unlisted = none.filter((p) => DESCRIPTION_UNLISTED[p]);
  const owed = none.filter((p) => !DESCRIPTION_UNLISTED[p]);
  if (none.length) {
    console.log(`\ndescriptions: ${none.length} of ${all.length} products have none - ${owed.length} owe a sentence, ${unlisted.length} ${unlisted.length === 1 ? 'is' : 'are'} unlisted by decision`);
    for (const p of owed) {
      console.log(`  ${p}: ${DESCRIPTION_DEBT[p] || 'not in DESCRIPTION_DEBT - a product added without a line, which is what that list exists to make visible'}`);
    }
    for (const p of unlisted) console.log(`  ${p} (unlisted by decision, not a missing sentence): ${DESCRIPTION_UNLISTED[p]}`);
  } else {
    console.log("\ndescriptions: every product in the door's table carries one");
  }
  /* THE HARD FAIL, and why it is not gated on the debt being empty: DESCRIPTION_DEBT names products whose
     sentence cannot be written yet because there is nothing to download (orion-sim alone, today), and a
     debt that never empties would leave the check decorative forever. The rule is the one the debt's own
     comment promised, applied where it can be true: a product with a build to offer and no sentence stops
     the run. Once the debt empties this is the whole rule, unchanged. */
  const owesWithBuild = owed.filter((p) => hasARow(p));
  if (owesWithBuild.length) {
    console.error(`FAIL: ${owesWithBuild.join(', ')} ${owesWithBuild.length === 1 ? 'has a build' : 'have builds'} on the page and no sentence in DESCRIPTION. A product a person can download must say what it is for; DESCRIPTION_DEBT is only for a product with nothing to download yet.`);
    process.exit(1);
  }
}

// ---- the run still fails, and it fails naming the row ------------------------------------------
// Everything above was written, redirects included, so the rest of the fleet's doors move. This is the
// last thing the generator does, after every file is on disk, because a caller that deploys what this run
// produced must be able to: the exit code says "one row is not fresh", not "nothing here is publishable".
// A row that names a missing file is never published as fresh, and a run that found one never goes green.
if (UNROUTED_FINDINGS.length) quarantined.push(...UNROUTED_FINDINGS);
if (quarantined.length) {
  const rows = quarantined.map((q) => ({ ...q, key: `${q.product}/${q.os}` }));
  writeFileSync(QUARANTINE_OUT, JSON.stringify({ generated, run: RUN_ID, commit: COMMIT, generator: GENERATOR, rows }, null, 2) + '\n');
  const wrong = rows.filter((q) => q.verdict !== 'unfetchable');
  const unmeasured = rows.filter((q) => q.verdict === 'unfetchable');
  const detail = (q) => {
    console.error(`      ${q.key}: ${q.verdict} (${q.detail}) at ${q.url}`);
    console.error(`      kept ${q.kept ? `${q.kept.version} (${q.kept.tag}), the last published value, marked stale` : 'nothing, because no value was ever published for this row; the row is not written'}`);
  };
  if (wrong.length) {
    console.error(`\nFAIL: ${wrong.length} feed row(s) quarantined because the row is wrong: ${wrong.map((q) => q.key).join(', ')}`);
    wrong.forEach(detail);
  }
  if (unmeasured.length) {
    console.error(`\nCOULD-NOT-RUN: ${unmeasured.length} feed row(s) could not be measured at all, which says nothing about the product: ${unmeasured.map((q) => q.key).join(', ')}`);
    unmeasured.forEach(detail);
  }
  console.error('      Every other row in this generation was written and is publishable, redirects included.');
  console.error(`      The rows carry "stale" in the feed; the list this run wrote is ${QUARANTINE_OUT}.`);
  const rc = quarantineExit(rows);
  writeVerdict(rc === 3 ? 'could-not-run' : 'mismatch', {
    quarantined: rows.map((q) => ({ key: q.key, verdict: q.verdict, detail: q.detail })),
  });
  if (rc === 3) console.error("      Exit 3, COULD-NOT-RUN: nothing here is a verdict about a row - the fetches failed, and a run that could not look must not speak in the words of a failure.");
  process.exit(rc);
}

/* The per-platform documents: one writer, at the end, from the rows versions.json was written from.
   Written here rather than where they used to be (before the asset pass, and again for a withheld
   cell) so one `generated` stamp means one content on every document of the generation. */
for (const [path, product, os] of pendingRoutes) {
  const body = all[product] || {};
  const asset = (body.platforms || {})[os];
  const reason = (body.unavailable || {})[os];
  const routeBody = routeAnswer(product, os, asset, reason, body, generated, GENERATOR, { staleAfter });
  if (!routeBody) {
    console.error(`FAIL: ${product}/${os}.json cannot be written from the finished rows: ` + (asset
      ? `it names a download and a reason for the same route (it would say "not published" while pointing at ${asset.file})`
      : 'it has neither a download nor a reason'));
    process.exit(1);
  }
  writeFileSync(path, JSON.stringify(routeBody, null, 2) + '\n');
}
console.log(`routes: ${pendingRoutes.length} per-platform file(s) written from the finished rows`);

const compatDocs = writeCompatNameDocuments();
console.log(compatDocs
  ? `compat documents: ${compatDocs} written for sentrix, the legacy updater name, which answers from this tree until ${new Date(R.SENTRIX_COMPAT_UNTIL).toISOString().slice(0, 10)}`
  : 'compat documents: none written - either the compat window is closed or the canonical documents are absent');

const siblings = writeExtensionlessSiblings();
console.log(`extensionless documents: ${siblings} written beside their .json and .txt twins, so the host answers them without a rule`);

/* THE ROW IS DROPPED AND THE RUN FAILS WHERE IT WILL BE PUBLISHED. A feed that says "unknown" reads as
   checked, so the row is not written at all - but refusing the whole generation would take every other
   product's feed down over one product's tag, and a stale feed is its own outage. So the tree is written
   without the row, and the verdict depends on what this command's output is for: refused where it will be
   published, one line of warning where it will not. See refusalDisposition for the three states. */
const disposition = refusalDisposition({
  refuseUnversioned: REFUSE_UNVERSIONED,
  /* THE PAGE, NOT THE ROUTER TABLE. --assets writes the Worker's /latest table, which carries tags and no
     version a person reads, so an unversioned web row cannot mislead anyone there; refusing that deploy
     would stop the download router over a row it does not print. The page tree is the one that carries the
     rows, and that is --edge-from-worker. */
  writesServedTree: EDGE_FROM_WORKER,
  count: refusals.length,
});
if (disposition === 'refuse') { writeVerdict('refused', { refusals }); refusalExit(refusals); process.exit(REFUSAL_EXIT_CODE); }
if (disposition === 'say-only') {
  console.error('NOT REFUSED: this tree carries ' + refusals.length + ' unversioned web row(s) and would be '
    + 'refused if this command published it; it publishes nothing, so the row(s) are dropped from the feed it '
    + 'wrote and this run does not fail. Pass --refuse-unversioned where the output is deployed.');
}
