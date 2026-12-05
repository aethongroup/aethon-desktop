# The audit behind v57: cache, stale assets, and the storage ceiling

Written so the same check can be run on the other apps. Nothing here needs a browser extension or a debugger; all of it is grep plus one page-side script.

## 1. What the service worker actually caches
Read `sw.js` and answer three questions separately:

1. Precache list. Is every file the first screen needs in `FILES`? A first session that never opens a panel should still work offline. Diff `FILES` against the files in the directory (`ls`); anything served by the page but missing from the list is a network dependency.
2. Runtime routes. For each `fetch` branch, ask what URL shapes reach it. The bug here: a generic `caches.match` plus `cache.put` on same-origin GETs meant `/api/search?q=...` responses were written into the cache. Two searches left 32 entries, and a stale search answer could be replayed. Rule: never cache `/api/*`, never cache the service worker itself.
3. What the first paint waits on. If navigations are network-first, every launch sits on the network even with a good copy on disk. Measure it: load the page with the network throttled to offline and record time to first chat rendered. Navigations should be network-first only as a refresh, with an immediate cache response.

## 2. Stale asset versions
`grep -o '?v=[0-9]*' index.html | sort -u` and compare against the build constant (`BUILD`, `--build`). Every `src`/`href` to a local file must carry the current number. One file left on an old number is enough: the browser keeps its old cached copy while the rest of the app moves, which is how a fix appears to do nothing. Same check on `viewer.html`.

## 3. The storage ceiling (localStorage)
In the page console:

```js
let kb = 0, t = performance.now();
try { for (kb = 1024; kb <= 8192; kb += 1024) { localStorage.setItem('probe', 'x'.repeat(kb * 1024)); console.log(kb, 'KB ok', Math.round(performance.now() - t), 'ms'); } }
catch (e) { console.log('throws at', kb, 'KB', e.name); }
localStorage.removeItem('probe');
```

Measured here: 4 MB writes in ~15 ms, 6 MB throws `QuotaExceededError`. Then measure the real payload, not a filler string: build the actual state (chats, messages, images) and time `JSON.stringify` + `setItem` at 50, 200 and 500 chats. Any image held as a base64 string inside the saved state multiplies the whole thing by ~1.37 and rewrites every byte on every keystroke. That is the failure: not the size alone, but rewriting everything on every save.

## 4. Anything that assumes a fresh load
Search the code for work that runs once per launch and depends on the network or on a full parse:
- `await fetch` before the first render, and any `init()` that awaits it.
- State loaded from a single key at boot with no migration path.
- Handlers that save the whole state on `input` (typing) rather than a debounce plus a small draft record.

## 5. Proving a heavy state
"Uses IndexedDB now" is not proof. Fill the app and measure. The rig used here: a headless Chrome with the remote debugging port open, driven by a small script that
1. seeds 300 chats x 20 messages and ten 768x768 JPEGs,
2. reloads and records boot time to first chat painted, chats rendered, rows in each store, whether any base64 is still inside a saved string, and localStorage size,
3. types 40 characters and measures the time, then checks the draft record exists,
4. sends a message and confirms the new row is in the database, then reloads and confirms it is still there.

Pass conditions used: boot under 500 ms with 300 chats, zero base64 in the stored state, localStorage at 0 KB, typing under 50 ms for 40 characters, a draft row present while typing, and the sent message present after reload.
