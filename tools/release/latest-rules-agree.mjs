#!/usr/bin/env node
// Does the edge answer the /latest rules the feed states?
//
// There were three copies of the truth tonight, and the third was answered before any code ran. The
// download document (datum-dl.pages.dev/versions.json) states a tag per product and platform; the router
// script answers /version from that document; and dl-worker-deploy.yml generates STATIC /latest rules from
// the feed into the Worker's public directory, which the edge answers without invoking the Worker at all.
// Those rules are a snapshot taken at router-deploy time, so a generation that publishes a new row leaves
// the edge answering the previous one - measured 2026-12-13: prism-android-v1.0.126 published, the document
// carried it, /version answered it, and /latest/prism/android still answered prism-android-v1.0.125 for
// twenty minutes because no router deploy had run since the generation.
//
// The rules stay: they are answered at the edge without a Worker invocation, and invocations are the
// resource that ran out today. What must change is that a generation is not finished until the edge answers
// what the feed says. This is the check that decides that, and it is deliberately a pure comparison with a
// self-test, so "the edge is behind" cannot be reported as agreement.
//
//   node tools/release/latest-rules-agree.mjs [--feed URL] [--router URL] [--json]
//   node tools/release/latest-rules-agree.mjs --self-test
//
// Exit 0 every row agrees, 1 a row's rule names a different tag, 3 could not measure (the feed or the edge
// could not be read, so nothing is claimed).
import { pathToFileURL } from 'node:url';

const PLATFORMS = ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel', 'android', 'web'];
const DEFAULT_FEED = 'https://datum-dl.pages.dev/versions.json';
const DEFAULT_ROUTER = 'https://aethon-dl.aethongroup.workers.dev';
/* WHO IS ASKING. A fetch with no User-Agent arrives at the worker as "node", so an hour of /latest traffic
   cannot be attributed to any script - measured 2026-12-21, 20,605 of 27,323 requests in one hour carried
   exactly that across 300 distinct /latest paths. This script asks the router one HEAD per product and
   platform, so it is one of the walkers and it has to say so. */
const UA = 'aethon-latest-rules-agree/1.0';


/* The tag a /latest answer names, from its Location. A rule at the edge answers a bare 302, and the
   redirect target has two shapes in service:
     /gh/<owner>/<repo>/<tag>/<file>              - the branded path the site's own links use
     /releases/download/<tag>/<file> on github.com - what the Worker answers today
   Both name the same fact. Reading only the /gh shape made every row look stale on run 49406301585
   (0 agree, 74 behind, each "answers nothing (HTTP 302)") while the edge was answering the right tag,
   because a reader that recognises one shape and calls the rest nothing reports a defect it invented.
   Anything of neither shape is still null, so an answer this check cannot read is never agreement. */
export function tagOfLocation(location) {
  const loc = String(location || '');
  const branded = /\/gh\/[^/]+\/[^/]+\/([^/]+)\//.exec(loc);
  if (branded) return decodeURIComponent(branded[1]);
  const release = /\/releases\/download\/([^/]+)\//.exec(loc);
  if (release) return decodeURIComponent(release[1]);
  return null;
}

/* What a Location looks like, for the log, and nothing it could be hiding. A row that reads "answers nothing"
   has a Location this file could not read a tag out of, and the log used to say only the status - so a
   uniform 74 of 74 (run 49505012930, 2026-12-15) could not name its own cause without a rerun. This prints
   the SHAPE: the scheme, the host, and each path segment either as itself when it is one of the fixed words
   the routes are made of, or as <seg> when it is anything else (a tag, a file name, a signed token). The
   query string and the fragment are never printed, only whether they were there. A shape is not a value: a
   signed URL's secret lives in its query and in its opaque segments, and neither reaches the log.
   It never decides anything; a null tag stays behind whatever shape it had. */
const SHAPE_WORDS = new Set(['gh', 'releases', 'download', 'dl', 'latest', 'sha256', 'artifacts', 'version', 'kit']);
export function locationShape(location) {
  const loc = String(location || '');
  if (!loc) return 'no location';
  const m = /^(?:([a-z][a-z0-9+.-]*):)?(?:\/\/([^/?#]*))?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(loc);
  if (!m) return 'unparsable location';
  const scheme = m[1] ? m[1].toLowerCase() : '';
  const host = m[2] ? m[2].replace(/^[^@]*@/, '').toLowerCase() : '';
  const segs = (m[3] || '').split('/').filter((x) => x !== '').map((x) => (SHAPE_WORDS.has(x.toLowerCase()) ? x.toLowerCase() : '<seg>'));
  const origin = host ? (scheme ? scheme + '://' : '//') + host : 'relative';
  return origin + '/' + segs.join('/') + (m[4] ? ' [query omitted]' : '') + (m[5] ? ' [fragment omitted]' : '');
}

/* WHICH WAY A DISAGREEMENT POINTS. An edge answering a tag the feed does not state is two different facts
   depending on the direction, and the difference decides whether a run should stop:

     the edge answers an OLDER tag than the feed - the route is behind the release the feed states. That is
       the routes' fault and the reason this check exists.
     the edge answers a NEWER tag than the feed - a release landed after this generation was built. The feed
       is behind, nothing is wrong with the route, and failing here blocks the very generation that would
       have caught up. Measured 2026-12-25: run 51784233905 went red at this step with seven such rows
       (alhayat-room 1.5.222 and ferry 0.1.26 against a feed generated before they published), and the run
       that was supposed to publish the newer feed is the one it stopped.

   The version is read off the tag's own numeric tail, and an unreadable or equal version stays on the
   failing side: this rule may only excuse a row when it can prove the edge is ahead. */
export function versionInTag(tag) {
  const m = String(tag || "").match(/(\d+(?:\.\d+)*)(?:[-+][0-9A-Za-z.-]+)?$/);
  return m ? m[1] : null;
}

export function compareTagVersions(edgeTag, feedTag) {
  const a = versionInTag(edgeTag), b = versionInTag(feedTag);
  if (!a || !b) return null;
  const A = a.split(".").map(Number), B = b.split(".").map(Number);
  const n = Math.max(A.length, B.length);
  for (let i = 0; i < n; i += 1) {
    const x = A[i] ?? 0, y = B[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/* The comparison itself: feed rows in, edge answers in, four buckets out. Pure, so the self-test drives
   it with no network and a fixture can fail when the rule is taken away. */
/* PAST THE HOP: A RULE CAN NAME THE RIGHT TAG AND HAND NOTHING.
 *
 * The comparison above reads the tag out of the Location and stops there, so a rule answering the right tag whose
 * file has gone - a deleted asset, a moved release, a door that 404s - passes it. That is the "the page hands you
 * nothing" defect seen from the other side, and one HEAD closes it: the feed carries a door per row, so the check
 * asks the door the page itself links to and requires a file to be behind it.
 *
 * It reads the door rather than the Location's target on purpose. The target is often a github.com release asset
 * in a private repository, which answers 404 to this check's unauthenticated request for a file that is perfectly
 * there - a probe that reports a defect it invented. The door is public, is what a person clicks, and 404s only
 * when the file is genuinely not served.
 *
 * get is a parameter so the cases can be driven without a network: a probe that can only be tested against
 * production is a probe nobody tests. */
export async function probeAsset(row, get = fetch, ua = UA) {
  const url = (row && (row.door || row.url)) || '';
  if (!url) return { reason: 'the feed states no door for this row, so whether the file behind the rule is served was not measured' };
  let res;
  try {
    res = await get(url, { method: 'HEAD', redirect: 'follow', headers: { 'user-agent': ua } });
  } catch (e) {
    return { reason: 'the door could not be read (' + String((e && e.message) || e) + '), so whether the file is served is not known' };
  }
  if (res.status !== 200) return { reason: 'the rule names the right tag but its door answered ' + res.status + ', so a person following it gets no file' };
  const len = Number(res.headers.get('content-length') || 0);
  if (!len) return { reason: 'the door answered 200 with no content-length, so whether there is a file behind it was not measured' };
  return null;
}

export function compareRows(feed, edgeFor) {
  const agree = [], behind = [], feedLag = [], unmeasured = [];
  const products = (feed && feed.products) || {};
  for (const product of Object.keys(products).sort()) {
    const platforms = (products[product] && products[product].platforms) || {};
    for (const os of PLATFORMS) {
      const row = platforms[os];
      if (!row || !row.tag || !row.file) continue;
      const answer = edgeFor(product, os);
      const where = product + '/' + os;
      if (!answer || answer.couldNotMeasure) {
        unmeasured.push({ row: where, feed_tag: row.tag, reason: (answer && answer.reason) || 'the edge was not read' });
        continue;
      }
      if (answer.tag === row.tag) { agree.push({ row: where, tag: row.tag }); continue; }
      const direction = answer.tag ? compareTagVersions(answer.tag, row.tag) : null;
      const entry = { row: where, feed_tag: row.tag, edge_tag: answer.tag || null, status: answer.status,
                      shape: answer.tag ? undefined : (answer.shape || "no shape") };
      if (direction === 1) { feedLag.push(entry); continue; }
      behind.push(entry);
    }
  }
  return { agree, behind, feedLag, unmeasured };
}

/* Is this generation finished? The rule the workflow implements, as a function, so "a run that skips the
   router deploy is red" is a case that fails when the rule is taken away rather than a sentence in a
   comment.

     first       the edge-vs-feed verdict before any router deploy: 0 agree, 1 behind, 3 unmeasured
     dispatched  whether the router deploy was actually asked for
     second      the verdict after it landed, when it was asked for

   A generation that finds the edge behind and does NOT deploy the router has not updated the thing that
   answers /latest, so it is not finished: fail. A deploy that lands and still leaves the edge behind is a
   failure too, and an unmeasured edge is could-not-run, never a pass. */
export function generationVerdict({ first, dispatched, second } = {}) {
  if (first === 0) return { code: 0, why: 'the edge already answered the feed' };
  if (first === 3) return { code: 3, why: 'the feed or the edge could not be read, so nothing is claimed about any rule' };
  if (first !== 1) return { code: 1, why: 'the edge-vs-feed verdict was ' + String(first) + ', which is not a state this rule knows' };
  if (!dispatched) return { code: 1, why: 'the edge was behind the feed and the router deploy was not dispatched, so the /latest rules still answer the previous generation' };
  if (second === 0) return { code: 0, why: 'the edge answered the feed after the router deploy' };
  if (second === 3) return { code: 3, why: 'the router deploy landed and the edge could not be read again, so the rules are unproven' };
  return { code: 1, why: 'the router deploy landed and the edge still does not answer the feed' };
}

export function verdict(counts) {
  // A route behind the feed is the fault; an edge ahead of it is a release that landed after this
  // generation, reported as FEED LAG and not a reason to stop the run. Unmeasured is never a pass.
  if (counts.behind.length) return 1;
  if (counts.unmeasured.length) return 3;
  return 0;
}

async function selfTest() {
  const failures = [];
  // The rule this file was written to learn, and the one that found the reader defect on 2026-12-14:
  // a uniform failure across every row is an instrument, not a product. A check whose failure mode is
  // identical for every input is measuring its own assumptions. Run 49406301585 read 74 of 74 rows as
  // "the edge answers nothing (HTTP 302)" while the edge was answering the right tag; nothing about the
  // edge could produce 74 identical failures, and only a reader could. So each shape the edge may answer
  // in gets a case here that fails when the shape is dropped, and an unrecognised shape stays unreadable
  // rather than being accepted, because a reader that accepts anything passes everything.
  const feed = {
    products: {
      prism: { platforms: { android: { state: 'build', tag: 'prism-android-v1.0.126', file: 'P.apk' }, windows: { state: 'build', tag: 'prism-desktop-v1.0.126', file: 'P.exe' } } },
      cortex: { platforms: { linux: { state: 'build', tag: 'cortex-desktop-v5.87.2', file: 'C.AppImage' } } },
    },
  };
  // 1. the edge answers what the feed says
  const same = compareRows(feed, (p, os) => ({ status: 302, tag: feed.products[p].platforms[os].tag }));
  if (same.agree.length !== 3 || same.behind.length || same.unmeasured.length) failures.push('all-agree: expected three agreeing rows, got ' + JSON.stringify(same));
  if (verdict(same) !== 0) failures.push('all-agree: verdict must be 0');
  // 2. the failure of 2026-12-13: the edge names the previous tag. Delete the comparison and this case
  //    passes as agreement, which is the whole point of the fixture.
  const stale = compareRows(feed, (p, os) => ({ status: 302, tag: os === 'android' ? 'prism-android-v1.0.125' : feed.products[p].platforms[os].tag }));
  if (stale.behind.length !== 1 || stale.behind[0].row !== 'prism/android') failures.push('stale: the behind row must be named, got ' + JSON.stringify(stale.behind));
  if (!(stale.behind[0].feed_tag === 'prism-android-v1.0.126' && stale.behind[0].edge_tag === 'prism-android-v1.0.125')) failures.push('stale: both tags must be reported, got ' + JSON.stringify(stale.behind[0]));
  if (verdict(stale) !== 1) failures.push('stale: verdict must be 1');
  // 3. an edge that could not be read is not agreement and not a mismatch
  const blind = compareRows(feed, () => ({ couldNotMeasure: true, reason: 'the HEAD answered 503' }));
  if (blind.unmeasured.length !== 3 || blind.behind.length) failures.push('blind: every row must be unmeasured, got ' + JSON.stringify(blind));
  if (verdict(blind) !== 3) failures.push('blind: verdict must be 3, not 0 and not 1');
  // 4. a mismatch outranks an unmeasured row: one row behind is a verdict about the edge
  const mixed = compareRows(feed, (p, os) => (os === 'android' ? { status: 302, tag: 'prism-android-v1.0.125' } : { couldNotMeasure: true }));
  if (verdict(mixed) !== 1) failures.push('mixed: a behind row must outrank unmeasured rows, got ' + verdict(mixed));
  /* 4c. THE DIRECTION. An edge that answers a NEWER tag than the feed states is a release that landed after
     this generation was built, and it is the case that deadlocked the run on 2026-12-25: the step failed on
     lag, and the run it stopped was the one that would have published the newer feed. It must be reported
     and must not fail. An edge answering an OLDER tag stays red (cases 2 and 6), and a tag this rule cannot
     read stays red (case 5), so the excuse is only available to a row the rule can prove is ahead. */
  const ahead = compareRows(feed, (p, os) => ({ status: 302, tag: os === 'android' ? 'prism-android-v1.0.127' : feed.products[p].platforms[os].tag }));
  if (ahead.behind.length !== 0) failures.push('feed-lag: an edge ahead of the feed must not be counted behind, got ' + JSON.stringify(ahead.behind));
  if (ahead.feedLag.length !== 1 || ahead.feedLag[0].row !== 'prism/android') failures.push('feed-lag: the lagging row must be named, got ' + JSON.stringify(ahead.feedLag));
  if (!(ahead.feedLag[0].feed_tag === 'prism-android-v1.0.126' && ahead.feedLag[0].edge_tag === 'prism-android-v1.0.127')) failures.push('feed-lag: both tags must be reported, got ' + JSON.stringify(ahead.feedLag[0]));
  if (verdict(ahead) !== 0) failures.push('feed-lag: feed lag alone must not fail the run, got verdict ' + verdict(ahead));
  // a lag on one row and a route behind on another: the route fault still decides the verdict
  const both = compareRows(feed, (p, os) => ({ status: 302, tag: p === 'cortex' ? 'cortex-desktop-v5.87.1' : 'prism-android-v1.0.127' }));
  if (both.feedLag.length !== 2 || both.behind.length !== 1 || verdict(both) !== 1) failures.push('feed-lag: a route behind must still be red beside a lag, got ' + JSON.stringify({ lag: both.feedLag.length, behind: both.behind.length, verdict: verdict(both) }));
  // a lag never outranks an unmeasured row either: the unmeasured row is still not measured
  const lagBlind = compareRows(feed, (p, os) => (os === 'android' ? { status: 302, tag: 'prism-android-v1.0.127' } : { couldNotMeasure: true }));
  if (verdict(lagBlind) !== 3) failures.push('feed-lag: unmeasured rows must still exit 3 beside a lag, got ' + verdict(lagBlind));
  // and the comparison itself has to be right about what "newer" means
  if (compareTagVersions('prism-android-v1.0.127', 'prism-android-v1.0.126') !== 1) failures.push('feed-lag: 1.0.127 must compare newer than 1.0.126');
  if (compareTagVersions('ferry-v0.1.25', 'ferry-v0.1.26') !== -1) failures.push('feed-lag: 0.1.25 must compare older than 0.1.26');
  if (compareTagVersions('alhayat-room-desktop-v1.5.220', 'alhayat-room-desktop-v1.5.219') !== 1) failures.push('feed-lag: a room tag must compare by its numeric tail');
  if (compareTagVersions('nonsense', 'ferry-v0.1.26') !== null) failures.push('feed-lag: an unreadable tag must compare as unknown, not as newer');
  // 4b. the rule the workflow implements: a generation that skips the router deploy is red. Delete the
  //     dispatched check and this case passes, which is the failure the whole guard exists to prevent.
  const g = (o) => generationVerdict(o);
  if (g({ first: 0 }).code !== 0) failures.push('generation: an edge that already agrees is green');
  if (g({ first: 1, dispatched: false }).code !== 1) failures.push('generation: a behind edge with no router deploy must be RED, got ' + JSON.stringify(g({ first: 1, dispatched: false })));
  if (!/not dispatched/.test(g({ first: 1, dispatched: false }).why)) failures.push('generation: the red must say the deploy was not dispatched, got ' + g({ first: 1, dispatched: false }).why);
  if (g({ first: 1, dispatched: true, second: 0 }).code !== 0) failures.push('generation: a landed deploy that catches the edge up is green');
  if (g({ first: 1, dispatched: true, second: 1 }).code !== 1) failures.push('generation: a landed deploy that leaves the edge behind is RED');
  if (g({ first: 1, dispatched: true, second: 3 }).code !== 3) failures.push('generation: an unreadable edge after a deploy is could-not-run, not a pass');
  if (g({ first: 3 }).code !== 3) failures.push('generation: an unmeasured first read is could-not-run');
  if (g({ first: 7 }).code !== 1) failures.push('generation: a verdict this rule does not know must fail, not pass');

  // 5. the tag is read from the shape the edge actually answers
  if (tagOfLocation('https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/prism-android-v1.0.126/PRISM-Android-1.0.126-release.apk') !== 'prism-android-v1.0.126') failures.push('location: the tag was not read out of a /gh path');
  if (tagOfLocation('') !== null || tagOfLocation(null) !== null) failures.push('location: an empty location must read as no tag');
  // 6. the second shape in service: the Worker answers the release asset itself. Run 49406301585 read
  //    every one of these as "no tag" and called 74 correct rows stale. Both cases below fail if this
  //    shape is dropped again: the first loses its tag, the second stops naming the stale one.
  if (tagOfLocation('https://github.com/aethongroup/aethon-desktop/releases/download/prism-android-v1.0.126/PRISM-Android-1.0.126-release.apk') !== 'prism-android-v1.0.126') failures.push('location: the tag was not read out of a github releases/download path');
  const staleAtGithub = compareRows(feed, (p, os) => ({ status: 302, tag: os === 'android' ? tagOfLocation('https://github.com/aethongroup/aethon-desktop/releases/download/prism-android-v1.0.125/PRISM-Android-1.0.125-release.apk') : feed.products[p].platforms[os].tag }));
  if (staleAtGithub.behind.length !== 1 || staleAtGithub.behind[0].edge_tag !== 'prism-android-v1.0.125') failures.push('location: a stale tag behind a releases/download path must still be named, got ' + JSON.stringify(staleAtGithub.behind));
  if (verdict(staleAtGithub) !== 1) failures.push('location: a stale tag behind a releases/download path must be red');
  // and a shape this check does not know is still unreadable, not a pass
  if (tagOfLocation('https://example.com/somewhere/else/file.apk') !== null) failures.push('location: an unknown shape must read as no tag');
  /* PAST THE HOP, driven with planted answers: the probe is only worth having if it can be made to fail. */
  {
    const okGet = async () => ({ status: 200, headers: { get: () => '1024' } });
    const noLen = async () => ({ status: 200, headers: { get: () => null } });
    const gone = async () => ({ status: 404, headers: { get: () => null } });
    const throws = async () => { throw new Error('connection reset'); };
    const live = await probeAsset({ door: 'https://example.invalid/gh/o/r/tag/f.apk' }, okGet);
    if (live !== null) failures.push('asset: a door answering 200 with a length must pass, got ' + JSON.stringify(live));
    const empty = await probeAsset({ door: 'https://example.invalid/gh/o/r/tag/f.apk' }, noLen);
    if (!empty || !/no content-length/.test(empty.reason)) failures.push('asset: a 200 with no length must be could-not-measure, not a pass: ' + JSON.stringify(empty));
    const missing = await probeAsset({ door: 'https://example.invalid/gh/o/r/tag/f.apk' }, gone);
    if (!missing || !/answered 404/.test(missing.reason)) failures.push('asset: a door that 404s must be named as no file, got ' + JSON.stringify(missing));
    const broke = await probeAsset({ door: 'https://example.invalid/gh/o/r/tag/f.apk' }, throws);
    if (!broke || !/could not be read/.test(broke.reason)) failures.push('asset: a door that throws must be could-not-measure, got ' + JSON.stringify(broke));
    const nodoor = await probeAsset({ tag: 't', file: 'f' }, okGet);
    if (!nodoor || !/no door/.test(nodoor.reason)) failures.push('asset: a row with no door must say so rather than pass, got ' + JSON.stringify(nodoor));
  }
  // 5. the shape is logged, the secret is not, and a null tag stays behind. The signed asset URL is the shape
  //    GitHub answers for a private download; its secret is in the query and the opaque segments.
  const signed = 'https://release-assets.githubusercontent.com/github-production-release-asset/123456/abc-def?sp=r&sig=SECRETVALUE123&token=TOPSECRET#FRAGTOKEN9';
  const sh = locationShape(signed);
  if (/SECRETVALUE123|TOPSECRET|abc-def|123456|FRAGTOKEN9/.test(sh)) failures.push('shape: a secret or an opaque segment reached the log: ' + sh);
  if (!/release-assets\.githubusercontent\.com/.test(sh) || !/\[query omitted\]/.test(sh) || !/\[fragment omitted\]/.test(sh)) failures.push('shape: host and the omitted markers must be named: ' + sh);
  if (locationShape('/dl/ferry/windows') !== 'relative/dl/<seg>/<seg>') failures.push('shape: a relative /dl path must read relative/dl/<seg>/<seg>, got ' + locationShape('/dl/ferry/windows'));
  if (locationShape('') !== 'no location') failures.push('shape: empty must say no location');
  if (locationShape('https://user:pw@example.com/gh/o/r/t/f') .includes('pw')) failures.push('shape: userinfo reached the log');
  const unread = compareRows(feed, (p, os) => ({ status: 302, tag: tagOfLocation(signed), shape: locationShape(signed) }));
  if (unread.agree.length || unread.behind.length !== 3 || !unread.behind.every((b) => b.shape && !/SECRETVALUE123/.test(b.shape))) failures.push('shape: an unreadable Location must stay behind and carry its sanitized shape, got ' + JSON.stringify(unread.behind));
  if (verdict(unread) !== 1) failures.push('shape: an unreadable Location must still be red');
  /* WHICH ROWS GET ASKED. The default asks one row per product, so this asserts both that the sample is
     smaller than the matrix and that it still touches every product - a sample that skipped a product would
     make that product unproven while the run reported agreement. */
  const matrix = ['a/windows', 'a/linux', 'a/android', 'b/windows', 'b/mac', 'c/android'];
  const sampled = sampleKeys(matrix, 'product');
  if (sampled.length !== 3) failures.push('sample: one row per product over three products asked ' + sampled.length);
  for (const p of ['a', 'b', 'c']) if (!sampled.some((k) => k.startsWith(p + '/'))) failures.push('sample: product ' + p + ' was not asked at all');
  if (sampleKeys(matrix, 'all').length !== matrix.length) failures.push('sample: --rows all did not ask every row');

  if (failures.length) { for (const f of failures) console.log('self-test FAIL: ' + f); process.exit(1); }
  console.log('self-test: 3 rows agree, a stale rule is named with both tags, an edge ahead of the feed is feed lag and does not fail, an unread edge is could-not-measure and never agreement, a behind row outranks an unmeasured one, a generation that skips the router deploy is RED, a landed deploy that catches up is green, the tag is read out of both the /gh path and the github releases/download path the edge answers, a stale tag behind either is red, and an unknown shape is unreadable');
  process.exit(0);
}

if (process.argv.includes('--self-test')) await selfTest();

/* The workflow calls this instead of spelling the branches out in shell, so the rule above is the only
   implementation and the fixture above is testing the thing that runs. */
if (process.argv.includes('--verdict')) {
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i === -1 ? undefined : Number(process.argv[i + 1]); };
  const v = generationVerdict({ first: arg('first'), dispatched: arg('dispatched') === 1, second: arg('second') });
  console.log('generation: ' + v.why);
  process.exit(v.code);
}

const opt = (name, dflt) => { const i = process.argv.indexOf('--' + name); return i === -1 ? dflt : process.argv[i + 1]; };
const FEED = opt('feed', DEFAULT_FEED);
const ROUTER = opt('router', DEFAULT_ROUTER).replace(/\/+$/, '');

async function readFeed() {
  const res = await fetch(FEED, { headers: { 'cache-control': 'no-cache', 'user-agent': UA } });
  if (!res.ok) throw new Error('the feed answered ' + res.status);
  return res.json();
}

/* The edge answer for one row. HEAD, because the rule answers a 302 and the body is never read; a 3xx is
   the answer, a 4xx/5xx or a throw is could-not-measure. */
const answers = {};
async function askEdge(product, os) {
  const key = product + '/' + os;
  if (answers[key]) return answers[key];
  try {
    const res = await fetch(ROUTER + '/latest/' + product + '/' + os, { method: 'HEAD', redirect: 'manual', headers: { 'user-agent': UA } });
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) return (answers[key] = { status: res.status, tag: tagOfLocation(loc), location: loc, shape: locationShape(loc) });
    return (answers[key] = { couldNotMeasure: true, reason: 'the edge answered ' + res.status + ' with no location' });
  } catch (e) {
    return (answers[key] = { couldNotMeasure: true, reason: 'the edge could not be read: ' + String((e && e.message) || e) });
  }
}

/* WHICH ROWS ARE ASKED. The rules the edge answers /latest from are ONE file, written whole by a router
   deploy from the feed - so a stale edge is stale for every row, and asking all 300 paths to learn one fact
   is what put 20,605 unattributable requests into a single hour on 2026-12-21 (aethon-dl, 10:00-11:00Z,
   300 distinct /latest paths, one HEAD each, every downloads-page run). The default now asks ONE row per
   product - fifteen questions instead of three hundred - and a product whose rule is missing or wrong still
   fails, because each product is asked. What a sample cannot see is one platform of one product being wrong
   while its sibling answers: that is why a sample that finds the edge behind falls back to the full walk, and
   why --all asks everything for anyone who wants the matrix read in one pass. */
export function sampleKeys(keys, mode) {
  if (mode === 'all') return keys.slice();
  const first = new Map();
  for (const k of keys) {
    const product = k.slice(0, k.indexOf('/'));
    if (!first.has(product)) first.set(product, k);
  }
  return [...first.values()];
}

let feed;
try { feed = await readFeed(); } catch (e) {
  console.log('COULD-NOT-RUN: the feed could not be read (' + String((e && e.message) || e) + '), so no row was compared.');
  process.exit(3);
}

/* Every row the feed states is asked once, and the comparison then runs over those answers. Asking first
   and comparing second is what makes the comparison pure and the fixture able to drive it. */
const keys = [];
for (const product of Object.keys(feed.products || {})) {
  const platforms = (feed.products[product] && feed.products[product].platforms) || {};
  for (const os of PLATFORMS) if (platforms[os] && platforms[os].tag) keys.push(product + '/' + os);
}
const MODE = opt('rows', 'product');            // 'product' (one row each) or 'all' (the matrix)
async function askKeys(list) {
  const got = {};
  for (const k of list) {
    const cut = k.indexOf('/');
    got[k] = await askEdge(k.slice(0, cut), k.slice(cut + 1));
  }
  return got;
}
let asked = sampleKeys(keys, MODE);
let prefetched = await askKeys(asked);
/* The comparison runs over the rows that were ASKED, not over the whole feed. A row nobody asked is not a
   could-not-measure - it is a row this run did not take on - and counting it as one would turn the sample
   into a permanent exit 3, which is the shape of a gate that everybody learns to ignore. */
const askedFeed = (list) => {
  const out = { products: {} };
  for (const k of list) {
    const cut = k.indexOf('/');
    const product = k.slice(0, cut), os = k.slice(cut + 1);
    out.products[product] = out.products[product] || { platforms: {} };
    out.products[product].platforms[os] = feed.products[product].platforms[os];
  }
  return out;
};
const compare = () => compareRows(askedFeed(asked), (product, os) => prefetched[product + '/' + os] || { couldNotMeasure: true, reason: 'this row was asked and got no answer' });
let counts = compare();
/* A sample that finds the edge behind is the case where the matrix is worth reading: the full walk names
   every row rather than one, and it only happens when something is wrong. */
if (counts.behind.length && MODE !== 'all' && asked.length < keys.length) {
  console.log(`the sample found the edge behind on ${counts.behind.length} row(s), so every row is being asked to name them all`);
  asked = keys.slice();
  prefetched = await askKeys(asked);
  counts = compare();
}
/* THE ROWS THAT AGREED STILL HAVE TO SERVE SOMETHING. One HEAD each, over the rows this run asked, because a
   rule that names the right tag and hands nothing is the same defect from the other side. */
const dead = [];
for (const a of counts.agree) {
  const cut = a.row.indexOf('/');
  const row = feed.products[a.row.slice(0, cut)].platforms[a.row.slice(cut + 1)];
  const bad = await probeAsset(row);
  if (bad) dead.push({ row: a.row, tag: a.tag, reason: bad.reason });
}
let code = verdict(counts);
if (dead.length && code === 0) code = 1;
const askedNote = `${asked.length} of ${keys.length} row(s) asked (${MODE === 'all' ? 'every row' : 'one row per product'})`;

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ feed: FEED, router: ROUTER, verdict: code, rows_asked: asked.length, rows_total: keys.length, mode: MODE, agree: counts.agree.length, behind: counts.behind, feed_lag: counts.feedLag || [], unmeasured: counts.unmeasured, dead_asset: dead }, null, 2));
} else {
  for (const f of (counts.feedLag || [])) console.log(`FEED LAG: ${f.row} - the feed states ${f.feed_tag}, the edge answers ${f.edge_tag} (HTTP ${f.status}), which is newer: a release landed after this generation, so the route is right and the feed is behind`);
  for (const b of counts.behind) console.log(`BEHIND: ${b.row} - the feed states ${b.feed_tag}, the edge answers ${b.edge_tag || 'nothing'} (HTTP ${b.status})${b.edge_tag ? '' : '; Location shape: ' + b.shape}`);
  const shapes = {};
  for (const b of counts.behind) if (!b.edge_tag) shapes[b.shape] = (shapes[b.shape] || 0) + 1;
  for (const k of Object.keys(shapes)) console.log(`unreadable Location shape: ${shapes[k]} row(s) answered ${k}`);
  for (const d of dead) console.log(`DEAD ASSET: ${d.row} - the rule answers ${d.tag} and ${d.reason}`);
  for (const u of counts.unmeasured) console.log(`COULD-NOT-MEASURE: ${u.row} - ${u.reason}`);
  console.log(`${counts.agree.length} row(s) agree (${dead.length} with no file behind them), ${counts.behind.length} behind, ${(counts.feedLag || []).length} feed lag, ${counts.unmeasured.length} not measured - ${askedNote}`);
}
process.exit(code);
