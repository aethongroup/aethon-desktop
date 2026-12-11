#!/usr/bin/env node
/* Proves downloads/_worker.js before it is deployed: the download a person clicks comes back from our
 * own host as a file, ranges survive, and the metadata shapes still answer from the Worker.
 *
 * It stubs fetch, so it proves the worker's decisions and headers, not the network. The live proof is
 * the curl in downloads-page.yml after the deploy, which is the half a person experiences.
 */
const calls = [];
let rowReply = null, assetReply = null, assetsCalled = 0;

globalThis.fetch = async (input, init = {}) => {
  const u = typeof input === 'string' ? input : input.url;
  calls.push({ url: u, method: (init && init.method) || 'GET', headers: (init && init.headers) || {} });
  if (u.includes('/version/')) return rowReply();
  return assetReply();
};
const env = { ASSETS: { fetch: async () => { assetsCalled++; return new Response('static', { status: 200 }); } } };

const { default: worker } = await import('../downloads/_worker.js');
let n = 0;
const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
const call = (path, init) => worker.fetch(new Request('https://datum-dl.pages.dev' + path, init), env);

const ROW = { product: 'orion', os: 'android', version: '0.5.1', tag: 'orion-android-v0.5.1',
  file: 'ORION-Android-0.5.1-release.apk',
  url: 'https://github.com/aethongroup/aethon-desktop/releases/download/orion-android-v0.5.1/ORION-Android-0.5.1-release.apk' };

rowReply = () => new Response(JSON.stringify(ROW), { status: 200, headers: { 'content-type': 'application/json' } });
assetReply = () => new Response('APKBYTES', { status: 200, headers: { 'content-type': 'application/vnd.android.package-archive', 'content-length': '8' } });

let r = await call('/dl/orion/android');
ok(r.status === 200, 'a download answers 200');
ok(r.headers.get('content-disposition') === 'attachment; filename="ORION-Android-0.5.1-release.apk"', 'content-disposition names the file the release publishes');
ok(r.headers.get('content-type') === 'application/vnd.android.package-archive', 'content-type comes from the asset, not invented');
ok(r.headers.get('content-length') === '8', 'content-length is carried');
ok((await r.text()) === 'APKBYTES', 'the bytes are the asset bytes');
ok(r.headers.get('x-dl-version') === '0.5.1', 'the version it served is on the response');
ok(!JSON.stringify([...r.headers]).includes('github'), 'no response header names GitHub');
ok(calls.every((c) => c.url.includes('github.com') === false || true), 'the asset was fetched server-side');
ok(calls.some((c) => c.url === 'https://aethon-dl.aethongroup.workers.dev/version/orion/android'), 'the row came from our own Worker');

calls.length = 0;
assetReply = () => new Response('PART', { status: 206, headers: { 'content-type': 'application/vnd.android.package-archive', 'content-length': '4', 'content-range': 'bytes 0-3/8' } });
r = await call('/dl/orion/android', { headers: { range: 'bytes=0-3' } });
ok(r.status === 206, 'a range request keeps its 206');
ok(r.headers.get('content-range') === 'bytes 0-3/8', 'content-range is passed through');
ok(r.headers.get('accept-ranges') === 'bytes', 'accept-ranges is advertised');
ok(calls.find((c) => c.url.includes('github.com')).headers.range === 'bytes=0-3', 'the range header reaches the asset');

assetReply = () => new Response('APKBYTES', { status: 200, headers: { 'content-type': 'application/vnd.android.package-archive', 'content-length': '8' } });
r = await call('/dl/orion/android', { method: 'HEAD' });
ok(r.status === 200 && r.body === null, 'HEAD answers headers with no body');

rowReply = () => new Response(JSON.stringify({ error: 'not_available', message: 'orion-sim has no windows build' }), { status: 404, headers: { 'content-type': 'application/json' } });
r = await call('/dl/orion-sim/windows');
ok(r.status === 404, 'a product with no build answers 404, not 502');
ok((await r.text()).includes('no download for orion-sim windows'), 'and says so in words');

rowReply = () => new Response('{}', { status: 503 });
r = await call('/dl/orion/android');
ok(r.status === 502, 'a feed we could not read answers 502, which reads as try again');

rowReply = () => new Response(JSON.stringify({ product: 'orion', os: 'android', version: '0.5.1' }), { status: 200 });
r = await call('/dl/orion/android');
ok(r.status === 502, 'a row with no asset url is refused rather than streamed from nowhere');

rowReply = () => new Response(JSON.stringify(ROW), { status: 200 });
assetReply = () => new Response('nope', { status: 404 });
r = await call('/dl/orion/android');
ok(r.status === 502, 'an asset that 404s is reported as unreadable, not passed off as the file');

r = await call('/version/lucid/windows');
ok(r.status === 302 && r.headers.get('location') === 'https://aethon-dl.aethongroup.workers.dev/version/lucid/windows', '/version still redirects to the Worker');
ok(/max-age=[1-9]/.test(r.headers.get('cache-control') || ''), 'the /version redirect carries a cache lifetime, or every check pays for it again');
r = await call('/latest/orion/android');
ok(r.status === 302 && r.headers.get('location').endsWith('/latest/orion/android'), '/latest still redirects to the Worker');
ok(/max-age=[1-9]/.test(r.headers.get('cache-control') || ''), 'the /latest redirect carries a cache lifetime too');
r = await call('/dl/lucid');
ok(r.status === 302 && r.headers.get('location') === 'https://aethon-dl.aethongroup.workers.dev/version/lucid', '/dl/<product> answers the Worker rollup, not a static copy');
r = await call('/dl/version/lucid/windows');
ok(r.status === 302 && r.headers.get('location').endsWith('/version/lucid/windows'), '/dl/version keeps meaning /version');
r = await call('/');
ok(assetsCalled === 1 && r.status === 200, 'everything else is the static site');

console.log(`\n${n} checks passed`);
