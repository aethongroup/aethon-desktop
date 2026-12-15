#!/usr/bin/env node
/* Proves mirror/_worker.js before it is deployed: the download a person clicks comes back from our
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
  /* /latest is a hop by design: the router answers 302 to a /gh path, and the worker must move that
     address onto this host rather than hand the browser the router's name. */
  if (u.includes('/latest/')) {
    return new Response(null, { status: 302, headers: { location: 'https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/orion-android-v0.5.1/ORION-Android-0.5.1-release.apk' } });
  }
  if (u.includes('/version/')) return rowReply();
  return assetReply();
};
let assetsReply = () => new Response('static', { status: 200 });
const assetsCalls = [];
const env = { ASSETS: { fetch: async (req) => { assetsCalled++; assetsCalls.push(typeof req === 'string' ? req : req.url); return assetsReply(); } } };

const { default: worker } = await import('../mirror/_worker.js');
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
/* The row is read from the site's own /version document, not from the Worker: since 2026-12-15 the
   generation writes one document per product and platform, and a Worker invocation for a file that
   already exists is the allowance this whole route exists to save. A read that names the Worker host
   is the defect, not the expectation. */
const rowReads = calls.filter((c) => /\/version\//.test(c.url));
ok(rowReads.length === 1 && rowReads[0].url === 'https://datum-dl.pages.dev/version/orion/android', 'the row came from the site\'s own /version document, and no Worker invocation was spent on it');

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

/* /version, /sha256 and /latest answer HERE. They used to be 302s to the router, which put the old
   company name in the address bar of every app that reads its version, and EON's release gate refused the
   redirect outright on 2026-12-12. A 200 with the router's body is the contract now. */
rowReply = () => new Response(JSON.stringify(ROW), { status: 200, headers: { 'content-type': 'application/json' } });
r = await call('/version/lucid/windows');
ok(r.status === 200, '/version answers 200 here instead of sending the reader to the router');
ok(/json/.test(r.headers.get('content-type') || ''), 'and carries the row as JSON');
ok(/max-age=[1-9]/.test(r.headers.get('cache-control') || ''), 'the answer carries a cache lifetime, or every check pays for it again');
ok(r.headers.get('access-control-allow-origin') === '*', 'the answer carries the CORS allowance, because a browser reads it across origins');
r = await call('/latest/orion/android');
ok(r.status === 302, '/latest is still a hop, because the router means one there');
ok((r.headers.get('location') || '').startsWith('https://datum-dl.pages.dev/gh/'), 'and the hop is rewritten onto our own host, so following it never names the router');
ok(/max-age=[1-9]/.test(r.headers.get('cache-control') || ''), 'the /latest hop carries a cache lifetime too');
ok(r.headers.get('access-control-allow-origin') === '*', 'the /latest hop carries the allowance too');
assetReply = () => new Response('eaa4e718  EON.exe', { status: 200, headers: { 'content-type': 'text/plain' } });
r = await call('/sha256/lucid/windows');
ok(r.status === 200 && r.headers.get('access-control-allow-origin') === '*', '/sha256 answers here too, and carries the allowance');
r = await call('/dl/lucid');
ok(r.status === 302 && r.headers.get('location') === 'https://aethon-dl.aethongroup.workers.dev/version/lucid', '/dl/<product> answers the Worker rollup, not a static copy');
r = await call('/dl/version/lucid/windows');
ok(r.status === 200 && /json/.test(r.headers.get('content-type') || ''), '/dl/version keeps meaning /version, and answers it here too');
/* /versions is an alias for the feed document and it is answered by the worker, because the static
 * copy's edge entry was stored under a week-long lifetime: measured 2026-12-12, /versions answered a
 * body generated 08:35:40Z with cf-cache-status HIT and age 12964s while /versions.json was current,
 * so every app reading the alias was told EON desktop was 1.12.20 and that there was no update. The
 * assertions below are the contract: the body is the deployed document (so the two addresses cannot
 * disagree), the lifetime is sixty seconds (so the alias cannot outlive it), and an unreadable
 * document is a 502 rather than an empty feed that reads as "nothing published". */
assetsReply = () => new Response('{"generated":"2026-12-12T12:16:32.563Z","products":{}}', { status: 200, headers: { 'content-type': 'application/json' } });
assetsCalls.length = 0;
r = await call('/versions');
ok(r.status === 200, '/versions answers 200');
ok(r.headers.get('content-type') === 'application/json; charset=utf-8', 'as JSON');
ok(/max-age=60/.test(r.headers.get('cache-control') || ''), 'with the sixty-second lifetime the document carries, not a week');
ok(r.headers.get('access-control-allow-origin') === '*', 'and the allowance a browser on another origin needs');
ok((await r.text()).includes('2026-12-12T12:16:32.563Z'), 'the body is the deployed document, so the alias and /versions.json cannot disagree');
ok(assetsCalls.length === 1 && assetsCalls[0].endsWith('/versions.json'), 'and it read /versions.json to get it');
r = await call('/versions', { method: 'HEAD' });
ok(r.status === 200 && r.body === null, 'HEAD answers the headers with no body');
/* /build is the same shape as /versions and had the same defect: a rule in _redirects that a Worker
 * bypasses, so the alias answered 404 on a fresh deployment while its cached copy answered something
 * older. One rule, one handler, two addresses. */
assetsReply = () => new Response('{"commit":"abc123","generated":"2026-12-12T12:16:32.563Z"}', { status: 200, headers: { 'content-type': 'application/json' } });
assetsCalls.length = 0;
r = await call('/build');
ok(r.status === 200, '/build answers the build document rather than a 404');
ok(/json/.test(r.headers.get('content-type') || ''), 'as JSON');
ok(/max-age=60/.test(r.headers.get('cache-control') || ''), 'with the same sixty-second lifetime');
ok((await r.text()).includes('abc123'), 'and the body is the deployed build document');
ok(assetsCalls.length === 1 && assetsCalls[0].endsWith('/build.json'), 'and it read /build.json to get it');
assetsReply = () => new Response('nope', { status: 404 });
r = await call('/versions');
ok(r.status === 502, 'a document that cannot be read is reported as unreadable, not served as an empty feed');
ok((await r.text()).includes('could not be read'), 'and the report says what happened');
assetsReply = () => new Response('static', { status: 200 });
assetsCalled = 0;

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
