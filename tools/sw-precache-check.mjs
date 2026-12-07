#!/usr/bin/env node
/* Every URL in the service worker's precache list must answer 2xx directly.
 *
 * Why this exists: Cloudflare Pages answers /index.html with a 308 to /, and cache.addAll() rejects
 * when an entry does not come back as a usable response. One redirecting path therefore failed the
 * whole install, the worker never activated, and the previous worker kept serving and kept writing
 * its own cache. Every deploy looked correct on the server and nothing was ever evicted in a browser.
 *
 * Usage: node tools/sw-precache-check.mjs [base-url] [--local <dir>]
 *   node tools/sw-precache-check.mjs https://lucid-aethon.pages.dev/
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const base = (args.find(a => a.startsWith('http')) || 'https://lucid-aethon.pages.dev/').replace(/\/?$/, '/');
const swPath = path.join(root, 'lucid-web/sw.js');
const sw = fs.readFileSync(swPath, 'utf8');
const m = sw.match(/const FILES = \[([\s\S]*?)\];/);
if (!m) { console.log('FAIL: sw.js has no FILES list'); process.exit(1); }
const files = [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]);
if (files.length < 20) { console.log(`FAIL: only ${files.length} entries in the precache list - the scan is looking at the wrong list`); process.exit(1); }

const fails = [];
for (const f of files) {
  const url = new URL(f.replace(/^\.\//, ''), base).href;
  let res;
  try { res = await fetch(url, { redirect: 'manual', cache: 'no-store' }); }
  catch (e) { fails.push(`${f} -> request failed: ${e.message}`); continue; }
  if (res.status < 200 || res.status > 299) {
    fails.push(`${f} -> ${res.status}${res.headers.get('location') ? ' to ' + res.headers.get('location') : ''}`);
  }
}
/* The planted control: Pages answers /index.html with a 308, so the same check must reject it. Without
   this, a green run would only prove that fetch() works. */
const control = new URL('index.html', base).href;
const cres = await fetch(control, { redirect: 'manual', cache: 'no-store' });
const controlCaught = cres.status >= 300;
console.log(`control: ${control} answered ${cres.status} - ${controlCaught ? 'caught' : 'NOT caught, the scanner is broken'}`);
if (!controlCaught) { console.log('FAIL: the check cannot see a redirect, so its pass means nothing'); process.exit(1); }
console.log(`precache entries: ${files.length} | base: ${base}`);
if (fails.length) {
  for (const f of fails) console.log('FAIL ' + f);
  console.log(`${fails.length} entry(ies) would fail cache.addAll and disable the whole service worker`);
  process.exit(1);
}
console.log('PASS: every precache entry answers 2xx directly, so addAll can complete');
