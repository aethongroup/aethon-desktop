// The registry is served from the document, and the page polls at the lease's own resolution.
//
// Measured 2026-12-27: the account's Durable Objects daily free limit was reached at 16:36Z and every
// DO-backed read answered 503, while the download page's client polled /build-status.json every 35 seconds
// per visible tab - four reads for every one that could differ, because a lease cannot change state faster
// than its own 125-second bound. The fix: the generation reads the registry once and writes it into
// versions.json, this route serves that snapshot while it is fresh, and the client polls at 125s.
//
// What this proves without a network or a Durable Object:
//   1. a fresh snapshot in the document answers 200 verified:true, marked x-build-status-source: document,
//      with NO BUILD_STATUS binding present at all - which is the whole point: no object read.
//   2. a document whose snapshot is unread falls back to the object (source: object), and with no store it
//      answers 503 verified:false rather than inventing "nothing is building".
//   3. the client the page loads polls at 125 seconds, not 35.
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORKER = process.argv[2] || fileURLToPath(new URL('./worker.js', import.meta.url));
const workerPath = path.resolve(WORKER);
if (!existsSync(workerPath)) {
  console.log(`COULD-NOT-RUN: there is no worker at ${workerPath}, so nothing about the registry was measured`);
  process.exit(3);
}

let failed = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log('ok   ' + name); return; }
  failed += 1;
  console.log('FAIL ' + name + (detail ? ' - ' + detail : ''));
};

const doc = (snapshot) => ({
  generated: new Date().toISOString(),
  staleAfter: new Date(Date.now() + 3600_000).toISOString(),
  products: {
    forge: { product: 'forge', label: 'FORGE', platforms: {
      windows: { state: 'build', version: '1.0.59', tag: 'forge-desktop-v1.0.59', file: 'FORGE-Setup-1.0.59.exe',
                 url: 'https://github.com/x/y/releases/download/forge-desktop-v1.0.59/FORGE-Setup-1.0.59.exe',
                 size: 1, sha256: 'aa', published: '2026-12-27T08:00:00Z' } } },
  },
  build_status: snapshot,
});

const freshSnapshot = {
  verified: true,
  observedAt: new Date(Date.now() - 60_000).toISOString(),
  products: { forge: { windows: { state: 'published', published: '1.0.59', building: [] } } },
};

async function ask(document, host = 'https://aethon-dl.example') {
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.url;
    if (/versions\.json$/.test(url)) return new Response(JSON.stringify(document), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
  };
  const mod = await import(pathToFileURL(workerPath).href + '?d=' + encodeURIComponent(document.generated) + Math.random());
  const res = await mod.default.fetch(new Request(host + '/build-status.json'), {}, {});
  let body = null; try { body = await res.json(); } catch { /* not json */ }
  return { status: res.status, body, source: res.headers.get('x-build-status-source'), mod };
}

// 1. Fresh snapshot, and NO BUILD_STATUS binding: the answer must not need the object.
const a = await ask(doc(freshSnapshot));
check('a fresh document snapshot answers 200', a.status === 200, 'status ' + a.status);
check('and says it is verified', a.body && a.body.verified === true, JSON.stringify(a.body && a.body.verified));
check('and names the document as its source', a.source === 'document', 'source ' + a.source);
check('and carries the products the snapshot had', !!(a.body && a.body.products && a.body.products.forge), JSON.stringify(a.body && Object.keys(a.body.products || {})));

// 2. A document that could not read the registry falls back to the object - and with no store that is
// 503 verified:false, never a green "nothing is building".
const b = await ask(doc({ verified: false, unread: 'HTTP 503 from the registry', readAt: new Date().toISOString() }));
check('an unread snapshot falls back to the object', b.source === 'object', 'source ' + b.source);
check('and with no store answers 503', b.status === 503, 'status ' + b.status);
check('and says verified:false', b.body && b.body.verified === false, JSON.stringify(b.body && b.body.verified));

// 3. A stale snapshot is not served as now.
const stale = { ...freshSnapshot, observedAt: new Date(Date.now() - 46 * 60_000).toISOString() };
const c = await ask(doc(stale));
check('a snapshot older than 45 minutes is not served as now', c.source === 'object', 'source ' + c.source);

// 4. The client polls at the lease's resolution.
globalThis.fetch = async () => new Response(JSON.stringify(doc(freshSnapshot)), { status: 200, headers: { 'content-type': 'application/json' } });
const mod = (await import(pathToFileURL(workerPath).href + '?js=' + Math.random())).default;
const js = await mod.fetch(new Request('https://aethon-dl.example/build-status.js'), {}, {});
const text = await js.text();
check('the page client polls at 125000 ms', text.includes('125_000') || text.includes('125000'), 'no 125s interval found');
check('and no longer polls at 35000 ms', !text.includes('35_000') && !text.includes('35000'), 'still contains a 35s interval');

console.log(failed === 0 ? 'build-status-from-document: all cases passed' : `build-status-from-document: ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
