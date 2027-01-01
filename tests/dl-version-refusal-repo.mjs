// /version refuses with the repository the ROW belongs to, not the product's default one.
//
// A refusal is what a user reaches when a build is missing or a read fails, so it is the answer that has
// to be right most often - and it names a repository. repoFor takes a product AND a platform; two of the
// refusal bodies here passed only the product, so for a product whose packages live in more than one
// repository the refusal pointed at the wrong one. Measured 2027-01-01 on the download lane: MAJLIS's
// Android APK publishes from aethon-desktop while the product's default is majlis-desktop.
//
// These cases drive the route rather than read the source: an unreadable release list is a state the
// worker produces on its own, so the refusal can be asked for. --worker points them at another copy of
// the file, which is how the rule is shown to fail when it is taken away.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = process.argv.includes('--worker') ? process.argv[process.argv.indexOf('--worker') + 1] : 'tools/release/datum-dl-worker/worker.js';
const DOC = 'https://datum-dl.pages.dev/versions.json';

const ANDROID_ROW = {
  state: 'build', version: '1.2.3', tag: 'majlis-rooms-v1.2.3', file: 'MAJLIS-Android-1.2.3-release.apk',
  url: 'https://github.com/aethongroup/aethon-desktop/releases/download/majlis-rooms-v1.2.3/MAJLIS-Android-1.2.3-release.apk',
  door: 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/majlis-rooms-v1.2.3/MAJLIS-Android-1.2.3-release.apk',
  size: 254700, published: '2026-12-31T21:41:29Z', sha256: 'a'.repeat(64),
};
const WINDOWS_ROW = {
  state: 'build', version: '1.1.1', tag: 'v1.1.1', file: 'Majlis-Setup-1.1.1.exe',
  url: 'https://github.com/aethongroup/majlis-desktop/releases/download/v1.1.1/Majlis-Setup-1.1.1.exe',
  door: 'https://datum-dl.pages.dev/gh/aethongroup/majlis-desktop/v1.1.1/Majlis-Setup-1.1.1.exe',
  size: 1000, published: '2026-12-20T10:00:00Z', sha256: 'b'.repeat(64),
};
/* THE DOCUMENT CARRIES NO ROW FOR THE CELLS UNDER TEST, on purpose: a document that answers leaves the
   release walk unvisited, and the refusal these cases are about lives past it. The rows above are what the
   release list would have to answer with, and it cannot be read. */
const DOCUMENT = {
  generated: '2027-01-01T02:57:17.990Z', staleAfter: '2027-01-02T02:57:17.990Z',
  products: { majlis: { platforms: {} }, lucid: { platforms: {} } },
};

const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  /* The document itself is unreadable here: that is what sends /version past it to the release walk,
     and the walk is where an exhausted token turns into the refusal these cases are about. */
  if (u.href.startsWith(DOC)) return new Promise((r) => setTimeout(() => r(json({ message: 'document down' }, 503)), 6000));
  /* The release list is unreadable on purpose: this is the state the refusal exists for. */
  if (u.hostname === 'api.github.com') return json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0' });
  return json({ message: 'not stubbed: ' + u.href }, 500);
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-version-refusal-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import(pathToFileURL(tmp).href)).default;
fs.rmSync(tmp, { force: true });

let failures = 0;
const ok = (cond, what) => { if (!cond) failures++; console.log((cond ? 'PASS: ' : 'FAIL: ') + what); };
const ask = async (p) => {
  const res = await worker.fetch(new Request('https://dl.example.invalid' + p), {}, { waitUntil() {} });
  const body = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(body); } catch (e) { parsed = null; }
  return { status: res.status, json: parsed, body };
};

/* 1. A product whose platform lives in a second repository. */
{
  const r = await ask('/version/majlis/android');
  const repo = r.json && r.json.repo;
  ok(r.status === 503 && r.json && r.json.error === 'could_not_check',
    'an unreadable document and an unreadable release list are refused as could_not_check, got ' + r.status + ' ' + (r.json && r.json.error));
  ok(repo === 'aethongroup/aethon-desktop',
    'the refusal names the repository that owns an ANDROID row of MAJLIS, aethongroup/aethon-desktop, got ' + repo);
}

/* 2. The same product on the platform its default repository carries - the default is still right there,
      which is what stops the fix from being "always take the other one". */
{
  const r = await ask('/version/majlis/windows');
  const repo = r.json && r.json.repo;
  ok(repo === 'aethongroup/majlis-desktop',
    'the refusal names the repository that owns a WINDOWS row of MAJLIS, aethongroup/majlis-desktop, got ' + repo);
}

/* 3. A product with one repository is untouched by any of this. */
{
  const r = await ask('/version/lucid/android');
  const repo = r.json && r.json.repo;
  ok(repo === 'aethongroup/aethon-desktop',
    'a product with a single repository still names it, got ' + repo);
}

if (failures) { console.error('FAIL: ' + failures + ' case(s) of the version refusal name the wrong repository'); process.exit(1); }
console.log('version refusal: 4/4 cases passed - the refusal names the repository the row belongs to');
