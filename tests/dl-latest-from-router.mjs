// /latest answers from the download document's row, and the walk is only its fallback.
//
// This file used to assert the opposite: /latest followed the router and the document was its fallback.
// That was right for the fault it was written for on 2026-12-12, when the document named ferry-va456465
// and the releases had moved to ferry-v0.1.1. It stopped being right on 2026-12-13, when the walk it
// preferred broke on a release that did the correct thing: IDENT 2.2.33 published
// IDENT-Linux-x64-2.2.33.AppImage where 2.2.32's asset was IDENT-Linux-x64.AppImage, the walk matches an
// asset by NAME PATTERN, found nothing in 2.2.33, and fell back to the newest release that had one. It
// handed out 2.2.32 for linux, linux-deb and windows while /version and the document both said 2.2.33.
//
// Renaming an asset to carry its version is what a release should do. A router that only works while
// asset names never change is a router that breaks on every good release, and the document already
// states the exact file - the pattern was a second guess at something already written down.
//
// The trade-off this accepts, written down so nobody has to rediscover it: a document that is a stale
// snapshot now hands /latest the older build it names, where before the walk could outrun it. What
// catches that is not this route but the download workflow's own pair check, which compares /latest
// against /version - and /version reads the releases live - so a stale document shows up as a red
// generation rather than as a silent wrong download.
//
// What these cases hold: the document's row answers when it has one; a route the document does not carry
// is refused with no_document_row rather than walked; and an unreadable document is a different refusal
// (document_unreadable) from a missing row. Since 2026-12-13 there is no fallback on this route at all -
// verification happens at generation time, so an exhausted token cannot hand a person an older build
// behind a 302 that reads as success.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { graphqlResponse } from './lib/github-graphql.mjs';
import { pathToFileURL } from 'node:url';

/* --worker points these cases at another version of the file, so the rule they hold can be shown to fail
   when it is taken away: run them against a copy with the walk fallback restored and they go red. */
const SRC = process.argv.includes('--worker') ? process.argv[process.argv.indexOf('--worker') + 1] : 'tools/release/datum-dl-worker/worker.js';
const DOC = 'https://datum-dl.pages.dev/versions.json';

const OLD = {
  state: 'build', version: 'a456465', tag: 'ferry-va456465', file: 'FERRY-va456465-linux-x86_64.AppImage',
  url: 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/ferry-va456465/FERRY-va456465-linux-x86_64.AppImage',
  size: 1, published: '2026-12-11T09:00:00Z', sha256: 'a'.repeat(64),
};
const DOCUMENT = { generated: '2026-12-12T12:29:33.026Z', products: { ferry: { platforms: { linux: OLD } } } };
const RELEASES = [
  { tag_name: 'ferry-va456465', html_url: 'x', draft: false, prerelease: false, published_at: '2026-12-11T09:00:00Z',
    assets: [{ name: 'FERRY-va456465-linux-x86_64.AppImage', size: 1 }] },
  { tag_name: 'ferry-v0.1.1', html_url: 'x', draft: false, prerelease: false, published_at: '2026-12-12T09:00:00Z',
    assets: [{ name: 'FERRY-0.1.1-x86_64.AppImage', size: 1 }] },
];

let routerDown = false;
let routerDownDoc = false;
let calls = [];
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  calls.push(u.href);
  if (u.href.startsWith(DOC)) return routerDownDoc ? json({ message: 'document down' }, 503) : json(DOCUMENT);
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (routerDown) return json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0' });
  /* The list is read by cursor over GraphQL now; without this branch every read fell through to the
     not-stubbed 500 and the cases measured the stub. */
  if (u.pathname === '/graphql') return graphqlResponse(json, RELEASES, init);
  if (u.pathname.endsWith('/releases')) return json(Number(u.searchParams.get('page') || '1') === 1 ? RELEASES : []);
  if (u.pathname.includes('/git/matching-refs/tags/')) {
    const p = decodeURIComponent(u.pathname.split('/git/matching-refs/tags/')[1]);
    return json(RELEASES.map((r) => r.tag_name).filter((t) => t.startsWith(p)).map((t) => ({ ref: 'refs/tags/' + t })));
  }
  if (u.pathname.includes('/releases/tags/')) {
    const t = decodeURIComponent(u.pathname.split('/releases/tags/')[1]);
    const r = RELEASES.find((x) => x.tag_name === t);
    return r ? json(r) : json({ message: 'Not Found' }, 404);
  }
  return json({ message: 'not stubbed: ' + u.href }, 500);
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-latest-router-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import(pathToFileURL(tmp).href)).default;
fs.rmSync(tmp, { force: true });

let failures = 0;
const ok = (cond, what) => { if (!cond) failures++; console.log((cond ? 'PASS: ' : 'FAIL: ') + what); };
const ask = async (p) => {
  calls = [];
  const res = await worker.fetch(new Request('https://dl.example.invalid' + p), {}, { waitUntil() {} });
  const body = await res.text();
  let json = null;
  try { json = JSON.parse(body); } catch (e) { json = null; }
  return { status: res.status, location: res.headers.get('location') || '', source: res.headers.get('x-dl-source') || '', calls: calls.slice(), body, json };
};

// 1. The document names a row. /latest answers it, with the file name the document states - even though
//    the walk would resolve a different, newer release by its asset-name pattern. This is the ident 2.2.33
//    case in miniature: the document's file is FERRY-va456465-linux-x86_64.AppImage and the walk's answer
//    for the same route would be ferry-v0.1.1 / FERRY-0.1.1-x86_64.AppImage.
const live = await ask('/latest/ferry/linux');
ok(live.status === 302, '/latest answers a redirect (got ' + live.status + ')');
ok(live.location.includes('ferry-va456465'), 'and it names the tag the document states, not the walk\'s newer release (' + live.location + ')');
ok(live.location.includes('FERRY-va456465-linux-x86_64.AppImage'), 'with the file name the document states (' + live.location + ')');
ok(live.source === 'document', 'and says the document answered (x-dl-source: ' + live.source + ')');

// 2. A row whose file name the old pattern would never match. The walk would find no asset called this in
//    the newest release and hand out the older one; the document states the file, so /latest answers it.
const RENAMED = { state: 'build', version: '2.2.33', tag: 'ident-v2.2.33', file: 'IDENT-Linux-x64-2.2.33.AppImage',
  url: 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/ident-v2.2.33/IDENT-Linux-x64-2.2.33.AppImage',
  size: 117863043, published: '2026-12-13T01:39:24Z', sha256: 'b'.repeat(64) };
DOCUMENT.products.ident = { platforms: { linux: RENAMED } };
RELEASES.push(
  { tag_name: 'ident-v2.2.32', html_url: 'x', draft: false, prerelease: false, published_at: '2026-12-12T10:54:08Z',
    assets: [{ name: 'IDENT-Linux-x64.AppImage', size: 117736053 }] },
  { tag_name: 'ident-v2.2.33', html_url: 'x', draft: false, prerelease: false, published_at: '2026-12-13T01:39:24Z',
    assets: [{ name: 'IDENT-Linux-x64-2.2.33.AppImage', size: 117863043 }] },
);
const renamed = await ask('/latest/ident/linux');
ok(renamed.status === 302, '/latest answers a redirect for a renamed asset (got ' + renamed.status + ')');
ok(renamed.location.includes('ident-v2.2.33'), 'and it names 2.2.33, the release the document states (' + renamed.location + ')');
ok(renamed.location.includes('IDENT-Linux-x64-2.2.33.AppImage'), 'with the versioned file name, not the old one (' + renamed.location + ')');
ok(renamed.source === 'document', 'and says the document answered (x-dl-source: ' + renamed.source + ')');

// 3. The document carries no row for the route. Since 2026-12-13 that is a refusal, not a walk: /latest
//    reads the document and nothing else, so there is no older build to hand out and no GitHub call to
//    make at the moment somebody taps Download. The refusal names the case so the next reader knows which
//    half is missing - the row the generation should have written.
const noRow = await ask('/latest/ferry/windows');
ok(noRow.status === 404, 'a route the document does not carry is refused (got ' + noRow.status + ')');
ok(noRow.json && noRow.json.error === 'no_document_row', 'and the refusal says the document has no row (' + (noRow.json && noRow.json.error) + ')');
ok(!noRow.location, 'and issues no redirect to an older build (' + noRow.location + ')');
ok(noRow.calls.filter((c) => String(c).includes('api.github.com')).length === 0, 'and makes no releases call looking for one (' + noRow.calls.join(' ') + ')');

// 4. The document cannot be read at all. Different problem, different name, and still no fallback.
routerDownDoc = true;
const docDown = await ask('/latest/ferry/linux');
ok(docDown.status === 503, 'with the document unreadable /latest answers a could-not-read (got ' + docDown.status + ')');
ok(docDown.json && docDown.json.error === 'document_unreadable', 'and says the document was unreadable rather than that it had no row (' + (docDown.json && docDown.json.error) + ')');
routerDownDoc = false;

if (failures) { console.log('\n' + failures + ' failure(s)'); process.exit(1); }
console.log('\nall ' + 4 + ' cases pass');
