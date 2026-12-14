// /dl/versions must print the version of the file the button serves.
//
// On 2026-12-12 the page printed 2.2.24 while /dl/windows served 2.2.32. The map was not computed from the
// download: it came from datum-dl's /versions, a static copy the edge was serving with age 11125 from a
// payload generated at 08:35, while /versions.json - the route with a short TTL - already said 2.2.32.
// The payload's own version field was stale too, one to two builds behind the path beside it.
//
// These cases run the console's own source: the decision in 145-hubPlatforms.mjs and the number in
// 146-hubVersion.mjs, against stubbed hub payloads. They are red on the code that shipped the wrong map.
import fs from 'node:fs';

const read = (p) => fs.readFileSync(p, 'utf8');
const wrap = (files) => new Function('__name', '__name2', 'fetch', 'Date', files.join('\n') + '\nreturn { hubPlatforms, hubVersion };');

const STALE = {
  generated: '2026-12-12T08:35:40.947Z',
  staleAfter: '2026-12-12T10:05:40.947Z',
  products: { ident: { platforms: {
    windows: { version: '2.2.24', tag: 'ident-v2.2.24', url: 'https://aethon-dl.example/gh/aethongroup/aethon-desktop/ident-v2.2.24/IDENT-Setup.exe' },
    mac: { version: '2.2.31', tag: 'ident-mac-v2.2.31', url: 'https://aethon-dl.example/gh/aethongroup/aethon-desktop/ident-mac-v2.2.31/IDENT-macOS-arm64-2.2.31.dmg' },
    android: { version: '2.2.31', tag: 'ident-android-v2.2.31', url: 'https://aethon-dl.example/gh/aethongroup/aethon-desktop/ident-android-v2.2.31/IDENT-Android-2.2.31.apk' },
  } } },
};
const FRESH = {
  generated: '2026-12-12T11:40:45.179Z',
  staleAfter: '2026-12-12T13:10:45.179Z',
  products: { ident: { platforms: {
    windows: { version: '2.2.32', tag: 'ident-v2.2.32', url: 'https://datum-dl.example/gh/aethongroup/aethon-desktop/ident-v2.2.32/IDENT-Setup.exe' },
    mac: { version: '2.2.32', tag: 'ident-mac-v2.2.32', url: 'https://datum-dl.example/gh/aethongroup/aethon-desktop/ident-mac-v2.2.32/IDENT-macOS-arm64-2.2.32.dmg' },
    android: { version: '2.2.33', tag: 'ident-android-v2.2.33', url: 'https://datum-dl.example/gh/aethongroup/aethon-desktop/ident-android-v2.2.33/IDENT-Android-2.2.33.apk' },
  } } },
};

const routes = (map) => (url) => {
  const path = new URL(url).pathname;
  if (!(path in map)) return Promise.resolve({ ok: false, json: async () => ({}) });
  return Promise.resolve({ ok: true, json: async () => map[path] });
};
// Fixed clock inside the payload's own window, so the cases do not depend on when they run.
const at = (iso) => class extends Date { constructor(...a) { super(...(a.length ? a : [iso])); } static now() { return Date.parse(iso); } };

// The file that carries this decision, found by what it defines rather than by its number. The console
// source was re-split on 2026-12-13 and both functions moved into 079-hubPlatforms.mjs, which left this
// test naming two files that no longer existed - a red that said "missing file", not "the map is wrong".
const SRC = fs.readdirSync('ident-console/src')
  .filter((f) => f.endsWith('.mjs'))
  .sort()
  .filter((f) => /function hubPlatforms\b|function hubVersion\b/.test(read('ident-console/src/' + f)))
  .map((f) => read('ident-console/src/' + f));
if (!SRC.length) {
  console.error('FAIL: no file in ident-console/src defines hubPlatforms or hubVersion, so the decision under test is not there to run');
  process.exit(1);
}
const load = (fetchImpl, now) => wrap(SRC)(() => {}, () => {}, fetchImpl, at(now));

let bad = 0;
const say = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? '  :: ' + d : '')); if (!ok) bad++; };
// A case that throws is a failure with its reason, not a crash that hides the rest: the shipped code threw
// here, because its hubPlatforms returned the platform map where this one returns {platforms, stale}.
const attempt = async (n, fn) => { try { await fn(); } catch (e) { say(n, false, 'threw: ' + (e && e.message)); } };

(async () => {
  // 1. Both routes answer; the short-TTL one is fresh and must win over the long-cached static copy.
  await attempt('both routes answer', async () => {
    const { hubPlatforms, hubVersion } = load(routes({ '/versions': STALE, '/versions.json': FRESH }), '2026-12-12T12:00:00Z');
    const hub = await hubPlatforms();
    say('the fresh route is the one read, not the static copy', hub && hub.source === '/versions.json' && hub.stale === false, JSON.stringify(hub && { source: hub.source, stale: hub.stale }));
    say('windows reads 2.2.32, the file the button serves', hubVersion(hub.platforms.windows) === '2.2.32', hubVersion(hub.platforms.windows));
    say('android reads 2.2.33', hubVersion(hub.platforms.android) === '2.2.33', hubVersion(hub.platforms.android));
  });

  // 2. Only the static copy answers, and it is past its own staleAfter: the caller has to fall back, so the
  //    map cannot print it.
  await attempt('only the static copy answers', async () => {
    const { hubPlatforms } = load(routes({ '/versions': STALE }), '2026-12-12T12:00:00Z');
    const hub = await hubPlatforms();
    say('a payload past staleAfter is reported stale', hub && hub.stale === true, JSON.stringify(hub && { source: hub.source, stale: hub.stale }));
  });

  // 3. The number comes from the file path, so a version field that disagrees cannot win.
  await attempt('the number comes from the path', async () => {
    const { hubVersion } = load(routes({}), '2026-12-12T12:00:00Z');
    say('the path names the release, the version field does not', hubVersion({ version: '2.2.24', tag: 'ident-v2.2.24', url: 'https://x.example/gh/o/r/ident-v2.2.32/IDENT-Setup.exe' }) === '2.2.32');
    say('with no path the tag is read', hubVersion({ tag: 'ident-mac-v2.2.32' }) === '2.2.32');
    say('nothing usable answers null rather than a guess', hubVersion({}) === null && hubVersion(null) === null);
  });

  console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
  process.exit(bad ? 1 : 0);
})();
