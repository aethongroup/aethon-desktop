#!/usr/bin/env node
// Read the credit out of a built desktop package, rather than out of the source it was built from.
//
// Why this exists: on 11 December the Al-Hayat 2.6.12 package was built, its body and assets agreed
// with each other and with the site, every check in the release workflow passed - and the package
// still carried "Published by DATUM" inside the privacy screen, because the page it wrapped was the
// site's and nobody opened the package to look. The check was on the wrong side of the publish, and
// it was done by hand. This is that check, in front of the publish, where it can stop it.
//
// Usage:
//   node tools/release/read-package-credit.mjs --deb <file.deb> --credit none
//   node tools/release/read-package-credit.mjs --deb <file.deb> --credit DATUM
//
// --credit none   the package must name no company at all: no DATUM, and not the retired address
//                 aethontechgroup@gmail.com that used to sit on Al-Hayat's terms page.
// --credit NAME   the package must name NAME as its maker.
//
// Exit 0 only when every fact was read and every one of them agreed. Exit 1 when something disagreed,
// naming the file and the line. Exit 3 when a fact could not be read at all - a check that never ran
// is not a check that passed.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2);
function arg(name) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

const deb = arg('deb');
const credit = arg('credit');
if (!deb || credit === undefined) {
  console.error('FAIL: usage: read-package-credit.mjs --deb <file.deb> --credit <none|NAME>');
  process.exit(2);
}
if (!statSync(deb, { throwIfNoEntry: false })) {
  console.error(`NOT MEASURED: there is no package at ${deb}, so nothing about its credit was read`);
  process.exit(3);
}

const RETIRED = 'aethontechgroup@gmail.com';
// An empty credit is the caller saying "this product credits nobody", which is the same instruction
// the word "none" carries and must not become a wildcard that passes everything.
const noCredit = credit.trim() === '' || /^none$/i.test(credit.trim());
const work = mkdtempSync(join(tmpdir(), 'credit-'));
let failed = false;

function refuse(where, line) {
  console.error(`FAIL: ${where} names a company it should not: ${line.trim()}`);
  failed = true;
}

// The asar is a JSON header followed by the file bodies. Ten lines of parser beats a dependency.
function readAsar(path, wanted) {
  const buf = readFileSync(path);
  const headerSize = buf.readUInt32LE(12);
  const header = JSON.parse(buf.subarray(16, 16 + headerSize).toString('utf8'));
  const dataStart = 8 + buf.readUInt32LE(4);
  const out = {};
  const allPaths = [];
  const walk = (node, prefix) => {
    for (const [name, v] of Object.entries(node.files || {})) {
      const p = `${prefix}/${name}`;
      if (v.files) walk(v, p);
      else {
        allPaths.push(p);
        if (wanted.includes(p)) {
          out[p] = buf.subarray(dataStart + Number(v.offset), dataStart + Number(v.offset) + Number(v.size));
        }
      }
    }
  };
  walk(header, '');
  out.__paths = allPaths;
  return out;
}

try {
  execFileSync('dpkg-deb', ['-x', deb, work], { stdio: 'pipe' });
} catch (e) {
  console.error(`NOT MEASURED: dpkg-deb could not unpack ${deb} (${e.message}), so the package was not read`);
  process.exit(3);
}

const asars = [];
const findAsar = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) findAsar(p);
    else if (name === 'app.asar') asars.push(p);
  }
};
findAsar(work);
if (asars.length !== 1) {
  console.error(`NOT MEASURED: expected one app.asar in the package and found ${asars.length}, so the files a user sees were not read`);
  process.exit(3);
}

const wanted = ['/package.json', '/renderer/privacy/index.html', '/renderer/terms/index.html'];
let files;
try {
  files = readAsar(asars[0], wanted);
} catch (e) {
  console.error(`NOT MEASURED: the asar could not be parsed (${e.message}), so the package was not read`);
  process.exit(3);
}

const allPaths = files.__paths || [];
delete files.__paths;
const absentPages = [];
for (const w of wanted) {
  if (files[w]) continue;
  // A page missing at the path this shell uses is two different facts, and they must not share a
  // sentence. Either the product carries no such screen at all - nothing to read, and nothing that
  // could name a company wrongly - or it carries one somewhere else, in which case this check would
  // read nothing and still print PASS. On 11 December EON 1.12.17 stopped here with "the package
  // carries no renderer/privacy/index.html": true, and about a product that has no privacy screen,
  // not about a check that failed. The asar's own paths decide which fact this is.
  const elsewhere = allPaths.filter((q) => /(^|\/)(privacy|terms)(\/|\.|$)/i.test(q));
  if (elsewhere.length) {
    console.error(`NOT MEASURED: the package carries no ${w.slice(1)}, and it does carry ${elsewhere.slice(0, 3).join(', ')} - the page moved, so this check read nothing about it`);
    process.exit(3);
  }
  console.log(`note: this package carries no ${w.slice(1)} and no other privacy or terms file (no path in its asar names either), so there is no page here to read`);
  absentPages.push(w);
}

// The manifest: the maker, the description, and the address a package manager shows. The packaged
// package.json carries only runtime fields - electron-builder drops the build block - so the maintainer
// is read from the .deb control, which is where a package manager actually reads it.
const pkg = JSON.parse(files['/package.json'].toString('utf8'));
let control = {};
try {
  const raw = execFileSync('dpkg-deb', ['-f', deb], { encoding: 'utf8' });
  for (const line of raw.split('\n')) {
    const m = line.match(/^\s*([A-Za-z-]+):\s*(.*)$/);
    if (m) control[m[1].toLowerCase()] = m[2].trim();
  }
} catch (e) {
  console.error(`NOT MEASURED: the package's control fields could not be read (${e.message})`);
  process.exit(3);
}
const shown = {
  'package.json description': pkg.description || '',
  'package.json author': `${pkg.author?.name || ''} ${pkg.author?.email || ''}`.trim(),
  'the .deb Maintainer field': control.maintainer || '',
  'the .deb Description field': (control.description || '').split('\n')[0] || '',
};
// A field that is absent cannot say anything, and one that is present is held to the same rule. The
// .deb's Description is optional in this format and dpkg prints it with an empty first line, so it is
// checked when it is there rather than required.
const required = new Set(['package.json description', 'package.json author', 'the .deb Maintainer field']);
for (const [where, value] of Object.entries(shown)) {
  if (!value) {
    if (!required.has(where)) continue;
    console.error(`NOT MEASURED: ${where} is empty, so it cannot say who made this package`);
    process.exit(3);
  }
  if (noCredit) {
    if (/DATUM/i.test(value)) refuse(where, value);
    if (value.toLowerCase().includes(RETIRED)) refuse(where, value);
  } else if (!value.includes(credit)) {
    console.error(`FAIL: ${where} reads "${value}", which does not name ${credit}`);
    failed = true;
  }
}

// The two pages a user opens from the menu, which are the site's own pages and the reason this tool
// exists: the package wraps them, so their credit is the package's credit.
for (const [where, key] of [['the privacy screen', '/renderer/privacy/index.html'], ['the terms screen', '/renderer/terms/index.html']]) {
  if (!files[key]) continue;
  const text = files[key].toString('utf8');
  for (const line of text.split('\n')) {
    if (noCredit) {
      if (/DATUM/i.test(line)) refuse(where, line);
      if (line.toLowerCase().includes(RETIRED)) refuse(where, line);
    }
  }
  const words = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().split(' ').length;
  console.log(`read ${where}: ${files[key].length} bytes, ${words} words`);
}

rmSync(work, { recursive: true, force: true });

if (failed) {
  console.error(`FAIL: ${deb} carries a company it should not. Nothing publishes on this.`);
  process.exit(1);
}
const readPages = wanted.filter((w) => files[w]).length;
console.log(`PASS: ${deb} reads clean for credit ${credit} - the manifest and ${readPages} of ${wanted.length} page(s) a user opens` +
  (absentPages.length ? `; this product carries no ${absentPages.map((w) => w.slice(1)).join(' and no ')}` : ''));
