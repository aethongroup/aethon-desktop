#!/usr/bin/env node
// A poll that already holds the answer should not be handed it again.
//
// Measured 2026-12-24: the account is on course to spend its 100,000 free daily requests again, and most of
// it is the floor of apps asking /version the same question. An answer with no validator cannot be
// revalidated, so every poll is a full answer. This holds the contract that replaced that: every 200 answer
// carries an ETag derived from its own bytes, a request whose If-None-Match matches gets a 304 with no body,
// and a refusal is never answered from a copy.
//
// What this file does NOT claim: on workers.dev a 304 still costs one Worker request, because there is no
// cache in front of the Worker (2026-12-16 22:54, recorded above cdnCache). The saving here is the body and
// the client's parse. A test that claimed otherwise would be asserting a CDN this host does not have.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SRC = 'tools/release/datum-dl-worker/worker.js';
const DOC = 'https://datum-dl.pages.dev/versions.json';
const ROW = {
  state: 'build', version: '5.85.0', tag: 'cortex-desktop-v5.85.0', file: 'CORTEX-5.85.0-arm64.dmg',
  url: 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/cortex-desktop-v5.85.0/CORTEX-5.85.0-arm64.dmg',
  size: 105741824, published: '2026-12-11T08:31:03Z',
};
let DOCUMENT = { generated: '2026-12-12T12:29:33.026Z', products: { cortex: { platforms: { mac: ROW } } } };
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });

globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  if (u.hostname === 'datum-dl.pages.dev' && /versions\.json$/.test(u.pathname)) return json(DOCUMENT);
  if (u.hostname === 'api.github.com') return json({ message: 'this test asks for no GitHub read' }, 500);
  return json({ message: 'not stubbed: ' + u.href }, 500);
};

const tmp = path.join(os.tmpdir(), 'dl-conditional-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import('file://' + tmp)).default;
const env = {};

let failures = 0;
const ok = (cond, what, detail) => {
  if (cond) { console.log('PASS: ' + what); return; }
  failures++;
  console.log('FAIL: ' + what + (detail === undefined ? '' : ' -- ' + detail));
};
const ask = async (p, headers = {}) => {
  const res = await worker.fetch(new Request('https://dl.example.invalid' + p, { headers }), env, { waitUntil() {} });
  const body = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(body); } catch { /* text routes */ }
  return { status: res.status, etag: res.headers.get('etag'), cacheControl: res.headers.get('cache-control'), body, json: parsed, headers: res.headers };
};

// 1. A 200 carries a validator, and the same answer carries the same one.
const first = await ask('/version/cortex/mac');
ok(first.status === 200, 'the row answers 200', String(first.status));
ok(!!first.etag, 'and carries an ETag', String(first.etag));
const second = await ask('/version/cortex/mac');
ok(second.etag === first.etag, 'the same row carries the same validator', second.etag + ' vs ' + first.etag);

// 2. The conditional request is answered without the body.
const conditional = await ask('/version/cortex/mac', { 'if-none-match': first.etag });
ok(conditional.status === 304, 'a matching If-None-Match answers 304', String(conditional.status));
ok(conditional.body === '', 'with no body at all', JSON.stringify(conditional.body.slice(0, 40)));
ok(conditional.etag === first.etag, 'and the same validator back', String(conditional.etag));

// 3. A validator that does not match is not a hit: the answer comes whole.
const stale = await ask('/version/cortex/mac', { 'if-none-match': '"something-else"' });
ok(stale.status === 200, 'a validator that does not match answers 200', String(stale.status));
ok(!!stale.json && stale.json.version === '5.85.0', 'with the row in it', String(stale.json && stale.json.version));

// 4. A changed row has a changed validator, so the old one cannot 304 it.
DOCUMENT = { generated: '2026-12-12T13:00:00.000Z', products: { cortex: { platforms: { mac: Object.assign({}, ROW, { version: '5.86.0', tag: 'cortex-desktop-v5.86.0', file: 'CORTEX-5.86.0-arm64.dmg' }) } } } };
const changed = await ask('/version/cortex/mac', { 'if-none-match': first.etag });
ok(changed.status === 200, 'a row that moved is not answered from the old copy', String(changed.status));
ok(changed.etag !== first.etag, 'and its validator moved with it', changed.etag + ' vs ' + first.etag);

// 5. A refusal is a fact about now and is never answered from a copy.
const missing = await ask('/version/cortex/windows');
ok(missing.status >= 400, 'a row the document does not carry refuses', String(missing.status));
ok(/no-store/.test(String(missing.cacheControl)), 'and the refusal is not cacheable', String(missing.cacheControl));
const missingConditional = await ask('/version/cortex/windows', { 'if-none-match': missing.etag || '"x"' });
ok(missingConditional.status === missing.status, 'and a conditional refusal is still the refusal, not a 304', String(missingConditional.status));

// 6. HEAD carries the same validator, so a client that only wants to know "did it change" can ask without
//    the body at all - and gets a 304 when it did not.
const head = await worker.fetch(new Request('https://dl.example.invalid/version/cortex/mac', { method: 'HEAD' }), env, { waitUntil() {} });
ok(head.status === 200, 'a HEAD answers 200', String(head.status));
ok(head.headers.get('etag') === changed.etag, 'with the same validator a GET carries', head.headers.get('etag') + ' vs ' + changed.etag);
const headConditional = await worker.fetch(new Request('https://dl.example.invalid/version/cortex/mac', { method: 'HEAD', headers: { 'if-none-match': head.headers.get('etag') } }), env, { waitUntil() {} });
ok(headConditional.status === 304, 'and a conditional HEAD revalidates to a 304', String(headConditional.status));

fs.unlinkSync(tmp);
console.log(failures === 0 ? '\nall conditional-request checks passed' : '\n' + failures + ' FAILED');
process.exit(failures === 0 ? 0 : 1);
