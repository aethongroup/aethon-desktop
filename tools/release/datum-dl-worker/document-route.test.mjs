// The two routes that serve the download document itself, and the case that is worse than a missing route:
// a route that answers with the wrong bytes.
//
// Measured 2026-12-23 by asking the live worker and this source the same 593 paths: /versions.json and
// /document/versions.json answered 200 on the live worker and bad_path here, so a deploy of this source
// would have removed the document every updater and the page read - while the literal comparison between the
// two programs reported no route-shaped literal missing on either side. A 404 is the loud half. The quiet
// half is a route that exists and serves a stale copy, which no 404 would ever show, so this test proves
// both: the route answers, and its answer moves when the document moves.
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORKER = process.argv[2] || fileURLToPath(new URL('./worker.js', import.meta.url));
const workerPath = path.resolve(WORKER);
if (!existsSync(workerPath)) {
  console.log(`COULD-NOT-RUN: there is no worker at ${workerPath}, so nothing about the document route was measured`);
  process.exit(3);
}

const docWith = (generated, forgeVersion) => ({
  generated,
  products: {
    forge: { product: 'forge', label: 'FORGE', platforms: { windows: { state: 'build', version: forgeVersion, tag: 'forge-desktop-v' + forgeVersion, published: '2026-12-23T07:00:00Z' } } },
    ident: { product: 'ident', label: 'IDENT', platforms: {} },
    alhayat: { product: 'alhayat', label: 'Al-Hayat', platforms: {} },
  },
});

/* Each run gets its own document, and the worker is imported fresh with fetch stubbed to it. GitHub answers
   404 here, so a per-product lookup that needs it reports lookup_failed - which is a fact about this harness,
   never about the route. */
async function answer(doc, p) {
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.url;
    if (/versions\.json$/.test(url)) return new Response(JSON.stringify(doc), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
  };
  const mod = await import(pathToFileURL(workerPath).href + '?doc=' + encodeURIComponent(doc.generated));
  const res = await mod.default.fetch(new Request('https://aethon-dl.example' + p, { headers: { accept: 'application/json' } }), {}, {});
  let body = null; try { body = await res.json(); } catch { /* not json */ }
  return { status: res.status, body, text: JSON.stringify(body) };
}

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`); if (!ok) failed += 1; };

const first = docWith('2026-12-23T09:35:12.845Z', '1.0.59');
const a = await answer(first, '/versions.json');
check('the document route answers (not bad_path)', a.body && a.body.error !== 'bad_path', a.text.slice(0, 200));
check('and it answers as a document, with products and a generated stamp', !!(a.body && a.body.products && a.body.generated), a.text.slice(0, 200));
check('and it names every product the document names',
  a.body && a.body.products && ['forge', 'ident', 'alhayat'].every((k) => k in a.body.products),
  a.body && a.body.products ? Object.keys(a.body.products).join(',') : 'no products');

const b = await answer(first, '/document/versions.json');
check('/document/versions.json is the same answer, not a second idea of it',
  b.body && b.body.error !== 'bad_path' && Object.keys(b.body.products || {}).join(',') === Object.keys(a.body.products || {}).join(','),
  b.text.slice(0, 200));

/* THE WRONG-BYTES CASE. A route that answers from a copy it kept, instead of the document it was handed,
   passes every 404-shaped check there is. The answer has to move when the document moves - a different
   generated stamp and a different version - or it is not reading the document at all. */
const second = docWith('2026-12-23T10:30:00.000Z', '9.9.9');
const c = await answer(second, '/versions.json');
check('the answer moves when the document moves (a stale copy would answer identically)',
  c.body && c.body.generated !== a.body.generated, `first ${a.body && a.body.generated} second ${c.body && c.body.generated}`);
check('and the moved answer carries the new version where the document states one',
  c.text.includes('9.9.9') || c.text.includes('lookup_failed'), c.text.slice(0, 240));
check('and it no longer carries the version the old document stated',
  !c.text.includes('1.0.59'), 'the old version is still in the answer, so the route kept a copy');

if (failed) { console.log(`FAILED: ${failed} case(s)`); process.exit(1); }
console.log('PASSED: the document route answers, and its answer follows the document rather than a copy it kept');
