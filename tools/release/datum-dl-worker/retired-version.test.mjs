// The version layer's answer for a retired row, with no network.
//
// Measured 2026-12-23: /version/alhayat/linux-deb answered {state: retired, successor: ...} with no version
// and no tag, while the feed's row stated 2.6.25 - because this branch required row.version_file, and the
// generator stopped writing that for a row with no file of its own. route-watch then reported the pair as
// disagreeing for 3380s, a red that could never clear: nothing the route could answer would match the feed.
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORKER = process.argv[2] || fileURLToPath(new URL('./worker.js', import.meta.url));
const workerPath = path.resolve(WORKER);
if (!existsSync(workerPath)) {
  console.log(`COULD-NOT-RUN: there is no worker at ${workerPath}, so nothing about a retired row's version answer was measured`);
  process.exit(3);
}

const feed = {
  generated: '2026-12-23T08:55:24.228Z',
  products: {
    alhayat: {
      product: 'alhayat', label: 'Al-Hayat',
      platforms: {
        'linux-deb': { state: 'retired', retired: true, retired_of: 'alhayat-room', door: '/dl/alhayat-room/linux-deb',
                       version: '2.6.25', tag: 'alhayat-desktop-v2.6.25', published: '2026-12-23T07:44:29Z' },
        'windows': { state: 'retired', retired: true, retired_of: 'alhayat-room', door: '/dl/alhayat-room/windows',
                     version: '2.6.25', tag: 'alhayat-desktop-v2.6.25', version_file: 'ALHAYAT-Setup-2.6.25.exe',
                     version_sha256: 'aa11', published: '2026-12-23T07:44:29Z' },
      },
    },
    ident: { product: 'ident', label: 'IDENT', platforms: {
      linux: { state: 'build', version: '2.2.88', tag: 'ident-v2.2.88', file: 'IDENT-2.2.88.AppImage',
               url: 'https://github.com/aethongroup/aethon-desktop/releases/download/ident-v2.2.88/IDENT-2.2.88.AppImage',
               size: 1, sha256: 'bb22', published: '2026-12-23T08:00:00Z' } } },
  },
};

globalThis.fetch = async (input) => {
  const url = typeof input === 'string' ? input : input.url;
  if (/\/versions\.json$/.test(url)) return new Response(JSON.stringify(feed), { status: 200, headers: { 'content-type': 'application/json' } });
  return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
};

const worker = (await import(pathToFileURL(workerPath).href)).default;
const ask = async (p) => {
  const res = await worker.fetch(new Request(`https://aethon-dl.example/version/${p}`), {}, {});
  let body = null; try { body = await res.json(); } catch { /* not json */ }
  return { status: res.status, body };
};

let failed = 0;
const check = (ok, what, got) => { if (!ok) { failed++; console.log(`FAIL: ${what} (got ${JSON.stringify(got)})`); } else console.log(`PASS: ${what}`); };

// 1. A retired row with no file of its own still names its own last build.
const a = await ask('alhayat/linux-deb');
check(a.status === 200, 'a retired row answers the version layer with 200', a.status);
check(a.body && a.body.version === '2.6.25', 'the answer names the row\'s own version 2.6.25', a.body && a.body.version);
check(a.body && a.body.tag === 'alhayat-desktop-v2.6.25', 'the answer names the row\'s own tag', a.body && a.body.tag);
check(a.body && a.body.retired === true && a.body.successor && String(a.body.successor.download || '').endsWith('/dl/alhayat-room/linux-deb'),
  'the answer says retired and where to go', a.body && { retired: a.body.retired, successor: a.body.successor });
check(a.body && a.body.file === undefined && a.body.url === undefined, 'and it names no file and no url it does not own', a.body && { file: a.body.file, url: a.body.url });

// 2. A retired row that still carries a version_file names NEITHER the file nor a digest, and no url.
// main's decision, 2026-12-23 15:30: the answer was handing out "AlHayat-2.7.14.apk" and its sha256 for a row
// that is retired of alhayat-room, while /sha256 answers nothing for it - a reader could fetch a file the
// route says does not exist. The row keeps version_file for /dl's door; the answer carries neither.
const b = await ask('alhayat/windows');
check(b.status === 200 && b.body && b.body.file === undefined, 'a retired row does not name a file, even one the row still carries', b.body && b.body.file);
check(b.body && b.body.sha256 === undefined, 'and it does not name a digest', b.body && b.body.sha256);
check(b.body && b.body.url === undefined, 'and it does not hand out a download url', b.body && b.body.url);

// 3. A build row is untouched by any of this.
const c = await ask('ident/linux');
check(c.status === 200 && c.body && c.body.version === '2.2.88' && c.body.retired === undefined, 'a build row still answers its own build', c.body && { version: c.body.version, retired: c.body.retired });

console.log(failed ? `\n${failed} case(s) failed` : '\nretired rows answer with their own build, and only name a file when they own one');
process.exit(failed ? 1 : 0);
