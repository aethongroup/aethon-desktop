#!/usr/bin/env node
// Writes <meta name="build" content="..."> into the pages the app serves, at build time.
//
// Nothing in the source carries this tag: the value is derived from the file it is written into,
// so it cannot drift from what is actually shipped. The last segment is the first 12 hex of the
// SHA-256 of the file with the meta line removed, which means anyone can check a page they are
// holding: delete that one line, hash the rest, compare. The cache name the console derives is
// built from the same bytes, so a stale cache cannot show an old page with a new stamp.
//
// Usage: node scripts/stamp-build.js <version> [files...]
//        node scripts/stamp-build.js 2.2.11            (public/index.html and titlebar.html)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+/.test(version)) {
  console.error('usage: node scripts/stamp-build.js <version> [files...]');
  process.exit(2);
}
const root = path.join(__dirname, '..');
const files = process.argv.length > 3 ? process.argv.slice(3) : ['public/index.html', 'titlebar.html'];
const META = /<meta name="build" content="[^"]*">/g;

let changed = 0;
for (const rel of files) {
  const p = path.isAbsolute(rel) ? rel : path.join(root, rel);
  const before = fs.readFileSync(p, 'utf8');
  const stripped = before.replace(META, '');
  const hash = crypto.createHash('sha256').update(stripped, 'utf8').digest('hex').slice(0, 12);
  const stamp = 'sentrix-desktop/' + version + '/' + hash;
  const meta = '<meta name="build" content="' + stamp + '">';
  if (!stripped.includes('<head>')) { console.error('FAIL: no <head> in ' + rel); process.exit(3); }
  const after = stripped.replace('<head>', '<head>' + meta);
  if (after !== before) { fs.writeFileSync(p, after); changed++; }
  const check = crypto.createHash('sha256').update(after.replace(META, ''), 'utf8').digest('hex').slice(0, 12);
  if (check !== hash) { console.error('FAIL: ' + rel + ' does not verify after writing'); process.exit(4); }
  console.log(rel + ' -> ' + stamp + ' (verified by re-hashing)');
}
console.log('stamped ' + files.length + ' file(s), ' + changed + ' changed, version ' + version);
