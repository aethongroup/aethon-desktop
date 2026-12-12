// /version/<product> answers for all seven platforms at once. Two ways that went wrong on 8 Dec:
// each platform read the release feed on its own, so with ?refresh=1 the request walked the feed
// seven times and the later platforms failed on the subrequest ceiling; and a failed platform was
// folded into a 200, so the same release looked different to two callers and one read the hole as
// "no build". This asserts both: one feed read for the whole request, and never a 200 with a hole.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SRC = 'tools/release/datum-dl-worker/worker.js';
// The property under test is that the release feed is read once for the whole request, not seven
// times. Tag lookups for a prefix the feed does not carry are a separate, expected cost.
const FEED_BUDGET = 1;

const rel = (tag, assets, at) => ({ tag_name: tag, html_url: 'https://example.invalid/' + tag, draft: false, prerelease: false, published_at: at, assets: assets.map((name) => ({ name, size: 1 })) });

const FEED = [
  rel('cortex-desktop-v5.85.0', ['CORTEX-Setup-5.85.0.exe', 'CORTEX-Linux-amd64.deb', 'CORTEX-macOS-arm64.dmg', 'CORTEX-macOS-x64.dmg'], '2026-12-08T13:40:00Z'),
  rel('cortex-android-v5.85.0', ['CORTEX-Android-5.85.0-release.apk'], '2026-12-08T13:00:00Z'),
];

let calls = 0;
let feedCalls = 0;
let mode = 'complete';

globalThis.fetch = async (input) => {
  calls++;
  const u = new URL(typeof input === 'string' ? input : input.url);
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (u.pathname.endsWith('/releases')) {
    feedCalls++;
    const page = Number(u.searchParams.get('page') || '1');
    // mode 'partial': the feed carries no android tag, so the android platform has to ask GitHub for
    // the tag list itself - which is the call the failing cache in this test refuses.
    const feed = mode === 'partial' ? FEED.filter((r) => !/android/.test(r.tag_name)) : FEED;
    return json(page === 1 ? feed : []);
  }
  if (u.pathname.includes('/git/matching-refs/tags/')) {
    const prefix = decodeURIComponent(u.pathname.split('/git/matching-refs/tags/')[1]);
    return json(FEED.filter((r) => r.tag_name.startsWith(prefix)).map((r) => ({ ref: 'refs/tags/' + r.tag_name })));
  }
  if (u.pathname.includes('/releases/tags/')) {
    const tag = decodeURIComponent(u.pathname.split('/releases/tags/')[1]);
    const r = FEED.find((x) => x.tag_name === tag);
    return r ? json(r) : json({ message: 'Not Found' }, 404);
  }
  return json({ message: 'not stubbed: ' + u.href }, 500);
};

// The edge cache is stubbed rather than absent, because the failure this test reproduces came from
// the cache path: a tag lookup whose cache read rejects never becomes an answer.
// A working edge cache, so the last-known-good path can be tested as it runs in production.
const store = new Map();
globalThis.caches = {
  default: {
    match: async (key) => {
      const k = typeof key === 'string' ? key : key.url || String(key);
      // Only the android tag list is refused, so exactly one platform cannot be read and the rest
      // still resolve. A cache that failed for every lookup would prove nothing about the route.
      // The refusal comes before the cache lookup: a cached tag list would otherwise hide it.
      if (mode === 'partial' && k.includes('/tags/') && k.includes('cortex-android-v')) throw new Error('cache read failed for ' + k);
      if (store.has(k)) return new Response(store.get(k), { headers: { 'content-type': 'application/json' } });
      return undefined;
    },
    put: async (key, res) => { const k = typeof key === 'string' ? key : key.url || String(key); store.set(k, await res.text()); },
  },
};

const tmp = path.join(os.tmpdir(), 'dl-aggregate-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import('file://' + tmp)).default;

let failures = 0;
const ok = (cond, what) => { console.log((cond ? 'PASS: ' : 'FAIL: ') + what); if (!cond) failures++; };
const call = async (url) => {
  calls = 0;
  feedCalls = 0;
  const res = await worker.fetch(new Request(url), {}, { waitUntil() {} });
  let body = null;
  try { body = JSON.parse(await res.text()); } catch { body = null; }
  return { status: res.status, body, calls, feedCalls };
};

// 1. A complete read: every platform answered, and the feed was read once for the whole request.
let r = await call('https://dl.example.invalid/version/cortex?refresh=1');
ok(r.status === 200, 'a complete read answers 200 (got ' + r.status + ')');
ok(r.body && r.body.platforms && Object.keys(r.body.platforms).length === 7, 'the body carries all seven platforms (got ' + Object.keys((r.body && r.body.platforms) || {}).length + ')');
ok(r.feedCalls <= FEED_BUDGET, 'one /version/cortex?refresh=1 request reads the release feed ' + FEED_BUDGET + ' time(s) for all seven platforms (read ' + r.feedCalls + ' times, ' + r.calls + ' upstream calls in total)');
ok(r.body && r.body.platforms.windows && r.body.platforms.windows.version === '5.85.0', 'windows resolves to 5.85.0');

// 2. A platform that cannot be read must not take the route down: the last complete answer is served.
mode = 'partial';
// Drop the cached release feed so it is read again (this time without the android tag), and keep the
// last-known-good entry scenario 1 wrote: the failure under test is the tag lookup, not a stale feed.
for (const k of [...store.keys()]) if (k.includes('/releases')) store.delete(k);
/* Changed 2026-12-12 by decision: /version is an update check, so a cached older row is a lie rather
   than a degradation - a machine does not read stale:true, and an older version tells the app it is
   current. The cached answer is now refused on this route. The byte routes keep last-good, which
   tests/dl-asset-binding.mjs still holds on /latest. */
r = await call('https://dl.example.invalid/version/cortex');
ok(r.status === 503, 'with a last complete answer cached, a failed lookup still refuses rather than answering an older row (got ' + r.status + ')');
ok(r.body && r.body.error === 'incomplete', 'and says the set is incomplete rather than answering an older one (got ' + (r.body && r.body.error) + ')');
ok(r.body && r.body.platforms && !r.body.platforms.android.version, 'and carries no version for the platform it could not read');

// 3. With nothing cached there is nothing true to serve, so it must say so.
store.clear();
r = await call('https://dl.example.invalid/version/cortex');
ok(r.status === 503, 'with no cached answer a failed lookup answers 503, not 200 (got ' + r.status + ')');
ok(r.body && r.body.error === 'incomplete', 'the body says incomplete (got ' + (r.body && r.body.error) + ')');
ok(r.body && Array.isArray(r.body.failed) && r.body.failed.indexOf('android') !== -1, 'the body names the platform that failed (' + JSON.stringify(r.body && r.body.failed) + ')');
ok(r.body && r.body.platforms && r.body.platforms.windows && r.body.platforms.windows.version === '5.85.0', 'the platforms that did resolve are still reported, so a caller can see what failed');

fs.unlinkSync(tmp);
console.log(failures ? '\n' + failures + ' FAILED' : '\nall aggregate checks passed');
process.exit(failures ? 1 : 0);
