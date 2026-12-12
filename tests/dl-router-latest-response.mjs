import assert from 'node:assert/strict';
import fs from 'node:fs';
const load = async (path) => {
  let s = fs.readFileSync(path,'utf8');
  s += '\nexport function inject(d, r, w) { describe=d; readLastGood=r; writeLastGood=w; }\n';
  return import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'));
};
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
const a=await invoke(502,{error:'lookup_failed'},null); assert.equal(a.r.status,502); assert.equal((await a.r.json()).error,'lookup_failed');
for (const status of [403,502,503]) {
 const x=await invoke(status,{error:'lookup_failed'},saved,'/dl/ident/android'); assert.equal(x.r.status,302); assert.equal(x.r.headers.get('x-dl-stale'),'1'); assert.match(x.r.headers.get('location'),/ident-android-v2\.2\.29\/IDENT-Android-2\.2\.29\.apk$/);
}
const c=await invoke(404,{error:'not_available'},saved); assert.equal(c.r.status,404); assert.equal(c.read,0); assert.equal(c.r.headers.get('location'),null);
const d=await invoke(502,{error:'lookup_failed'},{url:saved.url,file:saved.file}); assert.equal(d.r.status,502); assert.equal(d.r.headers.get('location'),null);
const e=await invoke(200,{url:saved.url,file:saved.file,version:saved.version},null); assert.equal(e.r.status,502); assert.equal(e.write,0); assert.equal(e.r.headers.get('location'),null);
const f=await invoke(200,saved,null); assert.equal(f.r.status,302); assert.equal(f.write,1); assert.equal(f.r.headers.get('x-dl-stale'),null); assert.match(f.r.headers.get('location'),/ident-android-v2\.2\.29\/IDENT-Android-2\.2\.29\.apk$/);
console.log('PASS: 8 cases (cold failure, 3 warm failures, definitive absence, unbound stale and fresh records, valid fresh redirect)');
