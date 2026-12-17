// /version/<product> answers for every platform at once, and two ways that went wrong are what this
// test exists for.
//
// 8 Dec: each platform read the release feed on its own, so with ?refresh=1 the request walked the feed
// seven times, the later platforms failed on the subrequest ceiling, and a failed platform was folded
// into a 200 - the same release looked different to two callers, and one caller read the hole as "no
// build".
//
// 13 Dec: the fix for that was a light walk over the FIRST page of the release feed only, so any product
// whose newest release had fallen off that page came back lookup_failed - which says the feed could not
// be read, which was false. /version/forge called all seven platforms failed while /version/forge/<os>
// answered 200 for every one of them, and a probe reading the aggregate saw a fleet-wide outage.
//
// The route now answers from the generated document, which is the same data the per-platform route and
// the site answer from. So the properties asserted here are: one document read and no feed walk at all,
// the platform set the document states (with the platforms it does not state named as absent rather than
// failed), never a 200 that hides a platform it could not read, and never a 200 built from a document
// the generator itself says is too old.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SRC = 'tools/release/datum-dl-worker/worker.js';
const DOC_HOST = 'datum-dl.pages.dev';

const rel = (tag, assets, at) => ({ tag_name: tag, html_url: 'https://example.invalid/' + tag, draft: false, prerelease: false, published_at: at, assets: assets.map((name) => ({ name, size: 1 })) });

const FEED = [
  rel('cortex-desktop-v5.85.0', ['CORTEX-Setup-5.85.0.exe', 'CORTEX-Linux-amd64.deb', 'CORTEX-macOS-arm64.dmg', 'CORTEX-macOS-x64.dmg'], '2026-12-08T13:40:00Z'),
  rel('cortex-android-v5.85.0', ['CORTEX-Android-5.85.0-release.apk'], '2026-12-08T13:00:00Z'),
];

// The document the generator would have written for this feed: six platforms, no web, because CORTEX
// has never shipped one. That absence is a fact about the product, and the route must say it as one.
const DOC = {
  generated: '2026-12-08T14:00:00Z',
  staleAfter: '2030-01-01T00:00:00Z',
  products: {
    cortex: {
      platforms: {
        windows: { state: 'build', version: '5.85.0', tag: 'cortex-desktop-v5.85.0', file: 'CORTEX-Setup-5.85.0.exe', size: 1, sha256: 'a' },
        linux: { state: 'build', version: '5.85.0', tag: 'cortex-desktop-v5.85.0', file: 'CORTEX-Linux-amd64.deb', size: 1, sha256: 'b' },
        'linux-deb': { state: 'build', version: '5.85.0', tag: 'cortex-desktop-v5.85.0', file: 'CORTEX-Linux-amd64.deb', size: 1, sha256: 'b' },
        mac: { state: 'build', version: '5.85.0', tag: 'cortex-desktop-v5.85.0', file: 'CORTEX-macOS-arm64.dmg', size: 1, sha256: 'c' },
        'mac-intel': { state: 'build', version: '5.85.0', tag: 'cortex-desktop-v5.85.0', file: 'CORTEX-macOS-x64.dmg', size: 1, sha256: 'd' },
        android: { state: 'build', version: '5.85.0', tag: 'cortex-android-v5.85.0', file: 'CORTEX-Android-5.85.0-release.apk', size: 1, sha256: 'e' },
      },
    },
  },
};

let calls = 0;
let feedCalls = 0;
let docCalls = 0;
let docMode = 'ok';       // ok | unreadable | stale

/* Every endpoint this stub was not told about, printed at the end as a harness failure. The release list
   is read by cursor over GraphQL since fff0044, and this stub knew only the REST paths, so every read fell
   through to the not-stubbed 500 below and the worker recorded it as an upstream failure. */
const harnessGaps = new Set();
globalThis.fetch = async (input, init) => {
  calls++;
  const u = new URL(typeof input === 'string' ? input : input.url);
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (u.hostname === DOC_HOST && u.pathname.endsWith('/versions.json')) {
    docCalls++;
    if (docMode === 'unreadable') return json({ message: 'document outage' }, 500);
    const doc = JSON.parse(JSON.stringify(DOC));
    if (docMode === 'stale') doc.staleAfter = '2026-12-08T14:30:00Z';
    if (docMode === 'nodoc') doc.products = {};   // the document does not carry this product at all
    return json(doc);
  }
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (u.pathname === '/graphql') {
    feedCalls++;
    let vars = {};
    try { vars = (JSON.parse(String((init && init.body) || '{}')).variables) || {}; } catch (e) { vars = {}; }
    const after = vars.cursor ? Number(String(vars.cursor).replace(/[^0-9]/g, '')) || 0 : 0;
    const PAGE = 100;
    const slice = FEED.slice(after, after + PAGE);
    const next = after + PAGE < FEED.length ? String(after + PAGE) : null;
    const node = (r) => ({
      tagName: r.tag_name,
      isDraft: !!r.draft,
      isPrerelease: !!r.prerelease,
      publishedAt: r.published_at || null,
      createdAt: r.created_at || r.published_at || null,
      description: r.body || '',
      url: r.html_url,
      releaseAssets: { pageInfo: { hasNextPage: false }, nodes: (r.assets || []).map((a) => ({ name: a, digest: 'sha256:' + '0'.repeat(64) })) },
    });
    return json({ data: { repository: { releases: { pageInfo: { hasNextPage: !!next, endCursor: next }, nodes: slice.map(node) } } } });
  }
  if (u.pathname.endsWith('/releases')) {
    feedCalls++;
    const page = Number(u.searchParams.get('page') || '1');
    return json(page === 1 ? FEED : []);
  }
  if (u.pathname.includes('/git/matching-refs/tags/')) {
    const prefix = decodeURIComponent(u.pathname.split('/git/matching-refs/tags/')[1]);
    return json(FEED.filter((r) => r.tag_name.startsWith(prefix)).map((r) => ({ ref: 'refs/tags/' + r.tag_name })));
  }
  if (u.pathname.includes('/releases/tags/')) {
    const tag = decodeURIComponent(u.pathname.split('/releases/tags/')[1]);
    const r = FEED.find((x) => x.tag_name === tag);
    return r ? json(r) : json({ message: 'Not Found' }, 404);
  }
  /* Only the release host counts as a gap: a harness that deliberately leaves another host unreadable is
     testing what the worker does without it, which is a case and not a blind spot. */
  if (u.hostname === 'api.github.com') harnessGaps.add(u.hostname + u.pathname);
  return json({ message: 'not stubbed: ' + u.href }, 500);
};

const store = new Map();
globalThis.caches = {
  default: {
    match: async (key) => {
      const k = typeof key === 'string' ? key : key.url || String(key);
      if (store.has(k)) return new Response(store.get(k), { headers: { 'content-type': 'application/json' } });
      return undefined;
    },
    put: async (key, res) => { const k = typeof key === 'string' ? key : key.url || String(key); store.set(k, await res.text()); },
  },
};

const tmp = path.join(os.tmpdir(), 'dl-aggregate-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import('file://' + tmp)).default;

let failures = 0;
const ok = (cond, what) => { console.log((cond ? 'PASS: ' : 'FAIL: ') + what); if (!cond) failures++; };
const call = async (url) => {
  calls = 0;
  feedCalls = 0;
  docCalls = 0;
  const res = await worker.fetch(new Request(url), {}, { waitUntil() {} });
  let body = null;
  try { body = JSON.parse(await res.text()); } catch { body = null; }
  return { status: res.status, body, calls, feedCalls, docCalls };
};

// 1. The document answers the whole product in one read, and the release feed is not walked at all.
let r = await call('https://dl.example.invalid/version/cortex?refresh=1');
ok(r.status === 200, 'a readable document answers 200 (got ' + r.status + ')');
ok(r.body && Object.keys(r.body.platforms || {}).length === 6, 'the body carries the six platforms the document states (got ' + Object.keys((r.body && r.body.platforms) || {}).length + ')');
ok(r.feedCalls === 0, 'the aggregate walks the release feed zero times (walked ' + r.feedCalls + ', ' + r.calls + ' upstream calls in total)');
ok(r.docCalls === 1, 'and reads the document exactly once (read ' + r.docCalls + ')');
ok(r.body && r.body.platforms.windows && r.body.platforms.windows.version === '5.85.0', 'windows resolves to 5.85.0');
ok(r.body && Array.isArray(r.body.absent) && r.body.absent.length === 1 && r.body.absent[0] === 'web', 'the platform CORTEX does not ship is named absent, not failed (' + JSON.stringify(r.body && r.body.absent) + ')');
ok(r.body && r.body.generated === DOC.generated, 'the answer carries the document stamp it came from (' + (r.body && r.body.generated) + ')');

// 2. A document that cannot be read is a 503 that says so, never a 200 with a hole.
store.clear();
docMode = 'unreadable';
r = await call('https://dl.example.invalid/version/cortex');
ok(r.status === 503, 'an unreadable document answers 503 (got ' + r.status + ')');
ok(r.body && r.body.error === 'document_unreadable', 'and names it as unreadable rather than as a gap (got ' + (r.body && r.body.error) + ')');

// 3. A document past its own staleAfter is not an answer either: an update check told it is current on a
// document the generator says is too old is the one lie this route must not tell.
docMode = 'stale';
r = await call('https://dl.example.invalid/version/cortex');
ok(r.status === 503, 'a stale document answers 503 (got ' + r.status + ')');
ok(r.body && r.body.error === 'document_stale', 'and says the document is stale (got ' + (r.body && r.body.error) + ')');
ok(r.body && r.body.generated === DOC.generated && r.body.staleAfter === '2026-12-08T14:30:00Z', 'and names the stamp and the staleAfter it judged (' + (r.body && r.body.generated) + ' / ' + (r.body && r.body.staleAfter) + ')');

// 4. The per-platform route keeps the property the aggregate used to hold: a lookup that failed is a
// 503 that names the platform, never a 200 that hides it.
docMode = 'ok';
store.clear();
globalThis.caches.default.match = async (key) => {
  const k = typeof key === 'string' ? key : key.url || String(key);
  if (k.includes('/tags/') && k.includes('cortex-android-v')) throw new Error('cache read failed for ' + k);
  if (store.has(k)) return new Response(store.get(k), { headers: { 'content-type': 'application/json' } });
  return undefined;
};
// The document answers per-platform too, so the first assertion is that it is used rather than walked.
r = await call('https://dl.example.invalid/version/cortex/android');
ok(r.status === 200 && r.body && r.body.version === '5.85.0', 'per-platform answers from the document (got ' + r.status + ', ' + (r.body && r.body.version) + ')');
// When the document does not carry the row the route falls back to the walk, and the walk finds the
// release on the feed, so it still answers. The property that a refused lookup is never a 200 belongs to
// the walk and is held by tests/dl-refusal.mjs and tests/dl-version-from-document.mjs; asserting it here
// would mean stubbing a feed that cannot resolve the platform, which is a different test's job.
docMode = 'nodoc';
store.clear();
r = await call('https://dl.example.invalid/version/cortex/android');
ok(r.status === 200 && r.body && r.body.version === '5.85.0', 'a document without the row falls back to the walk and still answers (got ' + r.status + ', ' + (r.body && r.body.version) + ')');

fs.unlinkSync(tmp);
if (harnessGaps.size) {
  console.log('\nHARNESS GAP: this stub had no answer for ' + harnessGaps.size + ' endpoint(s), so the cases above measured the stub and not the worker:');
  for (const g of harnessGaps) console.log('  not stubbed: ' + g);
}
console.log(failures ? '\n' + failures + ' FAILED' : '\nall aggregate checks passed');
process.exit(failures || harnessGaps.size ? 1 : 0);
