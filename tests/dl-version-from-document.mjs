// /version answers from the generated document, not by walking the release feed.
//
// On 2026-12-12 at 12:41:55Z GET /version/cortex/mac answered lookup_failed with Cloudflare's "Too many
// subrequests by single Worker invocation": the per-answer walk enumerates feed pages and follows tags, so
// its cost grows with the release feed, which is past a thousand releases. The same releases were also
// being resolved twice - once when versions.json was generated, once per request - and two readers of one
// fact can disagree, which is the disagreement this repo has spent two days chasing.
//
// So the route reads the document the generator already writes. These cases hold the two properties that
// matter: the answer costs one subrequest, and it is the document's own row rather than a second opinion.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { graphqlResponse, noteGap, reportGaps } from './lib/github-graphql.mjs';
import { pathToFileURL } from 'node:url';

const SRC = 'tools/release/datum-dl-worker/worker.js';
const DOC = 'https://datum-dl.pages.dev/versions.json';
const ROW = {
  state: 'build',
  version: '5.87.1',
  tag: 'cortex-desktop-v5.87.1-r35',
  file: 'CORTEX-Setup-5.87.1-35.exe',
  url: 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/cortex-desktop-v5.87.1-r35/CORTEX-Setup-5.87.1-35.exe',
  size: 105741824,
  published: '2026-12-11T08:31:03Z',
  sha256: '0c40182d357fe3e47cc6ff094d9d2baab367480cdb921e4196ec9065e84c1390',
};
const DOCUMENT = { generated: '2026-12-12T12:29:33.026Z', products: { cortex: { platforms: { mac: ROW } } } };
const RELEASES = [
  { tag_name: 'stash-android-v1.0.13', html_url: 'x', draft: false, prerelease: false, published_at: '2026-12-11T09:00:00Z', assets: [{ name: 'stash.apk', size: 1 }] },
  { tag_name: 'cortex-desktop-v5.87.1-r35', html_url: 'x', draft: false, prerelease: false, published_at: '2026-12-11T08:31:03Z', assets: [{ name: 'CORTEX-Setup-5.87.1-35.exe', size: 1 }] },
  { tag_name: 'cortex-desktop-v5.87.2', html_url: 'x', draft: false, prerelease: false, published_at: '2026-12-12T10:00:00Z', assets: [{ name: 'CORTEX-Setup-5.87.2.exe', size: 1 }, { name: 'CORTEX-macOS-arm64-5.87.2.dmg', size: 1 }] },
];
// Which tags the matching-refs read reports. The document's row is trusted only while it names the
// newest of them; the "document behind" case flips this to a newer tag.
let TAGS = ['cortex-desktop-v5.87.1-r35', 'stash-android-v1.0.13'];

let calls = [];
let docDown = false;
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const harnessGaps = new Set();
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  calls.push(u.href);
  if (u.href === DOC) return docDown ? json({ message: 'the document is having a moment' }, 500) : json(DOCUMENT);
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  /* The endpoint the worker reads the list from; without it every read here fell through to the
     not-stubbed 500 and the cases measured the stub. */
  if (u.pathname === '/graphql') return graphqlResponse(json, RELEASES, init);
  if (u.pathname.endsWith('/releases')) return json(Number(u.searchParams.get('page') || '1') === 1 ? RELEASES : []);
  if (u.pathname.includes('/git/matching-refs/tags/')) {
    const p = decodeURIComponent(u.pathname.split('/git/matching-refs/tags/')[1]);
    return json(TAGS.filter((t) => t.startsWith(p)).map((t) => ({ ref: 'refs/tags/' + t })));
  }
  if (u.pathname.includes('/releases/tags/')) {
    const t = decodeURIComponent(u.pathname.split('/releases/tags/')[1]);
    const r = RELEASES.find((x) => x.tag_name === t);
    return r ? json(r) : json({ message: 'Not Found' }, 404);
  }
  noteGap(u, harnessGaps);
  return json({ message: 'not stubbed: ' + u.href }, 500);
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-version-doc-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import(pathToFileURL(tmp).href)).default;
fs.rmSync(tmp, { force: true });

let failures = 0;
const ok = (cond, what) => { if (!cond) failures++; console.log((cond ? 'PASS: ' : 'FAIL: ') + what); };
const ask = async (p) => {
  calls = [];
  const res = await worker.fetch(new Request('https://dl.example.invalid' + p), {}, { waitUntil() {} });
  const body = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(body); } catch { /* reported by the case that needs it */ }
  return { status: res.status, json: parsed, calls: calls.slice() };
};

// 1. The document carries it, so the walk does not run: one subrequest, and it is the document read.
const one = await ask('/version/cortex/mac');
ok(one.status === 200, 'a product the document carries answers 200 (got ' + one.status + ')');
ok(one.calls[0] === DOC, 'and the first read is the document itself (made ' + one.calls.length + ': ' + one.calls.join(', ') + ')');
/* The property is "no walk of the release feed", and that is what is asserted. The count bound used to
   be 3, which was right when this route read the document and one matching-refs page; it now also asks
   newestTagFor whether the document is behind, and that is one matching-refs read per prefix per family
   - measured on 2026-12-13: the document, then cortex-desktop-v and omniverse-v twice each, five calls
   and no /releases. A bound that had not moved with the design turned a healthy route into a red suite
   and blocked the router deploy, which is how a stale number hides a green. */
ok(!one.calls.some((u) => u.includes('/releases')), 'and it never walks the release feed (made ' + one.calls.length + ' calls: ' + one.calls.join(', ') + ')');
ok(one.calls.length <= 1 + 2 * 2, 'and it stays inside one document read plus one matching-refs read per prefix per family (made ' + one.calls.length + ')');
ok(one.json && one.json.source === 'document', 'and says which reader answered (got ' + (one.json && one.json.source) + ')');

// 2. The answer IS the document's row. This is the property that stops the feed and the route from
//    disagreeing: not "they are usually equal" but "one is read from the other".
ok(one.json && one.json.version === ROW.version, 'the version is the document\'s (' + (one.json && one.json.version) + ' vs ' + ROW.version + ')');
ok(one.json && one.json.tag === ROW.tag, 'the tag is the document\'s (' + (one.json && one.json.tag) + ')');
ok(one.json && one.json.file === ROW.file, 'the file is the document\'s (' + (one.json && one.json.file) + ')');

// 3. The address is still GitHub's release path, not the document's own door link: a download must not
//    start streaming through our Worker because the facts moved.
ok(one.json && one.json.url === 'https://github.com/aethongroup/aethon-desktop/releases/download/' + ROW.tag + '/' + ROW.file,
  'the link is the release asset, not the door address (got ' + (one.json && one.json.url) + ')');

// 4. A product the document does not carry is a recorded miss, not a walk. Since 2026-12-24 the route
//    answers from the document and does not paginate the release list inside a request: the walk belongs
//    to the job that writes the document. The answer names which of the two happened, so a gap in the
//    feed is still not an outage.
const other = await ask('/version/stash/android');
ok(other.status === 404, 'a product the document does not carry answers 404, not a walk (got ' + other.status + ')');
ok(other.json && other.json.error === 'document_missing', 'and names the miss (got ' + (other.json && other.json.error) + ')');
ok(other.json && other.json.reason === 'walk_document_missing', 'and says it was a gap in the document, not an outage (got ' + (other.json && other.json.reason) + ')');
ok(!other.calls.some((u) => /api\.github\.com/.test(String(u))), 'and made no release-list call at all (made ' + other.calls.length + ' fetch(es): ' + other.calls.join(', ').slice(0, 160) + ')');

// 5. The document naming an older tag than the family has is the failure this guard exists for:
//    versions.json said ORION's Windows build was 0.5.3 while orion-desktop-v0.5.4 was published, and an
//    update check answered from the document would have told every ORION install it was current.
// A rebuild is the same version: the document's 5.87.1 row is not behind a 5.87.1-r35 tag, and the
// rebuild carries no mac asset, so treating it as newer sent every CORTEX mac read down the walk.
TAGS = ['cortex-desktop-v5.87.1-r35'];
const rebuild = await ask('/version/cortex/mac');
ok(rebuild.json && rebuild.json.source === 'document', 'a rebuild tag of the same version is not "behind" (got ' + (rebuild.json && rebuild.json.source) + ')');
ok(rebuild.json && rebuild.json.version === '5.87.1', 'and the document still answers (got ' + (rebuild.json && rebuild.json.version) + ')');

/* A document behind a published tag. Since 2026-12-23 the answer is the document's row and nothing else:
   an updater is only ever told about a build it can download, and the newest-tag read that used to annotate
   the lag came off the request path because it was a GitHub read that outlived the response - 9,217
   /version requests answered 504 at the edge on 2026-12-23 while named callers got 200s. The generator
   reads the release list when it writes the document; the door answers the row the feed serves.
   These assertions are inverted on purpose: a response that ever claims an observed tag again fails here. */
TAGS = ['cortex-desktop-v5.87.1-r35', 'cortex-desktop-v5.87.2', 'stash-android-v1.0.13'];
const behind = await ask('/version/cortex/mac');
ok(behind.json && behind.json.version === '5.87.1', 'a document behind a published tag still answers the document row (got ' + (behind.json && behind.json.version) + ')');
ok(behind.json && behind.json.source === 'document', 'and it is the document that answered (got ' + (behind.json && behind.json.source) + ')');
ok(behind.json && behind.json.document_behind === undefined, 'and claims no observation at all - document_behind is absent rather than false (got ' + (behind.json && behind.json.document_behind) + ')');
ok(behind.json && behind.json.observed_tag === undefined, 'and names no observed tag, because the newest-tag read is not on this route (got ' + (behind.json && behind.json.observed_tag) + ')');
ok(behind.json && behind.json.observed_version === undefined, 'and no observed version either (got ' + (behind.json && behind.json.observed_version) + ')');
ok(behind.json && behind.json.cross_check === 'not_run', 'and says the cross-check was not run (got ' + (behind.json && behind.json.cross_check) + ')');
ok(behind.json && /generator/.test(String(behind.json.cross_check_note)), 'and names the generator as the owner of that check', String(behind.json && behind.json.cross_check_note).slice(0, 90));
TAGS = ['cortex-desktop-v5.87.1-r35', 'stash-android-v1.0.13'];

// 6. The document being down is not a dead route, and it is not a walk either: the route records the
//    outage as a miss and serves the last complete answer this location holds when there is one.
docDown = true;
const down = await ask('/version/cortex/mac');
ok(down.status === 200 || down.status === 404, 'an unreadable document does not crash the route (got ' + down.status + ')');
ok(!down.calls.some((u) => /api\.github\.com/.test(String(u))), 'and it did not fall back to walking the release list (made ' + down.calls.length + ' calls)');
docDown = false;

// 7. An update check may not be answered from an older cached row. With the document behind and the
//    walk failing, the route says it could not check - never a stale row that reads as "you are
//    current". Last-good stays for the routes that hand a person bytes.
TAGS = ['cortex-desktop-v5.87.2'];
docDown = true;
globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  calls.push(u.href);
  if (u.href === DOC) return docDown ? json({ message: 'the document is having a moment' }, 500) : json(DOCUMENT);
  return json({ message: 'upstream is having a moment' }, 500);
};
const cannot = await ask('/version/cortex/mac');
ok(cannot.json && cannot.json.source === undefined, 'an unreadable document is not a row either');
ok(cannot.status === 404 || cannot.status === 503, 'a document that cannot be read is a recorded miss or a refusal, never a row (got ' + cannot.status + ')');
ok(cannot.json && (cannot.json.error === 'document_missing' || cannot.json.error === 'could_not_check'), 'and says it could not check (got ' + (cannot.json && cannot.json.error) + ')');
ok(cannot.json && cannot.json.version === undefined, 'and carries no version at all (got ' + (cannot.json && cannot.json.version) + ')');
docDown = false;

// 8. A retired product still answers its own installed client. main's decision, 2026-12-23 07:30, split
//    two readers one row was serving: /dl and /latest hand out files, so a retired product owns none and
//    the door points at the successor; /version answers an INSTALLED CLIENT about itself, so it must keep
//    saying "your family's last build, retired, here is the successor". The shipped 2.7.14 parses this
//    answer, and a 404 on a student's phone reads as a failed update rather than as "nothing to do". The
//    row owns no file for the download layer; version_file and version_sha256 are the version layer's own
//    fields, named for it and never a download. This is the shape the edge check must require for a
//    retired product instead of requiring the Worker to mirror Pages.
const RETIRED = {
  state: 'retired', retired: true, retired_of: 'alhayat-room', door: '/dl/alhayat-room/android',
  version: '2.7.14', tag: 'alhayat-android-v2.7.14', version_file: 'AlHayat-2.7.14.apk',
  version_sha256: '29a5040ab4a31f13f96de9d187da8bbde15f0b4a90d0822ff06c08d3f81250cb',
  published: '2026-12-23T02:29:03Z',
};
DOCUMENT.products.alhayat = { platforms: { android: RETIRED } };
TAGS = ['cortex-desktop-v5.87.1-r35', 'stash-android-v1.0.13', 'alhayat-android-v2.7.14'];
const retired = await ask('/version/alhayat/android');
ok(retired.status === 200, 'a retired product answers 200 to its installed client (got ' + retired.status + ')');
ok(retired.json && retired.json.retired === true, 'and says it is retired (got ' + (retired.json && retired.json.retired) + ')');
ok(retired.json && retired.json.version === '2.7.14', 'with the family\'s own last version (got ' + (retired.json && retired.json.version) + ')');
ok(retired.json && retired.json.tag === 'alhayat-android-v2.7.14', 'and its own tag (got ' + (retired.json && retired.json.tag) + ')');
// main's decision, 2026-12-23 15:30: a retired row names neither the file nor the digest, even when the row
// still carries them, because /sha256 answers nothing for it and a reader could fetch a file the route
// says does not exist. The row keeps version_file for /dl's door; the answer does not carry it.
ok(retired.json && retired.json.file === undefined, 'and names no file, though the row still carries one (got ' + (retired.json && retired.json.file) + ')');
ok(retired.json && retired.json.sha256 === undefined, 'and names no digest (got ' + String(retired.json && retired.json.sha256).slice(0, 12) + ')');
ok(retired.json && retired.json.successor && JSON.stringify(retired.json.successor).includes('alhayat-room'), 'and the successor named beside it (got ' + JSON.stringify(retired.json && retired.json.successor) + ')');
ok(retired.json && retired.json.retired_of === 'alhayat-room', 'and which family it retired in favour of (got ' + (retired.json && retired.json.retired_of) + ')');
ok(retired.json && retired.json.source === 'document', 'answered from the document rather than a walk (got ' + (retired.json && retired.json.source) + ')');
// The exemption is named, not "any row that is not a build": a held row still refuses, or the next
// non-build state would inherit an answer nobody decided for it.
DOCUMENT.products.alhayat.platforms.mac = { state: 'held', version: '2.7.14', tag: 'alhayat-mac-v2.7.14', file: 'AlHayat-2.7.14.dmg' };
const held = await ask('/version/alhayat/mac');
ok(!(held.json && held.json.retired === true), 'a held row is not a retired row and does not answer the no-op (got ' + held.status + ')');
TAGS = ['cortex-desktop-v5.87.1-r35', 'stash-android-v1.0.13'];
delete DOCUMENT.products.alhayat;

// 9. The digest route refuses a retired row. /sha256 is a download-layer route and a retired product owns
//    no download, so naming its file is the same lie /dl would have told - in the one place a person goes to
//    verify bytes. main's decision, 2026-12-23 08:40. The version layer keeps its digest on /version only.
DOCUMENT.products.alhayat = { platforms: { android: RETIRED } };
TAGS = ['cortex-desktop-v5.87.1-r35', 'stash-android-v1.0.13', 'alhayat-android-v2.7.14'];
const digest = await ask('/sha256/alhayat/android');
ok(digest.status === 404, 'the digest route refuses a retired row (got ' + digest.status + ')');
ok(digest.json && digest.json.error === 'no_asset' && digest.json.retired === true, 'and says there is no asset because it is retired (got ' + JSON.stringify(digest.json && digest.json.error) + ')');
ok(!(digest.json && digest.json.sha256) && !/29a5040a/.test(JSON.stringify(digest.json || {})), 'and carries no digest for a file nobody can download');
TAGS = ['cortex-desktop-v5.87.1-r35', 'stash-android-v1.0.13'];
delete DOCUMENT.products.alhayat;

if (reportGaps(harnessGaps)) failures++;
console.log(failures ? '\n' + failures + ' FAILED' : '\n/version reads the document: one subrequest, the document\'s own row');
process.exit(failures ? 1 : 0);
