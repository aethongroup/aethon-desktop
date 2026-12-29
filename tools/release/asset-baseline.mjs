#!/usr/bin/env node
const { ghJson } = await import('./gh-budget.mjs');
/* asset-baseline.mjs - notice a published asset whose bytes changed under a tag that did not.
 *
 * Why: on 2026-12-10 EON-1.12.14-x64.exe was replaced on eon-desktop-v1.12.14 at 11:05Z, two hours
 * after the tag was published, by an upload from the aethongroup user account with a PAT - outside
 * CI, so nothing in the release path saw it. tools/release/publish-release-asset.sh refuses that
 * when a workflow does the publishing; it cannot refuse a bare `gh release upload --clobber`. What
 * is left is noticing: a tag that can name different bytes on two days is not an identity, and
 * every consumer of it - the feed, the download door, a .sha256 file, a person who wrote the hash
 * down - is then describing a file that no longer exists.
 *
 * The record is tools/release/asset-baseline.json: for every asset of every published release, the
 * sha256 GitHub reports for it and the size. GitHub reports the digest, so the daily check compares
 * digests and downloads nothing.
 *
 *   node tools/release/asset-baseline.mjs            # check; exits 1 on any change
 *   node tools/release/asset-baseline.mjs --write    # record the current state (after a release)
 *
 * What counts as a change, on a release that is not a draft:
 *   - an asset whose digest or size differs from the baseline   -> FAIL, the bytes moved
 *   - an asset that was not in the baseline                     -> FAIL, it appeared after publication
 *   - an asset in the baseline that is gone                      -> FAIL, it disappeared
 * A release that is not in the baseline at all is new: it is reported and does not fail, because a
 * release's first sighting is the normal case. Drafts are ignored entirely - a draft's assets are
 * meant to be replaced, which is what drafts are for.
 *
 * A replacement can be deliberate, and a rule that cannot say so would flag the one case we want to
 * allow until people learned to skip the red. So one file records them, tools/release/
 * asset-replacements.json, one line per transition, and the line has to name the bytes on both sides:
 * what the baseline held and what the release holds now, with a date and a reason. A record that
 * matches the baseline but not the release, or the release but not the baseline, is a FAILURE of its
 * own - a record that outlives its fact is the same defect as a missing one. So is a record for an
 * asset whose bytes never moved.
 *
 * One tag, one release. On 11 December this check was red every run for eon-desktop-v1.12.11, reporting
 * its eight assets as having "appeared" on a published release. Nothing had appeared: the API holds TWO
 * published releases with that tag - 474917758 with the eight assets, and 474917763 with none - created
 * in the same second on 9 December with the same name, body, commit and timestamps, which is what a
 * publish race leaves behind. The tag endpoint serves 474917758, so the files people download are the
 * ones that were published, and their own .sha256 assets (uploaded at publication, untouched since)
 * name exactly the digests the release still serves. What went wrong was this file: it keyed by tag and
 * the last object in the listing won, so the empty twin was recorded and the real assets then looked
 * new. Two things follow, and both are here now: a tag that names two published releases is a failure
 * of its own, named with both ids, and --write refuses to record a tag that resolves to more than one
 * release or to a published release with no assets at all.
 *
 *   node tools/release/asset-baseline.mjs --self-test   # prove the rules against planted cases
 *   node tools/release/asset-baseline.mjs --write --record-empty <tag>   # record a release a person has
 *       checked and found to hold nothing; without the name an empty published release is still refused
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASELINE = path.join(root, 'tools', 'release', 'asset-baseline.json');
const REPO = process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop';
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const WRITE = process.argv.includes('--write');
const SELF_TEST = (IS_PROGRAM && process.argv.includes('--self-test'));
/* AN EMPTY PUBLISHED RELEASE IS TWO DIFFERENT FACTS, AND ONLY ONE OF THEM IS ABOUT OUR RELEASES.
   A read that failed and a release that really holds nothing both arrive here as an empty asset list, and
   this file used to treat them as one thing and refuse both. On 2026-12-29 that refusal blocked the refresh
   over three releases that were checked against the API and do hold nothing - so the record stayed three
   weeks stale, which is the defect the refresh exists to end. The vocabulary it was missing is a name: a
   tag is recorded as holding nothing only when a person names it, one tag at a time, and the writer says so
   in its own output. Naming one tag does not excuse another, and a name for a tag the listing never returned
   is refused - an unread release cannot be recorded as empty, which is what keeps a failed read a failure. */
const RECORD_EMPTY = [];
process.argv.forEach((v, i) => {
  if (v === '--record-empty' && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) RECORD_EMPTY.push(process.argv[i + 1]);
});
/* THE BOUND COMES FROM THE LISTING, NOT FROM A NUMBER WRITTEN DOWN HERE. This was 20 pages of a hundred, which
   was enough until the repository passed 2,000 releases - and the same shape in the LUCID lane on 2026-12-24 hit
   its cap on a full page, refused to count, and a release that was built and uploaded never published. A ceiling
   that is merely large is the same defect as one that is small. The first response names the last page in its Link
   header and this reads exactly those; a listing that will not say falls back to a short page ending the walk; and
   the backstop is stated rather than implied, and it ends in COULD-NOT-RUN rather than a partial baseline. */
const MAX_PAGES = Number(process.env.ASSET_BASELINE_PAGES || 200);
const lastPageOf = (link) => {
  const m = /[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(link || '');
  return m ? Number(m[1]) : 0;
};

const api = async (url) => {
  /* Through the shared reader: a spent budget refuses instead of spending a call the router needs. This
     check has no document to fall back to - it is the baseline the document is measured against - so it
     refuses, and says which budget it was. */
  let r;
  try {
    /* allowAnonymous: the baseline can be rebuilt by hand without a token, and that read spends the
       anonymous bucket rather than the account's. The decision is stated here rather than assumed. */
    r = await ghJson(url, { token: TOKEN, allowAnonymous: true });
  } catch (e) {
    if (e && e.name === 'BudgetSpent') { console.log(e.message); process.exit(3); }
    throw e;
  }
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.json();
};

const releases = [];
/* --self-test holds the rules to planted cases and never touches the API: a check that can only be
   exercised against live releases is a check nobody runs before changing it. */
let lastPage = 0;
for (let page = 1; !SELF_TEST && page <= MAX_PAGES; page++) {
  const url = `https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`;
  let r;
  try {
    r = await ghJson(url, { token: TOKEN, allowAnonymous: true });
  } catch (e) {
    if (e && e.name === 'BudgetSpent') { console.log(e.message); process.exit(3); }
    throw e;
  }
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  const link = r.headers && r.headers.get ? (r.headers.get('link') || '') : '';
  if (page === 1) lastPage = lastPageOf(link);
  const batch = await r.json();
  releases.push(...batch);
  /* The listing said where it ends: read to that page. It said nothing: a short page is the end, a full one is
     not, and the walk keeps going to the backstop rather than pretending it finished. */
  if (lastPage ? page >= lastPage : batch.length < 100) break;
  /* A cap that stops on a full page is a baseline built from part of the releases, and it reads as
     complete: the same shape that made the feed rows on 9 Dec say "all N releases classify" while one
     sat unread. The newest 30 releases in this repo are drafts from other lanes, so the page count only
     grows. Hitting the cap is an error, not a quiet truncation. */
  if (page === MAX_PAGES) {
    console.log(`COULD-NOT-RUN: the release listing for ${REPO} had not ended after ${MAX_PAGES} page(s) and never named a last page, so this baseline would be built from part of the releases. Nothing was written.`);
    process.exit(3);
  }
}

const live = {};
const duplicateTags = [];
for (const rel of releases) {
  if (rel.draft) continue;
  const assets = {};
  for (const a of rel.assets) {
    /* The digest is what GitHub computed over the bytes it stores; a missing digest is a fact worth
       naming rather than a reason to skip the asset. */
    assets[a.name] = {
      sha256: (a.digest || '').replace(/^sha256:/, '') || null,
      size: a.size,
      created: a.created_at
    };
  }
  if (live[rel.tag_name]) {
    /* Two published releases under one tag. Do not pick one quietly - that is how the empty twin got
       recorded on 9 December. The tag endpoint is the authority on which object the tag names, so it
       is asked, and the comparison runs against the release a downloader would actually get. */
    duplicateTags.push({ tag: rel.tag_name, ids: [live[rel.tag_name].id, rel.id],
                         assetCounts: [Object.keys(live[rel.tag_name].assets).length, Object.keys(assets).length] });
  }
  live[rel.tag_name] = { published: rel.published_at, assets, id: rel.id };
}
for (const dup of duplicateTags) {
  try {
    const served = await api(`https://api.github.com/repos/${REPO}/releases/tags/${encodeURIComponent(dup.tag)}`);
    const assets = {};
    for (const a of served.assets || []) {
      assets[a.name] = { sha256: (a.digest || '').replace(/^sha256:/, '') || null, size: a.size, created: a.created_at };
    }
    live[dup.tag] = { published: served.published_at, assets, id: served.id };
    dup.served = served.id;
  } catch (e) {
    dup.served = null;
    dup.error = e.message;
  }
}

const REPLACEMENTS = path.join(root, 'tools', 'release', 'asset-replacements.json');

/* A replacement record is a decision someone wrote down: these bytes were replaced on this date, for
   this reason, and here is what each side was. It is keyed by (tag, asset) because that pair is the
   identity a downloader relies on, and it carries both digests so neither side can drift unnoticed. */
function loadReplacements(file = REPLACEMENTS) {
  if (!fs.existsSync(file)) return { byKey: new Map(), problems: [] };
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return { byKey: new Map(), problems: [`${path.relative(root, file)} is not JSON (${e.message}), so no replacement is being read`] };
  }
  const byKey = new Map();
  const problems = [];
  for (const r of data.replacements || []) {
    const key = `${r.tag}\u0000${r.asset}`;
    const label = `${r.tag} ${r.asset}`;
    if (!r.tag || !r.asset) { problems.push('a replacement record names no tag or no asset, so it cannot cover anything'); continue; }
    if (byKey.has(key)) { problems.push(`${label}: recorded twice, so which one is the record of the replacement?`); continue; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.on || '')) { problems.push(`${label}: the record's date is ${JSON.stringify(r.on)}, and a replacement without the day it happened cannot be weighed by anyone`); continue; }
    if ((r.reason || '').trim().length < 12) { problems.push(`${label}: the record gives no reason (${JSON.stringify(r.reason || '')}), and an unexplained replacement is what the check exists to notice`); continue; }
    if (!r.was || !r.now || !r.was.sha256 || !r.now.sha256) { problems.push(`${label}: the record does not name the bytes on both sides (was/now with a sha256 each), so it cannot prove the transition it claims`); continue; }
    byKey.set(key, r);
  }
  return { byKey, problems };
}

/* The comparison, as a function of three plain objects, so --self-test can hold it to planted cases
   instead of to the live API. */
function compare(base, live, repl, duplicates = []) {
  const fail = [];
  const used = [];
  let checked = 0;
  const newTags = [];
  for (const dup of duplicates) {
    if (dup.served) {
      fail.push(`${dup.tag} names ${dup.ids.length} published releases (ids ${dup.ids.join(' and ')}, ${dup.assetCounts.join(' and ')} assets). The tag endpoint serves ${dup.served}, so that is what this check compares - but a consumer that lists releases can get the other one, and on 11 December this file recorded the empty twin and then reported the real assets as new. One tag is one release: delete the release that is not served`);
    } else {
      fail.push(`${dup.tag} names ${dup.ids.length} published releases (ids ${dup.ids.join(' and ')}), and which one the tag serves could not be read (${dup.error}) - so nothing about this tag was compared`);
    }
  }
  for (const [tag, now] of Object.entries(live)) {
    const was = base[tag];
    if (!was) { newTags.push(tag); continue; }
    const emptyRecord = Object.keys(was.assets || {}).length === 0 && Object.keys(now.assets).length > 0;
    const recordedEmpty = was.empty === true;
    for (const [name, a] of Object.entries(now.assets)) {
      checked++;
      const b = (was.assets || {})[name];
      const rec = repl.byKey.get(`${tag}\u0000${name}`);
      if (!b) {
        if (recordedEmpty) {
          fail.push(`${tag} ${name} is on a release the baseline records as PUBLISHED AND HOLDING NOTHING - so either that record was written from a read that failed, or a file was added to a published release after it was recorded. Both are defects and this is the tag: a published release's files are immutable, and a release that holds nothing is not a release that gained one`);
        } else if (emptyRecord) {
          fail.push(`${tag} ${name} is on the release and the baseline records that release with NO assets at all - a published release never has none, so the recorded state was a read that failed, not a release that changed. Re-record that one entry from the release itself (its own .sha256 files are the evidence); do not re-baseline the tree`);
        } else if (rec) {
          fail.push(`${tag} ${name} is not in the baseline and a replacement record claims it was: a replacement is of a recorded asset, and a new file on a published release is a new tag`);
        } else {
          fail.push(`${tag} ${name} appeared on a published release after it was recorded (size ${a.size}, sha256 ${a.sha256 || 'not reported'}, created ${a.created}) - a published release's assets are immutable; a new file is a new version and a new tag`);
        }
        continue;
      }
      const moved = (b.sha256 && a.sha256 && b.sha256 !== a.sha256) || b.size !== a.size || !b.sha256 || !a.sha256;
      if (rec) {
        const coversBaseline = rec.was.sha256 === b.sha256 && Number(rec.was.size) === Number(b.size);
        const coversRelease = rec.now.sha256 === a.sha256 && Number(rec.now.size) === Number(a.size);
        if (coversBaseline && coversRelease) {
          used.push(`${tag} ${name} was replaced on purpose on ${rec.on}: ${rec.reason}`);
          continue;
        }
        if (!moved) {
          fail.push(`${tag} ${name} still hashes to what the baseline recorded, and a replacement record says its bytes were replaced on ${rec.on} - the record outlived its fact, and a record nobody checks is a licence`);
        } else if (!coversBaseline) {
          fail.push(`${tag} ${name} moved, and the replacement record's "was" (${rec.was.sha256} / ${rec.was.size}) is not what the baseline recorded (${b.sha256} / ${b.size}) - the record describes a different transition`);
        } else {
          fail.push(`${tag} ${name} moved, and the replacement record's "now" (${rec.now.sha256} / ${rec.now.size}) is not what the release holds (${a.sha256} / ${a.size}) - the record describes a different transition`);
        }
        continue;
      }
      if (b.sha256 && a.sha256 && b.sha256 !== a.sha256) {
        fail.push(`${tag} ${name} bytes changed under the same tag: recorded ${b.sha256} (${b.size} bytes), now ${a.sha256} (${a.size} bytes)`);
      } else if (b.size !== a.size) {
        fail.push(`${tag} ${name} size changed under the same tag: recorded ${b.size}, now ${a.size}`);
      } else if (!b.sha256 || !a.sha256) {
        fail.push(`${tag} ${name} has no sha256 to compare (recorded ${b.sha256}, now ${a.sha256}) - GitHub did not report a digest for it, so this asset cannot be proved unchanged`);
      }
    }
    for (const name of Object.keys(was.assets || {})) {
      if (!now.assets[name]) fail.push(`${tag} ${name} was recorded and is no longer on the release - an asset that disappears from a published release is the same defect as one that changes`);
    }
  }
  for (const [key, rec] of repl.byKey) {
    if (!used.some((u) => u.startsWith(`${rec.tag} ${rec.asset} `))) {
      const covered = Object.entries(live).some(([tag, now]) => tag === rec.tag && now.assets[rec.asset]);
      if (!covered) fail.push(`${rec.tag} ${rec.asset}: a replacement record names an asset that is not on that release any more - the record is about nothing`);
    }
  }
  return { fail, used, checked, newTags };
}

/* The write path's decision, as a function, so --self-test can hold it to planted cases: which empty
   published releases are refused, which are recorded because a person named them, and which names could
   not be honoured because the listing never returned that tag. */
function emptyDecision(emptyTags, namedTags, liveTags) {
  const named = new Set(namedTags);
  const live = new Set(liveTags);
  return {
    refuse: emptyTags.filter((t) => !named.has(t)),
    record: emptyTags.filter((t) => named.has(t)),
    unreadable: namedTags.filter((t) => !live.has(t))
  };
}

function selfTest() {
  const rel = (assets) => ({ published: '2026-12-01T00:00:00Z', assets });
  const a = (sha, size, created = '2026-12-01T00:01:00Z') => ({ sha256: sha, size, created });
  const rec = (over = {}) => Object.assign({
    tag: 't1', asset: 'f.exe', on: '2026-12-11',
    was: { sha256: 'aa', size: 10 }, now: { sha256: 'bb', size: 11 },
    reason: 'the first build shipped a wrong icon and the file was replaced on purpose'
  }, over);
  const repl = (list) => ({ byKey: new Map(list.map((r) => [`${r.tag}\u0000${r.asset}`, r])), problems: [] });
  const cases = [
    ['an unchanged asset passes', { t1: rel({ 'f.exe': a('aa', 10) }) }, { t1: rel({ 'f.exe': a('aa', 10) }) }, repl([]), false],
    ['bytes that moved with no record fail', { t1: rel({ 'f.exe': a('aa', 10) }) }, { t1: rel({ 'f.exe': a('bb', 11) }) }, repl([]), true],
    ['bytes that moved with a record naming both sides pass', { t1: rel({ 'f.exe': a('aa', 10) }) }, { t1: rel({ 'f.exe': a('bb', 11) }) }, repl([rec()]), false],
    ['a record whose "now" is not what the release holds fails', { t1: rel({ 'f.exe': a('aa', 10) }) }, { t1: rel({ 'f.exe': a('bb', 11) }) }, repl([rec({ now: { sha256: 'cc', size: 11 } })]), true],
    ['a record whose "was" is not what the baseline held fails', { t1: rel({ 'f.exe': a('aa', 10) }) }, { t1: rel({ 'f.exe': a('bb', 11) }) }, repl([rec({ was: { sha256: 'zz', size: 10 } })]), true],
    ['a record for bytes that never moved fails, because the record outlived its fact', { t1: rel({ 'f.exe': a('aa', 10) }) }, { t1: rel({ 'f.exe': a('aa', 10) }) }, repl([rec()]), true],
    ['an asset that appeared with no record fails', { t1: rel({ 'f.exe': a('aa', 10) }) }, { t1: rel({ 'f.exe': a('aa', 10), 'g.exe': a('cc', 3) }) }, repl([]), true],
    ['an asset that disappeared fails', { t1: rel({ 'f.exe': a('aa', 10) }) }, { t1: rel({}) }, repl([]), true],
    ['a release recorded with no assets at all is named as a failed read, not a release that changed', { t1: rel({}) }, { t1: rel({ 'f.exe': a('aa', 10) }) }, repl([]), true],
    ['a new release is not a failure', {}, { t9: rel({ 'f.exe': a('aa', 10) }) }, repl([]), false],
    ['two published releases under one tag is a failure of its own', { t1: rel({ 'f.exe': a('aa', 10) }) }, { t1: rel({ 'f.exe': a('aa', 10) }) }, repl([]), true, [{ tag: 't1', ids: [1, 2], assetCounts: [1, 0], served: 1 }]]
  ];
  let bad = 0;
  for (const [name, base, live, r, wantFail, dups] of cases) {
    const got = compare(base, live, r, dups || []).fail.length > 0;
    if (got === wantFail) {
      console.log(`ok   ${name}`);
    } else {
      console.log(`FAIL ${name} - expected ${wantFail ? 'a failure' : 'no failure'}`);
      bad++;
    }
  }
  const emptyRecordNamed = compare({ t1: rel({}) }, { t1: rel({ 'f.exe': a('aa', 10) }) }, repl([])).fail.join(' ');
  if (emptyRecordNamed.includes('NO assets at all')) {
    console.log('ok   the empty-record failure says the recorded state was a read that failed');
  } else {
    console.log('FAIL the empty-record failure does not say what went wrong');
    bad++;
  }
  /* A RECORDED-EMPTY RELEASE AND A RECORD-WRITTEN-FROM-A-FAILED-READ ARE NOT THE SAME SENTENCE. The first
     says a person looked and the release holds nothing; the second says the record is wrong. A check that
     says the first when it means the second sends the next reader to the wrong place. */
  const recordedEmptyNamed = compare({ t1: { published: '2026-12-01T00:00:00Z', assets: {}, empty: true } }, { t1: rel({ 'f.exe': a('aa', 10) }) }, repl([])).fail.join(' ');
  if (recordedEmptyNamed.includes('PUBLISHED AND HOLDING NOTHING')) {
    console.log('ok   a file on a release recorded as holding nothing says so, and does not blame a failed read');
  } else {
    console.log('FAIL a release recorded as holding nothing is not named as such when a file appears on it');
    bad++;
  }
  /* THE WRITE PATH'S DECISION, against planted cases. The three facts it has to keep apart: an empty release
     nobody named, an empty release a person named, and a name for a tag the listing never returned. */
  const decisions = [
    ['an empty published release nobody named is refused', emptyDecision(['t1'], [], ['t1']), { refuse: ['t1'], record: [], unreadable: [] }],
    ['an empty published release a person named is recorded', emptyDecision(['t1'], ['t1'], ['t1']), { refuse: [], record: ['t1'], unreadable: [] }],
    ['naming one empty release does not excuse another', emptyDecision(['t1', 't2'], ['t1'], ['t1', 't2']), { refuse: ['t2'], record: ['t1'], unreadable: [] }],
    ['a name for a tag the listing never returned is refused, so a failed read cannot be recorded as empty', emptyDecision([], ['t1'], []), { refuse: [], record: [], unreadable: ['t1'] }],
    ['a name for a tag the listing did return, on a release that holds files, records nothing and refuses nothing', emptyDecision([], ['t1'], ['t1']), { refuse: [], record: [], unreadable: [] }]
  ];
  for (const [name, got, want] of decisions) {
    const same = JSON.stringify(got) === JSON.stringify(want);
    if (same) console.log(`ok   ${name}`);
    else { console.log(`FAIL ${name} - got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); bad++; }
  }
  const files = [
    ['a record with no reason is not read', rec({ reason: 'x' }), true],
    ['a record with no date is not read', rec({ on: '' }), true],
    ['a record that names only one side is not read', rec({ now: null }), true],
    ['a record with a date and a reason is read', rec(), false]
  ];
  for (const [name, record, wantProblem] of files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repl-'));
    const f = path.join(dir, 'r.json');
    fs.writeFileSync(f, JSON.stringify({ replacements: [record] }));
    const got = loadReplacements(f).problems.length > 0;
    fs.rmSync(dir, { recursive: true, force: true });
    if (got === wantProblem) console.log(`ok   ${name}`);
    else { console.log(`FAIL ${name}`); bad++; }
  }
  const total = cases.length + 1 + files.length;
  console.log(`asset-baseline: ${total - bad} of ${total} planted cases behave`);
  return bad ? 1 : 0;
}

if (SELF_TEST) {
  process.exit(selfTest());
}

if (WRITE) {
  /* A published release with no assets is a read that failed, not a release that has none: every
     release in this repo is published by a workflow that uploads its files in the same run. Writing it
     would record a state no release is ever in, and the check would then report the real assets as
     having appeared - which is exactly the red on eon-desktop-v1.12.11 that this guard is for. */
  if (duplicateTags.length) {
    console.log(`REFUSED: ${duplicateTags.length} tag(s) name more than one published release (${duplicateTags.map((d) => `${d.tag}: ${d.ids.join(' + ')}`).join('; ')}). Recording one of them would be a guess about which object the tag means, and on 9 December that guess recorded the empty one. Nothing was written - delete the release that the tag does not serve, then run it again.`);
    process.exit(3);
  }
  const empty = Object.entries(live).filter(([, r]) => Object.keys(r.assets).length === 0).map(([t]) => t);
  const decision = emptyDecision(empty, RECORD_EMPTY, Object.keys(live));
  if (decision.unreadable.length) {
    console.log(`REFUSED: ${decision.unreadable.length} tag(s) were named with --record-empty and the listing never returned them (${decision.unreadable.join(', ')}). A name for a release that was not read is not a fact about it: an unread release cannot be recorded as holding nothing, and that is what keeps a failed read a failure. Nothing was written - check the tag name, and re-run once the listing returns it.`);
    process.exit(3);
  }
  if (decision.refuse.length) {
    console.log(`REFUSED: ${decision.refuse.length} published release(s) came back with no assets at all (${decision.refuse.slice(0, 6).join(', ')}${decision.refuse.length > 6 ? ', ...' : ''}). A published release has files; an empty list is a read that failed. Nothing was written - run it again, and if it still comes back empty, look at the release by hand and then name it with --record-empty <tag> so the record says it holds nothing rather than skipping it.`);
    process.exit(3);
  }
  const ordered = Object.fromEntries(Object.entries(live).sort(([a], [b]) => a.localeCompare(b)));
  const recordedEmpty = [];
  for (const t of decision.record) {
    ordered[t] = { ...ordered[t], empty: true };
    recordedEmpty.push(t);
  }
  fs.writeFileSync(BASELINE, JSON.stringify(ordered, null, 2) + '\n');
  const n = Object.values(ordered).reduce((k, r) => k + Object.keys(r.assets).length, 0);
  console.log(`asset baseline written: ${Object.keys(ordered).length} published release(s), ${n} asset(s) -> ${path.relative(root, BASELINE)}`);
  /* NAMED, NOT ABSORBED. A release recorded as holding nothing is the one entry a reader must be able to
     find without reading the whole file, so the write says each one out loud. */
  if (recordedEmpty.length) {
    console.log(`RECORDED AS PUBLISHED AND HOLDING NOTHING (${recordedEmpty.length}): ${recordedEmpty.join(', ')}. Each was named with --record-empty; a file appearing on one of them is still a failure.`);
  }
  process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
  console.log(`FAIL: no baseline at ${path.relative(root, BASELINE)} - run this with --write once, on a day the releases are known good`);
  process.exit(1);
}
const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
const repl = loadReplacements();
let bad = 0;
const fail = (m) => { console.log('FAIL ' + m); bad++; };
for (const p of repl.problems) fail(p);

const { fail: found, used, checked, newTags } = compare(base, live, repl, duplicateTags);
for (const f of found) fail(f);
for (const u of used) console.log('recorded replacement: ' + u);

if (newTags.length) {
  console.log(`note: ${newTags.length} published release(s) are newer than the baseline (${newTags.slice(0, 6).join(', ')}${newTags.length > 6 ? ', ...' : ''}) - run with --write to record them; not a failure`);
}
const recordedEmptyTags = Object.keys(base).filter((t) => base[t] && base[t].empty === true);
if (recordedEmptyTags.length) {
  console.log(`note: ${recordedEmptyTags.length} published release(s) are recorded as holding nothing (${recordedEmptyTags.slice(0, 6).join(', ')}${recordedEmptyTags.length > 6 ? ', ...' : ''}) - recorded on purpose, not absorbed: a file appearing on one of them is still a failure`);
}
const missing = Object.keys(base).filter((t) => !live[t]);
if (missing.length) console.log(`note: ${missing.length} recorded release(s) are not in the API listing any more (${missing.slice(0, 4).join(', ')}${missing.length > 4 ? ', ...' : ''})`);

if (bad) {
  console.log(`FAIL: ${bad} finding(s) - an asset or a tag that no longer matches the baseline; ${checked} asset(s) compared against ${Object.keys(base).length} recorded release(s)`);
  process.exit(1);
}
console.log(`OK: ${checked} asset(s) on ${Object.keys(base).length} published release(s) still hash to what was recorded; no bytes moved under a tag that did not`);
