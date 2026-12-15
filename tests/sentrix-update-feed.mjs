#!/usr/bin/env node
/* sentrix-update-feed.mjs - the update check must read the product's own release, not whatever landed last,
 * and it must find it however deep in the list it sits.
 *
 * Why: /releases/latest is the most recent release in the repository, not the newest SENTRIX one. An audio
 * pack, a docs bundle or a test artifact published into the same repository takes that slot, and the check
 * either offers its tag as a version or refuses with "no version" and hides the real one - which a user
 * sees as a broken update check rather than as a bad tag.
 *
 * Why the paging cases: the check used to read one page of thirty releases. On 2026-12-15 the repository
 * held 55 releases, the newest 30 carried no sentrix-v tag, and a deployed client answered "no release
 * carries the sentrix-v prefix" - an error where the answer was an update. The stub below serves pages the
 * way GitHub does, thirty at a time, so a read that asks only for page one cannot pass case 4.
 *
 * Runs the real checkUpdate - both copies of it, the desktop module and the console module - with fetch
 * stubbed, on these lists:
 *   1. a product release newest                     -> its version
 *   2. a NON-product release newest, product second -> the product version (the old code failed here)
 *   3. a DRAFT product release newest               -> the published one (a draft is not shipped)
 *   4. no product release at all                    -> an error naming the prefix it looked for
 *   5. the product release is on the SECOND page    -> its version (the one-page read failed here)
 *   6. no product release within the page bound     -> an error saying how many pages it read
 *
 * Usage: node tests/sentrix-update-feed.mjs [--module path/to/release.js] [--console path/to/174-checkUpdate.mjs]
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
const modulePath = opt('--module', 'sentrix-desk-src/src/release.js');
const consolePath = opt('--console', 'ident-console/src/174-checkUpdate.mjs');

const enc = new TextEncoder();
const num = (url, k, d) => { const m = new RegExp('[?&]' + k + '=(\\d+)').exec(String(url)); return m ? Number(m[1]) : d; };

let feed = [];
/* The list is served a page at a time, the way GitHub serves it: per_page items from page N of one
   newest-first list. A client that asks only for page 1 gets only page 1. */
const listFor = (url) => {
  const per = num(url, 'per_page', 30), page = num(url, 'page', 1);
  return feed.slice((page - 1) * per, page * per);
};
const bodyOf = (url) => (String(url).includes('/releases/latest') ? (feed[0] || {}) : listFor(url));

/* guardedFetch reads the body through a reader, so the stub is a reader and not a text() method; the
   console copy reads res.json(), so it carries that too. */
const stubFetch = async (url) => {
  const body = bodyOf(url);
  const bytes = enc.encode(JSON.stringify(body));
  let sent = false;
  return {
    ok: true, status: 200, headers: { get: () => 'application/json' },
    json: async () => body, text: async () => JSON.stringify(body),
    body: { getReader: () => ({ read: async () => (sent ? { done: true } : ((sent = true), { done: false, value: bytes })), cancel: async () => {} }) },
  };
};
globalThis.fetch = stubFetch;

const cases = [
  ['a product release is newest', [{ tag_name: 'sentrix-v2.2.13', body: 'notes' }], { latest: '2.2.13' }],
  ['a non-product release is newest and a product release is second',
    [{ tag_name: 'audio-pack-2026', body: 'sounds' }, { tag_name: 'sentrix-v2.2.13', body: 'notes' }], { latest: '2.2.13' }],
  ['a DRAFT product release is newest and a published one is second',
    [{ tag_name: 'sentrix-v2.3.0', draft: true }, { tag_name: 'sentrix-v2.2.13' }], { latest: '2.2.13' }],
  ['no product release at all', [{ tag_name: 'audio-pack-2026' }], { error: /sentrix-v/ }],
  ['the product release is on the second page',
    [...Array.from({ length: 30 }, (_, i) => ({ tag_name: `audio-pack-2026-${i}` })), { tag_name: 'sentrix-v2.2.13', body: 'notes' }],
    { latest: '2.2.13' }],
  ['no product release within the page bound',
    [...Array.from({ length: 30 * 20 }, (_, i) => ({ tag_name: `audio-pack-2026-${i}` })), { tag_name: 'sentrix-v2.2.13' }],
    { error: /20 page\(s\) of 30/ }],
];

const rel = require(new URL(modulePath, pathToFileURL(process.cwd() + '/')).pathname);
const runDesktop = () => rel.checkUpdate({ repo: 'aethongroup/aethon-desktop', force: true, allowPrivate: true });

/* The console copy is a plain function in a module with no exports: it expects the bundle's own globals
   (VERSION, cmp, the __name family) to exist. Load it the way the bundle does, in a context that has them. */
const cmp = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};
const loadConsole = () => {
  const src = readFileSync(consolePath, 'utf8');
  const ctx = { VERSION: '2.2.53', cmp, fetch: stubFetch, AbortSignal, Date, JSON, String, Number, RegExp, Error, Array, console };
  ctx.__name = (f) => f;
  for (let i = 1; i <= 12; i++) ctx['__name' + '2'.repeat(i)] = (f) => f;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return () => ctx.checkUpdate({ SENTRIX_REPO: 'aethongroup/aethon-desktop' }, { force: true });
};

const runners = [['desktop ' + modulePath, runDesktop]];
if (existsSync(consolePath)) runners.push(['console ' + consolePath, loadConsole()]);
else console.log(`skip console ${consolePath}: not in this checkout`);

let bad = 0;
for (const [name, run] of runners) {
  console.log(`-- ${name}`);
  for (const [label, list, want] of cases) {
    feed = list;
    const got = await run();
    if (want.latest !== undefined) {
      if (got.latest !== want.latest) { console.error(`FAIL ${label}: latest '${got.latest}', wanted '${want.latest}'${got.error ? ' (' + got.error + ')' : ''}`); bad++; }
      else console.log(`ok   ${label}: latest ${got.latest}`);
    } else {
      if (!got.error || !want.error.test(got.error)) { console.error(`FAIL ${label}: expected an error naming the prefix, got ${JSON.stringify(got)}`); bad++; }
      else console.log(`ok   ${label}: ${got.error}`);
    }
  }
}
console.log(bad ? `update-feed: ${bad} failure(s)` : `update-feed: ${cases.length} cases x ${runners.length} copies, the product's own release is the one it reads, at any depth within the bound`);
process.exit(bad ? 1 : 0);
