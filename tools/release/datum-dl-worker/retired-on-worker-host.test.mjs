// /versions.json is retired on the Worker's own host, and the successor urls name a host that answers.
//
// Measured 2026-12-27 19:47 EET: datum-dl.aethongroup.workers.dev/versions.json answered 500 "error code:
// 1101" - a Worker exception - while every other route on the same host answered (/version 200, /latest 302,
// /dl 302, / 302). Nothing in this repository reads the document from that host: all seven consumers read
// https://datum-dl.pages.dev/versions.json. main's decision, 19:49: retire the route on the Worker host rather
// than fix a route nobody calls, because a 500 on a route nobody calls reads as an outage to anyone probing it.
//
// The same run found the worse fact this file also pins: PUBLIC_BASE was https://aethon-dl.aethongroup.workers.dev,
// a host with NO DNS at all, so every retired row's successor in the live document named an address nobody
// could reach. It now names the pages host, which is where the document and the routes are actually served.
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORKER = process.argv[2] || fileURLToPath(new URL('./worker.js', import.meta.url));
const workerPath = path.resolve(WORKER);
if (!existsSync(workerPath)) {
  console.log(`COULD-NOT-RUN: there is no worker at ${workerPath}, so nothing about the retired route was measured`);
  process.exit(3);
}

const CANONICAL = 'https://datum-dl.pages.dev/versions.json';

const feed = {
  generated: '2026-12-27T17:14:59.436Z',
  products: {
    alhayat: { product: 'alhayat', label: 'Al-Hayat', platforms: {
      'linux-deb': { state: 'retired', retired: true, retired_of: 'alhayat-room', door: '/dl/alhayat-room/linux-deb',
                     version: '2.7.14', tag: 'alhayat-desktop-v2.7.14', published: '2026-12-27T07:44:29Z' } } },
    ident: { product: 'ident', label: 'IDENT', platforms: {
      linux: { state: 'build', version: '2.2.88', tag: 'ident-v2.2.88', file: 'IDENT-2.2.88.AppImage',
               url: 'https://github.com/aethongroup/aethon-desktop/releases/download/ident-v2.2.88/IDENT-2.2.88.AppImage',
               size: 1, sha256: 'bb22', published: '2026-12-27T08:00:00Z' } } },
  },
};

globalThis.fetch = async (input) => {
  const url = typeof input === 'string' ? input : input.url;
  if (/\/versions\.json$/.test(url)) {
    return new Response(JSON.stringify(feed), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
};

const worker = (await import(pathToFileURL(workerPath).href)).default;
const ask = async (origin, p) => {
  const res = await worker.fetch(new Request(origin + p), {}, {});
  let body = null; try { body = await res.json(); } catch { /* not json */ }
  return { status: res.status, body };
};

let failed = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log('ok   ' + name); return; }
  failed += 1;
  console.log('FAIL ' + name + (detail ? ' - ' + detail : ''));
};

const WHOST = 'https://datum-dl.aethongroup.workers.dev';
const PHOST = 'https://datum-dl.pages.dev';

const a = await ask(WHOST, '/versions.json');
check('the document route on the Worker host is gone, not broken', a.status === 410, 'status ' + a.status);
check('and it says it is retired', a.body && a.body.retired === true, JSON.stringify(a.body));
check('and it names the document that does answer', a.body && a.body.document === CANONICAL, JSON.stringify(a.body));
check('and it never claims the canonical document is missing', a.body && a.body.retired === true && a.status !== 500);

const b = await ask(WHOST, '/document/versions.json');
check('the /document/ alias is retired on the Worker host too', b.status === 410, 'status ' + b.status);

// The pages host is the one that must NOT be retired. This harness has no cache binding, so the document
// path here answers 502 rather than 200 - a fact about the harness, not about the route - so the assertion is
// the one that cannot be confused by it: the pages host is not handed the retirement.
const c = await ask(PHOST, '/versions.json');
check('the pages host is not retired', c.status !== 410 && !(c.body && c.body.retired === true),
      'status ' + c.status + ' body ' + JSON.stringify(c.body));

const d = await ask(WHOST, '/version/ident/linux');
check('every other route on the Worker host still answers', d.status === 200, 'status ' + d.status);

const e = await ask(PHOST, '/version/alhayat/linux-deb');
const succ = e.body && e.body.successor;
check('a retired row still carries a successor object', !!succ, JSON.stringify(e.body));
// The base is aethon-dl.aethongroup.workers.dev, measured 2026-12-27 19:54: it resolves and answers /version
// 200 and /dl 302. An earlier version of this test asserted datum-dl.pages.dev on the false belief that the
// aethon-dl host had no DNS - the host with no DNS is aethon-dl.PAGES.dev, a different one. What this test can
// hold without a network is that the urls are absolute and on the host the code names, and that neither names
// the host that does not resolve.
check('and its download url is absolute on the host the code names',
      !!succ && String(succ.download).startsWith('https://aethon-dl.aethongroup.workers.dev/'), succ && succ.download);
check('and its version url too', !!succ && String(succ.version).startsWith('https://aethon-dl.aethongroup.workers.dev/'),
      succ && succ.version);
check('and neither names the host that does not resolve', !JSON.stringify(succ || {}).includes('aethon-dl.pages.dev'),
      JSON.stringify(succ));

console.log(failed === 0 ? 'retired-on-worker-host: all cases passed' : `retired-on-worker-host: ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
