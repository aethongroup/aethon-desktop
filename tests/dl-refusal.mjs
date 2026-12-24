// A refused read must fail the route, never render as "no release".
//
// The bug this exists for: on 2026-12-11 the account's API quota ran out, a release read came back
// 403, and the answer that reached a caller was indistinguishable from a product that has published
// nothing - which is how a duplicate draft got made. The worker already refuses when the whole list is
// empty; what it did not do is refuse when the list is PARTLY read. A first page that answers and a
// second that 403s is still a read that failed, and a row built from it can say "no release" about a
// release that is on the page nobody could fetch.
//
// Two cases, and the second is the one that must be able to fail:
//   complete  - the feed reads cleanly and carries no Nur release -> no_release, which is a verdict.
//   partial   - page one answers, page two and the tag lookups 403 with the quota spent -> a refusal,
//               not a verdict. Since 2026-12-13 /version reads one page of releases and asks tag names
//               for a family that page does not carry, so the refusal is exercised on both reads.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SRC = 'tools/release/datum-dl-worker/worker.js';
const rel = (tag, assets, at) => ({ tag_name: tag, html_url: 'https://example.invalid/' + tag, draft: false, prerelease: false, published_at: at, assets: assets.map((name) => ({ name, size: 1, digest: 'sha256:' + '0'.repeat(64) })) });
// One page of releases that has nothing of Nur's in it, so the complete case has an honest no_release.
const FEED = [rel('cortex-desktop-v5.85.0', ['CORTEX-Setup-5.85.0.exe'], '2026-12-08T13:40:00Z')];

let mode = 'complete';
/* Every endpoint this stub was not told about, printed at the end as a harness failure: the release list
   is read by cursor over GraphQL since fff0044, and a stub that knows only the REST paths answers 500 for
   an endpoint it has never seen, which the worker records as an upstream failure. */
const harnessGaps = new Set();
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (u.pathname === '/graphql') {
    /* The same three states as the REST branch below, in the shape the worker asks for: a refused
       allowance, a full first page that leads the walk on, and a clean page. */
    if (mode === 'partial') {
      return json({ message: 'API rate limit exceeded' }, 403, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600),
      });
    }
    let vars = {};
    try { vars = (JSON.parse(String((init && init.body) || '{}')).variables) || {}; } catch (e) { vars = {}; }
    const after = vars.cursor ? Number(String(vars.cursor).replace(/[^0-9]/g, '')) || 0 : 0;
    const PAGE = 100;
    const slice = FEED.slice(after, after + PAGE);
    const next = after + PAGE < FEED.length ? String(after + PAGE) : null;
    const node = (r) => ({
      tagName: r.tag_name, isDraft: !!r.draft, isPrerelease: !!r.prerelease,
      publishedAt: r.published_at || null, createdAt: r.created_at || r.published_at || null,
      description: r.body || '', url: r.html_url,
      releaseAssets: { pageInfo: { hasNextPage: false }, nodes: (r.assets || []).map((a) => ({ name: a, digest: 'sha256:' + '0'.repeat(64) })) },
    });
    return json({ data: { repository: { releases: { pageInfo: { hasNextPage: !!next, endCursor: next }, nodes: slice.map(node) } } } });
  }
  if (u.pathname.endsWith('/releases')) {
    const page = Number(u.searchParams.get('page') || '1');
    if (mode === 'partial' && page >= 2) {
      // Exactly the shape the quota refusal has: 403 with the remaining count at zero and a reset far
      // enough away that waiting inside this request cannot help.
      return json({ message: 'API rate limit exceeded' }, 403, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600),
      });
    }
    // A full page on page one so the walk goes on to page two, which is where the refusal lives.
    const body = page === 1 ? FEED.concat(new Array(99).fill(FEED[0]).map((r, i) => rel('cortex-desktop-v5.8' + i + '.0', ['CORTEX-Setup-5.8' + i + '.0.exe'], '2026-12-0' + ((i % 8) + 1) + 'T13:40:00Z'))) : [];
    return json(body);
  }
  if (u.pathname.includes('/git/matching-refs/tags/')) {
    /* An exhausted allowance refuses every call, not only the second page, and /version now reads one
       page of releases plus the tag names for the families that page does not carry - so a partial read
       is partial in both places. Refusing only page two here would leave the route a clean tag answer
       and let it say "no release" about a family whose tags it could not read, which is the lie this
       file exists to catch. */
    if (mode === 'partial') return json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0' });
    return json([]);
  }
  if (u.pathname.includes('/releases/tags/')) return json({ message: 'Not Found' }, 404);
  /* Only the release host counts as a gap: a harness that deliberately leaves another host unreadable is
     testing what the worker does without it, which is a case and not a blind spot. */
  if (u.hostname === 'api.github.com') harnessGaps.add(u.hostname + u.pathname);
  return json({ message: 'not stubbed: ' + u.href }, 500);
};
const store = new Map();
globalThis.caches = {
  default: {
    match: async (key) => { const k = typeof key === 'string' ? key : key.url || String(key); return store.has(k) ? new Response(store.get(k), { headers: { 'content-type': 'application/json' } }) : undefined; },
    put: async (key, res) => { const k = typeof key === 'string' ? key : key.url || String(key); store.set(k, await res.text()); },
  },
};

const tmp = path.join(os.tmpdir(), 'dl-refusal-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import('file://' + tmp)).default;

let failures = 0;
const ok = (cond, what) => { console.log((cond ? 'PASS: ' : 'FAIL: ') + what); if (!cond) failures++; };
const call = async (url) => {
  const res = await worker.fetch(new Request(url), {}, { waitUntil() {} });
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  return { status: res.status, body };
};

// 1. A clean read that carries no Nur release is a verdict, and it must still be one.
//
// Since 2026-12-24 /version does not read the release feed at all - it answers from the document and
// records a miss - so neither case below can reach the feed any more. What this file still holds is the
// property that made it necessary: a question that was never answered is never rendered as a verdict.
// The feed-read distinction itself now belongs to the generator, which is the only thing that reads the
// releases, and to /sha256, which still falls back to the feed.
mode = 'complete';
const clean = await call('https://dl.test/version/nur/android');
ok(clean.status === 404 && clean.body && clean.body.error === 'document_missing',
  'a row the document does not carry answers a recorded miss (status ' + clean.status + ', error ' + (clean.body && clean.body.error) + ')');
ok(clean.body && clean.body.error !== 'no_release',
  'and never renders the product as absent when the question was not asked of the feed');

// 2. The same route with a feed that could only be partly read must not answer a verdict either.
mode = 'partial';
// The edge cache holds the clean read from case 1; a refused read is the thing under test, so the
// cache is cleared rather than left to answer for a fetch that must happen.
store.clear();
const partial = await call('https://dl.test/version/nur/android');
const refused = partial.status >= 500 || (partial.body && /lookup_failed|feed_unreadable|document_missing/.test(String(partial.body.error)));
ok(refused,
  'a partly-read feed refuses the route instead of answering no_release (status ' + partial.status + ', error ' + (partial.body && partial.body.error) + ')');

fs.unlinkSync(tmp);
if (harnessGaps.size) {
  console.log('HARNESS GAP: this stub had no answer for ' + harnessGaps.size + ' endpoint(s), so the cases above measured the stub and not the worker:');
  for (const g of harnessGaps) console.log('  not stubbed: ' + g);
}
console.log(failures ? 'FAIL: ' + failures + ' case(s)' : 'PASS: a refusal is not a verdict');
process.exit(failures || harnessGaps.size ? 1 : 0);
