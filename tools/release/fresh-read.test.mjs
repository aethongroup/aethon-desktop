// Planted cases for the one rule that reads a live document as it is now. Run: node tools/release/fresh-read.test.mjs
//
// Why this file exists: on 2026-12-25 served-vs-committed.mjs asked for `cache-control: no-cache` as a request
// header and did not bust the URL, so the two reads behind every comparison could be served from a copy
// nobody had revalidated. These cases pin the three parts that make a read a read, so one of them cannot be
// dropped quietly the way that one was.
import { busted, freshRead, hasBuster, withoutBuster } from './fresh-read.mjs';

let fails = 0;
function ok(cond, what) {
  if (cond) { console.log(`PASS: ${what}`); return; }
  fails += 1;
  console.log(`FAIL: ${what}`);
}

const realFetch = globalThis.fetch;
const seen = [];
globalThis.fetch = (url, init) => { seen.push({ url: String(url), init }); return Promise.resolve({ ok: true, status: 200 }); };

// 1. A URL with no query carries the buster as its first parameter.
await freshRead('https://cortex-datum.pages.dev/version.json');
ok(/^https:\/\/cortex-datum\.pages\.dev\/version\.json\?cb=\d+-\d+$/.test(seen[0].url),
  'a URL with no query gets the buster after a single ?');

// 2. A URL that already carries a query keeps it and gets &, not a second ?.
await freshRead('https://host.example/version.json?product=cortex');
ok(seen[1].url.startsWith('https://host.example/version.json?product=cortex&cb='),
  'a URL that already carries a query keeps it and gets & before the buster');

// 3. A caller that busts its own URL keeps its buster, and does not get a second one.
await freshRead('https://host.example/version.json?cb=attempt-2');
ok(seen[2].url === 'https://host.example/version.json?cb=attempt-2' && hasBuster(seen[2].url)
  && (seen[2].url.match(/cb=/g) || []).length === 1,
  "a URL that already carries a buster is read as it is, with no second cb beside it");
seen.splice(2, 1);

// 4. Two reads of the same URL never share a cache key.
await freshRead('https://host.example/version.json');
await freshRead('https://host.example/version.json');
ok(seen[2].url !== seen[3].url, 'two reads of the same document do not share a cache key');

// 5. The client is told not to store it.
ok(seen[0].init.cache === 'no-store', 'the read asks the client not to store the answer');

// 6. A caller cannot ask for the answer to be stored: that is the defect, not an option.
await freshRead('https://host.example/version.json', { cache: 'store' });
ok(seen[4].init.cache === 'no-store', 'a caller asking for a stored answer still gets no-store');

// 7. The caller's own headers survive, beside the revalidation headers.
await freshRead('https://host.example/version.json', { headers: { 'user-agent': 'aethon-check/1.0' } });
ok(seen[5].init.headers['user-agent'] === 'aethon-check/1.0'
  && seen[5].init.headers['cache-control'] === 'no-cache'
  && seen[5].init.headers.pragma === 'no-cache',
  "a caller's headers are merged with the revalidation headers, not replaced by them");

// 8. Anything else the caller needs passes through untouched.
const signal = AbortSignal.timeout(5000);
await freshRead('https://host.example/version.json', { signal, redirect: 'follow' });
ok(seen[6].init.signal === signal && seen[6].init.redirect === 'follow',
  'a signal and a redirect mode pass through to the fetch');

// 9. The buster is a parameter, not a rewrite: the host and path are exactly the ones asked for.
const u = new URL(busted('https://alhayat-room.aethongroup.workers.dev/version.json'));
ok(u.origin === 'https://alhayat-room.aethongroup.workers.dev' && u.pathname === '/version.json'
  && u.searchParams.has('cb'),
  'the host and path are the ones asked for; only a cb parameter is added');

// 10. A read is bounded without anyone asking: fetch has no default timeout, and one silent socket used to
//    hold a whole comparison open until the job died, which is a run that says nothing about the host.
await freshRead('https://host.example/version.json');
ok(seen[7].init.signal instanceof AbortSignal, 'a read carries a timeout signal even when the caller passes none');
ok(!('timeoutMs' in seen[7].init), 'the timeout is spent on a signal, not handed to fetch as an unknown option');

// 11. The buster is stripped from a URL a check reports, so a row never names our parameter as if it were the
//     host's - and a URL with other parameters keeps them.
ok(withoutBuster('https://host.example/version.json?cb=17-2') === 'https://host.example/version.json',
  'a URL whose only parameter is our buster comes back clean');
ok(withoutBuster('https://host.example/a.json?product=cortex&cb=17-2') === 'https://host.example/a.json?product=cortex',
  "a URL's own parameters survive the strip");
ok(withoutBuster('https://host.example/a.json') === 'https://host.example/a.json',
  'a URL with no buster is unchanged');

// 12. The bound bites: a host that accepts the connection and never answers ends the read instead of holding it.
const http = await import('node:http');
const silent = http.createServer(() => { /* accept and never answer */ });
await new Promise((r) => silent.listen(0, '127.0.0.1', r));
const { port } = silent.address();
globalThis.fetch = realFetch;
const started = Date.now();
let ended = '';
try { await freshRead(`http://127.0.0.1:${port}/version.json`, { timeoutMs: 400 }); }
catch (e) { ended = e.name || e.message; }
const took = Date.now() - started;
silent.closeAllConnections();
silent.close();
ok(/^(TimeoutError|AbortError)$/.test(ended) && took < 5000,
  `a host that never answers ends the read at its bound (${ended} after ${took}ms) instead of holding the check open`);

console.log(fails ? `\n${fails} case(s) failed` : '\nall cases passed');
process.exit(fails ? 1 : 0);
