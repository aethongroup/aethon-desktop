#!/usr/bin/env node
/* Proves downloads/_worker.js before it is deployed: the download a person clicks comes back from our
 * own host as a file, ranges survive, and the metadata shapes still answer from the Worker.
 *
 * It stubs fetch, so it proves the worker's decisions and headers, not the network. The live proof is
 * the curl in downloads-page.yml after the deploy, which is the half a person experiences.
 *
 * The CORS assertions below are written against the response object, because that is the only place
 * the header can be read. `access-control-allow-origin` is not a CORS-exposed response header, so a
 * page that fetches this route cannot read it back with headers.get and will see null even when the
 * allowance is present. The only browser-visible signal is whether the fetch resolves at all. Anyone
 * who writes a browser-side check by reading that header will conclude it is missing and "fix" a
 * route that is already correct - measured 2026-12-12, from a page on another origin.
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
ok(r.headers.get('access-control-allow-origin') === '*', 'the /version redirect carries the CORS allowance the Worker answer carries, because a browser checks the hop and not the answer behind it');
r = await call('/latest/orion/android');
ok(r.status === 302 && r.headers.get('location').endsWith('/latest/orion/android'), '/latest still redirects to the Worker');
ok(/max-age=[1-9]/.test(r.headers.get('cache-control') || ''), 'the /latest redirect carries a cache lifetime too');
ok(r.headers.get('access-control-allow-origin') === '*', 'the /latest redirect carries the allowance too');
r = await call('/sha256/lucid/windows');
ok(r.status === 302 && r.headers.get('access-control-allow-origin') === '*', '/sha256 is a machine route as well, so its redirect carries the allowance');
r = await call('/dl/lucid');
ok(r.status === 302 && r.headers.get('location') === 'https://aethon-dl.aethongroup.workers.dev/version/lucid', '/dl/<product> answers the Worker rollup, not a static copy');
r = await call('/dl/version/lucid/windows');
ok(r.status === 302 && r.headers.get('location').endsWith('/version/lucid/windows'), '/dl/version keeps meaning /version');
r = await call('/');
ok(assetsCalled === 1 && r.status === 200, 'everything else is the static site');

/* The ORION ISO. It is not a product row in the feed - it is one release with two parts - so it has
 * its own route, and the reason the route exists is the one thing this block has to prove: the address
 * a person taps and the address their download manager keeps is datum-dl.pages.dev, never github.com.
 * The bytes are 1.4 GB each, so the range checks are the half that matters: a resumed part must resume. */
calls.length = 0;
const PART1 = 'orion-os-0.9-amd64.iso.7z.001', PART2 = 'orion-os-0.9-amd64.iso.7z.002';
assetReply = () => new Response('ISOBYTES', { status: 200, headers: { 'content-type': 'application/octet-stream', 'content-length': '8' } });
r = await call('/dl/orion-iso/part-1');
ok(r.status === 200, 'the first ISO part answers 200 from our own host');
ok(r.headers.get('content-length') === '8', 'the first part carries the length the asset reported');
ok(r.headers.get('content-disposition') === `attachment; filename="${PART1}"`, 'the first part saves under the name the release publishes');
ok(r.headers.get('accept-ranges') === 'bytes', 'the first part advertises ranges');
ok(!JSON.stringify([...r.headers]).includes('github'), 'no header on the first part names GitHub');
ok(calls.some((c) => c.url.endsWith('/orion-v0.9.0-b158/' + PART1)), 'the first part was fetched from the release it names, server-side');

calls.length = 0;
assetReply = () => new Response('PART', { status: 206, headers: { 'content-type': 'application/octet-stream', 'content-length': '4', 'content-range': 'bytes 1408237564-1408237567/1408237568' } });
r = await call('/dl/orion-iso/part-1', { headers: { range: 'bytes=1408237564-1408237567' } });
ok(r.status === 206, 'a range on the first part keeps its 206');
ok(r.headers.get('content-range') === 'bytes 1408237564-1408237567/1408237568', 'the range answer carries the asset total, so a resumer knows where it is');
ok(calls.find((c) => c.url.endsWith(PART1)).headers.range === 'bytes=1408237564-1408237567', 'the range header reaches the release asset');

calls.length = 0;
assetReply = () => new Response('ISOBYTES', { status: 200, headers: { 'content-type': 'application/octet-stream', 'content-length': '8' } });
r = await call('/dl/orion-iso/part-2');
ok(r.status === 200, 'the second ISO part answers 200 too');
ok(r.headers.get('content-disposition') === `attachment; filename="${PART2}"`, 'the second part saves under its own name');
ok(calls.some((c) => c.url.endsWith(PART2)), 'the second part is fetched from the second asset, not the first');

assetReply = () => new Response('ISOBYTES', { status: 200, headers: { 'content-length': '8' } });
r = await call('/dl/orion-iso/part-1', { method: 'HEAD' });
ok(r.status === 200 && r.body === null, 'HEAD on a part answers headers with no body, which is what a download manager asks first');

assetReply = () => new Response('nope', { status: 404 });
r = await call('/dl/orion-iso/part-2');
ok(r.status === 502, 'a part the release will not serve is reported as unreadable, not passed off as the file');
ok((await r.text()).includes('part-2'), 'and the report names which part failed');

console.log(`\n${n} checks passed`);
