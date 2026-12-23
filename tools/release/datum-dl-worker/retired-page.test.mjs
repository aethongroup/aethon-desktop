// The door page for a retired row, with no network.
//
// Measured 2026-12-23 on the live worker and on this source: /dl/alhayat printed "Android APK 2.7.14" and
// linked /latest/alhayat/android, which the same worker redirects to com.alhayat.room - a different program
// under a different package id. The feed had said state: retired, retired_of: alhayat-room, door:
// /dl/alhayat-room/android the whole time. This proves the page reads those fields: no version for a row it
// will not serve, the successor named in words, and the successor's door linked.
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORKER = process.argv[2] || fileURLToPath(new URL('./worker.js', import.meta.url));
const workerPath = path.resolve(WORKER);
if (!existsSync(workerPath)) {
  console.log(`COULD-NOT-RUN: there is no worker at ${workerPath}, so nothing about the door page was measured`);
  process.exit(3);
}

const feed = {
  generated: '2026-12-23T09:35:12.845Z',
  products: {
    alhayat: { product: 'alhayat', label: 'Al-Hayat', platforms: {
      android: { state: 'retired', retired: true, retired_of: 'alhayat-room', door: '/dl/alhayat-room/android',
                 version: '2.7.14', tag: 'alhayat-android-v2.7.14', published: '2026-12-23T02:29:03Z' },
      // A retired row with no successor at all: it must still not print a version.
      windows: { state: 'retired', retired: true, version: '2.6.25', tag: 'alhayat-desktop-v2.6.25',
                 published: '2026-12-23T07:44:29Z' },
    } },
    'alhayat-room': { product: 'alhayat-room', label: 'Al-Hayat Room', platforms: {} },
    ident: { product: 'ident', label: 'IDENT', platforms: {
      linux: { state: 'build', version: '2.2.88', tag: 'ident-v2.2.88', file: 'IDENT-2.2.88.AppImage',
               url: 'https://github.com/aethongroup/aethon-desktop/releases/download/ident-v2.2.88/IDENT-2.2.88.AppImage',
               size: 1, sha256: 'bb22', published: '2026-12-23T08:00:00Z' } } },
  },
};

globalThis.fetch = async (input) => {
  const url = typeof input === 'string' ? input : input.url;
  if (/versions\.json$/.test(url)) return new Response(JSON.stringify(feed), { status: 200, headers: { 'content-type': 'application/json' } });
  return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
};

const worker = (await import(pathToFileURL(workerPath).href)).default;
let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`); if (!ok) failed += 1; };
const page = async (p) => {
  const res = await worker.fetch(new Request('https://aethon-dl.example' + p, { headers: { accept: 'text/html' } }), {}, {});
  const html = await res.text();
  const text = html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return { status: res.status, html, text };
};

const moved = await page('/dl/alhayat');
check('the moved product page answers 200', moved.status === 200, `status ${moved.status}`);
check('no version number is printed for a retired row', !/\d+\.\d+\.\d+/.test(moved.text), moved.text.slice(0, 240));
check('the successor is named in words', /has moved to Al-Hayat Room/.test(moved.text), moved.text.slice(0, 240));
check('the successor door is linked', moved.html.includes('href="/dl/alhayat-room/android"'), moved.html.slice(0, 240));
check('a retired row with no successor says so and prints no version', /No longer offered/.test(moved.text) && !/2\.6\.25/.test(moved.text), moved.text.slice(0, 400));

const live = await page('/dl/ident');
check('a live row still prints its version', /\b2\.2\.88\b/.test(live.text), live.text.slice(0, 240));
check('a live row is still a download link', live.html.includes('href="/latest/ident/linux"'), live.html.slice(0, 240));

if (failed) { console.log(`FAILED: ${failed} case(s)`); process.exit(1); }
console.log('PASSED: a retired row names its successor and prints no version, and a live row is untouched');
