#!/usr/bin/env node
/* asar-stamp.mjs - say which file inside an app.asar carries a build stamp, not just the value.
 *
 * Why: release-notes.sh greps the whole archive as one blob, so when a package carries two values it
 * can print the values but never the file. On 12 December ORION 0.5.4's mac leg refused with
 * "carries more than one build stamp: ... f74c6e0ac03b" and the answer - a documentation line in
 * renderer/BUILD-NOTES.md - took unpacking the dmg and reading the archive by hand. This prints
 * path<TAB>value per hit so the log answers in one line.
 *
 * What it does not do: decide anything. It is a reader. release-notes.sh still requires exactly one
 * distinct value and still refuses a package it cannot resolve, and the caller falls back to the byte
 * scan when this cannot parse the archive (the self-test's planted debs are not real asars).
 *
 * Usage: node tools/release/asar-stamp.mjs <app.asar>
 * Exit: 0 it read the archive (0 hits is a count, and prints nothing); 3 it could not parse it.
 */
import { readFileSync } from 'node:fs';

const PATTERN = /name="build" content="([^"]*)"/g;

const file = process.argv[2];
if (!file) {
  console.log('COULD-NOT-RUN [asar-stamp]: no archive given');
  process.exit(3);
}

let buf;
try {
  buf = readFileSync(file);
} catch (err) {
  console.log(`COULD-NOT-RUN [asar-stamp]: could not read ${file}: ${err.message}`);
  process.exit(3);
}

// The asar header: two uint32 (4, headerSize), then headerSize bytes of JSON padded with zeros.
// Anything that is not that is not an asar, and the caller has a byte scan for those.
if (buf.length < 16 || buf.readUInt32LE(0) !== 4) {
  console.log(`COULD-NOT-RUN [asar-stamp]: ${file} is not an asar (no 4 in the first word)`);
  process.exit(3);
}
const headerSize = buf.readUInt32LE(12);
if (headerSize <= 0 || 16 + headerSize > buf.length) {
  console.log(`COULD-NOT-RUN [asar-stamp]: ${file} declares a header of ${headerSize} bytes, which is not inside the file`);
  process.exit(3);
}
const headerText = buf.subarray(16, 16 + headerSize).toString('utf8');
// The header is JSON followed by padding to a 4-byte boundary; find the end of the object rather
// than trusting the padding to be absent.
let depth = 0;
let end = -1;
for (let i = 0; i < headerText.length; i += 1) {
  const ch = headerText[i];
  if (ch === '{') depth += 1;
  else if (ch === '}') {
    depth -= 1;
    if (depth === 0) { end = i + 1; break; }
  }
}
if (end < 0) {
  console.log(`COULD-NOT-RUN [asar-stamp]: the header of ${file} is not a JSON object`);
  process.exit(3);
}
let tree;
try {
  tree = JSON.parse(headerText.slice(0, end));
} catch (err) {
  console.log(`COULD-NOT-RUN [asar-stamp]: the header of ${file} is not JSON: ${err.message}`);
  process.exit(3);
}

const base = 16 + headerSize;
const hits = [];
const walk = (node, path) => {
  const files = node && node.files ? node.files : {};
  for (const [name, entry] of Object.entries(files)) {
    const p = `${path}/${name}`;
    if (entry && entry.files) { walk(entry, p); continue; }
    if (!entry || entry.unpacked) continue;
    const off = base + Number(entry.offset || 0);
    const size = Number(entry.size || 0);
    const slice = buf.subarray(off, off + size).toString('utf8');
    for (const m of slice.matchAll(PATTERN)) hits.push([p, m[1]]);
  }
};
walk(tree, '');
for (const [p, v] of hits) console.log(`${p}\t${v}`);
process.exit(0);
