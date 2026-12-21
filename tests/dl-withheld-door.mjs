// The door honours a withdrawal, not only the documents.
//
// Measured 2026-12-21, the hour after DATUM TV Android was withdrawn: versions.json carried the withheld
// reason, the page carried it and the static /version/<p>/<os> document carried it - and
// /dl/datum-tv/android still answered 302 to DATUM-TV-1.0.6.apk. Every document said no and the door was
// open, because the router only asked the document when a product had no tag family at all. A withdrawal
// that exists only in a document is not a withdrawal, and the person it fails to protect is the one who
// already has the link.
//
// These cases ask the worker's own fetch handler, with the document and the release list stubbed:
//   * /dl for a withheld cell hands out no file and carries the generation's reason;
//   * /version for the same cell answers the same way;
//   * /dl for an ordinary cell still redirects to its newest APK, so the rule cannot be "refuse everything".
//
// --worker points it at another version of the file, which is how the case is proved able to fail: run it
// against the router as it stood before the change and watch /dl hand out the withdrawn APK.
//
// Usage:
//   node tests/dl-withheld-door.mjs
//   node tests/dl-withheld-door.mjs --worker /tmp/worker-before.js
//
// Exit 0 every case landed, 1 a case landed wrong, 3 the source or a case could not run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { graphqlResponse } from './lib/github-graphql.mjs';

const args = process.argv.slice(2);
const SRC = args.includes('--worker') ? args[args.indexOf('--worker') + 1] : 'tools/release/datum-dl-worker/worker.js';
const DOC = 'https://datum-dl.pages.dev/versions.json';

// The generation as it stood after the withdrawal, and an ordinary product beside it.
const DOCUMENT = {
  generated: '2026-12-21T12:53:57.507Z',
  products: {
    'datum-tv': {
      platforms: {},
      unavailable: {
        android: {
          state: 'withheld',
          status: 'withheld',
          code: 'release_signed_by_unaccounted_key',
          kind: 'decision',
          reason: 'The DATUM TV Android build offered here until 2026-12-21 was signed with a certificate the record declares lost.',
        },
      },
    },
    eon: {
      platforms: {
        android: {
          state: 'build',
          version: '1.12.33',
          tag: 'eon-android-v1.12.33',
          file: 'EON-Android-1.12.33.apk',
          url: 'https://github.com/aethongroup/aethon-desktop/releases/download/eon-android-v1.12.33/EON-Android-1.12.33.apk',
          size: 5700949,
          sha256: 'b6edb28c93845be08d4bbda9c84ac1519f053f3a3d16623142d44f90d08b9576',
        },
      },
      unavailable: {},
    },
  },
};

const RELEASES = [
  {
    tag_name: 'eon-android-v1.12.33', html_url: 'x', draft: false, prerelease: false,
    published_at: '2026-12-21T09:23:27Z',
    assets: [{ name: 'EON-Android-1.12.33.apk', size: 5700949, digest: 'sha256:b6edb28c93845be08d4bbda9c84ac1519f053f3a3d16623142d44f90d08b9576' }],
  },
  {
    tag_name: 'datum-tv-android-v1.0.6', html_url: 'x', draft: false, prerelease: false,
    published_at: '2026-12-20T13:30:54Z',
    assets: [{ name: 'DATUM-TV-1.0.6.apk', size: 296105, digest: 'sha256:340fa72f004acb0ec945e9c2524e03f067ccc922d30514e6e6a7cbcd1595c471' }],
  },
];

let calls = [];
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  calls.push(u.href);
  if (u.href === DOC) return json(DOCUMENT);
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (u.pathname === '/graphql') return graphqlResponse(json, RELEASES, init);
  if (u.pathname.endsWith('/releases')) return json(Number(u.searchParams.get('page') || '1') === 1 ? RELEASES : []);
  if (u.pathname.includes('/git/matching-refs/tags/')) {
    const p = decodeURIComponent(u.pathname.split('/git/matching-refs/tags/')[1]);
    return json(RELEASES.filter((r) => r.tag_name.startsWith(p)).map((r) => ({ ref: 'refs/tags/' + r.tag_name })));
  }
  if (u.pathname.includes('/releases/tags/')) {
    const t = decodeURIComponent(u.pathname.split('/releases/tags/')[1]);
    const r = RELEASES.find((x) => x.tag_name === t);
    return r ? json(r) : json({ message: 'Not Found' }, 404);
  }
  return json({ message: 'not stubbed: ' + u.href }, 500);
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

let worker;
try {
  const tmp = path.join(os.tmpdir(), 'dl-withheld-' + process.pid + '.mjs');
  fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
  worker = (await import(pathToFileURL(tmp).href)).default;
  fs.rmSync(tmp, { force: true });
} catch (e) {
  console.log(`COULD-NOT-MEASURE the router could not be loaded from ${SRC}: ${e.message}`);
  process.exit(3);
}
if (!worker || typeof worker.fetch !== 'function') {
  console.log(`COULD-NOT-MEASURE ${SRC} exports no fetch handler, so nothing can be asked of it`);
  process.exit(3);
}

let failures = 0;
const ok = (cond, what) => { if (!cond) failures++; console.log((cond ? 'PASS: ' : 'FAIL: ') + what); };
const ask = async (p) => {
  calls = [];
  const res = await worker.fetch(new Request('https://dl.example.invalid' + p, { headers: { 'user-agent': 'dl-withheld-door' } }), {}, { waitUntil() {} });
  const text = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { /* the case that needs a body says so */ }
  return { status: res.status, location: res.headers.get('location') || '', json: parsed, calls: calls.slice() };
};

let door, version, ordinary;
try {
  door = await ask('/dl/datum-tv/android');
  version = await ask('/version/datum-tv/android');
  ordinary = await ask('/dl/eon/android');
} catch (e) {
  console.log(`COULD-NOT-MEASURE a case could not run: ${e.message}`);
  process.exit(3);
}

// 1. The door hands out no file for a withheld cell. This is the case that failed on 2026-12-21: it
//    answered 302 to datum-tv-android-v1.0.6/DATUM-TV-1.0.6.apk while every document said withheld.
ok(door.status !== 302, 'a withheld /dl does not redirect (got ' + door.status + (door.location ? ' -> ' + door.location : '') + ')');
ok(!/datum-tv-android-v1\.0\.6/.test(door.location), 'and no address it gives names the withdrawn release (got ' + (door.location || 'none') + ')');
ok(door.status >= 400, 'a withheld /dl answers an error status (got ' + door.status + ')');

// 2. And it says why, in the generation's own words, not in a sentence assembled by the router.
const doorReason = door.json && (door.json.unavailable || door.json);
ok(Boolean(doorReason && doorReason.code === 'release_signed_by_unaccounted_key'),
  'a withheld /dl carries the generation\'s reason (got ' + JSON.stringify(door.json).slice(0, 160) + ')');

// 3. The update check answers the same way, so an app asking "is there a newer build" is told why not.
const versionReason = version.json && (version.json.unavailable || version.json);
ok(version.status >= 400 && Boolean(versionReason && versionReason.code === 'release_signed_by_unaccounted_key'),
  '/version answers the withheld reason and a non-200 (got ' + version.status + ' ' + JSON.stringify(version.json).slice(0, 160) + ')');

// 4. An ordinary cell still gets its file: the rule is a withdrawal, not a wall.
ok(ordinary.status === 302 && /eon-android-v1\.12\.33\/EON-Android-1\.12\.33\.apk$/.test(ordinary.location),
  'an ordinary /dl still redirects to its newest APK (got ' + ordinary.status + ' -> ' + (ordinary.location || 'none') + ')');

if (failures) {
  console.log(`FAIL: the door does not honour the withdrawal (${failures} case(s) wrong)`);
  process.exit(1);
}
console.log('PASS: /dl and /version refuse a withheld cell with the generation\'s reason, and an ordinary cell still redirects');
process.exit(0);
