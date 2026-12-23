# The page cache: a package that wraps a page which keeps moving

Status: the rule and its module are built and tested (`tools/desktop/shell/page-cache.js`,
`tools/desktop/shell/page-cache.test.mjs`, 26 tests, `node --test`). The shell wiring is written out at the
end of this file and **not applied yet**: it changes every product's `app.asar`, so it lands as its own
commit and is proved by a cut rather than by a test.

## The problem, measured

The desktop package wraps the page that was live on the day it was cut. The page ships several times a day.
On 2026-12-23 the 1.5.76 package wraps `alhayat-room-web-1.5.144` while the host serves
`alhayat-room-web-1.5.145`, so every fix the site lane lands reaches the phone the same hour and reaches
the computer at the next cut. Naming the page the package carries makes that honest; it does not make it
stop. A computer build that can only move when somebody cuts a package is a second product.

## The rule

1. **The bundled copy stays the origin.** It is what the package says it wraps, what opens with no network,
   and what every identity report is measured against. Nothing here replaces it.
2. **At startup the shell reads the live page and compares stamps.** Only a strictly newer page is taken,
   so a page that is rolled back cannot roll a computer back with it. Two stamps that cannot be ordered
   (different product prefixes) are refused rather than guessed at.
3. **A newer page is cached and loaded on the next launch.** The running window is never reloaded: a room
   is a live connection and a reload drops it, and a window that swaps its page under a person is worse
   than one that is one version behind until tomorrow.
4. **Every fetched file must be the file it claims to be.** The host answers a missing path with the app's
   own `index.html` and a 200, so bytes equal to `index.html` are a refusal, not a file. Any failure
   discards the whole staged tree and leaves the page in use alone.

## What the package already carries

`renderer/build-identity.json`, written by the product's fetcher:

```json
{
  "shellStamp": "alhayat-room-web-1.5.144",
  "classroomStamp": "alhayat-web-2.7.14",
  "page": { "path": "index.html", "bytes": 2463, "sha256": "f848d0d2…" },
  "files": [ { "path": "index.html", "bytes": 2463, "sha256": "f848d0d2…" }, … ]
}
```

The file list is the refresh's list: it is the set a cut took, so a refresh carries exactly what a cut
would. One addition is needed and is in the fetcher now (`origin` on `classroom.html`): a file that came
from **another host** is not this page's to refresh, and asking this site for it produces a 404 that would
refuse every refresh. Until a package carries that marker, the cache still works, because an entry with no
`origin` is this site's by definition — but the classroom page would then be fetched and 404, so the first
package that can refresh is the first one built after the marker.

## Startup: which directory the window loads

`chooseRenderer()` reads disk only — no network, so it cannot delay an opening — and returns
`{ dir, source: 'package' | 'cache', stamp, reason }`:

| cache state | what loads | what happens to the cache |
| --- | --- | --- |
| none | the package | nothing |
| stamp equal to the package's | the package | kept (it is the same page) |
| stamp older than the package's | the package | **removed**, so a package can move past a cache |
| newer, `index.html` hashes to the identity | the cache | — |
| newer, `index.html` does not hash to the identity | the package | **removed** |
| newer, a listed file is missing | the package | **removed** |

Every refusal is a sentence in `reason`, logged once. A cache that silently stops working looks exactly
like a page that never moved, and the difference matters when somebody is deciding whether to cut.

## The refresh: once per launch, in the background

After the window has shown, `refresh()` runs once and is never awaited by the window:

- **Rate limit**: at most one attempt per `ttlHours` (6h default), recorded in `page-cache/state.json`. A
  launch inside the window makes no request at all.
- **Read the live page**, require `<meta name="build">`, compare stamps, stop if not strictly newer.
- **Fetch the file set**: the package's own list, unioned with the live document's `href`/`src`
  references (same host only, inline script bodies excluded — the fetcher's two rules, kept). A version
  that adds a script is therefore cached with it.
- **Verify each file**: 200, not the `index.html` fallback, under the byte ceiling, path inside the staging
  directory (`..` and absolute paths are dropped before any request).
- **Write, read back, swap**: `page-cache/staging/` → `page-cache/current/` by rename. The read-back
  checks the stamp and the `index.html` hash before the swap; a failure deletes staging.
- **Files from another host** (`origin` ≠ this site) are copied from the package, never fetched.
- **The room base is rewritten** (see below) before the page is staged, and the identity records both the
  hash the host served and the hash of the file that will actually load.

Nothing is deleted from the package, and no network call happens before the window is up.

## The room base: a cached page has to be told where its room is

The room page computes its server from where it was loaded:

```js
const ROOM = LS.get("ah.room", location.protocol === "https:"
  ? location.origin + "/room/hayat" : "http://127.0.0.1:8100");
```

On the site that is right. In a package `location.protocol` is not `https:`, so the page asks
`127.0.0.1:8100` — a port nothing listens on, which is what made the shipped 1.5.73 desktop say
"بيعيد الاتصال…" and list 0 groups while the phone beside it listed the group. The fetcher rewrites the
declaration at build time and injects `window.AH_ROOM_BASE` into the page (`tools/release/room_base.py`,
which the Android bundler also calls), so a page fetched at runtime must be rewritten the same way or the
cache is worse than no cache.

The shell therefore applies the same rule to the staged tree: every top-level `.js` whose `const ROOM = …`
carries the fallback is rewritten to read `window.AH_ROOM_BASE`, the base (`<site>/room/hayat`) is injected
into the page once, every declaration is verified afterwards, and **a script that names the fallback in a
shape the rule does not know refuses the whole refresh** — the same refusal the fetcher makes, for the same
reason: silence there ships a page that opens and never connects.

Two implementations of one rule drift unless something compares them. A test runs `room_base.py` and the
shell's copy over the same fixture and compares every resulting file byte for byte, so a change to either
side that the other does not make is a red test rather than a package that cannot connect.

Because the packaged page is a derived copy of the served one, the identity records both numbers:

```json
"page": { "path": "index.html", "bytes": 2559, "sha256": "b41d25ad…", "servedBytes": 2463, "servedSha256": "af66000a…" }
```

The bundle's own identity does not carry both — it records the served page (`page.sha256` is the host's
bytes) while the package carries the rewritten file. That is truthful about the served page and confusing
about the packaged one, and it is the reason `chooseRenderer` compares a cache's `index.html` to
`page.sha256` and never to a bundle's.

## Tests

```
node --test tools/desktop/shell/page-cache.test.mjs     # 26 tests, no window, no network, no package
```

They cover: numeric stamp order (`1.5.145` > `1.5.99`), two prefixes refused, the stamp read from the page,
each row of the table above, the swap and the next launch loading the cache, the classroom page carried
from the package, a script the live page adds, a sample `<img>` inside inline script text not being a
reference, a cross-host stylesheet not being fetched, the fallback refusal, a 404 discarding the whole
tree, an unreadable host, the 6h window making no request, the gate off making no request, and a path that
climbs out of the staging directory, the room base injected into a cached page, a page whose room line
moved out of the rule's reach refusing the refresh, and the Python rule and the shell's copy agreeing byte
for byte.

## Known limits

- **The cache only moves forward.** A page that is rolled back on the host is not followed back; the next
  cut is the way back. That is the same rule the deploy lineage keeps, and a computer is a worse place to
  discover a rollback than a phone.
- **One refresh per launch window.** A person who keeps the app open for days sees the page they opened
  with. The alternative — reloading a live room under them — is worse.
- **No service worker, no HTTP cache.** The page is a directory of files served from disk; this is not a
  second delivery system.
- **`about` reports both**: the bundled stamp (what the package says it wraps) and, when the cache is in
  use, the cached stamp and where it came from. A package that says 1.5.144 while showing 1.5.145 must say
  both, or the one thing this exists to keep honest becomes the one thing that lies.

## The wiring (not applied)

`tools/desktop/shell/main.js`, gated on `pageCache` in `app-config.json` — empty for every product today,
so no package's behaviour or bytes change until a product opts in:

```js
const pageCache = require('./page-cache.js');
const PAGE_CACHE = CONFIG.pageCache && CONFIG.pageCache.site ? CONFIG.pageCache : null;

// inside the ready handler, before the window is created:
const PAGE = pageCache.chooseRenderer({
  enabled: !!PAGE_CACHE, userData: app.getPath('userData'), bundleDir: RENDERER
});
console.log('page: ' + PAGE.source + ' ' + PAGE.stamp + ' — ' + PAGE.reason);

// installScheme() and the loadFile below use PAGE.dir instead of RENDERER.
// after the handover, never awaited:
if (PAGE_CACHE) {
  pageCache.refresh({
    enabled: true, userData: app.getPath('userData'), bundleDir: RENDERER,
    site: PAGE_CACHE.site, ttlHours: PAGE_CACHE.ttlHours,
    fetchBytes: httpsBytes, log: (m) => console.log('page cache: ' + m)
  }).catch((e) => console.log('page cache: ' + e.message));
}
```

`httpsBytes(url, { timeoutMs })` is ~25 lines on the `https` module the shell already requires: follow up
to 3 redirects, send the product's user agent, cap the body, resolve `{ status, body }`. `assemble.mjs`
writes `pageCache` from a new `--page-cache` argument, which `desktop-release.yml` fills from a caller
input, which `alhayat-room-desktop.yml` sets to `https://alhayat-room.aethongroup.workers.dev`.
