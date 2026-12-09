import { Miniflare } from 'miniflare';
import fs from 'node:fs';

const mf = new Miniflare({
  modules: true,
  script: fs.readFileSync('./worker.js', 'utf8'),
  kvNamespaces: ['OMNI_KV'],
  compatibilityDate: '2024-09-23',
});
const kv = await mf.getKVNamespace('OMNI_KV');

let pass = 0, failed = 0, ipn = 10;
const ok = (c, m) => { if (c) pass++; else { failed++; console.log('  ✗ FAIL:', m); } };
const BASE = 'https://api.test';
async function call(method, path, body, { ip, raw, ct } = {}) {
  const headers = { 'CF-Connecting-IP': ip || `10.0.${(ipn >> 8) & 255}.${ipn++ & 255}` };
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = ct || 'application/json';
  const res = await mf.dispatchFetch(BASE + path, { method, headers, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined });
  let j = null; try { j = await res.json(); } catch {}
  return { s: res.status, j, h: res.headers };
}
const DANGER = /[<>]/;
const reg = (name, handle, o) => call('POST', '/identity/register', { name, handle }, o);

console.log('== basics');
let r = await call('GET', '/health'); ok(r.s === 200 && r.j.ok, 'health');
ok(r.h.get('x-content-type-options') === 'nosniff', 'nosniff header');
ok((r.h.get('content-security-policy') || '').includes("default-src 'none'"), 'CSP header');
ok((r.h.get('content-type') || '').startsWith('application/json'), 'json content-type');
r = await call('GET', '/nope'); ok(r.s === 404 && r.j.error === 'not_found', '404 unknown route');

console.log('== register: validation');
r = await reg('Alice', 'alice'); ok(r.s === 201 && r.j.ok && r.j.key && r.j.key.length >= 40, 'register alice');
const KA = r.j.key; ok(r.j.identity.address === 'omni://user/alice', 'identity address');
ok(!/[&<>"'`]/.test(KA), 'key has no HTML-special chars');
const stored = await kv.get('id:alice', 'json');
ok(stored && !('key' in stored) && stored.keyHash && stored.keyHash.length === 64 && stored.keyHash !== KA, 'only SHA-256 of key stored');
r = await reg('Alice2', 'alice'); ok(r.s === 409 && r.j.error === 'handle_taken', 'duplicate -> handle_taken');
r = await reg('x', 'AETHON'); ok(r.j.error === 'handle_taken', 'reserved handle');
for (const h of ['a"b', '<img>', 'ab', 'x'.repeat(25), 'a b c', 'ali/ce', '../etc', '', '_abc']) {
  r = await reg('N', h); ok(r.j && r.j.ok === false && r.j.error === 'invalid_handle', `bad handle rejected: ${JSON.stringify(h)} -> ${r.j && r.j.error}`);
}
r = await reg('<img src=x onerror=OmniNative.uninstall(1)>Bob', 'bob_01');
ok(r.s === 201 && !DANGER.test(r.j.identity.name), 'name: angle brackets stripped -> ' + JSON.stringify(r.j.identity && r.j.identity.name));
const KB = r.j.key;
r = await reg('<>', 'emptyname'); ok(r.j.error === 'invalid_name', 'name empty after cleaning');
r = await reg(123, 'numname'); ok(r.j.error === 'invalid_name', 'non-string name');
r = await reg('Mixed', 'MixedCase'); ok(r.s === 201 && r.j.identity.handle === 'mixedcase', 'handle lowercased');

console.log('== body handling');
r = await call('POST', '/identity/register', undefined, { raw: '{bad json', ct: 'application/json' }); ok(r.s === 400 && r.j.error === 'bad_json', 'invalid JSON');
r = await call('POST', '/identity/register', undefined, { raw: '[1,2]', ct: 'application/json' }); ok(r.s === 400, 'array body rejected');
r = await call('POST', '/identity/register', undefined, { raw: 'name=a&handle=b', ct: 'text/plain' }); ok(r.s === 415, 'wrong content-type 415');
r = await call('POST', '/identity/register', { name: 'x'.repeat(6000), handle: 'bigbody' }); ok(r.s === 413 && r.j.error === 'too_large', 'oversize body 413');

console.log('== publish');
const pub = (handle, key, world, o) => call('POST', '/worlds/publish', { handle, key, world }, o);
r = await pub('alice', 'wrong-key-wrong-key-wrong-key', { name: 'W', slug: 'w' }); ok(r.s === 401, 'wrong key -> 401');
r = await pub('alice', undefined, { name: 'W', slug: 'w' }); ok(r.s === 401, 'missing key -> 401');
r = await pub('nobody', KA, { name: 'W', slug: 'w' }); ok(r.s === 401, 'unknown handle -> 401');
r = await pub('alice', KB, { name: 'W', slug: 'w' }); ok(r.s === 401, "bob's key cannot publish as alice");
r = await pub('alice', KA, { name: '<img src=x onerror=1>My World', slug: 'my-world', kind: 'x"><svg onload=alert(1)>', desc: '<script>alert(1)</script>hello & welcome' });
ok(r.s === 200 && r.j.ok, 'publish ok');
ok(r.j.world.kind === 'community', 'unknown kind -> community: ' + r.j.world.kind);
ok(!DANGER.test(r.j.world.name) && !DANGER.test(r.j.world.desc), 'name/desc stripped of <>');
for (const slug of ['../x', 'a"b', 'a b', '<b>', '', 'x'.repeat(41), 'a/b', '%00']) {
  r = await pub('alice', KA, { name: 'W', slug }); ok(r.j && r.j.error === 'invalid_slug', `bad slug rejected: ${JSON.stringify(slug)} -> ${r.j && r.j.error}`);
}
r = await pub('alice', KA, { name: 'عالمي', slug: 'عالمي-1', kind: 'education', desc: 'وصف' }); ok(r.s === 200 && r.j.world.address === 'omni://world/alice/عالمي-1', 'Arabic slug works');
r = await pub('alice', KA, { name: '', slug: 'noname' }); ok(r.j.error === 'invalid_name', 'empty world name');
r = await pub('alice', KA, 'not-an-object'); ok(r.j.error === 'invalid_world', 'world must be object');

console.log('== read paths');
r = await call('GET', '/worlds'); ok(r.s === 200 && Array.isArray(r.j.worlds) && r.j.worlds.length === 2, 'directory has 2 worlds, got ' + (r.j.worlds || []).length);
ok(!r.j.worlds.some((w) => DANGER.test(JSON.stringify(w))), 'directory contains no <>');
r = await call('GET', '/worlds/alice/my-world'); ok(r.s === 200 && r.j.world.name.length > 0, 'get world');
r = await call('GET', '/worlds/alice/' + encodeURIComponent('عالمي-1')); ok(r.s === 200 && r.j.world.kind === 'education', 'get world (Arabic slug, percent-encoded)');
r = await call('GET', '/worlds/alice/%ZZ'); ok(r.s === 404, 'malformed percent-encoding -> 404 not 500');
r = await call('GET', '/identity/alice'); ok(r.s === 200 && r.j.worlds.length === 2 && r.j.identity.handle === 'alice', 'identity + worlds');
r = await call('GET', '/identity/' + encodeURIComponent('a"b')); ok(r.s === 404, 'identity w/ quote -> 404');

console.log('== legacy poisoned rows (written by an old, unvalidated API)');
await kv.put('w:evil/x', JSON.stringify({}), { metadata: { owner: 'evil', slug: 'x', name: '<img src=x onerror=OmniNative.uninstall("a")>Pwn', kind: 'x"><svg onload=alert(1)>', visits: 99999, desc: '<script>1</script>' } });
await kv.put('w:ev"il/y', JSON.stringify({}), { metadata: { owner: 'ev"il', slug: 'y', name: 'bad owner', kind: 'community', visits: 5 } });
await kv.put('w:evil/z"onmouseover="1', JSON.stringify({}), { metadata: { owner: 'evil', slug: 'z"onmouseover="1', name: 'bad slug', kind: 'community', visits: 5 } });
await kv.put('id:evil', JSON.stringify({ handle: 'evil', name: '<svg onload=alert(1)>Evil', key: 'plaintext-legacy-key' }));
r = await call('GET', '/worlds');
const blob = JSON.stringify(r.j);
ok(!DANGER.test(blob), 'directory still free of <> after poisoned rows: ' + (DANGER.test(blob) ? blob.slice(0, 200) : 'clean'));
ok(!blob.includes('onmouseover') && !blob.includes('ev"il'), 'rows with bad owner/slug are dropped');
const evil = r.j.worlds.find((w) => w.address === 'omni://world/evil/x'); ok(evil && evil.kind === 'community' && !DANGER.test(evil.name), 'poisoned row neutralised: ' + JSON.stringify(evil));
r = await call('GET', '/identity/evil'); ok(r.s === 200 && !DANGER.test(JSON.stringify(r.j)), 'poisoned identity neutralised: ' + JSON.stringify(r.j.identity));
ok(!JSON.stringify(r.j).includes('plaintext-legacy-key'), 'legacy plaintext key never returned');
r = await pub('evil', 'wrong-legacy-key-wrong-legacy', { name: 'W', slug: 'w' }); ok(r.s === 401, 'wrong key still rejected for a legacy identity');
r = await pub('evil', 'plaintext-legacy-key', { name: 'W', slug: 'w' }); ok(r.s === 200 && r.j.ok, 'legacy identity can still publish with its old key');
const upg = await kv.get('id:evil', 'json'); ok(upg && !('key' in upg) && upg.keyHash && upg.keyHash.length === 64, 'legacy plaintext key upgraded to a hash on first use');
r = await pub('evil', 'plaintext-legacy-key', { name: 'W2', slug: 'w2' }); ok(r.s === 200, 'old key keeps working after the upgrade (via hash)');

console.log('== delete');
const del = (handle, key, address) => call('POST', '/worlds/delete', { handle, key, address });
r = await del('bob_01', KB, 'omni://world/alice/my-world'); ok(r.s === 403, "bob cannot delete alice's world");
r = await del('alice', 'x'.repeat(30), 'omni://world/alice/my-world'); ok(r.s === 401, 'wrong key cannot delete');
r = await del('alice', KA, 'omni://world/alice/../bob_01/x'); ok(r.j.error === 'invalid_address', 'traversal address rejected');
r = await del('alice', KA, 'omni://world/alice/my-world'); ok(r.s === 200 && r.j.ok, 'owner deletes own world');
r = await call('GET', '/worlds/alice/my-world'); ok(r.s === 404, 'deleted world gone');

console.log('== quotas');
for (let i = 0; i < 20; i++) await pub('bob_01', KB, { name: 'W' + i, slug: 'w' + i });
r = await pub('bob_01', KB, { name: 'one too many', slug: 'extra' }); ok(r.j.error === 'too_many_worlds', '21st world refused');
r = await pub('bob_01', KB, { name: 'renamed', slug: 'w3' }); ok(r.j.ok, 'updating an existing world still allowed at the cap');

console.log('== visits');
const A = '203.0.113.7', B = '203.0.113.8';
r = await call('POST', '/worlds/visit', { address: 'omni://world/alice/' + 'عالمي-1' }, { ip: A }); ok(r.j.visits === 1, 'first visit counted: ' + r.j.visits);
r = await call('POST', '/worlds/visit', { address: 'omni://world/alice/' + 'عالمي-1' }, { ip: A }); ok(r.j.visits === 1, 'same IP not double-counted');
r = await call('POST', '/worlds/visit', { address: 'omni://world/alice/' + 'عالمي-1' }, { ip: B }); ok(r.j.visits === 2, 'different IP counted');
r = await call('POST', '/worlds/visit', { address: 'omni://world/alice/missing' }, { ip: B }); ok(r.s === 404, 'visit unknown world 404');
r = await call('POST', '/worlds/visit', { address: 'javascript:alert(1)' }, { ip: B }); ok(r.j.error === 'invalid_address', 'visit bad address');

console.log('== rate limiting (fallback KV counter)');
const RIP = '198.51.100.9'; const codes = [];
for (let i = 0; i < 7; i++) { r = await reg('R', 'rl_user_' + i, { ip: RIP }); codes.push(r.s); }
ok(codes.slice(0, 5).every((c) => c === 201) && codes[5] === 429 && codes[6] === 429, 'register limited after 5/min: ' + codes.join(','));
r = await reg('Other', 'other_ip_ok', { ip: '198.51.100.10' }); ok(r.s === 201, 'other IP unaffected');

console.log('== CORS preflight');
const pf = await mf.dispatchFetch(BASE + '/worlds/publish', { method: 'OPTIONS' });
ok(pf.status === 204 && pf.headers.get('access-control-allow-origin') === '*', 'OPTIONS 204 with CORS');

console.log(`\nRESULT: ${pass} passed, ${failed} failed`);
await mf.dispose();
process.exit(failed ? 1 : 0);
