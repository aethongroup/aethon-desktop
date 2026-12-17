#!/usr/bin/env node
// Unpack an app.asar's text files (js, cjs, mjs, json) into a directory, with no dependency, so the packaging
// check can read a package that ships as an asar. Usage: asar-extract.mjs <app.asar> <out dir>
import fs from 'node:fs'; import path from 'node:path';
const [asar, out] = process.argv.slice(2);
const fd = fs.openSync(asar, 'r');
const head = Buffer.alloc(16); fs.readSync(fd, head, 0, 16, 0);
const pickle = head.readUInt32LE(4), jsonLen = head.readUInt32LE(12);
const json = Buffer.alloc(jsonLen); fs.readSync(fd, json, 0, jsonLen, 16);
const base = 8 + pickle; let n = 0;
(function walk(node, dir) {
  for (const [name, e] of Object.entries(node.files || {})) {
    const p = path.join(dir, name);
    if (e.files) { walk(e, p); continue; }
    if (e.link || e.unpacked || !/\.(c|m)?js$|\.json$/.test(name)) continue;
    const buf = Buffer.alloc(e.size); fs.readSync(fd, buf, 0, e.size, base + Number(e.offset));
    fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, buf); n++;
  }
})(JSON.parse(json.toString()), out);
console.log(`extracted ${n} file(s)`);
