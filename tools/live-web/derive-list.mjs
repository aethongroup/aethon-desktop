#!/usr/bin/env node
/* derive-list.mjs - the package list comes from the site's own manifest, not from a hand-kept copy.
 *
 * tools/live-web/cortex.list was a hand-maintained superset of what the live site declares, and it
 * drifted: it demanded a root cortex-anim.js and an ota.js the site had stopped serving, so every
 * Android build failed on files that no longer existed while the site's manifest never mentioned them.
 * A copy of a fact drifts from the fact. This reads the fact.
 *
 * Usage: node derive-list.mjs <site-url> [allowlist-file]
 * Prints one path per line on stdout: every file the site's manifest declares, then any allowlist
 * entry the manifest does not carry. An allowlist entry the site does not serve is still pulled, so a
 * deliberately extra file stays the build's problem to prove, not a silent omission.
 */
import { readFileSync } from 'node:fs';

const site = (process.argv[2] || '').replace(/\/+$/, '');
const allowPath = process.argv[3] || '';
if (!site) { console.error('usage: derive-list.mjs <site-url> [allowlist-file]'); process.exit(2); }

const res = await fetch(site + '/manifest-files.json', { cache: 'no-store' });
if (!res.ok) { console.error('FAIL: the site did not serve its manifest (' + res.status + ')'); process.exit(1); }
const man = await res.json();
/* The manifest carries `files` as an object keyed by path (path -> hash); an array of paths or of
   {path} objects is accepted too, because the shape is the site's to choose and this reads it. */
const files = man.files || man;
const entries = Array.isArray(files) ? files : Object.keys(files || {});
const paths = new Set();
for (const f of entries) {
  const p = (typeof f === 'string' ? f : (f.path || f.name || '')).replace(/^\/+/, '');
  if (p) paths.add(p);
}
if (!paths.size) { console.error('FAIL: the manifest declared no files'); process.exit(1); }

const extra = [];
if (allowPath) {
  for (const raw of readFileSync(allowPath, 'utf8').split('\n')) {
    const p = raw.trim().replace(/^\/+/, '');
    if (!p || p.startsWith('#')) continue;
    if (!paths.has(p)) extra.push(p);
  }
}
const all = [...[...paths].sort(), ...extra.sort()];
for (const p of all) console.log(p);
console.error('derived ' + paths.size + ' declared file(s) from ' + site + (extra.length ? ' plus ' + extra.length + ' allowlisted extra(s): ' + extra.join(', ') : ', no extras') + '; build ' + (man.build || '(no build stamp)'));
