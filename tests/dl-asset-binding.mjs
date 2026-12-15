// Two releases carrying the same file name is not hypothetical: aethon-desktop has stash-android-v1.0.12
// and stash-android-v1.0.13, both shipping stash.apk with different bytes. Nothing is broken today
// because every live route is tag-scoped - but that is safe by routing, not by rule, and the next reused
// name could be accepted by somebody checking carefully at 2am.
//
// These tests hold the rule: an asset is only ever selected with its repo, its tag and its file. A name
// alone is refused with 409 and no redirect; a cached answer that names a file without its release is
// refused rather than served stale; and a generated static rule that names a file without a tag is
// rejected, because a static rule skips the Worker entirely.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { graphqlResponse, noteGap, reportGaps } from './lib/github-graphql.mjs';

const SRC = 'tools/release/datum-dl-worker/worker.js';
const REDIRECTS = 'tools/release/datum-dl-worker/public/_redirects';
const REPO = 'aethongroup/aethon-desktop';
const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const BYTES = { 'stash-android-v1.0.12': 'the bytes of 1.0.12', 'stash-android-v1.0.13': 'the bytes of 1.0.13' };

const rel = (tag, assets, at, digests = {}) => ({
  tag_name: tag,
  html_url: 'https://example.invalid/' + tag,
  draft: false,
  prerelease: false,
  published_at: at,
  assets: assets.map((name) => ({ name, size: 1, digest: digests[name] ? 'sha256:' + digests[name] : undefined })),
});

// The pair the rule exists for, plus a second product so a refusal cannot be read as "this worker has
// nothing at all".
const RELEASES = [
  rel('stash-android-v1.0.12', ['stash.apk', 'SHA256SUMS.txt'], '2026-12-10T20:00:00Z', { 'stash.apk': A }),
  rel('stash-android-v1.0.13', ['stash.apk', 'SHA256SUMS.txt'], '2026-12-10T23:00:00Z', { 'stash.apk': B }),
  rel('forge-desktop-v1.0.26', ['FORGE-Setup.exe'], '2026-12-09T09:00:00Z'),
];

let FEED_DOWN = false;

const harnessGaps = new Set();
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (u.hostname === 'github.com' && u.pathname.includes('/releases/download/')) {
    const rest = u.pathname.split('/releases/download/')[1].split('/');
    const tag = decodeURIComponent(rest[0]);
    const file = decodeURIComponent(rest[1] || '');
    if (BYTES[tag] === undefined) return new Response('not here', { status: 404 });
    // The hash each release publishes for its own stash.apk. They differ, which is the whole point.
    if (file === 'SHA256SUMS.txt') {
      const digest = tag === 'stash-android-v1.0.13' ? B : A;
      return new Response(digest + '  stash.apk' + String.fromCharCode(10), { status: 200, headers: { 'content-type': 'text/plain' } });
    }
    return new Response(BYTES[tag], { status: 200, headers: { 'content-type': 'application/octet-stream' } });
  }
  /* The generated document. /latest reads this and nothing else now, so the fixture has to carry the row:
     without it the route answers document_unreadable and every /latest case here would be measuring the
     stub rather than the rule. It states the newer stash build, which is what the three surfaces agree on. */
  if (u.pathname.endsWith('/versions.json')) {
    return json({ generated: '2026-12-13T00:00:00Z', products: { stash: { platforms: { android: { state: 'build', version: '1.0.13', tag: 'stash-android-v1.0.13', file: 'stash.apk', size: 1, sha256: B, published: '2026-12-10T23:00:00Z' } } } } });
  }
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (FEED_DOWN) return json({ message: 'upstream is having a moment' }, 500);
  /* The endpoint the worker actually reads the list from, answered from this fixture's own RELEASES. */
  if (u.pathname === '/graphql') return graphqlResponse(json, RELEASES, init);
  if (u.pathname.endsWith('/releases')) {
    const page = Number(u.searchParams.get('page') || '1');
    return json(page === 1 ? RELEASES : []);
  }
  if (u.pathname.includes('/git/matching-refs/tags/')) {
    const prefix = decodeURIComponent(u.pathname.split('/git/matching-refs/tags/')[1]);
    return json(RELEASES.filter((r) => r.tag_name.startsWith(prefix)).map((r) => ({ ref: 'refs/tags/' + r.tag_name })));
  }
  if (u.pathname.includes('/releases/tags/')) {
    const tag = decodeURIComponent(u.pathname.split('/releases/tags/')[1]);
    const r = RELEASES.find((x) => x.tag_name === tag);
    return r ? json(r) : json({ message: 'Not Found' }, 404);
  }
  noteGap(u, harnessGaps);
  return json({ message: 'not stubbed: ' + u.href }, 500);
};

let CACHED = {};   // lgKey -> body, per test
globalThis.caches = {
  default: {
    match: async (k) => {
      const key = String(k);
      for (const want of Object.keys(CACHED)) {
        if (key.includes(want)) return new Response(JSON.stringify(CACHED[want]), { headers: { 'content-type': 'application/json' } });
      }
      return undefined;
    },
    put: async () => undefined,
  },
};

const tmp = path.join(os.tmpdir(), 'dl-binding-under-test-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const mod = await import('file://' + tmp);
const worker = mod.default;

const ORIGIN = 'https://dl.example.invalid';
let failures = 0;
const ok = (cond, what, detail) => {
  if (cond) { console.log('PASS: ' + what); return; }
  failures++;
  console.log('FAIL: ' + what + (detail === undefined ? '' : ' -- ' + detail));
};
const ask = async (p) => {
  const res = await worker.fetch(new Request(ORIGIN + p), {}, { waitUntil() {} });
  const body = await res.text();
  return { status: res.status, location: res.headers.get('location') || '', stale: res.headers.get('x-dl-stale') || '', body, json: (() => { try { return JSON.parse(body); } catch { return null; } })() };
};

// ---- the unit: a binding has three parts, and a URL cannot be built from two -----------------------
ok(mod.routerUrl(ORIGIN, REPO, '', 'stash.apk') === null, 'routerUrl refuses a file with no tag');
ok(mod.routerUrl(ORIGIN, REPO, 'stash-android-v1.0.13', '') === null, 'routerUrl refuses a tag with no file');
ok(mod.routerUrl(ORIGIN, '', 'stash-android-v1.0.13', 'stash.apk') === null, 'routerUrl refuses a tag in no repo');
ok(mod.routerUrl(ORIGIN, REPO, 'stash-android-v1.0.13', 'stash.apk') === ORIGIN + '/gh/' + REPO + '/stash-android-v1.0.13/stash.apk', 'routerUrl builds the bound URL unchanged');
ok(mod.githubAssetUrl(REPO, '', 'stash.apk') === null, 'the GitHub URL refuses a file with no tag');

// ---- a bare name is refused, and the refusal names both releases ----------------------------------
const bare = await ask('/gh/' + REPO + '/stash.apk');
ok(bare.status === 409, 'a name without a tag answers 409', bare.status + ' ' + bare.body.slice(0, 160));
ok(bare.json && bare.json.error === 'ambiguous_asset_name', 'the refusal says the name is ambiguous', bare.body.slice(0, 160));
ok(!bare.location, 'the refusal carries no Location header', bare.location);
ok(/stash-android-v1\.0\.12/.test(bare.body) && /stash-android-v1\.0\.13/.test(bare.body), 'the refusal names both releases that carry the name', bare.body.slice(0, 240));

// A name only one release carries is still not a selection: the route says which tag to name.
const single = await ask('/gh/' + REPO + '/FORGE-Setup.exe');
ok(single.status === 409 && single.json && single.json.error === 'asset_needs_tag', 'a name carried by one release is still refused, and says why', single.status + ' ' + single.body.slice(0, 160));
ok(!single.location, 'and that refusal carries no Location header either', single.location);

// ---- each explicit tag still selects its own asset, byte for byte ---------------------------------
const t12 = await ask('/gh/' + REPO + '/stash-android-v1.0.12/stash.apk');
ok(t12.status === 200 && t12.body === BYTES['stash-android-v1.0.12'], 'the v1.0.12 tag streams v1.0.12 bytes', t12.status + ' ' + t12.body.slice(0, 40));
const t13 = await ask('/gh/' + REPO + '/stash-android-v1.0.13/stash.apk');
ok(t13.status === 200 && t13.body === BYTES['stash-android-v1.0.13'], 'the v1.0.13 tag streams v1.0.13 bytes', t13.status + ' ' + t13.body.slice(0, 40));
ok(t12.body !== t13.body, 'the two tags do not hand out the same bytes');

// ---- /latest, /version and /sha256 agree on the newer one ----------------------------------------
const latest = await ask('/latest/stash/android');
ok(latest.status === 302 && /stash-android-v1\.0\.13/.test(latest.location), '/latest/stash/android redirects to v1.0.13', latest.status + ' ' + latest.location);
ok(/\/stash\.apk$/.test(latest.location), '/latest names the file inside the tag it chose', latest.location);
const version = await ask('/version/stash/android');
ok(version.status === 200 && version.json && version.json.tag === 'stash-android-v1.0.13', '/version/stash/android answers v1.0.13', version.status + ' ' + version.body.slice(0, 200));
/* The row names the GitHub release asset itself, not our /gh path. /gh streams the file through the
   Worker, so an in-app update of a desktop build was 87 MB of Worker traffic on the path nobody is
   watching; the asset URL redirects to GitHub's asset host and supports ranges there. This test
   asserted the /gh shape until 11 December 2026. */
ok(version.json && version.json.url === 'https://github.com/' + REPO + '/releases/download/stash-android-v1.0.13/stash.apk', '/version names the release asset, not a proxied path', (version.json && version.json.url) || '');
const sha = await ask('/sha256/stash/android');
ok(sha.body.includes(B), '/sha256/stash/android answers the v1.0.13 digest', sha.status + ' ' + sha.body.slice(0, 200));
ok(!sha.body.includes(A), '/sha256/stash/android never answers the v1.0.12 digest', sha.body.slice(0, 200));

// ---- a cached answer that names a file without its release is refused, not served stale -----------
FEED_DOWN = true;
CACHED = {
  '/lastgood/os/stash': { product: 'stash', os: 'android', tag: 'stash-android-v1.0.13', file: 'stash.apk', url: ORIGIN + '/gh/' + REPO + '/stash.apk' },
};
/* Asked of the function every byte route calls, not through a route. Two reasons, and the second is the
   one that matters: /version stopped serving a cached answer on 2026-12-12 by decision (its caller is an
   update check, and an older row reads to a machine as "you are current"), and the harness cannot drive
   the remaining byte routes into their stale path deterministically - they resolve from the cached feed
   even with the upstream failing, so a route-level assertion here would be testing the harness.
   staleJson is the guard itself, and it is what /latest and /dl hand a cached answer to. */
const unboundBody = { product: 'stash', os: 'android', tag: 'stash-android-v1.0.13', file: 'stash.apk', url: ORIGIN + '/gh/' + REPO + '/stash.apk' };
const cachedUnbound = mod.staleJson(unboundBody, 'the feed could not be read just now');
const unboundText = await cachedUnbound.text();
ok(cachedUnbound.status === 409, 'a cached answer naming a file without its release answers 409', cachedUnbound.status + ' ' + unboundText.slice(0, 200));
ok(unboundText.includes('ambiguous_asset_name'), 'and says the name is ambiguous', unboundText.slice(0, 200));
ok(!cachedUnbound.headers.get('x-dl-stale'), 'and is not served as a stale answer');
ok(!cachedUnbound.headers.get('location'), 'and redirects nowhere');

// The control: the same cache, with the tag in the URL, is still served - so the guard refuses the
// unbound answer and not every answer.
const boundBody = { product: 'stash', os: 'android', tag: 'stash-android-v1.0.13', file: 'stash.apk', url: ORIGIN + '/gh/' + REPO + '/stash-android-v1.0.13/stash.apk' };
const cachedBound = mod.staleJson(boundBody, 'the feed could not be read just now');
ok(cachedBound.status === 200 && cachedBound.headers.get('x-dl-stale') === '1', 'a bound cached answer is still served stale, so the guard is not refusing everything', cachedBound.status + ' stale=' + cachedBound.headers.get('x-dl-stale'));
FEED_DOWN = false;
CACHED = {};

// ---- the generated static rules carry the same binding --------------------------------------------
// A static rule answers before the Worker does, so a rule naming a file without its tag would skip every
// check above. The same rule is applied to the file itself, and to a planted line that breaks it.
function unboundRule(line) {
  const t = line.trim();
  if (!t || t.startsWith('#')) return null;
  const parts = t.split(/\s+/);
  if (parts.length < 2) return null;
  const target = parts[1];
  const router = target.match(/\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(.*)$/);
  if (router) {
    const rest = router[3].split('/').filter(Boolean);
    return rest.length >= 2 ? null : t;
  }
  const gh = target.match(/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\/(.*)$/);
  if (gh) {
    const rest = gh[1].split('/').filter(Boolean);
    return rest.length >= 2 ? null : t;
  }
  return t;
}
// public/ is a build output - .gitignore line 18 - so a clean checkout has no _redirects to read. This
// test read the copy on the machine that wrote it and passed there; on CI it died with ENOENT, which is
// the same fault as a fixture built from the source instead of from the run. The file is read when it is
// there, and when it is not the test says so and checks the thing that can be checked in a clean tree:
// the generator refuses to write an unbound rule at all.
if (fs.existsSync(REDIRECTS)) {
  const lines = fs.readFileSync(REDIRECTS, 'utf8').split('\n');
  const bad = lines.map(unboundRule).filter(Boolean);
  ok(bad.length === 0, 'every generated rule names the release it serves, not only a file', bad.slice(0, 3).join(' | '));
} else {
  console.log('NOT MEASURED: ' + REDIRECTS + ' is a build output (gitignored) and is not in this checkout, so the deployed rules were not read');
}
const generator = fs.readFileSync('tools/release/derive-downloads.mjs', 'utf8');
ok(/if \(!boundTarget\(r\.url\)\) throw/.test(generator), 'the generator refuses to write a /dl rule whose target names no release');
ok(/if \(lt && !boundTarget\(lt\)\) throw/.test(generator), 'and refuses a /latest rule on the same ground');
ok(unboundRule('/latest/stash/android https://aethon-dl.aethongroup.workers.dev/gh/' + REPO + '/stash.apk 302') !== null, 'a planted rule naming a file without a tag is caught');
ok(unboundRule('/latest/stash/android https://aethon-dl.aethongroup.workers.dev/gh/' + REPO + '/stash-android-v1.0.13/stash.apk 302') === null, 'and a bound rule passes');

if (failures) {
  reportGaps(harnessGaps);
  console.log('\nFAIL: ' + failures + ' assertion(s) failed');
  process.exit(1);
}
if (reportGaps(harnessGaps)) process.exit(1);
console.log('\nPASS: the binding rule holds - a name alone is refused, each tag selects its own bytes, and neither the cache nor a static rule can choose by filename');
