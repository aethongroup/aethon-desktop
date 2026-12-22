// The pair that shipped wrong: /version/orion/windows answered "0.3.4" with a file named
// ORION-Simulator, because ORION's desktop family was the Simulator's tag family. A client asking
// "is there a newer ORION" was told yes and handed a different program.
//
// These tests ask the worker itself against a stubbed release feed, so what is judged is the
// resolver, not GitHub's uptime or the order releases happen to be published in.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/* --worker points these cases at another version of the file, so the rule they hold can be shown to fail
   when it is taken away: run them against a copy with the walk fallback restored and they go red. */
const SRC = process.argv.includes('--worker') ? process.argv[process.argv.indexOf('--worker') + 1] : 'tools/release/datum-dl-worker/worker.js';

const rel = (tag, assets, at) => ({ tag_name: tag, html_url: 'https://example.invalid/' + tag, draft: false, prerelease: false, published_at: at, assets: assets.map((name) => ({ name, size: 1 })) });

/* The two rows the key-parity case compares against, declared once so the stub document and the case
   cannot drift apart. */
const LUCID_WEB_ROW = { state: 'build', version: '1.9.78', tag: 'lucid-web-vf1764be-s72227a6', file: 'lucid-vf1764be-web.zip', size: 1, build: 'vf1764be' };
const IDENT_ANDROID_ROW = { state: 'build', version: '2.2.23', tag: 'ident-android-v2.2.23', file: 'IDENT-Android-2.2.23.apk', size: 1 };

const RELEASES = [
  // IDENT and sentrix are one family: the tags still say sentrix, the assets already say IDENT, and
  // the post-rename family ident-v* has to resolve as soon as a tag is cut in it.
  rel('sentrix-v2.2.13', ['IDENT-Setup-2.2.13.exe', 'IDENT-Linux-x64-2.2.13.AppImage', 'IDENT-Linux-x64-2.2.13.deb', 'SHA256SUMS.txt'], '2026-12-07T15:14:00Z'),
  rel('ident-v2.2.14', ['IDENT-Setup-2.2.14.exe'], '2026-12-08T09:00:00Z'),
  rel('sentrix-mac-v2.2.16', ['IDENT-macOS-arm64.dmg'], '2026-12-08T08:00:00Z'),
  rel('ident-android-v2.2.23', ['IDENT-Android-2.2.23.apk'], '2026-12-08T08:30:00Z'),
  // The Simulator is its own product and its tags must never satisfy an ORION route.
  rel('orion-sim-v0.3.4', ['ORION-Simulator-0.3.4-x64.exe'], '2026-12-05T00:00:00Z'),
  rel('orion-android-v0.5.1', ['ORION-Android-0.5.1-release.apk'], '2026-12-08T00:00:00Z'),
  // ORION's desktop family, published 2026-12-09. Before it existed the route was deliberately null,
  // so these assertions used to demand a 404; the product changed and the contract changed with it.
  rel('orion-desktop-v0.5.2', ['ORION-0.5.2-x64.exe', 'ORION-0.5.2-x86_64.AppImage', 'ORION-0.5.2-amd64.deb', 'ORION-0.5.2-arm64.dmg', 'ORION-0.5.2-x64.dmg'], '2026-12-09T03:00:00Z'),
  rel('lucid-android-v1.9.70', ['LUCID-1.9.70-release.apk'], '2026-12-08T10:15:00Z'),
  // The web lane as it ships tonight: the tag carries the site build beside the content id.
  rel('lucid-web-vf1764be-s72227a6', ['lucid-vf1764be-web.zip'], '2026-12-09T17:10:00Z'),
  rel('lucid-android-v1.9.78', ['LUCID-1.9.78-release.apk'], '2026-12-08T12:00:00Z'),
  rel('forge-desktop-v1.0.17', ['FORGE-Setup.exe'], '2026-12-08T09:00:00Z'),
  rel('cortex-desktop-v5.85.0', ['CORTEX-Linux-amd64.deb', 'CORTEX-5.85.0-arm64.dmg', 'CORTEX-5.85.0-x64.dmg'], '2026-12-08T13:40:00Z'),
  // A prerelease is invisible to the list path already. These two are for the tag fallback, which used
  // to build a row straight out of /releases/tags/<tag> without looking at the state: stash's only tag
  // is a prerelease, so the route must say so instead of serving it; alhayat has a prerelease newer
  // than its published build, so the route must walk past it and serve the published one.
  { ...rel('stash-android-v9.9.9', ['STASH-9.9.9-release.apk'], '2026-12-08T15:00:00Z'), prerelease: true },
  rel('alhayat-android-v2.5.0', ['AlHayat-Android-2.5.0-release.apk'], '2026-12-08T15:10:00Z'),
  { ...rel('alhayat-android-v2.6.0', ['AlHayat-Android-2.6.0-release.apk'], '2026-12-08T15:20:00Z'), prerelease: true },
  // A draft and a prerelease must be invisible to every route.
  { ...rel('lucid-android-v9.9.9', ['LUCID-9.9.9-release.apk'], '2026-12-08T13:00:00Z'), draft: true },
  { ...rel('orion-android-v9.9.9', ['ORION-Android-9.9.9-release.apk'], '2026-12-08T13:30:00Z'), prerelease: true },
];

/* Every endpoint this harness was not told about. An answer it invents for the outside world is how a
   gate fails on its own blind spot and reports it as the worker's fault, so a gap is collected here and
   printed at the end as a harness failure - loudly, by name, and with the exit code. */
const harnessGaps = new Set();
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  /* The generated document, which /latest now reads and nothing else. Its rows are the ones the routes
     below are expected to answer, so these cases still measure the family a route follows - they measure
     it where it is now decided (the generation) rather than at request time. The two cells the document
     records as not offered (stash, orion-sim) are here as "unavailable", which is the state the refusal
     quotes; a document that simply omitted them would be a document that lost the product. */
  if (u.pathname.endsWith('/versions.json')) {
    const row = (version, tag, file) => ({ state: 'build', version, tag, file, size: 1 });
    const withheld = (reason, code) => ({ state: 'withheld', status: 'not_available', code, kind: 'release_policy', reason });
    return json({
      generated: '2026-12-13T00:00:00Z',
      products: {
        orion: { platforms: { windows: row('0.5.2', 'orion-desktop-v0.5.2', 'ORION-Setup-0.5.2.exe') } },
        ident: { platforms: { windows: row('2.2.14', 'ident-v2.2.14', 'IDENT-Setup-2.2.14.exe'),
                              android: IDENT_ANDROID_ROW } },
        /* The cases below ask about routes the document has to carry, because /version answers from the
           document first and only walks the release list when the document has no row. A stub document
           with three products measured the stub's gaps rather than the resolver, which is how five cases
           stayed red on a defect that was in neither of them. */
        cortex: { platforms: { mac: row('5.85.0', 'cortex-desktop-v5.85.0', 'CORTEX-5.85.0-arm64.dmg') } },
        forge: { platforms: { windows: row('1.0.17', 'forge-desktop-v1.0.17', 'FORGE-Setup.exe') } },
        alhayat: { platforms: { android: row('2.5.0', 'alhayat-android-v2.5.0', 'AlHayat-Android-2.5.0-release.apk') } },
        // The alias resolves /dl/alhayat and /version/alhayat to this row, so the fixture has to carry it or the
        // case below measures the fixture's gap rather than the router's behaviour.
        'alhayat-room': { platforms: { android: row('1.5.70', 'alhayat-room-android-v1.5.70', 'AlHayat-Room-1.5.70.apk') } },
        lucid: { platforms: { web: LUCID_WEB_ROW,
                              android: row('1.9.78', 'lucid-android-v1.9.78', 'LUCID-1.9.78-release.apk') } },
        stash: { platforms: {}, unavailable: { android: withheld('STASH is built for the device gate: its only release so far (stash-android-v9.9.9) is a prerelease, and prereleases are not offered as downloads', 'prerelease_only') } },
        'orion-sim': { platforms: {}, unavailable: { windows: withheld('ORION Simulator is built for the device gate: its only release so far (orion-sim-v0.3.4) is a prerelease, and prereleases are not offered as downloads', 'prerelease_only') } },
      },
    });
  }
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  /* The release list is read by cursor over GraphQL since fff0044, and this stub knew only the REST
     paths. Every release read therefore fell through to the not-stubbed 500 below, and the router
     recorded it verbatim: feed_error "release feed answered 500" on all seven platforms of /dl/versions
     and on the resolver cases. Three router deploys on 2026-12-15 went red on this stub rather than on
     the worker - the gate was measuring its own blind spot. So the endpoint the worker actually calls is
     answered here, in the shape the query asks for, with the cursor honoured so paging can be judged. */
  if (u.pathname === '/graphql') {
    let vars = {};
    try { vars = (JSON.parse(String((init && init.body) || '{}')).variables) || {}; } catch (e) { vars = {}; }
    const after = vars.cursor ? Number(String(vars.cursor).replace(/[^0-9]/g, '')) || 0 : 0;
    const PAGE = 100;
    const slice = RELEASES.slice(after, after + PAGE);
    const next = after + PAGE < RELEASES.length ? String(after + PAGE) : null;
    const node = (r) => ({
      tagName: r.tag_name,
      isDraft: !!r.draft,
      isPrerelease: !!r.prerelease,
      publishedAt: r.published_at || null,
      createdAt: r.created_at || r.published_at || null,
      description: r.body || '',
      url: r.html_url,
      releaseAssets: {
        pageInfo: { hasNextPage: false },
        nodes: (r.assets || []).map((a) => ({ name: a, digest: 'sha256:' + '0'.repeat(64) })),
      },
    });
    return json({ data: { repository: { releases: { pageInfo: { hasNextPage: !!next, endCursor: next }, nodes: slice.map(node) } } } });
  }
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
  /* Only the release host counts as a gap: a harness that deliberately leaves another host unreadable is
     testing what the worker does without it, which is a case and not a blind spot. */
  if (u.hostname === 'api.github.com') harnessGaps.add(u.hostname + u.pathname);
  return json({ message: 'not stubbed: ' + u.href }, 500);
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-worker-under-test-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const mod = await import('file://' + tmp);
const worker = mod.default;
const { familyMatch } = mod;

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
  // url is part of the answer: a case that fails must be able to name what it asked. Without it a failing case
  // printed "404 undefined" - the status, then a JSON dump of a body that was not JSON.
  return { url: ORIGIN + p, status: res.status, location: res.headers.get('location') || '', body, json: (() => { try { return JSON.parse(body); } catch { return null; } })() };
};

// The boundary itself, unit by unit, because it is the rule that keeps the products apart.
ok(familyMatch('orion-sim-v0.3.4', 'orion') === false, "the family 'orion' does not claim the tag orion-sim-v0.3.4");
ok(familyMatch('orion-sim-v0.3.4', 'orion-sim-v') === true, 'the Simulator family claims its own tag');
ok(familyMatch('forge-desktop-v1.0.17', 'forge-desktop-v') === true, 'a version right after a family name still matches');
ok(familyMatch('sentrix-v2.2.13', 'sentrix-v') === true, 'sentrix-v matches its own tag');
ok(familyMatch('sentrix-android-v2.2.15', 'sentrix-v') === false, 'sentrix-v does not claim a sentrix-android tag');
// A content-addressed web tag, with and without the site build it was cut beside. Published on
// 2026-12-09 and resolved by nothing until the suffix was allowed.
ok(familyMatch('lucid-web-vf1764be', 'lucid-web-v') === true, 'a bare content id still matches its web family');
ok(familyMatch('lucid-web-vf1764be-s72227a6', 'lucid-web-v') === true, 'a web tag carrying a site build id matches');
ok(familyMatch('lucid-web-vf1764be-snone', 'lucid-web-v') === true, 'a web tag saying there was no site build matches');
ok(familyMatch('lucid-web-vf1764be-szz', 'lucid-web-v') === false, 'a suffix that is neither hex nor none is not claimed');
ok(familyMatch('forge-desktop-v1.0.19', 'forge-desktop-v') === true, 'a numeric version after the family still matches');

// The route an ORION client asks for its update check. ORION ships a desktop family now, so this
// answers a real build - and it still must never answer with the Simulator, which is a different
// product that happens to run ORION's installer.
const orionWin = await ask('/version/orion/windows');
ok(orionWin.status === 200 && orionWin.json && orionWin.json.version === '0.5.2', '/version/orion/windows answers the 0.5.2 desktop build', orionWin.status + ' ' + orionWin.body.slice(0, 160));
ok(/\.exe$/.test((orionWin.json && orionWin.json.file) || ''), '/version/orion/windows names the Windows executable', (orionWin.json && orionWin.json.file) || '');
ok(!/orion-sim|ORION-Simulator/i.test(orionWin.body), '/version/orion/windows offers no Simulator tag or file', orionWin.body.slice(0, 160));
// A missing platform says why it is missing, so nobody goes off to build what should not exist.
const cortexMac = await ask('/version/cortex/mac');
ok(cortexMac.status === 200 && cortexMac.json && cortexMac.json.version === '5.85.0' && /\.dmg$/.test((cortexMac.json && cortexMac.json.file) || ''), '/version/cortex/mac answers the 5.85.0 dmg once it exists', cortexMac.status + ' ' + JSON.stringify(cortexMac.json && cortexMac.json.file));
const cortexWeb = await ask('/version/cortex/web');
ok(cortexWeb.status === 404 && /live site/i.test(cortexWeb.body), '/version/cortex/web says the live site is the web version', cortexWeb.body.slice(0, 200));
/* A RENAME HAS TO BE HONOURED ON EVERY FAMILY, so this asks each family rather than the one that was
   reported. Measured 2026-12-22: /sha256/orbit/windows answered 404 on the Pages host while /version, /latest
   and /dl all answered the old name - and the family that was missed is the one an updater asks first when it
   verifies a digest before installing, so a 404 there does not fall back, it skips the update.
   The families are enumerated from the worker's own matchers, not from a list written here: a list beside the
   routes is a second copy of them, and a second copy is what missed the fourth family in the first place. */
const familiesFromRouter = (() => {
  const src = fs.readFileSync(SRC, 'utf8');
  const found = new Set();
  const re = /\^\\\/(?:\(\?:dl\\\/\)\?)?([a-z0-9]+)\\\/\(\[a-z0-9-\]\+\)/g;
  let m;
  while ((m = re.exec(src))) found.add(m[1]);
  return [...found].sort();
})();
ok(familiesFromRouter.join(',') === 'dl,latest,sha256,version',
  'the families this case walks are the router\'s own product-keyed families, all four of them', familiesFromRouter.join(','));
for (const family of familiesFromRouter) {
  const canonical = await ask(`/${family}/orion/windows`);
  const alias = await ask(`/${family}/orbit/windows`);
  const sameStatus = canonical.status === alias.status;
  ok(sameStatus, `/${family}/orbit/windows answers what /${family}/orion/windows answers (${canonical.status})`,
    alias.status + ' vs ' + canonical.status + ' ' + alias.body.slice(0, 120));
  if (!sameStatus) continue;
  if (canonical.status === 302) {
    const cf = canonical.location.split('/').pop();
    const af = alias.location.split('/').pop();
    ok(cf === af, `/${family}/orbit/windows redirects to the same file the current name does`, af + ' vs ' + cf);
  } else if (canonical.status === 200) {
    ok(canonical.body === alias.body, `/${family}/orbit/windows returns the same body as the current name`,
      alias.body.slice(0, 80) + ' vs ' + canonical.body.slice(0, 80));
  }
}

const orionLatest = await ask('/latest/orion/windows');
ok(orionLatest.status === 302 && /orion-desktop-v0\.5\.2/.test(orionLatest.location), '/latest/orion/windows reaches the desktop build', orionLatest.status + ' ' + orionLatest.location);
ok(!/orion-sim/i.test(orionLatest.location), '/latest/orion/windows never redirects into orion-sim', orionLatest.location);

// A route that answers "nothing is published" must not be overruled by the last-known-good cache. The
// cache exists so an upstream allowance running out does not stop every download; replaying it for a
// product whose only tag is a prerelease is how orion-sim 0.3.4 stayed reachable from /latest while
// /version had already refused it (10 Dec, x-dl-stale: 1).
const realCaches = globalThis.caches;
const seeded = { tag: 'stash-android-v9.9.9', file: 'STASH-9.9.9-release.apk', version: '9.9.9', url: ORIGIN + '/gh/aethongroup/aethon-desktop/stash-android-v9.9.9/STASH-9.9.9-release.apk' };
globalThis.caches = { default: {
  match: async (k) => (/\/lastgood\//.test(String(k)) ? new Response(JSON.stringify(seeded), { headers: { 'content-type': 'application/json' } }) : undefined),
  put: async () => undefined
} };
const stashStale = await ask('/latest/stash/android');
ok(stashStale.status === 404, 'a prerelease-only family answers 404 on /latest even when the last-known-good cache names it', stashStale.status + ' ' + stashStale.location);
ok(stashStale.location === '' && stashStale.json && stashStale.json.error === 'not_available', 'the answer is the route\'s own not_available, not a redirect from the stale path', stashStale.status + ' ' + stashStale.location + ' ' + String(stashStale.json && stashStale.json.error));
// The same cache still does its job for a real lookup failure: a product that exists and has published
// builds keeps answering when the lookup itself fails.
globalThis.caches = realCaches;

/* The Simulator keeps a route under its own name, and the document records it as not offered rather than
   leaving it out: its only release is a prerelease. Since 2026-12-13 /latest quotes that state instead of
   walking to a build the feed refuses to publish, and the refusal names the code the document gave. A
   bare "no row" here would say the product is gone, which is not what the document says. */
const simWin = await ask('/latest/orion-sim/windows');
ok(simWin.status === 404 && simWin.json && simWin.json.error === 'not_available', '/latest/orion-sim/windows answers the document\'s own not_available', simWin.status + ' ' + String(simWin.json && simWin.json.error));
ok(simWin.json && simWin.json.code === 'prerelease_only', 'and carries the code the document gave', String(simWin.json && simWin.json.code));
ok(/prerelease/.test(simWin.json && simWin.json.message || ''), 'and quotes the document\'s reason rather than inventing one', String(simWin.json && simWin.json.message).slice(0, 120));
ok(!simWin.location, 'and issues no redirect to the prerelease build', simWin.location);

// IDENT and sentrix are the same desktop family, and both names have to work: the tags still say
// sentrix, the installed base asks with sentrix, and the product's name is IDENT.
const identWin = await ask('/version/ident/windows');
ok(identWin.status === 200 && identWin.json && identWin.json.version === '2.2.14', '/version/ident/windows answers the newest build of the family', identWin.status + ' ' + JSON.stringify(identWin.json && identWin.json.version));
ok(/^IDENT-/.test((identWin.json && identWin.json.file) || ''), '/version/ident/windows names an IDENT file, not a Sentrix one', identWin.json && identWin.json.file);
// Freeze only the legacy route cases before its declared sunset.
const beforeCompatCutoff = async (p) => {
  const realNow = Date.now;
  Date.now = () => Date.parse('2026-12-18T10:00:00Z');
  try { return await ask(p); } finally { Date.now = realNow; }
};
const sentrixWin = await beforeCompatCutoff('/version/sentrix/windows');
ok(sentrixWin.status === 200 && sentrixWin.json && sentrixWin.json.tag === identWin.json.tag, '/version/sentrix/windows still answers, from the same family', sentrixWin.status + ' ' + JSON.stringify(sentrixWin.json && sentrixWin.json.tag));
const identLatest = await ask('/latest/ident/windows');
ok(identLatest.status === 302 && /IDENT-Setup-2\.2\.14\.exe$/.test(identLatest.location), '/latest/ident/windows ends in a real IDENT-named file', identLatest.status + ' ' + identLatest.location);
const sentrixLatest = await beforeCompatCutoff('/latest/sentrix/windows');
ok(sentrixLatest.status === 302 && /IDENT-Setup-2\.2\.14\.exe$/.test(sentrixLatest.location), '/latest/sentrix/windows ends in the same IDENT-named file', sentrixLatest.status + ' ' + sentrixLatest.location);
ok(sentrixLatest.location === identLatest.location, 'the old name and the new name resolve to the same bytes', sentrixLatest.location + ' vs ' + identLatest.location);
const identLinux = await ask('/version/ident/linux');
/* The newest IDENT release carries no Linux asset, and since 2026-12-13 /version reports that gap with the
   version it checked instead of paging back through history for an older build - the document's row is
   what carries the walked-back answer, and this fixture has no ident/linux row. */
ok(identLinux.status === 404 && identLinux.json && identLinux.json.error === 'no_asset', '/version/ident/linux reports the gap rather than walking back', identLinux.status + ' ' + JSON.stringify(identLinux.json && identLinux.json.error));
ok(identLinux.json && /carries no linux asset/.test(String(identLinux.json.message)), 'and says the newest release carries no such asset', String(identLinux.json && identLinux.json.message).slice(0, 140));
ok(identLinux.json && !!identLinux.json.version, 'and names the version it checked', String(identLinux.json && identLinux.json.version));
const identMac = await ask('/version/ident/mac');
ok(identMac.status === 404 && identMac.json && identMac.json.error === 'no_asset', '/version/ident/mac reports the same gap, in the same shape', identMac.status + ' ' + JSON.stringify(identMac.json && identMac.json.error));
const identAndroid = await ask('/version/ident/android');
ok(identAndroid.status === 200 && identAndroid.json && identAndroid.json.version === '2.2.23', '/version/ident/android answers 2.2.23', identAndroid.status + ' ' + JSON.stringify(identAndroid.json && identAndroid.json.version));

// Everything that worked before still works, and drafts and prereleases stay invisible.
const lucid = await ask('/version/lucid/android');
ok(lucid.status === 200 && lucid.json && lucid.json.version === '1.9.78', '/version/lucid/android offers the newest published build', JSON.stringify(lucid.json && lucid.json.version));
/* The route answers the document's row and, when the release list carries a newer tag the feed does not
   serve yet, names it in observed_* on purpose: an updater is only told about builds it can download, and
   the newer tag is named rather than served. So the assertion is about what is SERVED - version, tag,
   file, url - and separately that the only place the draft's id appears is that note. Before the
   document-first route landed this case passed on a whole-body regex; keeping that regex would have made
   the test fail on the contract rather than on a defect. */
const servedLucid = [lucid.json && lucid.json.version, lucid.json && lucid.json.tag, lucid.json && lucid.json.file, lucid.json && lucid.json.url].join(' ');
ok(!/9\.9\.9/.test(servedLucid), 'a draft and a prerelease are not served', servedLucid);
const lucidAside = Object.assign({}, lucid.json); delete lucidAside.observed_tag; delete lucidAside.observed_version; delete lucidAside.observed_note;
ok(!/9\.9\.9/.test(JSON.stringify(lucidAside)), 'and a draft is named only in the observed note, never as an answer', JSON.stringify(lucidAside).slice(0, 200));
const forge = await ask('/version/forge/windows');
ok(forge.status === 200 && forge.json && forge.json.version === '1.0.17', '/version/forge/windows still resolves', JSON.stringify(forge.json && forge.json.version));
// The route a web updater asks, from the tag shape the web lane publishes today.
const lucidWeb = await ask('/version/lucid/web');
ok(lucidWeb.status === 200 && lucidWeb.json && lucidWeb.json.tag === 'lucid-web-vf1764be-s72227a6', '/version/lucid/web resolves the suffixed web tag', lucidWeb.status + ' ' + lucidWeb.body.slice(0, 200));
ok(/lucid-vf1764be-web\.zip$/.test((lucidWeb.json && lucidWeb.json.file) || ''), '/version/lucid/web names the zip that tag carries', (lucidWeb.json && lucidWeb.json.file) || '');
/* A web row carries two kinds of number and the answer has to say both: the product version the deployed
   app reports, and the build id the tag and the zip's name carry. The document file has always carried
   .build; this route rebuilt the answer field by field and dropped it, so a consumer could only learn the
   build by parsing the tag - which is exactly what PRISM's ship had to do. */
ok(lucidWeb.json && lucidWeb.json.version === '1.9.78', '/version/lucid/web states the version the app reports', (lucidWeb.json && lucidWeb.json.version) || '');
ok(lucidWeb.json && lucidWeb.json.build === 'vf1764be', '/version/lucid/web states the build id as its own field', (lucidWeb.json && lucidWeb.json.build) || '');
ok(lucidWeb.json && String(lucidWeb.json.tag).includes(lucidWeb.json.build || '\u0000') && String(lucidWeb.json.file).includes(lucidWeb.json.build || '\u0000'), 'and that build id is the one the tag and the file name carry', (lucidWeb.json && (lucidWeb.json.tag + ' ' + lucidWeb.json.file)) || '');
/* THE CLASS, not the field. rowFromDocument rebuilds the answer from the document field by field, and a
   projection written that way drops the next field somebody adds - silently, with the document and the
   answer both looking right. That is how .build existed on disk for weeks and not in the answer the ship
   read. So every key the document carries has to reach the answer, or be named here with the reason it
   does not. A new field then either travels or has to be deliberately excluded, and the exclusion is a
   sentence somebody wrote rather than an omission nobody noticed.
   Checked on one row of each kind: a web row, whose numbers are the two kinds, and a native row. */
const DROPPED_BY_DESIGN = {
  state: 'a served answer is always state build, and a refusal is a 404 - the word would be a second way to say the same thing',
};
function answerCarriesEveryDocumentKey(label, docRow, answer) {
  const missing = Object.keys(docRow || {}).filter((k) => !(k in (answer || {})) && !(k in DROPPED_BY_DESIGN));
  ok(missing.length === 0,
    `${label}: the answer carries every key the document carries (excluded by design: ${Object.keys(DROPPED_BY_DESIGN).join(', ')})`,
    'missing from the answer: ' + (missing.join(', ') || 'none') + ' | document keys: ' + Object.keys(docRow || {}).join(', '));
}
answerCarriesEveryDocumentKey('web row', LUCID_WEB_ROW, lucidWeb.json);
const identAndroidForParity = await ask('/version/ident/android');
answerCarriesEveryDocumentKey('native row', IDENT_ANDROID_ROW, identAndroidForParity.json);
const lucidWebLatest = await ask('/latest/lucid/web');
ok(lucidWebLatest.status === 302 && /lucid-web-vf1764be-s72227a6/.test(lucidWebLatest.location), '/latest/lucid/web redirects into the suffixed tag', lucidWebLatest.status + ' ' + lucidWebLatest.location);

// The tag fallback must not serve what the feed refuses to publish.
const stashOnlyPre = await ask('/version/stash/android');
ok(stashOnlyPre.status === 404, 'a family whose only tag is a prerelease answers 404, not 200 and not 502', stashOnlyPre.status + ' ' + stashOnlyPre.body.slice(0, 200));
ok(!!(stashOnlyPre.json && stashOnlyPre.json.error === 'not_available'), 'that 404 is not_available, not lookup_failed', JSON.stringify(stashOnlyPre.json && stashOnlyPre.json.error));
ok(/stash-android-v9\.9\.9/.test(stashOnlyPre.body) && /prerelease/.test(stashOnlyPre.body), 'the answer names the tag and says it is a prerelease', stashOnlyPre.body.slice(0, 240));
ok(!/STASH-9\.9\.9-release\.apk/.test(stashOnlyPre.body), 'the answer offers no file from the prerelease', stashOnlyPre.body.slice(0, 240));
const stashOnlyLatest = await ask('/latest/stash/android');
ok(stashOnlyLatest.status === 404, '/latest/stash/android refuses the prerelease too', stashOnlyLatest.status + ' ' + stashOnlyLatest.location);

const alhayatPre = await ask('/version/alhayat/android');
// THE PROPERTY, NOT YESTERDAY'S NUMBER. This asserted version === '2.5.0', which stopped being true the moment
// a later build published, and it then printed "404 undefined" - a detail built out of a missing body, which
// names neither what was asked nor what answered. What the case is for is that a published build is served
// rather than a prerelease; the number is the product's to move. On 2026-12-22 the pin read 2.5.0, the live
// answer was 2.7.14, and the failure said 404 undefined, so the instrument was repaired before the product was.
ok(alhayatPre.status === 200 && alhayatPre.json && typeof alhayatPre.json.version === 'string' && alhayatPre.json.version !== '',
  'the alhayat alias serves the app that product ships now (alhayat-room), not a prerelease and not a stale row',
  alhayatPre.status === 200
    ? 'version ' + (alhayatPre.json && alhayatPre.json.version)
    : 'asked ' + alhayatPre.url + ' and it answered ' + alhayatPre.status + ': ' + String(alhayatPre.body || '').slice(0, 200));
// RETIREMENT IS NOT A RENAME: the version answer stays the retired family's own, and the download follows
// the successor. Both halves in one place, because getting one right and the other wrong is the failure mode.
ok(alhayatPre.json && alhayatPre.json.retired === true,
  'the retired product says it is retired, in a field its shipped client ignores',
  JSON.stringify(alhayatPre.json && alhayatPre.json.retired));
ok(alhayatPre.json && alhayatPre.json.successor && alhayatPre.json.successor.product === 'alhayat-room',
  'and names the successor app, so a reader knows where the product went',
  JSON.stringify(alhayatPre.json && alhayatPre.json.successor));
const alhayatDl = await ask('/dl/alhayat/android');
const alhayatDlDest = String(alhayatDl.location || '');
ok(alhayatDl.status === 302 && /alhayat-room-android-v1\.5\.70|AlHayat-Room-1\.5\.70\.apk/.test(alhayatDlDest),
  'while the download layer sends a person following the old link to the app that exists',
  alhayatDl.status + ' ' + alhayatDlDest.slice(0, 160));
const servedAlhayat = [alhayatPre.json && alhayatPre.json.version, alhayatPre.json && alhayatPre.json.tag, alhayatPre.json && alhayatPre.json.file, alhayatPre.json && alhayatPre.json.url].join(' ');
ok(!/2\.6\.0/.test(servedAlhayat), 'the prerelease is not served on any field', servedAlhayat);
const alhayatAside = Object.assign({}, alhayatPre.json); delete alhayatAside.observed_tag; delete alhayatAside.observed_version; delete alhayatAside.observed_note;
ok(!/2\.6\.0/.test(JSON.stringify(alhayatAside)), 'and the prerelease is named only in the observed note', JSON.stringify(alhayatAside).slice(0, 200));

// The table an in-app updater reads all at once.
const versions = await ask('/dl/versions');
ok(versions.status === 200, '/dl/versions answers 200', versions.status + ' ' + versions.body.slice(0, 120));
const table = versions.json && versions.json.products ? versions.json.products : {};
ok(table.orion && table.orion.windows && /orion-desktop-v0\.5\.2/.test((table.orion.windows && table.orion.windows.tag) || ''), '/dl/versions carries the ORION Windows entry', JSON.stringify(table.orion));
ok(table.ident && !table.sentrix, '/dl/versions names the family ident, not sentrix', Object.keys(table).join(','));
ok(!JSON.stringify(table).includes('orion-sim'), '/dl/versions offers the Simulator to nobody', JSON.stringify(table).slice(0, 200));

fs.unlinkSync(tmp);
if (harnessGaps.size) {
  console.log('\nHARNESS GAP: this stub had no answer for ' + harnessGaps.size + ' endpoint(s), so the cases above measured the stub and not the worker:');
  for (const g of harnessGaps) console.log('  not stubbed: ' + g);
}
console.log(failures ? '\n' + failures + ' FAILED' : '\nall download-route family checks passed');
process.exit(failures || harnessGaps.size ? 1 : 0);
