#!/usr/bin/env node
/* deployguard.mjs - the deploy is the file list, and the file list is checked.
 *
 * Every check we ran before this one asked "are the files I expected correct?" and none asked
 * "is anything here that I did not expect?". Two guard scripts shipped in a user-facing payload
 * that way. So: a manifest is written once, deploys are staged from the manifest only, and both
 * the tree and the live site are asserted against it. An unexpected path is a failure.
 *
 * Usage
 *   node deployguard.mjs --write   --tree DIR --manifest FILE   write the manifest from DIR
 *   node deployguard.mjs --check   --tree DIR --manifest FILE   DIR must match the manifest exactly
 *   node deployguard.mjs --stage   --tree DIR --manifest FILE --out DIR2   clean dir with only the manifest files
 *   node deployguard.mjs --live URL --manifest FILE             fetch every path, compare digests
 *   node deployguard.mjs --plant   --tree DIR --manifest FILE   prove a stray file fails --check
 *   node deployguard.mjs --alias URL --manifest FILE           a product alias: is it stale, and does it leak
 *
 * Floors: a run that walks fewer files than --floor fails. A manifest with fewer entries than
 * --floor fails. Nothing here reports clean on an empty set.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const has = n => argv.includes('--' + n);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };

const TREE = arg('tree', '.');
const MANIFEST = arg('manifest', 'deploy-manifest.txt');
const OUT = arg('out', '');
const LIVE = arg('live', '');
const ALIAS = arg('alias', '');
const FLOOR = Number(arg('floor', '20'));

/* Never part of a payload, whatever a tree happens to contain. */
const NEVER = [
  '.wrangler', 'node_modules', '.git', 'package.json', 'package-lock.json',
  '.cf-pages-token', '.rtl-bidi-floors.json', 'deploy-manifest.txt',
  'bidi-guard.mjs', 'renameguard.mjs', 'deployguard.mjs'
];
const NEVER_RE = /\.mjs$/;

const md5 = buf => createHash('md5').update(buf).digest('hex');

function walk(dir, out = [], root = dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { if (!NEVER.includes(name)) walk(p, out, root); continue; }
    if (NEVER.includes(name)) continue;
    out.push(relative(root, p));
  }
  return out.sort();
}

function readManifest() {
  const lines = readFileSync(MANIFEST, 'utf8').split('\n').filter(Boolean);
  const map = new Map();
  for (const l of lines) {
    const m = l.match(/^([0-9a-f]{32})\s+(.+)$/);
    if (m) map.set(m[2], m[1]);
  }
  return map;
}

function fail(msg) { console.error('FAIL ' + msg); process.exitCode = 1; }

if (has('write')) {
  const files = walk(TREE);
  if (files.length < FLOOR) { console.error('FAIL floor: ' + files.length + ' files, floor ' + FLOOR); process.exit(1); }
  const lines = files.map(f => md5(readFileSync(join(TREE, f))) + '  ' + f);
  writeFileSync(MANIFEST, lines.join('\n') + '\n');
  console.log('wrote ' + lines.length + ' entries to ' + MANIFEST);
  process.exit(0);
}

if (has('check')) {
  const man = readManifest();
  const files = walk(TREE);
  if (files.length < FLOOR) fail('corpus floor: ' + files.length + ' files walked, floor ' + FLOOR);
  if (man.size < FLOOR) fail('manifest floor: ' + man.size + ' entries, floor ' + FLOOR);
  const extra = files.filter(f => !man.has(f));
  const missing = [...man.keys()].filter(f => !files.includes(f));
  const changed = files.filter(f => man.has(f) && man.get(f) !== md5(readFileSync(join(TREE, f))));
  for (const f of extra) fail('unexpected file in the tree: ' + f + ' (not in ' + MANIFEST + ')');
  for (const f of missing) fail('missing file: ' + f + ' (in the manifest, not in the tree)');
  for (const f of changed) fail('changed file: ' + f + ' (digest differs from the manifest)');
  if (!extra.length && !missing.length && !changed.length) console.log('deployguard: tree matches the manifest (' + files.length + ' files)');
  process.exit(process.exitCode || 0);
}

if (has('stage')) {
  if (!OUT) { console.error('FAIL --stage needs --out'); process.exit(1); }
  const man = readManifest();
  if (man.size < FLOOR) { console.error('FAIL manifest floor: ' + man.size); process.exit(1); }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  for (const f of man.keys()) {
    const dst = join(OUT, f);
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(join(TREE, f), dst);
  }
  const staged = walk(OUT);
  const stray = staged.filter(f => !man.has(f));
  for (const f of stray) fail('staged something not in the manifest: ' + f);
  console.log('staged ' + staged.length + ' files into ' + OUT + (stray.length ? '' : ' (exactly the manifest)'));
  process.exit(process.exitCode || 0);
}

if (has('live')) {
  const man = readManifest();
  if (man.size < FLOOR) { console.error('FAIL manifest floor: ' + man.size); process.exit(1); }
  const base = LIVE.replace(/\/$/, '');
  const skip = new Set(['_worker.js', '_headers']);
  let checked = 0, bad = 0;
  /* The edge can keep serving a file that the current deployment no longer contains, so run this
     against the deployment's own hostname (the URL wrangler prints) rather than the alias, and
     treat a stale alias as its own finding. A query cache-buster is available with --bust, but
     some hosts route query strings to the app shell, so it is not the default. */
  const bust = has('bust') ? '?dg=' + Date.now() : '';
  const get = async u => { const r = await fetch(u + bust); const b = Buffer.from(await r.arrayBuffer()); return { status: r.status, digest: md5(b), size: b.length }; };
  /* What the host actually serves for an unknown path is its own shell, and that is the live
     root, not the manifest's index: a host that is a deploy behind would otherwise make every
     deny path look like a leaked file. */
  const liveRoot = await get(base + '/');
  for (const [f, digest] of man) {
    if (skip.has(f)) continue;
    const url = base + '/' + (f === 'index.html' ? '' : f);
    const r = await get(url);
    checked++;
    if (r.status !== 200) { fail('live: ' + f + ' answered ' + r.status); bad++; continue; }
    if (r.digest !== digest) { fail('live: ' + f + ' served a different file (md5 ' + r.digest + ', manifest ' + digest + ')'); bad++; }
  }
  /* A path that is not in the manifest must not serve a file: either 404, or the app shell. */
  const deny = ['bidi-guard.mjs', 'renameguard.mjs', 'deployguard.mjs', 'deploy-manifest.txt', '.rtl-bidi-floors.json', 'package.json', '.cf-pages-token'];
  for (const d of deny) {
    const r = await get(base + '/' + d);
    checked++;
    const shell = r.digest === liveRoot.digest;
    if (r.status === 200 && !shell) { fail('live: ' + d + ' is served as a real file and must not be'); bad++; }
  }
  if (checked < FLOOR) fail('live floor: checked ' + checked + ' paths, floor ' + FLOOR);
  if (!bad) console.log('deployguard: live site matches the manifest (' + checked + ' paths, ' + deny.length + ' deny paths clean)');
  process.exit(process.exitCode || 0);
}

if (has('alias')) {
  const man = readManifest();
  if (man.size < FLOOR) { console.error('FAIL manifest floor: ' + man.size); process.exit(1); }
  const base = ALIAS.replace(/\/$/, '');
  const indexDigest = man.get('index.html');
  const get = async u => { const r = await fetch(u); const b = Buffer.from(await r.arrayBuffer()); return { status: r.status, digest: md5(b), size: b.length }; };
  /* An alias is a routing layer, and two different things can go wrong there. It can lag behind
     the deploy, which is a cache finding and not a bad deploy. Or it can route a path that must
     never be served, which is a leak and always a failure. They get separate exit codes so a
     reader can tell which one they are looking at. */
  const r = await get(base + '/');
  const shellDigest = r.digest;
  if (r.status !== 200) fail('alias: ' + base + '/ answered ' + r.status);
  else if (r.digest !== indexDigest) {
    console.log('STALE ALIAS: ' + base + '/ serves md5 ' + r.digest + ', the manifest has ' + indexDigest);
    process.exitCode = 3;
  } else console.log('alias: serves the deployed shell (' + indexDigest + ')');
  const deny = ['bidi-guard.mjs', 'renameguard.mjs', 'deployguard.mjs', 'deploy-manifest.txt', '.rtl-bidi-floors.json', 'package.json', '.cf-pages-token'];
  for (const d of deny) {
    const a = await get(base + '/' + d);
    if (a.status === 200 && a.digest !== shellDigest) { fail('alias: ' + d + ' is served as a real file and must not be'); }
  }
  console.log('alias: ' + deny.length + ' deny paths clean');
  process.exit(process.exitCode || 0);
}

if (has('plant')) {
  const man = readManifest();
  const dir = mkdtempSync(join(tmpdir(), 'deploy-plant-'));
  try {
    for (const f of man.keys()) {
      const dst = join(dir, f);
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(join(TREE, f), dst);
    }
    writeFileSync(join(dir, 'stray-guard.mjs'), '// a stray file that must be caught\n');
    const files = walk(dir);
    const extra = files.filter(f => !man.has(f));
    const caught = extra.length === 1 && extra[0] === 'stray-guard.mjs';
    console.log(caught ? 'PLANT PASS - a stray file in the tree fails the manifest check' : 'PLANT FAIL - the check did not see the stray file');
    if (!caught) process.exitCode = 1;
  } finally { rmSync(dir, { recursive: true, force: true }); }
  process.exit(process.exitCode || 0);
}

console.error('deployguard: nothing to do. Use --write, --check, --stage, --live, --alias or --plant.');
process.exit(2);
