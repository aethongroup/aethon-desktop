import assert from 'node:assert/strict';
import fs from 'node:fs';
const load = async (path) => {
  let s = fs.readFileSync(path,'utf8');
  s += '\nexport function inject(d, r, w) { describe=d; readLastGood=r; writeLastGood=w; }\n';
  return import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'));
};
/* The document read is stubbed to an EMPTY document, so every case below still exercises the injected
   describe() exactly as it did before /latest started answering from the document's row. Without this
   the route would reach the real datum-dl document over the network and answer a redirect from it, which
   is a test passing for a reason nobody wrote down. The last case then gives the document a row on
   purpose and asserts that it wins. */
let documentRowsForTest = { products: {} };
globalThis.fetch = async () => new Response(JSON.stringify(documentRowsForTest), { status: 200, headers: { 'content-type': 'application/json' } });

const saved = {tag:'ident-android-v2.2.29',file:'IDENT-Android-2.2.29.apk',url:'https://example.invalid/unbound.apk',version:'2.2.29'};
/* Defaulted, because a test that only runs when someone remembers an argument is a test that does not
   run: `node tests/dl-router-latest-response.mjs` died on ERR_INVALID_ARG_TYPE reading undefined, which
   reads as a broken router rather than a missing argument. */
const worker = await load(process.argv[2] || 'tools/release/datum-dl-worker/worker.js');
async function invoke(status, payload, cached, path='/latest/ident/android') {
  let read=0,write=0;
  worker.inject(async()=>Response.json(payload,{status}),async()=>{read++;return cached},async()=>{write++});
  const r=await worker.default.fetch(new Request('https://door.invalid'+path),{});
  assert.equal(r.bodyUsed,false,'Worker must return an unread response');
  return {r,read,write};
}
/* /latest no longer consults the injected describe at all: it reads the document, and a document with no
   row is a refusal. These three cases hold that, and hold that the injected walk is never called for it. */
const a=await invoke(502,{error:'lookup_failed'},null); assert.equal(a.r.status,404); assert.equal((await a.r.json()).error,'no_document_row'); assert.equal(a.read,0,'the walk was not consulted for /latest');
const c0=await invoke(404,{error:'not_available'},saved); assert.equal(c0.r.status,404); assert.equal(c0.read,0); assert.equal(c0.r.headers.get('location'),null);
const d0=await invoke(502,{error:'lookup_failed'},{url:saved.url,file:saved.file}); assert.equal(d0.r.status,404); assert.equal(d0.read,0,'a last-good answer is not replayed for /latest'); assert.equal(d0.r.headers.get('location'),null);

/* /dl keeps the walk and the last-complete-answer replay, which is the half of this file that still tests
   them. Same assertions as before, on the route that still makes the call. */
for (const status of [403,502,503]) {
 const x=await invoke(status,{error:'lookup_failed'},saved,'/dl/ident/android'); assert.equal(x.r.status,302); assert.equal(x.r.headers.get('x-dl-stale'),'1'); assert.match(x.r.headers.get('location'),/ident-android-v2\.2\.29\/IDENT-Android-2\.2\.29\.apk$/);
}
const c=await invoke(404,{error:'not_available'},saved,'/dl/ident/android'); assert.equal(c.r.status,404); assert.equal(c.read,0); assert.equal(c.r.headers.get('location'),null);
const d=await invoke(502,{error:'lookup_failed'},{url:saved.url,file:saved.file},'/dl/ident/android'); assert.equal(d.r.status,502); assert.equal(d.r.headers.get('location'),null);
const e=await invoke(200,{url:saved.url,file:saved.file,version:saved.version},null,'/dl/ident/android'); assert.equal(e.r.status,502); assert.equal(e.write,0); assert.equal(e.r.headers.get('location'),null);
const f=await invoke(200,saved,null,'/dl/ident/android'); assert.equal(f.r.status,302); assert.equal(f.write,1); assert.equal(f.r.headers.get('x-dl-stale'),null); assert.match(f.r.headers.get('location'),/ident-android-v2\.2\.29\/IDENT-Android-2\.2\.29\.apk$/);
/* 9. The document carries a row: /latest answers it, and says so, without consulting the injected
   describe at all. This is the policy change of 2026-12-13 - the document states the exact file, so it
   wins over a walk that matches assets by name pattern. */
documentRowsForTest = { products: { ident: { platforms: { android: { state: 'build', version: '2.2.33', tag: 'ident-android-v2.2.33', file: 'IDENT-Android-2.2.33.apk', size: 1408956 } } } } };
const g = await invoke(502, { error: 'lookup_failed' }, null);
assert.equal(g.r.status, 302, 'the document row answers even when the walk fails');
assert.match(g.r.headers.get('location'), /ident-android-v2\.2\.33\/IDENT-Android-2\.2\.33\.apk$/);
assert.equal(g.r.headers.get('x-dl-source'), 'document');
console.log('PASS: 10 cases (/latest refuses from the document alone and never calls the walk; /dl keeps the walk, the 3 warm failures, definitive absence, unbound stale and fresh records, and a valid fresh redirect; and the document row wins for /latest)');
