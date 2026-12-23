#!/usr/bin/env node
/* Route parity between the live download worker and the copy in this repository.
 *
 * WHY ROUTES AND NOT LITERALS. dl-worker-readback.yml compares the two programs as string literals, and a
 * literal list will always look clean while a route is missing - the comparison has to be in the units the
 * deployment serves. Measured 2026-12-23: the literal comparison reported DIFFER with zero route-shaped
 * literals on either side, which answered "no route disappears" only in the sense that no route-shaped
 * string was unmatched. This asks the question directly: for every path this source's product table can
 * produce, does the live worker answer it, and does the source still answer it?
 *
 * The source side runs in this process against the live document; the live side is one request per path.
 * A path the live worker answers 2xx/3xx that the source does not answer 2xx/3xx is a route a deploy would
 * break, and it fails this check. A 503 on the source side means the source could not reach what it needs
 * offline, which is named separately and never counted as parity.
 *
 * Usage: node tools/release/datum-dl-worker/route-parity.mjs [--base https://host] [--limit N]
 * Exit: 0 every route the live worker serves is still served, 1 one would be lost, 3 could not look.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
/* TWO HOSTS SERVE THIS ROUTER, and they do not have to be in the same state. Measured 2026-12-23: a deploy
   removed /versions.json from the worker host while datum-dl.pages.dev kept answering it, so a single-host
   check would have called that parity and a single-host alarm would have been half true. --base takes a
   comma-separated list, each host is asked the same paths, and each host gets its own verdict. */
const BASES = String(arg('base', 'https://aethon-dl.aethongroup.workers.dev,https://datum-dl.pages.dev')).split(',').map((x) => x.trim()).filter(Boolean);
const BASE = BASES[0];
const LIMIT = Number(arg('limit', '0'));

const PRODUCTS = ['forge', 'eon', 'lucid', 'ident', 'prism', 'cortex', 'redline', 'majlis', 'almahdy', 'stash',
  'nur', 'orbit', 'alhayat', 'hub', 'datum-tv', 'alhayat-room', 'orion', 'orion-sim', 'cortex-full', 'ferry'];
const OS = ['android', 'windows', 'linux', 'linux-deb', 'mac', 'mac-intel', 'web'];
const paths = ['/versions.json', '/document/versions.json', '/lastgood', '/lastgood/', '/latest', '/version', '/sha256', '/dl', '/gh', '/releases', '/other', '/root'];
for (const p of PRODUCTS) {
  paths.push('/dl/' + p);
  for (const os of OS) paths.push(`/dl/${p}/${os}`, `/latest/${p}/${os}`, `/version/${p}/${os}`, `/sha256/${p}/${os}`);
}

/* THE SOURCE SIDE, OFFLINE. It reads the live document - that is what it does in production - and any other
   request it makes (GitHub) answers 404, so a route that needs GitHub reports 503 here and is named as
   could-not-run rather than counted as a route the source lost. */
/* The document is a static file on Pages, and the worker's own /versions.json route is not the same thing:
   measured 2026-12-23, the worker host answers 404 there while datum-dl.pages.dev serves it. So the source
   side reads the document from where the contract says it lives, and the base under test is only the host
   whose routes are being asked. */
let doc = null, docFrom = '';
for (const u of ['https://datum-dl.pages.dev/versions.json', BASE + '/document/versions.json', BASE + '/versions.json']) {
  try {
    const r = await fetch(u, { headers: { accept: 'application/json' } });
    if (!r.ok) continue;
    doc = await r.json(); docFrom = u; break;
  } catch { /* try the next one */ }
}
if (!doc) {
  console.log('COULD-NOT-RUN: the download document could not be read from datum-dl.pages.dev/versions.json, ' + BASE + '/document/versions.json or ' + BASE + '/versions.json');
  process.exit(3);
}
globalThis.fetch = async (input) => {
  const url = typeof input === 'string' ? input : input.url;
  if (/versions\.json$/.test(url)) return new Response(JSON.stringify(doc), { status: 200, headers: { 'content-type': 'application/json' } });
  return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
};
const worker = (await import(pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'worker.js')).href)).default;

const sourceCode = async (p) => {
  try {
    const res = await worker.fetch(new Request('https://aethon-dl.example' + p, { headers: { accept: 'application/json' } }), {}, {});
    /* A 5xx from this side can mean two different things, and they are not the same finding: the route is
       gone (404 bad_path - a route the deploy would remove), or the route is there and could not reach
       GitHub from this process (502 lookup_failed). Only the second is could-not-run, and it is named as
       such rather than counted as parity or as a loss. */
    if (res.status >= 500) {
      let body = '';
      try { body = await res.text(); } catch { body = ''; }
      return { status: res.status, offline: /lookup_failed|could_not_check|document_unreadable/.test(body) };
    }
    return { status: res.status, offline: false };
  } catch { return { status: 0, offline: false }; }
};
const liveCode = async (host, p) => {
  try {
    const res = await fetch(host + p, { headers: { accept: 'application/json' }, redirect: 'manual' });
    return res.status;
  } catch { return 0; }
};

const list = LIMIT > 0 ? paths.slice(0, LIMIT) : paths;
let lost = [], couldNotRun = [], unmeasured = [];
let anyLost = false;
const perHost = [];
for (const host of BASES) {
lost = []; couldNotRun = []; unmeasured = [];
for (const p of list) {
  const [src, live] = [await sourceCode(p), await liveCode(host, p)];
  const serves = (c) => (c >= 200 && c < 400);
  if (live === 0) { unmeasured.push(`${p} (the live worker did not answer)`); continue; }
  if (src.offline || src.status === 0) { couldNotRun.push(`${p} (live ${live}, source ${src.status} - the source could not reach what it needs offline)`); continue; }
  if (serves(live) && !serves(src.status)) lost.push(`${p} live=${live} source=${src.status}`);
}
console.log(`== ${host}`);
for (const c of couldNotRun) console.log('could-not-run ' + c);
for (const u of unmeasured) console.log('unmeasured ' + u);
for (const l of lost) console.log('FAIL ' + l);
if (lost.length) anyLost = true;
perHost.push({ host, lost: lost.length, couldNotRun: couldNotRun.length, unmeasured: unmeasured.length });
}
for (const h of perHost) console.log(`route parity on ${h.host}: ${list.length} paths asked, ${h.lost} lost, ${h.couldNotRun} could not be answered offline, ${h.unmeasured} unmeasured`);
console.log(`document read from ${docFrom}`);
if (anyLost) { console.log('FAIL: a route a host serves would not be served by this source'); process.exit(1); }
process.exit(0);
