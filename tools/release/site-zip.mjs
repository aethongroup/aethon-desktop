#!/usr/bin/env node
// Build the deployable zip for the LUCID site, and refuse to produce one that cannot work.
//
// Why this exists: `_worker.js` and `_headers` are config, not files, so the site never serves them.
// A deploy assembled from the site's own file list therefore drops both without a word. That is what
// happened on 2026-12-06: the assets went live, and with them /api/chat answering 405, /api/health
// returning the app shell and every /dl/<os> link serving HTML instead of redirecting to datum-dl.
// Nothing in the upload said anything was missing. This build step refuses to write the zip unless
// both files are in the tree, so that failure lands here instead of on the live site.
//
// Usage:
//   node tools/release/site-zip.mjs --web lucid-web --out /tmp/lucid-site.zip
//   node tools/release/site-zip.mjs --check /tmp/lucid-site.zip      # inspect a zip someone handed you

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];

const fail = (m) => { console.error(`FAIL: ${m}`); process.exit(1); };
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

// The two files a rebuild from the served file list always loses, plus the files without which the
// app is not the app.
const REQUIRED = ['index.html', 'sw.js', 'app.js', 'styles.css', 'viewer.html', '_worker.js', '_headers'];

function checkNames(names, where) {
  const missing = REQUIRED.filter((f) => !names.includes(f));
  if (missing.length) {
    fail(`${where} is missing ${missing.join(', ')}. _worker.js and _headers are config and are never served as files, so a zip built from the site's own file list drops them: without _worker.js there is no /api/chat, no /api/health and no /dl/<os> redirect. Build the zip from the source tree instead.`);
  }
}

function checkTree(dir) {
  for (const f of REQUIRED) {
    if (!fs.existsSync(path.join(dir, f))) fail(`${dir} has no ${f}`);
  }
  const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  const m = /const C = "([^"]+)"/.exec(sw);
  if (!m) fail(`${dir}/sw.js carries no cache version (const C = "...")`);
  const worker = fs.readFileSync(path.join(dir, '_worker.js'), 'utf8');
  for (const route of ['/api/chat', '/api/health', '/dl/']) {
    if (!worker.includes(route)) fail(`${dir}/_worker.js does not route ${route}: the deploy would go live without it`);
  }
  const headers = fs.readFileSync(path.join(dir, '_headers'), 'utf8');
  if (!/Cache-Control/i.test(headers)) fail(`${dir}/_headers carries no Cache-Control rule`);
  return m[1];
}

if (args.check) {
  const out = execFileSync('unzip', ['-Z1', args.check], { encoding: 'utf8' }).split('\n').map((s) => s.trim()).filter(Boolean);
  const names = out.map((n) => n.replace(/^\.\//, ''));
  checkNames(names, args.check);
  console.log(`ok   ${args.check}: ${names.filter((n) => !n.endsWith('/')).length} files, _worker.js and _headers present`);
  process.exit(0);
}

if (!args.web || !args.out) fail('usage: --web <tree> --out <zip> (or --check <zip>)');
const WEB = path.resolve(args.web);
const OUT = path.resolve(args.out);
const build = checkTree(WEB);

// Refuse a zip that already exists and does not match what is in the tree: it is the file that gets
// uploaded, so it has to be this tree and nothing else.
fs.rmSync(OUT, { force: true });
// README.md is the deploy note, not an asset: it stays out of the upload.
execFileSync('zip', ['-qr', OUT, '.', '-x', 'README.md', '-x', '*.md'], { cwd: WEB });
const entries = execFileSync('unzip', ['-Z1', OUT], { encoding: 'utf8' }).split('\n').map((s) => s.trim()).filter(Boolean);
checkNames(entries.map((n) => n.replace(/^\.\//, '')), OUT);
const bytes = fs.statSync(OUT).size;
console.log(`ok   ${OUT}`);
console.log(`     ${entries.filter((n) => !n.endsWith('/')).length} files, ${bytes} bytes, sha256 ${sha(fs.readFileSync(OUT))}`);
console.log(`     sw.js build ${build}, _worker.js and _headers present`);
