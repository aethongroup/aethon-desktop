#!/usr/bin/env node
/* Mirror the live CORTEX web into the packaged app, byte for byte, and fail if the package and the
   site disagree. The site publishes its own file list (manifest-files.json, written by its build),
   so parity is checked against what the site actually serves rather than a list kept by hand.

   usage: node tools/release/mirror-live.mjs --base https://omniverse-6av.pages.dev --into cortex/desk-src/app
   exits 1 and names the files when anything is missing, stale, or extra. */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > -1 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'https://omniverse-6av.pages.dev').replace(/\/$/, '');
const INTO = arg('into', 'cortex/desk-src/app');
/* Files the package carries that the site does not serve. A decision, written down, so an extra file
   is never an accident and never a silent deletion. */
const ALLOW_EXTRA = new Set((arg('allow-extra', 'aethon-auth.js') || '').split(',').map((s) => s.trim()).filter(Boolean));
const KEEP = new Set(['web-taken.txt', 'manifest-files.json', '_headers']);
/* Served by the site, deliberately not shipped inside the app. Each entry carries its reason so the
   next person reads a decision rather than a gap. auditor-portal.html is the auditor sign-in screen:
   internal tooling, inert without credentials, and not a screen a consumer build should offer. */
const EXCLUDE = new Map([
  ['auditor-portal.html', 'internal auditor sign-in screen; not shipped inside the consumer app'],
]);

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const res = await fetch(BASE + '/manifest-files.json', { cache: 'no-store' });
if (!res.ok) { console.log('FAIL the site published no file list: ' + res.status); process.exit(1); }
const manifest = await res.json();
const paths = Object.keys(manifest.files || {});
if (!paths.length) { console.log('FAIL the published file list is empty'); process.exit(1); }
console.log('live build ' + manifest.build + ', ' + paths.length + ' files');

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
  const r = await fetch(BASE + '/' + p, { cache: 'no-store' });
  if (!r.ok) { missing.push(p + ' (HTTP ' + r.status + ')'); continue; }
  const buf = Buffer.from(await r.arrayBuffer());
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
