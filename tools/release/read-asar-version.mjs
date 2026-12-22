#!/usr/bin/env node
/* read-asar-version.mjs - the version inside a packed Electron app, without unpacking it.
 *
 * Why: the first-install probe read the installed version from resources/app/package.json, and an app
 * packed into resources/app.asar has no such file. The read found nothing, the version stayed empty, and
 * the probe reported "a green exit that installed nothing" about installs it had no way to inspect.
 *
 * The header is located by scanning for its opening brace and matching braces, rather than by trusting a
 * fixed offset: the first version of this file assumed the JSON began at byte 8 and a real installer's
 * archive answered "the header is not JSON" on every attempt. Where the data section starts is then
 * decided by what reads back as JSON carrying a version, not by arithmetic - a wrong guess cannot pass.
 *
 * Usage: node read-asar-version.mjs <path to app.asar>
 * Prints the version and exits 0, or prints why and exits 3 - a read that could not happen is not an
 * app without a version.
 */
import { openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const fail = (m) => { console.error('read-asar-version: ' + m); process.exit(3); };

/* The header JSON starts at its first brace and ends where the braces balance, with strings and escapes
   respected. Everything before it is the size pickle, whose length we do not have to know. */
function headerSlice(buf) {
  const start = buf.indexOf(0x7b); // '{'
  if (start < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < buf.length; i++) {
    const c = buf[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === 0x5c) esc = true;
      else if (c === 0x22) inStr = false;
      continue;
    }
    if (c === 0x22) inStr = true;
    else if (c === 0x7b) depth++;
    else if (c === 0x7d) { depth--; if (depth === 0) return { start, end: i + 1, text: buf.slice(start, i + 1).toString('utf8') }; }
  }
  return null;
}

/* The archive's data section begins somewhere after the header. Three candidates cover the layouts
   electron-builder has produced; the right one is the one whose package.json parses and carries a
   version, so a wrong candidate cannot be mistaken for a reading. */
function versionFrom(buf, header, headerEnd) {
  const entry = header.files && header.files['package.json'];
  if (!entry) return { why: 'no package.json at the root of the archive' };
  if (entry.unpacked) return { why: 'package.json is unpacked beside the archive, not inside it' };
  /* A real archive omits the offset of the first file, which package.json usually is, and some writers
     quote the numbers as strings. Coerce them and default a missing offset to 0 - the start of the data
     section - rather than refusing an archive that is perfectly readable. The entry goes into the failure
     message so the next reading says what was there, not only that something was not. */
  const entrySize = Number(entry.size);
  const entryOffset = entry.offset === undefined || entry.offset === null ? 0 : Number(entry.offset);
  if (!Number.isFinite(entrySize) || entrySize <= 0 || !Number.isFinite(entryOffset) || entryOffset < 0) {
    return { why: 'the package.json entry does not describe a readable region: ' + JSON.stringify(entry).slice(0, 200) };
  }
  const declared = buf.readUInt32LE(4);
  const candidates = [8 + declared, 12 + declared, headerEnd + ((4 - (headerEnd % 4)) % 4)];
  const seen = new Set();
  for (const dataStart of candidates) {
    if (seen.has(dataStart) || dataStart < 0) continue;
    seen.add(dataStart);
    const at = dataStart + entryOffset;
    if (at + entrySize > buf.length) continue;
    let pkg;
    try { pkg = JSON.parse(buf.slice(at, at + entrySize).toString('utf8')); } catch { continue; }
    if (pkg && typeof pkg.version === 'string' && pkg.version) return { version: pkg.version, pkg, dataStart, entry: JSON.stringify(entry).slice(0, 200), at };
  }
  /* Numbers, not just a verdict: if this ever fails on a real archive again, the next reader needs to
     know what was there rather than that something was not. */
  return { why: 'no candidate data offset produced a package.json with a version (declared ' + declared + ', header ends ' + headerEnd + ', entry offset ' + entryOffset + ' size ' + entrySize + ', file ' + buf.length + ', entry ' + JSON.stringify(entry).slice(0, 160) + ')' };
}

function readVersion(path) {
  const fd = openSync(path, 'r');
  try {
    const size = fstatSync(fd).size;
    const take = Math.min(size, 64 * 1024 * 1024);
    const buf = Buffer.alloc(take);
    const got = readSync(fd, buf, 0, take, 0);
    const view = got === take ? buf : buf.slice(0, got);
    const h = headerSlice(view);
    if (!h) return { why: 'no JSON header found in the archive' };
    let header;
    try { header = JSON.parse(h.text); } catch (e) { return { why: 'the header is not JSON: ' + String(e.message || e) }; }
    return versionFrom(view, header, h.end);
  } finally { closeSync(fd); }
}

if ((IS_PROGRAM && process.argv[2] === '--self-test')) {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'asar-selftest-'));
  /* Two real layouts: JSON at byte 8, and JSON at byte 12 with the extra four bytes a different pickle
     layout puts in front of it. A reader that only knew one of them is how a live probe failed twenty
     times with "the header is not JSON". */
  const build = (file, pkg, pad, omitOffset) => {
    const body = Buffer.from(JSON.stringify(pkg), 'utf8');
    const entry = omitOffset ? { size: body.length } : { size: body.length, offset: 0 };
    const header = Buffer.from(JSON.stringify({ files: { 'package.json': entry } }), 'utf8');
    const pre = Buffer.alloc(8 + pad);
    pre.writeUInt32LE(4, 0); pre.writeUInt32LE(header.length, 4);
    writeFileSync(join(dir, file), Buffer.concat([pre, header, body]));
    return join(dir, file);
  };
  writeFileSync(join(dir, 'not-an-archive.asar'), 'this is not an archive');
  const run = (args) => { try { return { code: 0, out: execFileSync(process.execPath, [import.meta.filename, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { code: e.status, out: String(e.stdout || '') }; } };
  const cases = [
    ['header at byte 8 reads its version', run([build('ok8.asar', { name: 'x', version: '9.9.9' }, 0)]), 0, '9.9.9'],
    ['header at byte 12 reads its version', run([build('ok12.asar', { name: 'x', version: '9.9.9' }, 4)]), 0, '9.9.9'],
    ['an entry with no offset reads its version (the first file)', run([build('nofs.asar', { name: 'x', version: '9.9.9' }, 0, true)]), 0, '9.9.9'],
    ['--explain still prints only the version on stdout', run([build('ok8.asar', { name: 'x', version: '9.9.9' }, 0), '--explain']), 0, '9.9.9'],
    ['a file that is not an archive is exit 3', run([join(dir, 'not-an-archive.asar')]), 3, ''],
    ['a missing path is exit 3', run([join(dir, 'nope.asar')]), 3, ''],
    ['an archive with no version is exit 3', run([build('noversion.asar', { name: 'x' }, 0)]), 3, ''],
    ['--identity prints the packaged package.json', run([build('ident.asar', { name: 'p', productName: 'PRISM', version: '1.0.123' }, 0), '--identity']), 0, '{"name":"p","productName":"PRISM","version":"1.0.123"}'],
    ['--identity on an archive with no productName still reads it', run([build('nopn.asar', { name: 'p', version: '1.0.0' }, 0), '--identity']), 0, '{"name":"p","version":"1.0.0"}'],
  ];
  let n = 0;
  for (const [label, got, wantCode, wantOut] of cases) {
    const ok = got.code === wantCode && (wantOut === '' || got.out.trim() === wantOut);
    if (!ok) { console.error('SELF-TEST FAIL: ' + label + ' - exit ' + got.code + ' (wanted ' + wantCode + '), output "' + got.out.trim() + '"'); n++; }
  }
  console.log(n ? 'self-test: ' + n + ' of ' + cases.length + ' wrong' : 'self-test: ' + cases.length + ' cases, three layouts read and three ways of not reading');
  process.exit(n ? 1 : 0);
}

const path = process.argv[2];
if (!path) fail('need a path to an app.asar');
let r;
try { r = readVersion(path); } catch (e) { fail('cannot open ' + path + ': ' + String(e.message || e)); }
if (!r.version) fail(r.why);
/* --explain prints the working, on stderr so the version on stdout stays a single token: which
   package.json entry was used, where the data section starts, and the byte offset the version came
   from. A reader proven on a real archive should be able to show the archive it read. */
/* --identity prints the whole packaged package.json instead of the version: Electron names the app's
   data directory after productName, then name, then the runtime's own default, and a packed app's
   package.json is inside the archive. Until 12 December the identity of a packed app was reported as
   unknown, so a proof could read a product's version and not say which directory it would write to. */
if (process.argv.includes('--identity')) {
  if (!r.pkg) fail('the package.json inside ' + path + ' could not be read back whole');
  process.stdout.write(JSON.stringify(r.pkg));
  process.exit(0);
}
if (process.argv.includes('--explain')) {
  process.stderr.write('read-asar-version: entry ' + r.entry + ' ; data starts at ' + r.dataStart + ' ; package.json at ' + r.at + ' ; version ' + r.version + '\n');
}
process.stdout.write(String(r.version));
