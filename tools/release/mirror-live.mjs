#!/usr/bin/env node
/* Mirror the live CORTEX web into the packaged app, byte for byte, and fail if the package and the
   site disagree. The site publishes its own file list (manifest-files.json, written by its build),
   so parity is checked against what the site actually serves rather than a list kept by hand.

   usage: node tools/release/mirror-live.mjs --base https://cortex-datum.pages.dev --into cortex/desk-src/app
   exits 1 and names the files when anything is missing, stale, or extra. */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > -1 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'https://cortex-datum.pages.dev').replace(/\/$/, '');
const INTO = arg('into', 'cortex/desk-src/app');
/* --from-dir <dir>: take the web from a directory instead of the live site, the manifest from <dir>/manifest-files.json
   and every file from <dir>. The Windows leg uses it on the site tree built from the COMMIT being packaged, so the
   package is a function of the commit and not of whatever deploy happens to be live (on 2026-12-14 another lane's
   deploy put a different tree live, and a package that mirrors the live site turned that into a red build here). */
const FROM = arg('from-dir', null);
/* Files the package carries that the site does not serve. A decision, written down, so an extra file
   is never an accident and never a silent deletion. */
const ALLOW_EXTRA = new Set((arg('allow-extra', 'aethon-auth.js') || '').split(',').map((s) => s.trim()).filter(Boolean));
/* Files that are in the package and legitimately absent from the manifest. manifest-files.json cannot
   describe itself, and it cannot describe version.json either: version.json carries source_commit, the sha of
   the commit the build ran at, so its bytes differ on every build and a manifest that hashed it could never
   converge - the reasoning is written out in cortex/site-src/tools/stamp-manifest.mjs, and the second-tree
   check compares version.json byte for byte with source_commit exempted. So the allowance is the manifest's
   own declared scope, not a hole: measured 2026-12-14, CORTEX's Windows leg failed here with
   "files in the package that the site does not serve (1): version.json" on a site that served it with 200. */
const KEEP = new Set(['web-taken.txt', 'manifest-files.json', 'version.json', '_headers']);
/* Served by the site, deliberately not shipped inside the app. Each entry carries its reason so the
   next person reads a decision rather than a gap. auditor-portal.html is the auditor sign-in screen:
   internal tooling, inert without credentials, and not a screen a consumer build should offer. */
const EXCLUDE = new Map([
  ['auditor-portal.html', 'internal auditor sign-in screen; not shipped inside the consumer app'],
]);

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

// A mirror source is not stable. On 8 Dec the site published a build whose catch-all 404'd its own
// assets, its deploy gate refused it, and the corrected build went out two minutes later - and a
// build that mirrored in that window failed on a 404 that said nothing about the code being built.
// So: ask, and if the answer is not usable ask once more with a cache-buster. The status, the type
// and the start of the body go in the log either way, so the next reader can tell which side failed.
async function readManifest(attempt) {
  if (FROM) {
    let json = null;
    try { json = JSON.parse(readFileSync(join(FROM, 'manifest-files.json'), 'utf8')); } catch (e) { json = null; }
    const paths = json && json.files ? Object.keys(json.files) : [];
    console.log('manifest from ' + FROM + ': ' + paths.length + ' files');
    return { ok: paths.length > 0, status: 'file', json, paths, head: 'no usable ' + join(FROM, 'manifest-files.json') };
  }
  const url = BASE + '/manifest-files.json' + (attempt > 1 ? '?cb=' + Date.now() : '');
  const res = await fetch(url, { cache: 'no-store' });
  const body = await res.text();
  let json = null;
  try { json = JSON.parse(body); } catch (e) { json = null; }
  const paths = json && json.files ? Object.keys(json.files) : [];
  const head = body.replace(/\s+/g, ' ').slice(0, 200);
  console.log('manifest attempt ' + attempt + ': status ' + res.status + ', ' + (res.headers.get('content-type') || 'no content-type') + ', ' + paths.length + ' files' + (res.ok && paths.length ? '' : ', body: ' + head));
  return { ok: res.ok && paths.length > 0, status: res.status, json, paths, head };
}

let m = await readManifest(1);
if (!m.ok) {
  console.log('the file list was not usable; waiting 20 s and asking once more with a cache-buster');
  await new Promise((r) => setTimeout(r, 20000));
  m = await readManifest(2);
}
if (!m.ok) { console.log('FAIL the site published no usable file list: status ' + m.status + ', body ' + m.head); process.exit(1); }
const manifest = m.json;
const paths = m.paths;
console.log('live build ' + manifest.build + ', ' + paths.length + ' files' + (FROM ? ' (source: the committed tree built at this commit, ' + FROM + ', not the live site)' : ''));

/* The mirror writes into a checkout, so a file someone edited there and has not committed is about to
   be replaced by the site's copy without a word. That is the arrow pointing the other way: the source of
   truth depends on who ran last. In CI the checkout is clean and this costs nothing; run by hand in a
   tree with edits it refuses and names them, which is the one moment the difference is cheap to see.
   Files the site does not serve are already refused as extras further down. */
let dirty = [];
try {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync('git', ['status', '--porcelain', '--', INTO], { encoding: 'utf8' });
  /* git reports paths from the repo root and the manifest keys are relative to INTO, so the prefix has
     to come off before the two can be compared. The first version compared "cortex/desk-src/app/x.js"
     with "x.js", found nothing, and let a dirty file be overwritten - a guard that reads nothing looks
     exactly like a clean tree. */
  const prefix = new RegExp('^' + INTO.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/');
  /* git's porcelain is "XY <path>": the status is the first two characters and a space is the third.
     Trimming before slicing ate the leading space and cut into the path ("ortex/desk-src/..."), which
     matched nothing and let a dirty file through - measured on the planted edit that this guard exists
     for. Slice first, trim after. */
  dirty = out.split('\n').filter((l) => l.trim())
    .map((l) => l.slice(3).trim().replace(prefix, ''))
    .filter((rel) => rel in (manifest.files || {}));
} catch (e) { dirty = []; }   /* not a git tree, or no git: nothing to compare against, and this is not the check for that */
if (dirty.length) {
  console.log('FAIL ' + dirty.length + ' file(s) in ' + INTO + ' have uncommitted changes and the site also serves them:');
  for (const f of dirty.slice(0, 12)) console.log('  ' + f);
  console.log('The mirror would overwrite them with the site\'s copy. Commit them, or move them out of the way,');
  console.log('before mirroring: a file whose source of truth depends on who ran last is the defect this refuses.');
  process.exit(1);
}

const missing = [], stale = [], wrote = [], replaced = [];
for (const p of paths) {
  if (EXCLUDE.has(p)) {
    try { const { rmSync } = await import('node:fs'); rmSync(join(INTO, p), { force: true }); } catch {}
    console.log('excluded ' + p + ': ' + EXCLUDE.get(p));
    continue;
  }
  const want = manifest.files[p];
  let got = null;
  try { got = readFileSync(join(INTO, p)); } catch {}
  if (got && sha(got) === want) { wrote.push(p); continue; }
  let buf;
  if (FROM) {
    try { buf = readFileSync(join(FROM, p)); } catch (e) { missing.push(p + ' (not in ' + FROM + ')'); continue; }
  } else {
    const r = await fetch(BASE + '/' + p, { cache: 'no-store' });
    if (!r.ok) { missing.push(p + ' (HTTP ' + r.status + ')'); continue; }
    buf = Buffer.from(await r.arrayBuffer());
  }
  if (sha(buf) !== want) { stale.push(p + ' (served ' + sha(buf).slice(0, 12) + ', list says ' + want.slice(0, 12) + ')'); continue; }
  mkdirSync(dirname(join(INTO, p)), { recursive: true });
  writeFileSync(join(INTO, p), buf);
  replaced.push(p);
  wrote.push(p);
}

/* Read every packaged file back and compare it with the published hash. Fetching without this would
   only prove that a download did not throw. */
const wrong = [];
for (const p of paths) {
  if (EXCLUDE.has(p)) continue;
  let got = null;
  try { got = readFileSync(join(INTO, p)); } catch { wrong.push(p + ' (unreadable after writing)'); continue; }
  if (sha(got) !== manifest.files[p]) wrong.push(p + ' (on disk ' + sha(got).slice(0, 12) + ', list says ' + manifest.files[p].slice(0, 12) + ')');
}

const walk = (dir, base = '') => readdirSync(dir).flatMap((n) => {
  const full = join(dir, n), rel = base ? base + '/' + n : n;
  return statSync(full).isDirectory() ? walk(full, rel) : [rel];
});
const inPackage = walk(INTO).map((p) => p.split('\\').join('/'));
const extra = inPackage.filter((p) => !(p in manifest.files) && !ALLOW_EXTRA.has(p) && !KEEP.has(p) && !EXCLUDE.has(p));

/* An allowance for a file the manifest does not describe is only honest if the site actually serves it.
   version.json is the one that matters: it is kept out of the manifest on purpose, so the package may carry
   it, and this asks the host whether it is there rather than assuming the allowance is deserved. */
if (inPackage.includes('version.json')) {
  const vres = FROM ? { ok: existsSync(join(FROM, 'version.json')), status: 'missing in ' + FROM } : await fetch(BASE + '/version.json', { cache: 'no-store' });
  if (!vres.ok) {
    console.log('FAIL the package carries version.json and the site does not serve it (HTTP ' + vres.status + '), so the allowance it is kept under is not deserved');
    process.exit(1);
  }
}

console.log('packaged ' + wrote.length + ' of ' + paths.length + ' files, ' + inPackage.length + ' in the folder');
if (ALLOW_EXTRA.size) console.log('allowed extras: ' + [...ALLOW_EXTRA].join(', '));

if (replaced.length) console.log('replaced ' + replaced.length + ' file(s) that were absent or stale: ' + replaced.slice(0, 12).join(', ') + (replaced.length > 12 ? ' ...' : ''));
if (missing.length) console.log('FAIL files the site has and the package could not take (' + missing.length + '):\n  ' + missing.join('\n  '));
if (stale.length) console.log('FAIL files whose served bytes do not match the published hash (' + stale.length + '):\n  ' + stale.join('\n  '));
if (extra.length) console.log('FAIL files in the package that the site does not serve (' + extra.length + '):\n  ' + extra.join('\n  '));
if (wrong.length) console.log('FAIL files on disk that do not match the published hash after writing (' + wrong.length + '):\n  ' + wrong.join('\n  '));
if (missing.length || stale.length || extra.length || wrong.length) process.exit(1);

const appJs = readFileSync(join(INTO, 'app.js'));
writeFileSync('web-taken.txt', 'web=' + manifest.build + '\napp_md5=' + createHash('md5').update(appJs).digest('hex') + '\nfiles=' + paths.length + '\ntaken_at=' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '\n');
console.log('OK the package carries every file the site serves' + (EXCLUDE.size ? ' except ' + [...EXCLUDE.keys()].join(', ') : '') + ', byte for byte');
