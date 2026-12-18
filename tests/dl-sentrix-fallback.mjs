// Read real route handlers against a deliberately older legacy row and a distinct IDENT digest.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const at = process.argv.indexOf('--worker');
const workerSource = at < 0 ? 'tools/release/datum-dl-worker/worker.js' : process.argv[at + 1];
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-sentrix-compat-'));
const src = path.join(temp, 'worker.mjs');
fs.copyFileSync(workerSource, src);
const { default: worker, sentrixPagesRules } = await import(pathToFileURL(src));
const actualNow = Date.now;
const cutoff = Date.parse('2027-06-30T00:00:00Z');
const IDENT = { state: 'build', version: '2.2.69', tag: 'ident-v2.2.69', file: 'IDENT-Setup-2.2.69.exe', sha256: 'b'.repeat(64) };
const OLD = { state: 'build', version: '2.2.53', tag: 'sentrix-v2.2.53', file: 'IDENT-Setup-2.2.53.exe', sha256: 'a'.repeat(64) };
const document = row => ({ generated: '2026-12-18T00:00:00Z', staleAfter: '2028-01-01T00:00:00Z', products: {
  ident: { platforms: row ? { windows: row } : {} }, sentrix: { platforms: { windows: OLD } },
} });
let body = document(IDENT), unreadable = false, upstream = 0, cached = 0;
globalThis.fetch = async input => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  if (u.pathname.endsWith('/versions.json')) {
    return Response.json(unreadable ? { error: 'fixture document down' } : body, { status: unreadable ? 503 : 200 });
  }
  upstream++;
  // The release API is not a way to decide what an old caller can download during a document outage.
  return Response.json({ error: 'unexpected upstream call' }, { status: 503 });
};
globalThis.caches = { default: { match: async req => {
  if (new URL(typeof req === 'string' ? req : req.url).pathname.includes('/sentrix')) { cached++; return Response.json(OLD); }
  return undefined;
}, put: async () => undefined } };
const ask = async (route, opts) => {
  const r = await worker.fetch(new Request('https://worker.example.invalid' + route, opts), {}, { waitUntil() {} });
  const t = await r.text();
  return { status: r.status, h: r.headers, text: t, body: r.headers.get('content-type')?.startsWith('application/json') && t ? JSON.parse(t) : null };
};
const expected = '/gh/aethongroup/aethon-desktop/' + IDENT.tag + '/' + IDENT.file;
function boundCompatibility(r) {
  assert.equal(r.h.get('x-dl-fallback-of'), 'ident');
  assert.equal(r.h.get('x-dl-requested-product'), 'sentrix');
  assert.equal(r.h.get('cache-control'), 'no-store');
}
let fails = 0, passes = 0;
async function test(label, fn) {
  try { await fn(); console.log('PASS: '+label); passes++; }
  catch (e) { console.error('FAIL: '+label+' :: '+e.message); fails++; }
}
try {
  Date.now = () => cutoff - 600_000;
  await test('legacy update selects the newer IDENT row, not a coexisting older SENTRIX row', async () => {
    const r = await ask('/version/sentrix/windows?refresh=1');
    assert.equal(r.status, 200); assert.equal(r.body?.tag, IDENT.tag); assert.equal(r.body?.file, IDENT.file); assert.equal(r.body?.sha256, IDENT.sha256);
  });
  await test('compatibility JSON names the fallback and preserves the real product name', async () => {
    const r = await ask('/dl/version/sentrix/windows?refresh=1');
    assert.equal(r.body?.product, 'ident'); assert.equal(r.body?.fallback_of, 'ident'); assert.equal(r.body?.requested_product, 'sentrix'); assert.match(r.body?.fallback_reason || '', /legacy updater name/); boundCompatibility(r);
  });
  await test('old cache cannot replay the lower release', async () => {
    const r = await ask('/version/sentrix/windows'); assert.equal(r.body?.tag, IDENT.tag, JSON.stringify(r.body)); assert.equal(cached, 0);
  });
  await test('aggregate updater uses IDENT rows and labels the compatibility response', async () => {
    const r = await ask('/version/sentrix?refresh=1'); assert.equal(r.status, 200); assert.equal(r.body?.platforms?.windows?.tag, IDENT.tag); boundCompatibility(r);
  });
  for (const route of ['latest','dl']) await test(`${route} redirects only to the newer IDENT tag and file`, async () => {
    const r = await ask(`/${route}/sentrix/windows?refresh=1`); assert.equal(r.status, 302); assert.equal(new URL(r.h.get('location')).pathname, expected); boundCompatibility(r);
  });
  await test('compatibility digest names the same exact IDENT asset and not the old digest', async () => {
    const r = await ask('/sha256/sentrix/windows?refresh=1'); assert.equal(r.status, 200); assert.equal(r.text, IDENT.sha256 + '  ' + IDENT.file + '\n'); boundCompatibility(r);
  });
  await test('normal IDENT route has no compatibility metadata', async () => {
    const r = await ask('/latest/ident/windows?refresh=1'); assert.equal(r.status, 302); assert.equal(r.h.get('x-dl-fallback-of'), null);
  });
  await test('unreadable document propagates refusal and does not redirect legacy caller', async () => {
    unreadable = true; try {
      for (const route of ['version','latest','dl','sha256']) {
        const r = await ask(`/${route}/sentrix/windows?refresh=1`); assert.equal(r.status, 503); assert.equal(r.body?.error, 'document_unreadable'); assert.equal(r.h.get('location'), null);
      }
    } finally { unreadable = false; }
  });
  await test('withheld IDENT row does not reach a historical release', async () => {
    body = document({ state: 'withheld', tag: IDENT.tag, file: IDENT.file });
    const r = await ask('/latest/sentrix/windows?refresh=1'); assert.equal(r.status, 404); assert.equal(r.body?.error, 'row_withheld'); assert.equal(r.h.get('location'), null);
  });
  await test('missing or incomplete row never redirects, even with a legacy row present', async () => {
    for (const row of [null, {...IDENT, tag: ''}, {...IDENT, file: ''}]) {
      body = document(row); const r = await ask('/latest/sentrix/windows?refresh=1'); assert.equal(r.status, 404); assert.equal(r.h.get('location'), null);
    }
  });
  await test('asset objects cannot pass for the filename in a compatibility response', async () => {
    body = document({ ...IDENT, file: { name: IDENT.file, size: 1 } });
    for (const route of ['version','latest','dl','sha256']) {
      const r = await ask(`/${route}/sentrix/windows?refresh=1`); assert.equal(r.status, 502); assert.equal(r.body?.error, 'unbound_asset'); assert.equal(r.h.get('location'), null);
    }
  });
  await test('missing IDENT digest is not replaced with a legacy hash', async () => {
    body = document({ ...IDENT, sha256: null }); const r = await ask('/sha256/sentrix/windows?refresh=1'); assert.equal(r.status, 404); assert.equal(r.body?.error, 'no_hash');
  });
  await test('aged document refuses compatibility instead of offering older bytes', async () => {
    body = { ...document(IDENT), staleAfter: '2027-06-01T00:00:00Z' };
    const r = await ask('/latest/sentrix/windows?refresh=1'); assert.equal(r.status, 503); assert.equal(r.body?.error, 'document_stale'); assert.equal(r.h.get('location'), null);
  });
  await test('sunset disables compatibility at the stated UTC boundary', async () => {
    body = document(IDENT); Date.now = () => cutoff;
    for (const route of ['version','latest','dl','sha256']) {
      const r = await ask(`/${route}/sentrix/windows?refresh=1`); assert.equal(r.status, 404); assert.equal(r.body?.error, 'unknown_product'); assert.equal(r.h.get('location'), null);
    }
    const r = await ask('/latest/ident/windows?refresh=1'); assert.equal(r.status, 302);
  });
  await test('Pages forwards the timed aliases with their original product key, not to a static asset', () => {
    const rules = sentrixPagesRules('https://router.example.invalid');
    for (const family of ['version','sha256']) {
      assert.ok(rules.includes(`/${family}/sentrix/* https://router.example.invalid/${family}/sentrix/:splat 302`));
      assert.ok(rules.includes(`/${family}/sentrix https://router.example.invalid/${family}/sentrix 302`));
    }
  });
  await test('no compatibility action consulted the upstream release list', () => assert.equal(upstream, 0));
} finally {
  Date.now = actualNow;
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log(`${passes} passed, ${fails} failed`);
process.exitCode = fails ? 1 : 0;
