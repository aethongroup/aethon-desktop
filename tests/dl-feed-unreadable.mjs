// Two answers that used to be wrong in the same direction: a thing that could not be read was
// reported as a thing that is not there.
//
// 1. /sha256/<product>/<os> with a release feed that answers 403 used to answer 404 no_asset, which
//    tells an updater "nothing is published for this product" - a claim the request never
//    established. It now answers 503 feed_unreadable and says so.
// 2. A last-known-good write that fails used to be swallowed, so a route could answer for a week with
//    nothing behind it and nobody found out until the day the feed went down. It now logs and writes
//    a data point.
//
// DL_WORKER_SRC lets the same test run against an older copy of the worker, which is how the two
// failures were seen before the change: with the previous file both assertions below fail.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { graphqlResponse } from './lib/github-graphql.mjs';

const SRC = process.env.DL_WORKER_SRC || 'tools/release/datum-dl-worker/worker.js';
const FEED_STATUS = Number(process.env.DL_FEED_STATUS || '403');

// Every GitHub read fails the way the exhausted allowance failed on 11 December.
globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  if (u.hostname === 'api.github.com') {
    return new Response(JSON.stringify({ message: 'API rate limit exceeded for installation.' }), {
      status: FEED_STATUS, headers: { 'content-type': 'application/json' }
    });
  }
  return new Response('not stubbed: ' + u.href, { status: 500 });
};

const puts = [];
globalThis.caches = { default: {
  match: async () => undefined,
  put: async (k) => { puts.push(String(k)); throw new Error('cache write refused'); }
} };

const written = [];
const env = { DL_ANALYTICS: { writeDataPoint: (p) => { written.push(p); } } };

const tmp = path.join(os.tmpdir(), 'dl-worker-unreadable-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import('file://' + tmp)).default;

let failures = 0;
const ok = (cond, what, detail) => {
  if (cond) { console.log('PASS: ' + what); return; }
  failures++;
  console.log('FAIL: ' + what + (detail === undefined ? '' : ' -- ' + detail));
};

const ask = async (p) => {
  const res = await worker.fetch(new Request('https://dl.example.invalid' + p), env, { waitUntil() {} });
  const body = await res.text();
  let json = null;
  try { json = JSON.parse(body); } catch { /* text routes */ }
  return { status: res.status, body, json, headers: res.headers };
};

const sha = await ask('/sha256/lucid/windows');
ok(sha.status === 503, '/sha256 answers 503 when the release feed cannot be read', sha.status + ' ' + sha.body.slice(0, 160));
ok(sha.json && sha.json.error === 'feed_unreadable', 'the answer says the feed could not be read', String(sha.json && sha.json.error));
ok(!(sha.json && sha.json.error === 'no_asset'), 'it does not claim nothing is published', String(sha.json && sha.json.error));
ok(sha.json && /not a statement that nothing is published/.test(String(sha.json.message)), 'the message says what the answer is not', String(sha.json && sha.json.message));

// The same route with a feed that answers 200 and an empty list is a different fact: nothing published.
const realFetch = globalThis.fetch;
globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  /* A clean read of an empty feed, in the shape the worker asks for: the GraphQL endpoint, since the list
     is read by cursor now. Answering '[]' here was a REST answer to a GraphQL question, and the worker
     read it as a feed it could not parse. */
  if (u.hostname === 'api.github.com') {
    if (u.pathname === '/graphql') {
      return new Response(JSON.stringify({ data: { repository: { releases: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } }),
        { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return new Response('not stubbed', { status: 500 });
};
const tmp2 = path.join(os.tmpdir(), 'dl-worker-empty-' + process.pid + '.mjs');
fs.writeFileSync(tmp2, fs.readFileSync(SRC, 'utf8'));
const worker2 = (await import('file://' + tmp2)).default;
const empty = await worker2.fetch(new Request('https://dl.example.invalid/sha256/lucid/windows'), env, { waitUntil() {} });
const emptyBody = await empty.text();
ok(empty.status !== 503, 'an empty feed is not reported as unreadable', empty.status + ' ' + emptyBody.slice(0, 120));
globalThis.fetch = realFetch;

// A last-known-good write that fails must be counted, not swallowed. This needs a feed that answers
// properly - the failure being tested is the cache, not the feed.
const rel = (tag, assets, at) => ({ tag_name: tag, html_url: 'https://example.invalid/' + tag, draft: false, prerelease: false, published_at: at, assets: assets.map((n) => ({ name: n, size: 1 })) });
const GOOD = [rel('lucid-desktop-v1.10.15', ['LUCID.Setup.1.10.15.exe'], '2026-12-11T08:00:00Z')];
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  const json = (b, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { 'content-type': 'application/json' } });
  /* The document is what /version answers from since 2026-12-24, so this section stubs it too: without a
     row here the route records a miss and never reaches the last-known-good write this section is about. */
  if (u.hostname === 'datum-dl.pages.dev') {
    return json({ generated: '2026-12-11T09:00:00.000Z', products: { lucid: { platforms: { windows: { state: 'build', version: '1.10.15', tag: 'lucid-desktop-v1.10.15', file: 'LUCID.Setup.1.10.15.exe', url: 'https://github.com/aethongroup/aethon-desktop/releases/download/lucid-desktop-v1.10.15/LUCID.Setup.1.10.15.exe', size: 1, published: '2026-12-11T08:00:00Z' } } } } });
  }
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (u.pathname === '/graphql') return graphqlResponse(json, GOOD, init);
  if (u.pathname.endsWith('/releases')) return json(Number(u.searchParams.get('page') || '1') === 1 ? GOOD : []);
  if (u.pathname.includes('/git/matching-refs/tags/')) return json(GOOD.map((r) => ({ ref: 'refs/tags/' + r.tag_name })));
  if (u.pathname.includes('/releases/tags/')) return json(GOOD[0]);
  return json({ message: 'not stubbed' }, 500);
};
const tmp3 = path.join(os.tmpdir(), 'dl-worker-goodfeed-' + process.pid + '.mjs');
fs.writeFileSync(tmp3, fs.readFileSync(SRC, 'utf8'));
const worker3 = (await import('file://' + tmp3)).default;
const good = await worker3.fetch(new Request('https://dl.example.invalid/version/lucid/windows'), env, { waitUntil() {} });
await good.text();
const misses = written.filter((p) => (p.indexes || [])[0] === '/lastgood');
ok(puts.length > 0, 'the route tried to write a last-known-good entry', String(puts.length));
ok(misses.length > 0, 'a failed last-known-good write writes a data point', 'wrote ' + written.length + ' point(s), none for /lastgood');
ok(misses.length > 0 && misses[0].blobs && /cache write refused/.test(String(misses[0].blobs[3])), 'the data point carries why it failed', JSON.stringify(misses[0] || {}).slice(0, 160));

console.log(failures ? `\n${failures} FAILED` : '\nPASS: an unreadable feed is reported as unreadable, and a lost fallback is counted');
process.exit(failures ? 1 : 0);
