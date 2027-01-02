#!/usr/bin/env node
/* Fills engine/ with the pinned download engine, and refuses rather than guessing.

   The shell can start without this file - that is the point of engine-missing - but a RELEASE cannot ship
   without it, because a desktop app that opens, takes a link and cannot download anything looks finished and
   is not. So this script is a gate, not a convenience: it downloads the exact asset the lock names, compares
   the sha256 against the pin, and exits non-zero on any mismatch, any missing pin, or a binary that does not
   report the pinned version. The build runs it BEFORE packaging, and the workflow checks the artefact after.

     node fetch-engine.mjs                      # this machine's platform
     node fetch-engine.mjs --platform win32     # fill for another platform (CI cross-fill)
     node fetch-engine.mjs --lock other.json    # a different pin, for proving this refuses */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const fail = (why) => { console.error('REFUSED: ' + why); process.exit(1); };

const lockPath = arg('lock', path.join(here, 'engine.lock.json'));
let lock;
try { lock = JSON.parse(readFileSync(lockPath, 'utf8')); }
catch (e) { fail('the pin could not be read at ' + lockPath + ': ' + e.message); }

const platform = arg('platform', process.platform);
const key = platform === 'win32' ? 'win32' : 'linux';
const entry = lock.files && lock.files[key];
if (!entry || !entry.sha256 || entry.sha256.length !== 64) fail('the pin has no sha256 for ' + key);
if (!lock.version) fail('the pin names no version');

const outDir = arg('out', path.join(here, 'engine'));
const asset = entry.asset || entry.name;
const url = lock.source + '/' + lock.version + '/' + asset;
console.log('filling ' + path.join(outDir, entry.name) + ' from ' + url);

const res = await fetch(url, { redirect: 'follow' });
if (!res.ok) fail('the engine could not be downloaded: HTTP ' + res.status + ' from ' + url);
const buf = Buffer.from(await res.arrayBuffer());
const got = createHash('sha256').update(buf).digest('hex');
if (got !== entry.sha256) {
  fail('the download is sha256 ' + got + ' and the pin is ' + entry.sha256 + ' - a binary nobody pinned does not ship');
}
if (entry.bytes && buf.length !== entry.bytes) fail('the download is ' + buf.length + ' bytes and the pin says ' + entry.bytes);

mkdirSync(outDir, { recursive: true });
const target = path.join(outDir, entry.name);
writeFileSync(target, buf);
chmodSync(target, 0o755);

// A file that matches a pin and cannot run is not an engine. Only checked on the platform it is for.
if (platform === process.platform) {
  let v = '';
  try { v = execFileSync(target, ['--version'], { encoding: 'utf8' }).trim(); }
  catch (e) { fail('the engine was written but would not run: ' + e.message); }
  if (v !== lock.version) fail('the engine reports version ' + JSON.stringify(v) + ' and the pin says ' + lock.version);
  console.log('engine ' + lock.version + ' in place, sha256 matches the pin, and it runs');
} else {
  console.log('engine ' + lock.version + ' written for ' + key + '; not executed here because this machine is ' + process.platform);
}
