#!/usr/bin/env node
// Is the page inside an installed package older than the page the site serves now?
//
//   node tools/release/check-install-current.mjs --site https://alhayat-789.pages.dev --package /path/to/resources
//
// This is the other half of the release gate, and it is deliberately not a release step. A build asks
// "is this package the tree my fetcher recorded", which is answerable offline and must never go red
// because somebody else deployed. A person asks "is the copy on this machine older than what the site
// serves", which can only be answered by asking the site, and the answer is information: there is a
// newer page than yours. So this exits 0 whether the install is current, behind or ahead, and only
// exits 3 when it could not measure at all.
//
// --package accepts either a directory that holds a renderer/ folder (an unpacked app) or an .asar file.
// Both stamps are printed with where each came from, because a row that does not say which address it
// read cannot be audited afterwards.

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
function opt(name) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : '';
}
const site = opt('--site').replace(/\/+$/, '');
const pkg = opt('--package');
if (!site || !pkg) {
  console.error('usage: check-install-current.mjs --site https://host --package <unpacked app dir or .asar>');
  process.exit(2);
}

function stampOf(html) {
  const m = /<meta\s+name="build"\s+content="([^"]+)"/i.exec(html);
  return m ? m[1] : '';
}

// An asar is 8 bytes of header size + pickle wrapper, then a JSON header, then the files. Reading the
// header is enough to pull index.html out of it without electron or its asar package installed.
function readFromAsar(file) {
  const buf = fs.readFileSync(file);
  const headerSize = buf.readUInt32LE(4);
  const jsonStart = buf.indexOf(0x7b, 8);
  // The header is a JSON object followed by the pickle's own padding, so JSON.parse over the whole
  // slice fails with "Unexpected non-whitespace character after JSON" - the first version of this did
  // exactly that and reported a good package as unreadable. Find where the object ends and parse that.
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let i = jsonStart; i < 8 + headerSize; i++) {
    const c = buf[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === 0x5c) esc = true;
      else if (c === 0x22) inStr = false;
      continue;
    }
    if (c === 0x22) inStr = true;
    else if (c === 0x7b || c === 0x5b) depth++;
    else if (c === 0x7d || c === 0x5d) { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  if (end < 0) throw new Error('the asar header has no complete JSON object');
  const header = JSON.parse(buf.subarray(jsonStart, end).toString('utf8'));
  const base = 8 + headerSize;
  const node = header.files && header.files.renderer && header.files.renderer.files && header.files.renderer.files['index.html'];
  if (!node || node.offset === undefined) return '';
  return buf.subarray(base + Number(node.offset), base + Number(node.offset) + Number(node.size)).toString('utf8');
}

function readPackaged() {
  const st = fs.statSync(pkg);
  if (st.isFile()) return { html: readFromAsar(pkg), where: pkg };
  const dir = fs.existsSync(path.join(pkg, 'renderer')) ? path.join(pkg, 'renderer') : pkg;
  const file = path.join(dir, 'index.html');
  if (!fs.existsSync(file)) return { html: '', where: file, why: 'no index.html at ' + file };
  return { html: fs.readFileSync(file, 'utf8'), where: file };
}

let packed;
try {
  packed = readPackaged();
} catch (e) {
  console.log('COULD-NOT-RUN: the package could not be read (%s: %s), so there is nothing to compare', e.name, e.message);
  process.exit(3);
}
const packedStamp = stampOf(packed.html || '');

let liveHtml = '', liveStamp = '', liveWhere = site + '/', why = '';
try {
  const res = await fetch(liveWhere, { headers: { 'user-agent': 'aethon-ci-agent/1 (install-current check)', 'cache-control': 'no-cache' } });
  liveWhere = res.url || liveWhere;
  if (!res.ok) why = 'HTTP ' + res.status;
  else liveHtml = await res.text();
  liveStamp = stampOf(liveHtml);
} catch (e) {
  why = e.name + ': ' + e.message;
}

console.log('install: %s%s', packedStamp || 'no stamp', packedStamp ? '' : ' (' + (packed.why || packed.where) + ')');
console.log('   from: %s', packed.where);
console.log('site:    %s%s', liveStamp || 'no stamp', liveStamp ? '' : ' (' + (why || 'the page carries no <meta name="build">') + ')');
console.log('   from: %s', liveWhere);

if (!packedStamp || !liveStamp) {
  console.log('COULD-NOT-RUN: %s', !packedStamp
    ? 'the installed package says no build stamp, so there is nothing to compare it to'
    : 'the site did not answer with a page carrying a build stamp (' + (why || 'no stamp in the page') + '), so the comparison could not be made');
  process.exit(3);
}

// Stamps look like alhayat-web-2.6.9, nur-web-v196, orion-web-v474, 0.90. Compare the numeric runs in
// order, which handles a version after a prefix and a bare number alike; equal prefixes compare equal.
function key(s) {
  return (s.match(/\d+/g) || []).map(Number);
}
function cmp(a, b) {
  const x = key(a), y = key(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}
if (packedStamp === liveStamp) {
  console.log('CURRENT: the install carries the page the site serves now (%s)', liveStamp);
} else if (cmp(liveStamp, packedStamp) > 0) {
  console.log('BEHIND: the site serves %s, the install carries %s. There is a newer page than yours.', liveStamp, packedStamp);
} else if (cmp(liveStamp, packedStamp) < 0) {
  console.log('AHEAD: the install carries %s, the site serves %s - an install built from a tree the site has since moved back from.', packedStamp, liveStamp);
} else {
  console.log('DIFFERENT: the install carries %s and the site serves %s, and the two cannot be ordered by their numbers.', packedStamp, liveStamp);
}
process.exit(0);
