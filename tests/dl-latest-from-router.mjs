// /latest follows the router, and the document is only its fallback.
//
// On 2026-12-12 /latest/ferry/linux handed out ferry-va456465 while /version/ferry/linux and
// /dl/ferry/linux both resolved ferry-v0.1.1 - one surface of three reading the generated document
// while the other two read the releases. The document is a snapshot, so that disagreement is not a
// bug in any one of them; it is the snapshot and the live answer being two different things.
//
// These cases hold the two properties that matter: when the router can answer, /latest takes the
// router's answer even though the document names something older, and when the router cannot answer,
// /latest falls back to the document and says so. Both say which reader they used.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = 'tools/release/datum-dl-worker/worker.js';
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
let calls = [];
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  calls.push(u.href);
  if (u.href.startsWith(DOC)) return json(DOCUMENT);
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (routerDown) return json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0' });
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
  return { status: res.status, location: res.headers.get('location') || '', source: res.headers.get('x-dl-source') || '', calls: calls.slice() };
};

// 1. The router can answer, and it is newer than the document. /latest must follow the router.
const live = await ask('/latest/ferry/linux');
ok(live.status === 302, '/latest answers a redirect (got ' + live.status + ')');
ok(live.location.includes('ferry-v0.1.1'), 'and it names the release the router resolved, not the document\'s older tag (' + live.location + ')');
ok(live.location.includes('FERRY-0.1.1-x86_64.AppImage'), 'with the file that release actually carries (' + live.location + ')');
ok(live.source === 'router', 'and says the router answered (x-dl-source: ' + live.source + ')');

// 2. The router cannot answer. /latest must still give a person a file, and say where it came from.
routerDown = true;
const fallback = await ask('/latest/ferry/linux');
ok(fallback.status === 302, 'with the router unreadable /latest still answers a redirect (got ' + fallback.status + ')');
ok(fallback.location.includes('ferry-va456465'), 'and it falls back to the document\'s row (' + fallback.location + ')');
ok(fallback.source === 'document', 'and says the document answered (x-dl-source: ' + fallback.source + ')');
routerDown = false;

// 3. /version keeps the opposite policy: an app gets an honest failure rather than a stale answer.
routerDown = true;
const versionDown = await ask('/version/ferry/linux');
ok(versionDown.status !== 302, '/version never answers a redirect, whatever happens (' + versionDown.status + ')');
routerDown = false;

console.log(failures ? `\n${failures} failure(s)` : '\nall cases passed');
process.exit(failures ? 1 : 0);
