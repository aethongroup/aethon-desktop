#!/usr/bin/env node
/* read-asar-version.mjs - the version inside a packed Electron app, without unpacking it.
 *
 * Why: the first-install probe read the installed version from resources/app/package.json, and an app
 * packed into resources/app.asar has no such file. The read found nothing, the version stayed empty, and
 * the probe reported "a green exit that installed nothing" - twenty times, across ORION and Al-Hayat -
 * about installs it had no way to inspect. This reads the archive's own header and its root
 * package.json, so the probe can see both of electron-builder's layouts.
 *
 * asar layout: UInt32LE 4 | UInt32LE headerSize | headerSize bytes of JSON | the files, at the offsets
 * the header gives, counted from the end of the header.
 *
 * Usage: node read-asar-version.mjs <path to app.asar>
 * Prints the version and exits 0, or prints why and exits 3 - a read that could not happen is not an
 * app without a version.
 */
import { openSync, readSync, closeSync } from 'node:fs';

const fail = (m) => { console.error('read-asar-version: ' + m); process.exit(3); };

/* The reader is the instrument that replaces "the probe could not look inside a packed app", so it is
   tested on both sides here: a real archive with a version in it must be read, and a file that is not
   an archive, a missing path and an archive with no version must all be exit 3 rather than an empty
   answer that the caller would read as an app without a version. */
if (process.argv[2] === '--self-test') {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'asar-selftest-'));
  const build = (file, pkg) => {
    const body = Buffer.from(JSON.stringify(pkg), 'utf8');
    const header = Buffer.from(JSON.stringify({ files: { 'package.json': { size: body.length, offset: 0 } } }), 'utf8');
    const pre = Buffer.alloc(8);
    pre.writeUInt32LE(4, 0); pre.writeUInt32LE(header.length, 4);
    writeFileSync(join(dir, file), Buffer.concat([pre, header, body]));
    return join(dir, file);
  };
  const run = (args) => { try { return { code: 0, out: execFileSync(process.execPath, [import.meta.filename, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { code: e.status, out: String(e.stdout || '') }; } };
  writeFileSync(join(dir, 'not-an-archive.asar'), 'this is not an archive');
  const cases = [
    ['a packed app reports its version', run([build('ok.asar', { name: 'x', version: '9.9.9' })]), 0, '9.9.9'],
    ['a file that is not an archive is exit 3', run([join(dir, 'not-an-archive.asar')]), 3, ''],
    ['a missing path is exit 3', run([join(dir, 'nope.asar')]), 3, ''],
    ['an archive with no version is exit 3', run([build('noversion.asar', { name: 'x' })]), 3, ''],
  ];
  let n = 0;
  for (const [label, got, wantCode, wantOut] of cases) {
    const okCode = got.code === wantCode;
    const okOut = wantOut === '' || got.out.trim() === wantOut;
    if (!okCode || !okOut) { console.error('SELF-TEST FAIL: ' + label + ' - exit ' + got.code + ' (wanted ' + wantCode + '), output "' + got.out.trim() + '" (wanted "' + wantOut + '")'); n++; }
  }
  console.log(n ? 'self-test: ' + n + ' of ' + cases.length + ' wrong' : 'self-test: ' + cases.length + ' cases, a real archive read and three ways of not reading it');
  process.exit(n ? 1 : 0);
}

const path = process.argv[2];
if (!path) fail('need a path to an app.asar');

let fd;
try { fd = openSync(path, 'r'); } catch (e) { fail('cannot open ' + path + ': ' + String(e.message || e)); }
try {
  const head = Buffer.alloc(16);
  if (readSync(fd, head, 0, 16, 0) < 16) fail('shorter than an asar header');
  const headerSize = head.readUInt32LE(4);
  if (!headerSize || headerSize > 64 * 1024 * 1024) fail('header size ' + headerSize + ' is not a plausible asar header');
  const hb = Buffer.alloc(headerSize);
  if (readSync(fd, hb, 0, headerSize, 8) !== headerSize) fail('the header is truncated');
  let header;
  try { header = JSON.parse(hb.toString('utf8').replace(/\0+$/, '')); } catch (e) { fail('the header is not JSON'); }
  const entry = header.files && header.files['package.json'];
  if (!entry) fail('no package.json at the root of the archive');
  if (entry.unpacked) fail('package.json is unpacked beside the archive, not inside it');
  if (typeof entry.offset !== 'number' || typeof entry.size !== 'number') fail('the package.json entry has no offset and size');
  const body = Buffer.alloc(entry.size);
  const at = 8 + headerSize + entry.offset;
  if (readSync(fd, body, 0, entry.size, at) !== entry.size) fail('package.json is truncated');
  let pkg;
  try { pkg = JSON.parse(body.toString('utf8')); } catch (e) { fail('package.json is not JSON'); }
  if (!pkg.version) fail('package.json carries no version');
  process.stdout.write(String(pkg.version));
} finally { closeSync(fd); }
