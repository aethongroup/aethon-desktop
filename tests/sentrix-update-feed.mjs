#!/usr/bin/env node
/* sentrix-update-feed.mjs - the update check must read the product's own release, not whatever landed last.
 *
 * Why: /releases/latest is the most recent release in the repository, not the newest SENTRIX one. An audio
 * pack, a docs bundle or a test artifact published into the same repository takes that slot, and the check
 * either offers its tag as a version or refuses with "no version" and hides the real one - which a user
 * sees as a broken update check rather than as a bad tag.
 *
 * Runs the real checkUpdate from sentrix-desk-src/src/release.js with fetch stubbed, on three lists:
 *   1. a product release newest                     -> its version
 *   2. a NON-product release newest, product second -> the product version (the old code failed here)
 *   3. no product release at all                    -> an error naming the prefix it looked for
 *
 * Usage: node tests/sentrix-update-feed.mjs [--module path/to/release.js]
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const argv = process.argv.slice(2);
const at = argv.indexOf('--module');
const modulePath = at >= 0 ? argv[at + 1] : 'sentrix-desk-src/src/release.js';

let feed = [];
/* guardedFetch reads the body through a reader, so the stub is a reader and not a text() method. */
const enc = new TextEncoder();
globalThis.fetch = async (url) => {
  // Faithful to GitHub: /releases/latest answers ONE release - the most recent in the repository, whatever
  // it is - and /releases answers the list. The old code asked for latest, so it is the one that sees the
  // audio pack; the new code asks for the list and picks the product's own tag out of it.
  const body = String(url).includes('/releases/latest') ? (feed[0] || {}) : feed;
  const bytes = enc.encode(JSON.stringify(body));
  let sent = false;
  return {
    ok: true, status: 200, headers: { get: () => 'application/json' },
    body: { getReader: () => ({ read: async () => (sent ? { done: true } : ((sent = true), { done: false, value: bytes })), cancel: async () => {} }) },
  };
};

const rel = require(new URL(modulePath, pathToFileURL(process.cwd() + '/')).pathname);
const run = async () => rel.checkUpdate({ repo: 'aethongroup/aethon-desktop', force: true, allowPrivate: true });

const cases = [
  ['a product release is newest', [{ tag_name: 'sentrix-v2.2.13', body: 'notes' }], { latest: '2.2.13' }],
  ['a non-product release is newest and a product release is second',
    [{ tag_name: 'audio-pack-2026', body: 'sounds' }, { tag_name: 'sentrix-v2.2.13', body: 'notes' }], { latest: '2.2.13' }],
  ['a DRAFT product release is newest and a published one is second',
    [{ tag_name: 'sentrix-v2.3.0', draft: true }, { tag_name: 'sentrix-v2.2.13' }], { latest: '2.2.13' }],
  ['no product release at all', [{ tag_name: 'audio-pack-2026' }], { error: /sentrix-v/ }],
];

let bad = 0;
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
console.log(bad ? `update-feed: ${bad} failure(s)` : `update-feed: ${cases.length} cases, the product's own release is the one it reads`);
process.exit(bad ? 1 : 0);
