#!/usr/bin/env node
// renameguard.mjs - fails the build if a brand rename leaked into plumbing or missed the visible copy.
// Usage: node renameguard.mjs <tree>   (default tree: the folder this file sits in)
// Rule 1: visible copy says the new brand. Rule 2: code identifiers keep the old spelling.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname, dirname } from 'node:path';

const ROOT = process.argv[2] || dirname(new URL(import.meta.url).pathname);
// The old brand, assembled so this file itself carries no literal hit.
const OLD = ['AET', 'HON'].join('');
// New brand, same treatment.
const NEW = ['DA', 'TUM'].join('');

const TEXT = new Set(['.js', '.mjs', '.cjs', '.html', '.css', '.json', '.webmanifest', '.md', '.txt', '.svg', '.xml']);
const SKIP_DIRS = new Set(['.wrangler', 'node_modules', '.git', 'build', 'dist', 'out', '.cache']);

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) { if (!SKIP_DIRS.has(name)) walk(p); continue; }
    if (TEXT.has(extname(name).toLowerCase()) || name === 'package.json') files.push(p);
  }
})(ROOT);

const fails = [];
const notes = [];

// Rule 1: no leftover old brand in anything we ship or build from.
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (line.includes(OLD)) fails.push(`old brand still visible: ${relative(ROOT, f)}:${i + 1}`);
  });
}

// Rule 2: the plumbing must still carry its original names, in the files that define them.
const REQUIRED = [
  ['aethon-splash.js', 'AethonSplash'],
  ['aethon-auth.js', 'AethonAuth'],
  ['aethon-auth.js', 'aethon_auth_v1'],
  ['index.html', 'AethonSplash.play'],
  ['index.html', 'aethon-splash.js'],
  ['index.html', 'aethon-auth.js?v=5'],
  ['index.html', '__aethonOta'],
  ['index.html', '__aethonOtaState'],
  ['index.html', 'aethon:update-ready'],
];
for (const [file, token] of REQUIRED) {
  const hit = files.find(f => relative(ROOT, f) === file || relative(ROOT, f).endsWith('/' + file));
  if (!hit) { fails.push(`missing file ${file} (needed for ${token})`); continue; }
  if (!readFileSync(hit, 'utf8').includes(token)) fails.push(`identifier renamed or lost: ${token} no longer in ${file}`);
}

// Rule 3: no half-renamed plumbing anywhere (the CORTEX failure mode).
const FORBIDDEN = [
  ['Datum', 'Splash'], ['Datum', 'Auth'], ['datum', '-splash'], ['datum', '-auth'],
  ['__datum', 'Ota'], ['datum', ':update-ready'], ['datum', 'Desktop'], ['datum', '_auth'],
  ['com.', 'datum'], ['datum', 'group.pages.dev'],
].map(parts => parts.join(''));
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    for (const bad of FORBIDDEN) {
      if (line.includes(bad)) fails.push(`renamed plumbing: ${bad} in ${relative(ROOT, f)}:${i + 1}`);
    }
  });
}

// Rule 4: the new brand must be on every visible surface, checked one surface at a time.
const SURFACES = [
  ['index.html', new RegExp('<title>[^<]*' + NEW), 'page title'],
  ['index.html', new RegExp('class="brand-txt"[\\s\\S]{0,160}' + NEW), 'header brand'],
  ['index.html', new RegExp('class="fo-brand"[\\s\\S]{0,80}' + NEW), 'first-open screen brand'],
  ['manifest.webmanifest', new RegExp('"name":\\s*"[^"]*' + NEW), 'install name'],
  ['i18n.js', new RegExp("'[^']*" + NEW + "[^']*'\\s*:"), 'translated dictionary key'],
];
for (const [file, re, label] of SURFACES) {
  const hit = files.find(f => relative(ROOT, f) === file || relative(ROOT, f).endsWith('/' + file));
  if (!hit) { fails.push(`missing file ${file} (needed for ${label})`); continue; }
  if (!re.test(readFileSync(hit, 'utf8'))) fails.push(`new brand missing from ${label} in ${file}`);
  else notes.push(`${label}: ${NEW} present`);
}
// Every language pack must carry the new brand too, or a language quietly keeps the old one.
const packs = files.filter(f => /(^|\/)l\/[^/]+\.js$/.test(relative(ROOT, f)));
if (!packs.length) fails.push('no language packs found under l/');
for (const f of packs) {
  if (!readFileSync(f, 'utf8').includes(NEW)) fails.push(`language pack without the new brand: ${relative(ROOT, f)}`);
}
notes.push(`language packs carrying ${NEW}: ${packs.length}`);

notes.push(`scanned ${files.length} files under ${ROOT}`);
if (fails.length) {
  console.error('renameguard: FAIL');
  for (const f of fails) console.error('  ' + f);
  for (const n of notes) console.error('  note: ' + n);
  process.exit(1);
}
console.log('renameguard: PASS');
for (const n of notes) console.log('  ' + n);
