#!/usr/bin/env node
// A RELEASE IS NOT DONE UNTIL THE FEED NAMES IT.
//
// The feed is what every in-app updater reads, and a release the document does not name does not exist
// as far as a person's machine is concerned. Today that was measured twice in one hour on FERRY: 0.1.24
// published at 16:09:32Z while the document still said 0.1.23, generated 16:00:31Z; and the question the
// publish path answers - "is a regeneration already in flight?" - answered "yes, three of them", which is
// true and does not make the feed current. Nobody was told. The user's app simply kept offering the build
// he already had.
//
// So this is the verdict that was missing: given the release feed (built from the release list minutes
// ago) and the live document, a row whose release was published longer ago than the bound and whose live
// counterpart names something else is a RED that names the release, its publish time and the document's
// own generation time. Inside the bound it is a wait, not a fault: a document that regenerates on a
// schedule is allowed to be a few minutes behind the release it is about to name.
//
// It reads two files and nothing else, so it costs no API call and a fixture can drive it in both
// directions.
//
// usage: node tools/release/feed-names-release.mjs --live <versions.json> --want <versions.json>
//                                                   [--max-age-minutes 15] [--now <iso>]
//        node tools/release/feed-names-release.mjs --self-test
import { readFileSync } from 'node:fs';

const BOUND_MINUTES = 15;

function rows(doc) {
  const out = [];
  const products = (doc && doc.products) || {};
  for (const [slug, p] of Object.entries(products)) {
    const platforms = (p && p.platforms) || {};
    for (const [os, row] of Object.entries(platforms)) {
      if (!row || !row.version) continue;
      out.push({
        slug: slug, os: os, version: String(row.version), tag: String(row.tag || ''),
        published: row.published || (p && p.generated) || '', state: row.state || ''
      });
    }
  }
  return out;
}

/* The verdict is a list of complaints, so the caller can print every one rather than the first: a feed
   that missed two releases should say both, and a check that stops at the first is how the second is
   discovered a day later. */
function verdict(want, live, nowIso, maxAgeMinutes) {
  const now = Date.parse(nowIso);
  const bound = (Number.isFinite(maxAgeMinutes) ? maxAgeMinutes : BOUND_MINUTES) * 60 * 1000;
  const liveRows = new Map(rows(live).map((r) => [r.slug + '/' + r.os, r]));
  const liveGenerated = (live && live.generated) || '';
  const stale = [];
  const waiting = [];
  for (const r of rows(want)) {
    if (!r.published) continue; // a row with no publish time cannot be aged, and guessing is not measuring
    const age = now - Date.parse(r.published);
    if (!Number.isFinite(age) || age < bound) { waiting.push(r); continue; }
    const got = liveRows.get(r.slug + '/' + r.os);
    if (!got || got.version !== r.version) {
      stale.push({ ...r, liveVersion: got ? got.version : '(no row)', liveGenerated: liveGenerated });
    }
  }
  return { stale, waiting, liveGenerated, boundMinutes: Number.isFinite(maxAgeMinutes) ? maxAgeMinutes : BOUND_MINUTES };
}

function report(v) {
  for (const s of v.stale) {
    console.log('FAIL: ' + s.slug + '/' + s.os + ' published ' + s.version + ' (' + (s.tag || 'no tag') + ') at ' + s.published +
      ', which is older than the ' + v.boundMinutes + '-minute bound, and the live document names ' + s.liveVersion +
      (s.liveGenerated ? ' (the document was generated at ' + s.liveGenerated + ')' : ' (the document states no generation time)'));
  }
  return v.stale.length === 0;
}

function selfTest() {
  let pass = 0, fail = 0;
  const t = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (ok) { pass++; console.log('PASS self-test: ' + name); } else { fail++; console.log('FAIL self-test: ' + name + ' -> ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want)); }
  };
  const now = '2026-12-23T17:00:00Z';
  const want = { products: { ferry: { platforms: { windows: { version: '0.1.24', tag: 'ferry-v0.1.24', published: '2026-12-23T16:09:32Z' }, linux: { version: '0.1.24', tag: 'ferry-v0.1.24', published: '2026-12-23T16:09:32Z' } } } } };
  const liveBehind = { generated: '2026-12-23T16:00:31Z', products: { ferry: { platforms: { windows: { version: '0.1.23' }, linux: { version: '0.1.23' } } } } };
  const liveCurrent = { generated: '2026-12-23T16:20:00Z', products: { ferry: { platforms: { windows: { version: '0.1.24' }, linux: { version: '0.1.24' } } } } };
  const liveMissing = { generated: '2026-12-23T16:20:00Z', products: { ferry: { platforms: { windows: { version: '0.1.24' } } } } };

  const a = verdict(want, liveBehind, now, 15);
  t('a release older than the bound that the document does not name is a red', a.stale.length, 2);
  t('the red names the release it is about', a.stale[0].tag + ' ' + a.stale[0].version + ' live=' + a.stale[0].liveVersion, 'ferry-v0.1.24 0.1.24 live=0.1.23');
  t('the red carries the document generation time', a.stale[0].liveGenerated, '2026-12-23T16:00:31Z');
  t('a document that names the release is not a red', verdict(want, liveCurrent, now, 15).stale.length, 0);
  t('a row the live document has no counterpart for is a red', verdict(want, liveMissing, now, 15).stale.length, 1);
  // INSIDE THE BOUND IS A WAIT, NOT A FAULT: the document regenerates on a schedule.
  const young = { products: { ferry: { platforms: { windows: { version: '0.1.24', published: '2026-12-23T16:55:00Z' } } } } };
  const b = verdict(young, liveBehind, now, 15);
  t('a release inside the bound is a wait, not a red', [b.stale.length, b.waiting.length], [0, 1]);
  // A ROW WITH NO PUBLISH TIME CANNOT BE AGED. Guessing an age is how a check invents a red.
  const undated = { products: { ferry: { platforms: { windows: { version: '0.1.24' } } } } };
  t('a row with no publish time is neither a red nor a measured wait', [verdict(undated, liveBehind, now, 15).stale.length, verdict(undated, liveBehind, now, 15).waiting.length], [0, 0]);
  t('the bound is configurable', verdict(want, liveBehind, now, 120).stale.length, 0);
  console.log(fail ? 'self-test FAILED: ' + fail + ' of ' + (pass + fail) : 'self-test passed: ' + pass + ' cases - a release the document does not name past the bound is a red carrying the tag, the version, the publish time and the document generation time; a document that names it is not; a row with no counterpart is; a release inside the bound is a wait; a row with no publish time is not aged; and the bound is an input');
  process.exit(fail ? 1 : 0);
}

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
if (process.argv.includes('--self-test')) selfTest();
const livePath = arg('live', '');
const wantPath = arg('want', '');
if (!livePath || !wantPath) {
  console.error('COULD-NOT-RUN: usage is --live <versions.json> --want <versions.json> [--max-age-minutes N] [--now ISO]; nothing was checked');
  process.exit(3);
}
let live, wantDoc;
try { live = JSON.parse(readFileSync(livePath, 'utf8')); } catch (e) {
  console.error('COULD-NOT-RUN: the live document could not be read (' + e.message + '), so nothing is a verdict about the feed');
  process.exit(3);
}
try { wantDoc = JSON.parse(readFileSync(wantPath, 'utf8')); } catch (e) {
  console.error('COULD-NOT-RUN: the release feed could not be read (' + e.message + '), so nothing is a verdict about the feed');
  process.exit(3);
}
const v = verdict(wantDoc, live, arg('now', new Date().toISOString()), Number(arg('max-age-minutes', String(BOUND_MINUTES))));
const ok = report(v);
console.log(ok
  ? 'ok: the live document names every release older than ' + v.boundMinutes + ' minutes (' + v.waiting.length + ' row(s) still inside the bound)'
  : 'the live document is behind ' + v.stale.length + ' published release row(s)');
process.exit(ok ? 0 : 1);
