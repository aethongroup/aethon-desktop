// End-to-end proof for the /sha256 walk-back, with no network.
// The worker is imported as a module and its own fetch handler is called with a stubbed global fetch
// that answers the release list it would have read from GitHub.
import path from 'node:path';

const WORKER = process.argv[2] || '/tmp/wtest/worker.mjs';

const APK = 'REDLINE-android.apk';
const APK_SHA = '7c4987cbe33c9251f51bbbc4acce4d425a956c98faaa3d35423c737d5e953757';

// Two releases, newest first, exactly as GitHub has them: v0.8.44 publishes windows, linux and mac and
// no APK; v0.8.43 is the newest release that carries one.
const releases = [
  {
    tagName: 'v0.8.44', isDraft: false, isPrerelease: false,
    publishedAt: '2026-12-15T10:48:41Z', createdAt: '2026-12-15T10:48:41Z', description: '0.8.44',
    url: 'https://github.com/aethongroup/redline-downloads/releases/tag/v0.8.44',
    releaseAssets: { pageInfo: { hasNextPage: false }, nodes: [
      { name: 'REDLINE-Setup-0.8.44.exe', digest: 'sha256:83a5f6370ec9f0bf8360cf697381e1c46962faf9c230940bed25d3f39d519f46' },
      { name: 'REDLINE-Setup-0.8.44.exe.sha256', digest: null },
      { name: 'REDLINE-0.8.44-linux.AppImage', digest: 'sha256:f27606227d46a1c202bfbee623136464a0dd4b9dbd406f7482b1054ac1329cea' },
      { name: 'REDLINE-0.8.44-linux.AppImage.sha256', digest: null },
      { name: 'REDLINE-0.8.44-mac-arm64.dmg', digest: 'sha256:58bc076e196263e4984aecdfd6508275af0f0bbdeb5375b4be55058616a0f3e8' },
    ] },
  },
  {
    tagName: 'v0.8.43', isDraft: false, isPrerelease: false,
    publishedAt: '2026-12-13T17:07:04Z', createdAt: '2026-12-13T17:07:04Z', description: '0.8.43',
    url: 'https://github.com/aethongroup/redline-downloads/releases/tag/v0.8.43',
    releaseAssets: { pageInfo: { hasNextPage: false }, nodes: [
      { name: 'REDLINE-Setup-0.8.43.exe', digest: 'sha256:83a5f6370ec9f0bf8360cf697381e1c46962faf9c230940bed25d3f39d519f46' },
      { name: 'REDLINE-android.apk', digest: 'sha256:' + APK_SHA },
      { name: 'REDLINE-android.apk.sha256', digest: 'sha256:b848731d327f475920adecabd19e242c1dab876d42f12e9641e8e6b13a42e360' },
      { name: 'REDLINE-0.8.43-linux.AppImage', digest: 'sha256:f0937c66c3bb412ceebee3ea8a446c2ef4626410cb1d5859a4d800231d34347d' },
    ] },
  },
];

let sawUrls = [];
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  sawUrls.push(url);
  if (url === 'https://api.github.com/graphql') {
    return new Response(JSON.stringify({ data: { repository: { releases: {
      pageInfo: { hasNextPage: false, endCursor: null }, nodes: releases } } } }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (/\/git\/matching-refs\/tags\//.test(url)) {
    return new Response(JSON.stringify([{ ref: 'refs/tags/v0.8.44' }, { ref: 'refs/tags/v0.8.43' }]),
      { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (/REDLINE-android\.apk\.sha256$/.test(url)) {
    return new Response(APK_SHA + '  ' + APK + '\n', { status: 200, headers: { 'content-type': 'text/plain' } });
  }
  if (/REDLINE-0\.8\.44-linux\.AppImage\.sha256$/.test(url)) {
    return new Response('f27606227d46a1c202bfbee623136464a0dd4b9dbd406f7482b1054ac1329cea  REDLINE-0.8.44-linux.AppImage\n', { status: 200, headers: { 'content-type': 'text/plain' } });
  }
  if (/REDLINE-Setup-0\.8\.44\.exe\.sha256$/.test(url)) {
    return new Response('83a5f6370ec9f0bf8360cf697381e1c46962faf9c230940bed25d3f39d519f46  REDLINE-Setup-0.8.44.exe\n', { status: 200, headers: { 'content-type': 'text/plain' } });
  }
  return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
};

const mod = await import(path.resolve(WORKER));
const worker = mod.default;

async function ask(pathname) {
  sawUrls = [];
  const res = await worker.fetch(new Request('https://datum-dl.pages.dev' + pathname), {}, {});
  const body = await res.text();
  return { path: pathname, status: res.status, body: body.trim() };
}

const cases = [
  ['/sha256/redline/android', 200, APK_SHA],      // the fix: v0.8.44 has no APK, v0.8.43 does
  ['/sha256/redline/linux', 200, 'f27606227d46'], // newest release carries it: normal path untouched
  ['/sha256/redline/windows', 200, '83a5f6370ec9'],
  ['/sha256/redline/mac-intel', 404, 'no_asset'], // no x64 dmg in ANY release here: still a 404, not an invented hash
  ['/sha256/redline/web', 404, 'not_available'],
];

let bad = 0;
for (const [p, wantStatus, wantText] of cases) {
  const r = await ask(p);
  const ok = r.status === wantStatus && (wantText ? r.body.includes(wantText) : true);
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${p} -> ${r.status} ${r.body.replace(/\s+/g, ' ').slice(0, 150)}`);
}
process.exit(bad ? 1 : 0);
