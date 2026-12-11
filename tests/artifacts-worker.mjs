#!/usr/bin/env node
/* Proves the artifact routes before a bucket exists: the refusal first, then the acceptance, then the
 * rule that makes a URL worth hashing - a key that already exists is refused, never replaced.
 *
 * The store is a stub with the same shape as an R2 binding (head/get/put with onlyIf). This proves the
 * worker's decisions and headers; the bucket itself needs a token with R2 and is proved separately.
 */
const store = new Map();
const calls = [];
const ARTIFACTS = {
  async head(key) { calls.push(['head', key]); const v = store.get(key); return v ? { size: v.body.length, etag: v.etag, httpMetadata: v.meta } : null; },
  async get(key, opts) {
    calls.push(['get', key, opts && opts.range]);
    const v = store.get(key); if (!v) return null;
    const r = opts && opts.range;
    if (r) { const m = /bytes=(\d+)-(\d*)/.exec(r); const off = Number(m[1]); const end = m[2] ? Number(m[2]) : v.body.length - 1; return { body: v.body.slice(off, end + 1), range: { offset: off, length: end - off + 1 } }; }
    return { body: v.body };
  },
  async put(key, body, opts) {
    calls.push(['put', key, opts && opts.onlyIf]);
    if (opts && opts.onlyIf && opts.onlyIf.etagDoesNotMatch === '*' && store.has(key)) return null;
    const bytes = new Uint8Array(body);
    const etag = 'e' + store.size;
    store.set(key, { body: bytes, etag, meta: opts && opts.httpMetadata });
    return { etag };
  },
};
const env = { ARTIFACTS, ARTIFACT_TOKEN: 's3cret-token' };
const { default: worker } = await import('../tools/release/datum-dl-worker/worker.js');
let n = 0;
const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
const req = (path, init) => worker.fetch(new Request('https://aethon-dl.aethongroup.workers.dev' + path, init), env);

/* 1. the refusal, before anything is stored */
let r = await req('/artifacts/48770000000/NUR-1.0.7.apk', { method: 'PUT', body: 'APKBYTES' });
ok(r.status === 401, 'an upload with no token is refused with 401');
ok(store.size === 0, 'and nothing was stored');
r = await req('/artifacts/48770000000/NUR-1.0.7.apk', { method: 'PUT', headers: { authorization: 'Bearer wrong' }, body: 'APKBYTES' });
ok(r.status === 401, 'an upload with the wrong token is refused with 401');
ok(store.size === 0, 'and still nothing was stored');

/* 2. the acceptance */
r = await req('/artifacts/48770000000/NUR-1.0.7.apk', { method: 'PUT', headers: { authorization: 'Bearer s3cret-token', 'content-type': 'application/vnd.android.package-archive' }, body: 'APKBYTES' });
ok(r.status === 201, 'the right token stores the artifact with 201');
const created = JSON.parse(await r.text());
ok(created.key === '48770000000/NUR-1.0.7.apk' && created.size === 8, 'and reports the key and the size it stored');

/* 3. immutability */
r = await req('/artifacts/48770000000/NUR-1.0.7.apk', { method: 'PUT', headers: { authorization: 'Bearer s3cret-token' }, body: 'DIFFERENT' });
ok(r.status === 409, 'a second upload to the same key is refused with 409, not replaced');
ok(store.get('48770000000/NUR-1.0.7.apk').body.length === 8, 'and the stored bytes are the first ones');

/* 4. the read */
r = await req('/artifacts/48770000000/NUR-1.0.7.apk');
ok(r.status === 200, 'a read answers 200');
ok(r.headers.get('content-disposition') === 'attachment; filename="NUR-1.0.7.apk"', 'with the file name as an attachment');
ok(r.headers.get('cache-control').includes('immutable'), 'and an immutable cache, which the key rule makes honest');
ok((await r.text()) === 'APKBYTES', 'and the bytes that were stored');

/* 5. range */
r = await req('/artifacts/48770000000/NUR-1.0.7.apk', { headers: { range: 'bytes=2-4' } });
ok(r.status === 206, 'a range request answers 206');
ok(r.headers.get('content-range') === 'bytes 2-4/8', 'with the right Content-Range');
ok((await r.text()) === 'KBY', 'and the right slice');

/* 6. the sha256 sibling */
r = await req('/artifacts/48770000000/NUR-1.0.7.apk.sha256', { method: 'PUT', headers: { authorization: 'Bearer s3cret-token' }, body: 'abc  NUR-1.0.7.apk' });
ok(r.status === 201, 'a .sha256 sibling is stored the same way');
r = await req('/artifacts/48770000000/NUR-1.0.7.apk.sha256');
ok(r.status === 200 && (await r.text()).startsWith('abc'), 'and read back as text');

/* 7. missing, and the unbound store */
r = await req('/artifacts/48770000000/nothing.bin');
ok(r.status === 404, 'a key that was never stored answers 404');
r = await worker.fetch(new Request('https://aethon-dl.aethongroup.workers.dev/artifacts/1/x.bin'), {});
ok(r.status === 503, 'a worker with no bucket bound answers 503 and says so, rather than 404');

/* 8. the rest of the router is untouched */
r = await req('/version/lucid/windows');
ok(r.status !== 401 && r.status !== 405, '/version is not swallowed by the artifacts route');

console.log(`\n${n} checks passed`);
