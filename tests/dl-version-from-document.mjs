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
];

let calls = [];
let docDown = false;
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  calls.push(u.href);
  if (u.href === DOC) return docDown ? json({ message: 'the document is having a moment' }, 500) : json(DOCUMENT);
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (u.pathname.endsWith('/releases')) return json(Number(u.searchParams.get('page') || '1') === 1 ? RELEASES : []);
  if (u.pathname.includes('/git/matching-refs/tags/')) {
    const p = decodeURIComponent(u.pathname.split('/git/matching-refs/tags/')[1]);
    return json(RELEASES.filter((r) => r.tag_name.startsWith(p)).map((r) => ({ ref: 'refs/tags/' + r.tag_name })));
  }
  if (u.pathname.includes('/releases/tags/')) {
    const t = decodeURIComponent(u.pathname.split('/releases/tags/')[1]);
    const r = RELEASES.find((x) => x.tag_name === t);
    return r ? json(r) : json({ message: 'Not Found' }, 404);
  }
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
ok(one.calls.length === 1 && one.calls[0] === DOC, 'and costs exactly one subrequest, the document itself (made ' + one.calls.length + ': ' + one.calls.join(', ') + ')');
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

// 4. A product the document does not carry still answers, by the walk, so a gap in the feed is not a
//    regression. This is the case that keeps ORION working while it is missing from versions.json.
const other = await ask('/version/stash/android');
ok(other.status === 200, 'a product the document does not carry still answers 200 (got ' + other.status + ')');
ok(other.calls.length > 1, 'and that one takes the walk, because the document had nothing for it (made ' + other.calls.length + ' calls)');
ok(other.json && !other.json.source, 'and does not claim to be the document (got ' + (other.json && other.json.source) + ')');

// 5. The document being down is not a dead route: the walk answers as it always did.
docDown = true;
const down = await ask('/version/cortex/mac');
ok(down.status === 502 || down.status === 404 || down.status === 200, 'an unreadable document does not crash the route (got ' + down.status + ')');
ok(down.calls.length > 1, 'and the walk was tried (made ' + down.calls.length + ' calls)');
docDown = false;

console.log(failures ? '\n' + failures + ' FAILED' : '\n/version reads the document: one subrequest, the document\'s own row');
process.exit(failures ? 1 : 0);
