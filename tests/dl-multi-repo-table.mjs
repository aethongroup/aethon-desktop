// A product whose platforms publish from different repositories is resolved from the repository each
// platform lives in, not from the product's default one.
//
// /dl/versions builds its table from one candidate list per product, and that list was built from
// repoFor(product) - the default repository - while every platform's row was judged against it. For MAJLIS,
// whose desktop packages publish from majlis-desktop and whose Android APK publishes from aethon-desktop,
// the Android row was therefore looked for in a list that cannot name its tag. Measured 2027-01-01: the
// route could not see majlis-rooms-v1.2.3 at all, while the feed named it.
//
// This drives the route with the document unreadable, so the walk is what answers, and stubs a release list
// per repository. --worker points it at another copy of the file, which is how the rule is shown to fail
// when it is taken away.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { graphqlResponse } from './lib/github-graphql.mjs';

const SRC = process.argv.includes('--worker') ? process.argv[process.argv.indexOf('--worker') + 1] : 'tools/release/datum-dl-worker/worker.js';
const DOC = 'https://datum-dl.pages.dev/versions.json';

const rel = (tag, names, at) => ({ tag_name: tag, html_url: 'https://example.invalid/' + tag, draft: false, prerelease: false, published_at: at, assets: names.map((name) => ({ name, size: 1 })) });

/* Two repositories, and each carries only what it publishes. */
const LISTS = {
  'aethongroup/majlis-desktop': [rel('v1.1.1', ['Majlis-Setup-1.1.1.exe', 'Majlis-1.1.1.AppImage', 'Majlis-1.1.1.dmg'], '2026-12-20T10:00:00Z')],
  'aethongroup/aethon-desktop': [rel('majlis-rooms-v1.2.3', ['MAJLIS-Android-1.2.3-release.apk'], '2026-12-31T21:41:29Z')],
};

const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const asked = new Set();
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  /* The document is unreadable: this is the walk's case, not the document's. */
  if (u.href.startsWith(DOC)) return json({ message: 'document down' }, 503);
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (u.pathname === '/graphql') {
    let vars = {};
    try { vars = JSON.parse(String((init && init.body) || '{}')).variables || {}; } catch { vars = {}; }
    const key = (vars.owner || '') + '/' + (vars.name || '');
    asked.add(key);
    return graphqlResponse(json, LISTS[key] || [], init);
  }
  /* Every other product's repository answers an empty list rather than an error: this case is about which
     repository MAJLIS's platforms are read from, and a route that fails on a product it was not asked about
     would refuse the whole table and hide the answer. */
  if (u.pathname.endsWith('/releases')) return json([]);
  if (u.pathname.includes('/releases/tags/')) return json({ message: 'Not Found' }, 404);
  if (u.pathname.includes('/git/matching-refs/')) return json([]);
  return json({ message: 'not stubbed: ' + u.href }, 500);
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-multi-repo-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import(pathToFileURL(tmp).href)).default;
fs.rmSync(tmp, { force: true });

let failures = 0;
const ok = (cond, what) => { if (!cond) failures++; console.log((cond ? 'PASS: ' : 'FAIL: ') + what); };
const ask = async (p) => {
  const res = await worker.fetch(new Request('https://dl.example.invalid' + p), {}, { waitUntil() {} });
  const body = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(body); } catch (e) { parsed = null; }
  return { status: res.status, json: parsed, body };
};

const r = await ask('/dl/versions');
const majlis = (r.json && r.json.products && r.json.products.majlis) || {};
if (process.argv.includes('--debug')) console.log(JSON.stringify(r.json, null, 1).slice(0, 1500));
/* The route's table is one map per product, keyed by platform: products.majlis.windows. */
const android = majlis.android || null;
const windows = majlis.windows || null;

ok(r.status === 200, 'the aggregate answers 200, got ' + r.status);
ok(android && android.version === '1.2.3',
  'the Android row is resolved from the repository its APK publishes in, expected 1.2.3, got ' + (android && android.version ? android.version : JSON.stringify(android)));
ok(windows && windows.version === '1.1.1',
  'the Windows row is still resolved from the desktop repository, expected 1.1.1, got ' + (windows && windows.version ? windows.version : JSON.stringify(windows)));
ok(asked.has('aethongroup/majlis-desktop') && asked.has('aethongroup/aethon-desktop'),
  'both repositories were asked, got ' + [...asked].join(' and '));

if (failures) { console.error('FAIL: ' + failures + ' case(s) of the multi-repository table are wrong'); process.exit(1); }
console.log('multi-repo table: 4/4 cases passed - each platform is resolved from its own repository');
